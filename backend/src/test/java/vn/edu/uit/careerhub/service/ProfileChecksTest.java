package vn.edu.uit.careerhub.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import vn.edu.uit.careerhub.entity.ProfileReviewData;

class ProfileChecksTest {
    private static final List<String> TAXONOMY = List.of("Java", "Spring Boot", "Python", "React", "PostgreSQL", "Docker");

    private static ProfileReviewData data(String academicStatus, BigDecimal gpa, String phone, ProfileReviewData.Document... documents) {
        return new ProfileReviewData(UUID.randomUUID(), "UIT_REVIEWING", UUID.randomUUID(), "Nguyễn Minh Khoa", "21520943",
                "21520943@student.uit.edu.vn", "Công nghệ Phần mềm", "Kỹ thuật phần mềm", gpa, phone, academicStatus, UUID.randomUUID(),
                List.of(documents));
    }

    private static ProfileReviewData.Document cv(String verification) {
        return new ProfileReviewData.Document("CV", "cv.pdf", "application/pdf", 1000, "k", verification);
    }

    private static final ProfileReviewData.Document TRANSCRIPT =
            new ProfileReviewData.Document("TRANSCRIPT", "bang-diem.pdf", "application/pdf", 1000, "t", "VERIFIED");

    private static List<String> codes(ProfileChecks.Result result) {
        return result.checks().stream().map(check -> check.get("code").toString()).toList();
    }

    @Test void aCvThatAgreesWithTheProfileRaisesNothing() throws Exception {
        String text = CvText.extract(TestPdfs.withLines("NGUYEN MINH KHOA - MSSV 21520943", "Ky nang: Java, Spring Boot",
                "Du an: he thong dat ve xe, xay dung REST API va kiem thu don vi."));
        ProfileChecks.Result result = ProfileChecks.run(data("ACTIVE", new BigDecimal("3.20"), "0901234567", cv("VERIFIED"), TRANSCRIPT),
                List.of("Java", "Spring Boot"), TAXONOMY, List.of("Java"), text, null);
        assertThat(codes(result)).isEmpty();
        assertThat(result.cv()).containsEntry("read", true).containsEntry("declaredFound", List.of("Java", "Spring Boot"));
    }

    @Test void cvAndProfileDisagreementsAreReported() throws Exception {
        String text = CvText.extract(TestPdfs.withLines("TRAN VAN B", "Ky nang: Python, Docker, Java",
                "Kinh nghiem: phan tich du lieu ban hang va xay dung bao cao hang tuan cho nhom kinh doanh."));
        ProfileChecks.Result result = ProfileChecks.run(data("ACTIVE", null, null, cv("PENDING")),
                List.of("Java", "React"), TAXONOMY, List.of("Java", "Spring Boot"), text, null);
        assertThat(codes(result)).containsExactlyInAnyOrder("CV_NOT_VERIFIED", "MISSING_REQUIRED_SKILLS", "CV_NAME_MISMATCH",
                "CV_CODE_MISSING", "SKILLS_NOT_IN_CV", "UNDECLARED_SKILLS", "NO_TRANSCRIPT", "MISSING_GPA", "MISSING_PHONE");
        assertThat(result.checks().get(0).get("severity")).isEqualTo("MEDIUM");
        assertThat(result.cv()).containsEntry("declaredMissing", List.of("React")).containsEntry("undeclared", List.of("Python", "Docker"));
    }

    @Test void noCvAndInactiveStudentAreHigh() {
        ProfileChecks.Result result = ProfileChecks.run(data("SUSPENDED", BigDecimal.ONE, "0901", TRANSCRIPT),
                List.of("Java"), TAXONOMY, List.of(), null, null);
        assertThat(codes(result)).containsExactly("ACADEMIC_STATUS", "NO_CV");
    }

    @Test void aScannedCvIsReportedAsUnreadable() throws Exception {
        String text = CvText.extract(TestPdfs.blank());
        ProfileChecks.Result result = ProfileChecks.run(data("ACTIVE", BigDecimal.ONE, "0901", cv("VERIFIED"), TRANSCRIPT),
                List.of("Java"), TAXONOMY, List.of(), text, null);
        assertThat(codes(result)).containsExactly("CV_UNREADABLE");
        assertThat(result.cv()).containsEntry("read", false);
    }

    @Test void brokenPdfBytesThrowSoTheServiceCanReportThem() {
        assertThatThrownBy(() -> CvText.extract("%PDF-1.7 not really".getBytes())).isInstanceOf(java.io.IOException.class);
    }

    @Test void nameMatchIgnoresCaseMarksAndOrder() {
        assertThat(ProfileChecks.containsName("ho ten: khoa nguyen minh", "Nguyễn Minh Khoa")).isTrue();
        assertThat(ProfileChecks.containsName("nguyen minh", "Nguyễn Minh Khoa")).isFalse();
    }
}
