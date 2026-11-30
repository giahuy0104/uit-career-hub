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
import vn.edu.uit.careerhub.service.ApplicantRankingService;

@RestController
@RequestMapping("/api/v1")
public class ApplicantRankingController {
    private final ApplicantRankingService service;

    public ApplicantRankingController(ApplicantRankingService service) { this.service = service; }

    /** Applicants the company received for one of its jobs, ordered by fit. Read only; nothing changes. */
    @GetMapping("/companies/me/jobs/{jobId}/applicant-ranking")
    ApiEnvelope<Map<String, Object>> rank(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID jobId) {
        AuthContext.requireRole(principal, UserRole.COMPANY);
        return ApiEnvelope.of(service.rank(principal, jobId));
    }
}
