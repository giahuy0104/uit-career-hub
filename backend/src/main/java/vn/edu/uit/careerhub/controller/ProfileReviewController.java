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
import vn.edu.uit.careerhub.service.ProfileReviewService;

@RestController
@RequestMapping("/api/v1")
public class ProfileReviewController {
    private final ProfileReviewService service;

    public ProfileReviewController(ProfileReviewService service) { this.service = service; }

    /** Profile, document and CV checks for one application (PROFILE_REVIEW). Read only. */
    @GetMapping("/uit/applications/{applicationId}/profile-review")
    ApiEnvelope<Map<String, Object>> review(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID applicationId) {
        AuthContext.requireRole(principal, UserRole.UIT_ADMIN);
        return ApiEnvelope.of(service.review(principal, applicationId));
    }
}
