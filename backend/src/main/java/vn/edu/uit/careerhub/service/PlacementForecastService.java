package vn.edu.uit.careerhub.service;

import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;

import vn.edu.uit.careerhub.enums.AiFeature;
import vn.edu.uit.careerhub.exception.AppException;
import vn.edu.uit.careerhub.exception.ErrorType;
import vn.edu.uit.careerhub.ml.MlModel;
import vn.edu.uit.careerhub.ml.MlModels;
import vn.edu.uit.careerhub.ml.PlacementForecastFeatures;
import vn.edu.uit.careerhub.repository.AiRepository;
import vn.edu.uit.careerhub.repository.ForecastRepository;

/**
 * PLACEMENT_FORECAST: how many of the students who applied this season will have an internship by the end date.
 * Placed students count as 1; for the others the model gives a probability from where their applications stand.
 * The expected total is the sum; the 90% interval treats students as independent (sum of Bernoullis).
 */
@Service
public class PlacementForecastService {
    static final int SEASON_DAYS = 120;
    static final int SHOWN_STUDENTS = 10;
    static final double Z90 = 1.645;
    static final Set<String> PLACED = Set.of("ACCEPTED_PENDING_UIT_CONFIRMATION", "HIRED");
    static final Set<String> ENDED = Set.of("NOT_SUITABLE", "INTERVIEW_FAILED", "UIT_REJECTED", "OFFER_DECLINED", "WITHDRAWN");
    static final Set<String> SHOWN_FACTORS = Set.of("applications", "active_applications", "interviews", "offers", "rejections",
            "best_stage", "weeks_left", "skills", "has_verified_cv");

    private final ForecastRepository repository;
    private final MlModels models;
    private final AiRepository aiSettings;

    public PlacementForecastService(ForecastRepository repository, MlModels models, AiRepository aiSettings) {
        this.repository = repository;
        this.models = models;
        this.aiSettings = aiSettings;
    }

    public Map<String, Object> forecast(LocalDate endDate) {
        LocalDate today = LocalDate.now(JobRecommendationService.VIETNAM);
        if (endDate == null) endDate = today.plusWeeks(12);
        if (endDate.isBefore(today) || endDate.isAfter(today.plusWeeks(PlacementForecastFeatures.SEASON_WEEKS))) {
            throw new AppException(ErrorType.INVALID_INPUT, "FORECAST_END_DATE_INVALID",
                    "Ngày kết thúc phải trong vòng " + PlacementForecastFeatures.SEASON_WEEKS + " tuần tới.");
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("endDate", endDate.toString());
        MlModel model = models.placementForecast().orElse(null);
        if (model == null || !aiSettings.featureEnabled(AiFeature.PLACEMENT_FORECAST)) {
            result.put("available", false);
            result.put("message", "Nhà trường đang tắt chức năng dự báo.");
            return result;
        }
        OffsetDateTime now = OffsetDateTime.now();
        double weeksLeft = ChronoUnit.DAYS.between(today, endDate) / 7.0;
        Map<UUID, List<ForecastRepository.Row>> byStudent = repository.seasonApplications(now.minusDays(SEASON_DAYS)).stream()
                .collect(Collectors.groupingBy(ForecastRepository.Row::studentId, LinkedHashMap::new, Collectors.toList()));

        int placed = 0;
        double expected = 0, variance = 0;
        List<Map<String, Object>> students = new ArrayList<>();
        for (List<ForecastRepository.Row> rows : byStudent.values()) {
            if (rows.stream().anyMatch(row -> PLACED.contains(row.status()))) { placed++; continue; }
            ForecastRepository.Row first = rows.get(0);
            List<PlacementForecastFeatures.Application> applications = rows.stream().map(row -> new PlacementForecastFeatures.Application(
                    row.offered() ? 3 : row.interviewed() ? 2 : row.forwarded() ? 1 : 0, ENDED.contains(row.status()), false,
                    Duration.between(row.submittedAt(), now).toHours() / 168.0)).toList();
            double[] features = PlacementForecastFeatures.compute(applications, weeksLeft,
                    first.gpa() == null ? null : first.gpa().doubleValue(), first.skills(), first.verifiedCv());
            double p = model.probability(features);
            expected += p;
            variance += p * (1 - p);
            Map<String, Object> student = new LinkedHashMap<>();
            student.put("studentProfileId", first.studentId());
            student.put("fullName", first.fullName());
            student.put("studentCode", first.studentCode());
            student.put("probability", p);
            student.put("applications", applications.size());
            student.put("factors", model.topFactors(features, features.length).stream()
                    .filter(factor -> SHOWN_FACTORS.contains(factor.feature())).limit(3)
                    .map(factor -> Map.<String, Object>of("feature", factor.feature(), "value", factor.value())).toList());
            students.add(student);
        }
        double sd = Math.sqrt(variance);
        int searching = byStudent.size();
        result.put("available", true);
        result.put("model", model.describe());
        result.put("test", model.meta().path("test"));
        result.put("students", searching);
        result.put("placed", placed);
        result.put("expected", placed + expected);
        result.put("low", placed + Math.max(0, expected - Z90 * sd));
        result.put("high", Math.min(searching, placed + expected + Z90 * sd));
        students.sort(Comparator.comparingDouble((Map<String, Object> s) -> (double) s.get("probability")));
        result.put("needSupport", students.stream().limit(SHOWN_STUDENTS).toList());
        return result;
    }
}
