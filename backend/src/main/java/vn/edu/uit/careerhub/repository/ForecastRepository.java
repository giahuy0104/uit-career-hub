package vn.edu.uit.careerhub.repository;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class ForecastRepository {
    private final JdbcClient database;

    public ForecastRepository(JdbcClient database) { this.database = database; }

    /** One application sent in the season, with the stages it has ever reached (from its status history). */
    public record Row(UUID studentId, String fullName, String studentCode, BigDecimal gpa, int skills, boolean verifiedCv,
            String status, OffsetDateTime submittedAt, boolean forwarded, boolean interviewed, boolean offered) {}

    public List<Row> seasonApplications(OffsetDateTime since) {
        return database.sql("""
          SELECT sp.id student_id,sp.full_name,sp.student_code,sp.gpa,
            (SELECT count(*) FROM student_skills ss WHERE ss.student_profile_id=sp.id) skills,
            EXISTS(SELECT 1 FROM student_documents d WHERE d.student_profile_id=sp.id AND d.document_type='CV' AND d.verification_status='VERIFIED') verified_cv,
            a.status,a.submitted_at,
            EXISTS(SELECT 1 FROM application_status_history h WHERE h.application_id=a.id AND h.to_status='FORWARDED_TO_COMPANY') forwarded,
            EXISTS(SELECT 1 FROM application_status_history h WHERE h.application_id=a.id AND h.to_status='INTERVIEW_INVITED')
              OR EXISTS(SELECT 1 FROM interviews i WHERE i.application_id=a.id) interviewed,
            EXISTS(SELECT 1 FROM application_status_history h WHERE h.application_id=a.id AND h.to_status='OFFER_PENDING_STUDENT') offered
          FROM applications a JOIN student_profiles sp ON sp.id=a.student_profile_id
          WHERE a.submitted_at>=:since AND sp.academic_status='ACTIVE'
          ORDER BY sp.id,a.submitted_at
          """).param("since", since).query((row, n) -> new Row(row.getObject("student_id", UUID.class), row.getString("full_name"),
                row.getString("student_code"), row.getObject("gpa", BigDecimal.class), row.getInt("skills"), row.getBoolean("verified_cv"),
                row.getString("status"), row.getObject("submitted_at", OffsetDateTime.class), row.getBoolean("forwarded"),
                row.getBoolean("interviewed"), row.getBoolean("offered"))).list();
    }
}
