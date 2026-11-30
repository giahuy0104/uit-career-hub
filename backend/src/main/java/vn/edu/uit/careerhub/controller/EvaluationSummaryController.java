package vn.edu.uit.careerhub.controller;

import java.util.UUID;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import vn.edu.uit.careerhub.dto.response.AiSuggestion;
import vn.edu.uit.careerhub.dto.response.ApiEnvelope;
import vn.edu.uit.careerhub.enums.UserRole;
import vn.edu.uit.careerhub.security.AuthContext;
import vn.edu.uit.careerhub.security.AuthPrincipal;
import vn.edu.uit.careerhub.service.EvaluationSummaryService;

@RestController
@RequestMapping("/api/v1")
public class EvaluationSummaryController {
    private final EvaluationSummaryService service;

    public EvaluationSummaryController(EvaluationSummaryService service) { this.service = service; }

    /** End-of-term AI summary of a placement's evaluations and logs (EVALUATION_SUMMARY). Advice only. */
    @PostMapping("/uit/placements/{placementId}/evaluation-summary")
    ApiEnvelope<AiSuggestion> summarize(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID placementId) {
        AuthContext.requireRole(principal, UserRole.UIT_ADMIN);
        return ApiEnvelope.of(service.summarize(principal, placementId));
    }
}
