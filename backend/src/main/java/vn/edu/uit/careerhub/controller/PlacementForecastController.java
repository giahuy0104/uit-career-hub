package vn.edu.uit.careerhub.controller;

import java.time.LocalDate;
import java.util.Map;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import vn.edu.uit.careerhub.dto.response.ApiEnvelope;
import vn.edu.uit.careerhub.enums.UserRole;
import vn.edu.uit.careerhub.security.AuthContext;
import vn.edu.uit.careerhub.security.AuthPrincipal;
import vn.edu.uit.careerhub.service.PlacementForecastService;

@RestController
@RequestMapping("/api/v1")
public class PlacementForecastController {
    private final PlacementForecastService service;

    public PlacementForecastController(PlacementForecastService service) { this.service = service; }

    /** Expected number of this season's applicants placed by {@code endDate} (PLACEMENT_FORECAST). */
    @GetMapping("/uit/reports/placement-forecast")
    ApiEnvelope<Map<String, Object>> forecast(@AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        AuthContext.requireRole(principal, UserRole.UIT_ADMIN);
        return ApiEnvelope.of(service.forecast(endDate));
    }
}
