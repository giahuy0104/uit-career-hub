package vn.edu.uit.careerhub.entity;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/** What UIT sees about one application while reviewing it, plus where its documents are stored. */
public record ProfileReviewData(UUID applicationId, String status, UUID studentProfileId, String fullName, String studentCode,
        String email, String faculty, String major, BigDecimal gpa, String phone, String academicStatus, UUID jobId,
        List<Document> documents) {

    /** A document snapshot sent with the application; {@code verification} is the source document's status, if it still exists. */
    public record Document(String type, String fileName, String mimeType, long sizeBytes, String storageKey, String verification) {}
}
