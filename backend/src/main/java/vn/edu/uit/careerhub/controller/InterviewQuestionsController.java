package vn.edu.uit.careerhub.controller;

import java.util.UUID;

import jakarta.validation.Valid;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import vn.edu.uit.careerhub.dto.request.RejectionNoteRequest;
import vn.edu.uit.careerhub.dto.response.AiSuggestion;
import vn.edu.uit.careerhub.dto.response.ApiEnvelope;
import vn.edu.uit.careerhub.enums.UserRole;
import vn.edu.uit.careerhub.security.AuthContext;
import vn.edu.uit.careerhub.security.AuthPrincipal;
import vn.edu.uit.careerhub.service.InterviewQuestionsService;

@RestController
@RequestMapping("/api/v1")
public class InterviewQuestionsController {
    private final InterviewQuestionsService service;

    public InterviewQuestionsController(InterviewQuestionsService service) { this.service = service; }

    /** Suggested interview questions for one of the company's applicants (INTERVIEW_QUESTIONS). Advice only. */
    @PostMapping("/companies/me/applications/{applicationId}/interview-questions")
    ApiEnvelope<AiSuggestion> questions(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID applicationId) {
        AuthContext.requireRole(principal, UserRole.COMPANY);
        return ApiEnvelope.of(service.questions(principal, applicationId));
    }

    /** A polite "not suitable" note for the reject / failed-interview form (REJECTION_NOTE); the company edits it before sending. */
    @PostMapping("/companies/me/applications/{applicationId}/rejection-note")
    ApiEnvelope<AiSuggestion> rejectionNote(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID applicationId,
            @Valid @RequestBody RejectionNoteRequest request) {
        AuthContext.requireRole(principal, UserRole.COMPANY);
        return ApiEnvelope.of(service.rejectionNote(principal, applicationId, request.stage(), request.hint()));
    }
}
