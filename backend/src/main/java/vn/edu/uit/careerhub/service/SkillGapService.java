package vn.edu.uit.careerhub.service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;

import vn.edu.uit.careerhub.enums.AiFeature;
import vn.edu.uit.careerhub.repository.AiRepository;
import vn.edu.uit.careerhub.repository.SkillGapRepository;
import vn.edu.uit.careerhub.repository.SkillGapRepository.SkillCount;

/**
 * SKILL_GAP for UIT: compares the share of recent job posts asking for each skill with the share of students
 * (in the chosen faculty / cohort) who list it. A positive gap means employers ask for it more often than
 * students have it. Statistics only, no model and no Gemini call.
 */
@Service
public class SkillGapService {
    static final int WINDOW_DAYS = 180;
    static final int SHOWN = 8;
    /** Below this many students with skills listed, shares swing too much to read; the page says so. */
    static final int FEW_STUDENTS = 20;
    /** A skill counts as plentiful when students have it this much more often than posts ask for it. */
    static final double SURPLUS_MARGIN = 0.15;

    private final SkillGapRepository repository;
    private final AiRepository aiSettings;

    public SkillGapService(SkillGapRepository repository, AiRepository aiSettings) {
        this.repository = repository;
        this.aiSettings = aiSettings;
    }

    public Map<String, Object> gap(String faculty, String cohort) {
        faculty = blankToNull(faculty);
        cohort = blankToNull(cohort);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("faculty", faculty);
        result.put("cohort", cohort);
        result.put("windowDays", WINDOW_DAYS);
        if (!aiSettings.featureEnabled(AiFeature.SKILL_GAP)) {
            result.put("available", false);
            result.put("message", "Nhà trường đang tắt chức năng phân tích khoảng trống kỹ năng.");
            return result;
        }
        Map<String, Long> students = repository.students(faculty, cohort);
        result.put("available", true);
        result.putAll(compare(repository.jobCount(WINDOW_DAYS), repository.demand(WINDOW_DAYS), students.get("total"),
                students.get("listed"), repository.supply(faculty, cohort)));
        return result;
    }

    /** Pure part, unit tested: shares, gaps, the skills most in short supply and the ones students already have plenty of. */
    static Map<String, Object> compare(long jobs, List<SkillCount> demand, long students, long listed, List<SkillCount> supply) {
        Map<UUID, long[]> counts = new LinkedHashMap<>();   // skill -> {jobs asking, students having}
        Map<UUID, String> names = new LinkedHashMap<>();
        for (SkillCount row : demand) { counts.computeIfAbsent(row.skillId(), id -> new long[2])[0] = row.count(); names.put(row.skillId(), row.name()); }
        for (SkillCount row : supply) { counts.computeIfAbsent(row.skillId(), id -> new long[2])[1] = row.count(); names.put(row.skillId(), row.name()); }

        List<Map<String, Object>> rows = new ArrayList<>();
        counts.forEach((id, n) -> {
            double demandShare = jobs == 0 ? 0 : (double) n[0] / jobs;
            double supplyShare = listed == 0 ? 0 : (double) n[1] / listed;
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("skillId", id);
            row.put("name", names.get(id));
            row.put("jobs", n[0]);
            row.put("students", n[1]);
            row.put("demandShare", round(demandShare));
            row.put("supplyShare", round(supplyShare));
            row.put("gap", round(demandShare - supplyShare));
            rows.add(row);
        });
        Comparator<Map<String, Object>> byGap = Comparator.comparingDouble(row -> (double) row.get("gap"));
        List<Map<String, Object>> shortages = rows.stream().filter(row -> (long) row.get("jobs") > 0 && (double) row.get("gap") > 0)
                .sorted(byGap.reversed().thenComparing(row -> row.get("name").toString())).limit(SHOWN).toList();
        List<Map<String, Object>> plentiful = rows.stream().filter(row -> -(double) row.get("gap") >= SURPLUS_MARGIN)
                .sorted(byGap.thenComparing(row -> row.get("name").toString())).limit(5).toList();
        List<String> noStudent = rows.stream().filter(row -> (long) row.get("jobs") > 0 && (long) row.get("students") == 0)
                .sorted(Comparator.comparingLong((Map<String, Object> row) -> (long) row.get("jobs")).reversed()
                        .thenComparing(row -> row.get("name").toString()))
                .map(row -> row.get("name").toString()).limit(SHOWN).toList();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("jobs", jobs);
        result.put("students", students);
        result.put("studentsWithSkills", listed);
        result.put("fewStudents", listed < FEW_STUDENTS);
        result.put("shortages", shortages);
        result.put("plentiful", plentiful);
        result.put("noStudentHas", noStudent);
        return result;
    }

    private static double round(double value) { return Math.round(value * 1000) / 1000.0; }

    private static String blankToNull(String value) { return value == null || value.isBlank() ? null : value.strip(); }
}
