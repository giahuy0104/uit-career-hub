package vn.edu.uit.careerhub.repository;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Counts behind SKILL_GAP: how many recent job posts ask for each skill, and how many students list it. */
@Repository
public class SkillGapRepository {
    /** Posts students could see: recruiting now, or sent for review in the last {@code days} days and not rejected. */
    private static final String JOBS = """
        FROM job_posts j WHERE j.status NOT IN ('DRAFT','REJECTED')
          AND (j.status='RECRUITING' OR j.submitted_at>=now()-make_interval(days=>:days))
        """;
    private static final String STUDENTS = """
        FROM student_profiles sp JOIN users u ON u.id=sp.user_id
        WHERE sp.academic_status='ACTIVE' AND u.status='ACTIVE'
          AND (CAST(:faculty AS text) IS NULL OR sp.faculty=:faculty) AND (CAST(:cohort AS text) IS NULL OR sp.cohort=:cohort)
        """;

    public record SkillCount(UUID skillId, String name, long count) {}

    private final JdbcClient database;

    public SkillGapRepository(JdbcClient database) { this.database = database; }

    public long jobCount(int days) {
        return database.sql("SELECT count(*) " + JOBS).param("days", days).query(Long.class).single();
    }

    public List<SkillCount> demand(int days) {
        return database.sql("""
            SELECT s.id,s.name,count(DISTINCT j.id) n FROM job_post_skills js JOIN skills s ON s.id=js.skill_id
            JOIN (SELECT j.id\s""" + JOBS + ") j ON j.id=js.job_post_id GROUP BY s.id,s.name")
            .param("days", days).query((r, n) -> new SkillCount(r.getObject("id", UUID.class), r.getString("name"), r.getLong("n"))).list();
    }

    /** Active students in scope, and those who listed at least one skill (the denominator: an empty profile says nothing). */
    public Map<String, Long> students(String faculty, String cohort) {
        return database.sql("SELECT count(*) total,count(*) FILTER(WHERE EXISTS(SELECT 1 FROM student_skills ss WHERE ss.student_profile_id=sp.id)) listed "
                + STUDENTS).params(scope(faculty, cohort))
            .query((r, n) -> {
                Map<String, Long> row = new LinkedHashMap<>();
                row.put("total", r.getLong("total"));
                row.put("listed", r.getLong("listed"));
                return row;
            }).single();
    }

    public List<SkillCount> supply(String faculty, String cohort) {
        return database.sql("SELECT s.id,s.name,count(*) n FROM student_skills ss JOIN skills s ON s.id=ss.skill_id "
                + "JOIN (SELECT sp.id " + STUDENTS + ") sp ON sp.id=ss.student_profile_id GROUP BY s.id,s.name")
            .params(scope(faculty, cohort))
            .query((r, n) -> new SkillCount(r.getObject("id", UUID.class), r.getString("name"), r.getLong("n"))).list();
    }

    public List<String> faculties() {
        return database.sql("SELECT DISTINCT faculty FROM student_profiles WHERE academic_status='ACTIVE' ORDER BY faculty").query(String.class).list();
    }

    private static Map<String, Object> scope(String faculty, String cohort) {
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("faculty", faculty);
        params.put("cohort", cohort);
        return params;
    }
}
