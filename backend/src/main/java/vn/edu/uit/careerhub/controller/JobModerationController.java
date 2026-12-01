package vn.edu.uit.careerhub.controller;

import java.util.Map;
import java.util.UUID;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import vn.edu.uit.careerhub.dto.response.ApiEnvelope;
import vn.edu.uit.careerhub.enums.UserRole;
import vn.edu.uit.careerhub.security.AuthContext;
import vn.edu.uit.careerhub.security.AuthPrincipal;
import vn.edu.uit.careerhub.service.JobModerationService;

@RestController
@RequestMapping("/api/v1")
public class JobModerationController {
    private final JobModerationService service;

    public JobModerationController(JobModerationService service) { this.service = service; }

    /** Rule checks only: free, instant, shown as soon as UIT opens a post. */
    @GetMapping("/uit/jobs/{jobId}/checks")
    ApiEnvelope<Map<String, Object>> checks(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID jobId) {
        AuthContext.requireRole(principal, UserRole.UIT_ADMIN);
        return ApiEnvelope.of(service.review(principal, jobId, false));
    }

    /** Posts of any company that look like the same job reposted (DUPLICATE_JOBS, embeddings). */
    @PostMapping("/uit/jobs/{jobId}/similar")
    ApiEnvelope<Map<String, Object>> similar(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID jobId) {
        AuthContext.requireRole(principal, UserRole.UIT_ADMIN);
        return ApiEnvelope.of(service.similar(principal, jobId));
    }

    /** Rule checks plus a Gemini reading (JOB_MODERATION). Advice only; the post is not changed. */
    @PostMapping("/uit/jobs/{jobId}/ai-review")
    ApiEnvelope<Map<String, Object>> aiReview(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID jobId) {
        AuthContext.requireRole(principal, UserRole.UIT_ADMIN);
        return ApiEnvelope.of(service.review(principal, jobId, true));
    }
}
