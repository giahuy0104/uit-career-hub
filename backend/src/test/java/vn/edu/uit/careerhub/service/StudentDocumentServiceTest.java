package vn.edu.uit.careerhub.service;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import vn.edu.uit.careerhub.dto.request.DocumentReviewRequest;
import vn.edu.uit.careerhub.exception.AppException;
import vn.edu.uit.careerhub.repository.AuditRepository;
import vn.edu.uit.careerhub.repository.NotificationRepository;
import vn.edu.uit.careerhub.repository.StudentDocumentRepository;
import vn.edu.uit.careerhub.security.AuthPrincipal;

class StudentDocumentServiceTest {
    private final StudentDocumentRepository repository = mock(StudentDocumentRepository.class);
    private final NotificationRepository notifications = mock(NotificationRepository.class);
    private final StudentDocumentService service = new StudentDocumentService(repository, notifications, mock(AuditRepository.class), null);
    private final UUID document = UUID.randomUUID();
    private final UUID student = UUID.randomUUID();

    private void review(String decision, String note) {
        when(repository.studentDocumentForReview(eq(document), anyBoolean())).thenReturn(Optional.of(Map.of(
                "verificationStatus", "PENDING", "fileName", "BangDiem.pdf", "studentUserId", student.toString())));
        service.reviewDocument(mock(AuthPrincipal.class), document, new DocumentReviewRequest(decision, note), null);
    }

    private void verifyNotified(String type, String body) {
        verify(notifications).notifyUser(eq(student), eq(type), any(), eq(body), eq("STUDENT_DOCUMENT"), eq(document), eq("/profile"), any());
    }

    @Test void theStudentReadsWhyTheDocumentWasRejected() {
        review("REJECT", "  Tệp bị mờ, thiếu trang 2. ");
        verifyNotified("STUDENT_DOCUMENT_REJECTED", "BangDiem.pdf. Lý do: Tệp bị mờ, thiếu trang 2.");
    }

    @Test void aVerifiedDocumentNeedsNoReason() {
        review("VERIFY", null);
        verifyNotified("STUDENT_DOCUMENT_VERIFIED", "BangDiem.pdf");
    }

    @Test void aRejectionWithoutAReasonChangesNothing() {
        assertThatThrownBy(() -> review("REJECT", " no ")).isInstanceOf(AppException.class);
        verify(repository, never()).updateVerificationStatus(any(), any());
    }
}
