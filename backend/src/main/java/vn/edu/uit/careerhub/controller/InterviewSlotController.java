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
import vn.edu.uit.careerhub.service.InterviewSlotService;

@RestController
@RequestMapping("/api/v1")
public class InterviewSlotController {
    private final InterviewSlotService service;

    public InterviewSlotController(InterviewSlotService service) { this.service = service; }

    /** Suggested interview times for one of the company's applicants (INTERVIEW_SLOTS). Nothing is booked. */
    @GetMapping("/companies/me/applications/{applicationId}/interview-slots")
    ApiEnvelope<Map<String, Object>> slots(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID applicationId) {
        AuthContext.requireRole(principal, UserRole.COMPANY);
        return ApiEnvelope.of(service.slots(principal, applicationId));
    }
}
