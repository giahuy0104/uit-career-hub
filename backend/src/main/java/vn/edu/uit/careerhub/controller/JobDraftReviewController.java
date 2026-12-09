package vn.edu.uit.careerhub.controller;

import java.util.Map;

import jakarta.validation.Valid;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import vn.edu.uit.careerhub.dto.request.JobDraftReviewRequest;
import vn.edu.uit.careerhub.dto.response.ApiEnvelope;
import vn.edu.uit.careerhub.enums.UserRole;
import vn.edu.uit.careerhub.security.AuthContext;
import vn.edu.uit.careerhub.security.AuthPrincipal;
import vn.edu.uit.careerhub.service.JobDraftReviewService;

@RestController
@RequestMapping("/api/v1")
public class JobDraftReviewController {
    private final JobDraftReviewService service;

    public JobDraftReviewController(JobDraftReviewService service) { this.service = service; }

    /** Checks of the post in the company's form, and Gemini's suggestions when withAi (JOB_DRAFT_REVIEW). Nothing is saved. */
    @PostMapping("/companies/me/jobs/draft-review")
    ApiEnvelope<Map<String, Object>> review(@AuthenticationPrincipal AuthPrincipal principal, @Valid @RequestBody JobDraftReviewRequest input) {
        AuthContext.requireRole(principal, UserRole.COMPANY);
        return ApiEnvelope.of(service.review(principal, input));
    }
}
