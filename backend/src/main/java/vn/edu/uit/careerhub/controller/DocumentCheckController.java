package vn.edu.uit.careerhub.controller;

import java.util.Map;
import java.util.UUID;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import vn.edu.uit.careerhub.dto.response.ApiEnvelope;
import vn.edu.uit.careerhub.enums.UserRole;
import vn.edu.uit.careerhub.security.AuthContext;
import vn.edu.uit.careerhub.security.AuthPrincipal;
import vn.edu.uit.careerhub.service.DocumentCheckService;

@RestController
@RequestMapping("/api/v1")
public class DocumentCheckController {
    private final DocumentCheckService service;

    public DocumentCheckController(DocumentCheckService service) { this.service = service; }

    /** Predicted type and name checks for an uploaded document, read on the server (DOCUMENT_CHECK). Read only. */
    @GetMapping("/uit/student-documents/{documentId}/check")
    ApiEnvelope<Map<String, Object>> check(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID documentId) {
        AuthContext.requireRole(principal, UserRole.UIT_ADMIN);
        return ApiEnvelope.of(service.check(documentId));
    }
}
