package vn.edu.uit.careerhub.repository;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import vn.edu.uit.careerhub.entity.ProfileReviewData;

@Repository
public class ProfileReviewRepository {
    private final JdbcClient database;

    public ProfileReviewRepository(JdbcClient database) { this.database = database; }

    public Optional<ProfileReviewData> find(UUID applicationId) {
        List<ProfileReviewData.Document> documents = database.sql("""
          SELECT ad.document_type,ad.file_name,ad.mime_type,ad.file_size_bytes,ad.storage_key,sd.verification_status
          FROM application_documents ad LEFT JOIN student_documents sd ON sd.id=ad.source_document_id
          WHERE ad.application_id=:id ORDER BY ad.document_type,ad.source_version DESC
          """).param("id", applicationId).query((row, n) -> new ProfileReviewData.Document(row.getString("document_type"),
                row.getString("file_name"), row.getString("mime_type"), row.getLong("file_size_bytes"), row.getString("storage_key"),
                row.getString("verification_status"))).list();
        return database.sql("""
          SELECT a.id,a.status,sp.id student_id,sp.full_name,sp.student_code,u.email,sp.faculty,sp.major,sp.gpa,sp.phone,
            sp.academic_status,a.job_post_id
          FROM applications a JOIN student_profiles sp ON sp.id=a.student_profile_id JOIN users u ON u.id=sp.user_id
          WHERE a.id=:id
          """).param("id", applicationId).query((row, n) -> new ProfileReviewData(row.getObject("id", UUID.class),
                row.getString("status"), row.getObject("student_id", UUID.class), row.getString("full_name"),
                row.getString("student_code"), row.getString("email"), row.getString("faculty"), row.getString("major"),
                row.getObject("gpa", BigDecimal.class), row.getString("phone"), row.getString("academic_status"),
                row.getObject("job_post_id", UUID.class), documents)).optional();
    }
}
