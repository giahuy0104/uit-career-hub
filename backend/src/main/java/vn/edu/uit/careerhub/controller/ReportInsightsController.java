package vn.edu.uit.careerhub.controller;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import vn.edu.uit.careerhub.dto.ReportFilters;
import vn.edu.uit.careerhub.dto.response.AiSuggestion;
import vn.edu.uit.careerhub.dto.response.ApiEnvelope;
import vn.edu.uit.careerhub.enums.UserRole;
import vn.edu.uit.careerhub.security.AuthContext;
import vn.edu.uit.careerhub.security.AuthPrincipal;
import vn.edu.uit.careerhub.service.ReportInsightsService;

@RestController
@RequestMapping("/api/v1")
public class ReportInsightsController {
    private final ReportInsightsService service;

    public ReportInsightsController(ReportInsightsService service) { this.service = service; }

    /** Gemini's reading of the report for the given filters (REPORT_NARRATIVE). Only aggregates are sent. */
    @PostMapping("/uit/reports/narrative")
    ApiEnvelope<AiSuggestion> narrative(@AuthenticationPrincipal AuthPrincipal principal, @RequestBody ReportFilters filters) {
        AuthContext.requireRole(principal, UserRole.UIT_ADMIN);
        return ApiEnvelope.of(service.narrative(principal, filters));
    }
}
