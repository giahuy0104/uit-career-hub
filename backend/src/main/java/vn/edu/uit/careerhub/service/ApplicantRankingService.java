package vn.edu.uit.careerhub.service;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;

import vn.edu.uit.careerhub.entity.JobMatch;
import vn.edu.uit.careerhub.entity.JobPreferences;
import vn.edu.uit.careerhub.entity.NamedRef;
import vn.edu.uit.careerhub.enums.AiFeature;
import vn.edu.uit.careerhub.exception.AppException;
import vn.edu.uit.careerhub.exception.ErrorType;
import vn.edu.uit.careerhub.ml.MlModel;
import vn.edu.uit.careerhub.ml.MlModels;
import vn.edu.uit.careerhub.repository.AiRepository;
import vn.edu.uit.careerhub.repository.ApplicationRepository;
import vn.edu.uit.careerhub.repository.JobPreferenceRepository;
import vn.edu.uit.careerhub.repository.JobRepository;
import vn.edu.uit.careerhub.security.AuthPrincipal;

/**
 * Applicants of one job, ordered by how well each profile fits the post. The job ranker scores (student, job) pairs,
 * so the same model read the other way round ranks students for a job. History counts only applications sent
 * before this one, as when the student chose. The company still decides; the order is a reading aid.
 */
@Service
public class ApplicantRankingService {
    static final int MAX_APPLICANTS = 200;
    /** What a recruiter can check on the profile; time and popularity are the same for every applicant of one job. */
    static final Set<String> SHOWN_FACTORS = Set.of("req_skill_ratio", "opt_skill_ratio", "skill_jaccard", "category_match",
            "type_match", "history_category_share", "student_skill_count");

    private final JobRepository jobs;
    private final ApplicationRepository applications;
    private final JobPreferenceRepository preferences;
    private final MlModels models;
    private final AiRepository aiSettings;

    public ApplicantRankingService(JobRepository jobs, ApplicationRepository applications, JobPreferenceRepository preferences,
            MlModels models, AiRepository aiSettings) {
        this.jobs = jobs;
        this.applications = applications;
        this.preferences = preferences;
        this.models = models;
        this.aiSettings = aiSettings;
    }

    public Map<String, Object> rank(AuthPrincipal principal, UUID jobId) {
        Map<String, Object> job = jobs.findById(jobId)
                .filter(found -> principal.companyId() != null
                        && principal.companyId().toString().equals(((Map<?, ?>) found.get("company")).get("id").toString()))
                .orElseThrow(() -> new AppException(ErrorType.NOT_FOUND, "JOB_NOT_FOUND", "Không tìm thấy tin tuyển dụng."));
        List<Map<String, Object>> applicants = applications
                .companyCandidates(principal.companyId(), 1, MAX_APPLICANTS, jobId, null).items();

        MlModel model = ranker();
        LocalDate today = LocalDate.now(JobRecommendationService.VIETNAM);
        Map<UUID, Long> popularity = model == null ? Map.of() : jobs.companyApplications30d();
        List<JobMatchScorer.Skill> jobSkills = JobMatchScorer.skills(job);
        Set<UUID> jobCategories = JobMatchScorer.categoryIds(job);
        String opportunityType = job.get("opportunityType").toString();

        List<Map<String, Object>> items = applicants.stream().map(applicant -> {
            UUID applicationId = UUID.fromString(applicant.get("id").toString());
            UUID studentId = UUID.fromString(applicant.get("studentProfileId").toString());
            JobPreferences student = preferences.find(studentId);
            JobMatch match = JobMatchScorer.score(student, jobSkills, jobCategories, opportunityType);
            Map<String, Object> view = new LinkedHashMap<>();
            view.put("applicationId", applicationId);
            view.put("studentProfileId", studentId);
            view.put("needsSkills", student.skills().isEmpty());
            view.put("ruleScore", match.score());
            view.put("matchedSkills", match.matchedSkills());
            view.put("missingSkills", match.missingSkills());
            view.put("optionalSkills", match.optionalSkills());
            if (model == null) {
                view.put("score", match.score());
                view.put("factors", List.of());
                return view;
            }
            OffsetDateTime submittedAt = applicant.get("submittedAt") == null ? null
                    : OffsetDateTime.parse(applicant.get("submittedAt").toString());
            List<Set<String>> history = submittedAt == null ? jobs.applicationCategories(studentId)
                    : jobs.applicationCategoriesBefore(studentId, submittedAt);
            double[] features = JobRecommendationService.features(
                    new JobRecommendationService.Ranked(job, match, null, List.of()), ids(student.skills()), ids(student.categories()),
                    student.opportunityTypes().stream().map(Enum::name).collect(Collectors.toSet()), history, popularity, today);
            double probability = model.probability(features);
            view.put("score", (int) Math.round(100 * probability));
            view.put("probability", probability);
            view.put("factors", model.topFactors(features, features.length).stream()
                    .filter(factor -> SHOWN_FACTORS.contains(factor.feature())).limit(3)
                    .map(factor -> Map.<String, Object>of("feature", factor.feature(), "value", factor.value())).toList());
            return view;
        }).sorted(Comparator.comparingInt((Map<String, Object> item) -> -((Number) item.get("score")).intValue())
                .thenComparing(item -> item.get("applicationId").toString())).toList();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("jobId", jobId);
        result.put("ranking", model == null ? "RULE" : "MODEL");
        result.put("model", model == null ? null : model.describe());
        result.put("items", items);
        return result;
    }

    /** The learned ranker, unless UIT switched applicant ranking off (then the formula orders applicants). */
    private MlModel ranker() {
        return models.jobRanker().filter(model -> aiSettings.featureEnabled(AiFeature.APPLICANT_RANKER)).orElse(null);
    }

    private static Set<String> ids(List<NamedRef> refs) {
        return refs.stream().map(ref -> ref.id().toString()).collect(Collectors.toSet());
    }
}
