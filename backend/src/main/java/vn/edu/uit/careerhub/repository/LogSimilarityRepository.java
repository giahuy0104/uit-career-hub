package vn.edu.uit.careerhub.repository;

import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Submitted weekly logs (their current version) of ongoing and finished internships, for LOG_SIMILARITY. */
@Repository
public class LogSimilarityRepository {
    private final JdbcClient database;

    public LogSimilarityRepository(JdbcClient database) { this.database = database; }

    public List<SubmittedLog> submittedLogs() {
        return database.sql("""
          SELECT l.id,l.placement_id,l.week_number,sp.full_name,sp.student_code,c.name company,
            concat_ws(' ',s.snapshot->>'workSummary',s.snapshot->>'outcomes') text
          FROM internship_weekly_logs l
          JOIN internship_placements ip ON ip.id=l.placement_id AND ip.status IN ('STARTED','COMPLETED')
          JOIN applications a ON a.id=ip.application_id
          JOIN student_profiles sp ON sp.id=a.student_profile_id
          JOIN job_posts j ON j.id=a.job_post_id
          JOIN companies c ON c.id=j.company_id
          JOIN internship_weekly_log_submissions s ON s.weekly_log_id=l.id AND s.submission_no=l.current_submission_no
          WHERE l.current_submission_no>0 AND l.status<>'CANCELLED'
          ORDER BY l.placement_id,l.week_number
          """).query((row, n) -> new SubmittedLog(row.getObject("id", UUID.class), row.getObject("placement_id", UUID.class),
                row.getInt("week_number"), row.getString("full_name"), row.getString("student_code"), row.getString("company"),
                row.getString("text"))).list();
    }

    public record SubmittedLog(UUID logId, UUID placementId, int week, String studentName, String studentCode, String company, String text) {}
}
