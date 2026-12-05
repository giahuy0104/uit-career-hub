package vn.edu.uit.careerhub.controller;

import java.util.Map;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import vn.edu.uit.careerhub.dto.ReportFilters;
import vn.edu.uit.careerhub.dto.response.AiSuggestion;
import vn.edu.uit.careerhub.dto.response.ApiEnvelope;
import vn.edu.uit.careerhub.enums.UserRole;
import vn.edu.uit.careerhub.security.AuthContext;
import vn.edu.uit.careerhub.security.AuthPrincipal;
import vn.edu.uit.careerhub.service.ReportInsightsService;
import vn.edu.uit.careerhub.service.SkillGapService;
import vn.edu.uit.careerhub.service.StalledApplicationService;

@RestController
@RequestMapping("/api/v1")
public class ReportInsightsController {
    private final ReportInsightsService service;
    private final SkillGapService skillGap;
    private final StalledApplicationService stalled;

    public ReportInsightsController(ReportInsightsService service, SkillGapService skillGap, StalledApplicationService stalled) {
        this.service = service;
        this.skillGap = skillGap;
        this.stalled = stalled;
    }

    /** Gemini's reading of the report for the given filters (REPORT_NARRATIVE). Only aggregates are sent. */
    @PostMapping("/uit/reports/narrative")
    ApiEnvelope<AiSuggestion> narrative(@AuthenticationPrincipal AuthPrincipal principal, @RequestBody ReportFilters filters) {
        AuthContext.requireRole(principal, UserRole.UIT_ADMIN);
        return ApiEnvelope.of(service.narrative(principal, filters));
    }

    /** Skills recent posts ask for more often than students (of a faculty / cohort) list them (SKILL_GAP). */
    @GetMapping("/uit/reports/skill-gap")
    ApiEnvelope<Map<String, Object>> skillGap(@AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(required = false) String faculty, @RequestParam(required = false) String cohort) {
        AuthContext.requireRole(principal, UserRole.UIT_ADMIN);
        return ApiEnvelope.of(skillGap.gap(faculty, cohort));
    }

    /** Applications waiting on companies, most likely to be left undecided for 14 more days first (STALLED_APPLICATIONS). */
    @GetMapping("/uit/applications/stalled")
    ApiEnvelope<Map<String, Object>> stalled(@AuthenticationPrincipal AuthPrincipal principal) {
        AuthContext.requireRole(principal, UserRole.UIT_ADMIN);
        return ApiEnvelope.of(stalled.assess());
    }
}
