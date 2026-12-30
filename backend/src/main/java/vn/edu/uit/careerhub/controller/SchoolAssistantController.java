package vn.edu.uit.careerhub.controller;

import java.util.Map;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import vn.edu.uit.careerhub.dto.response.ApiEnvelope;
import vn.edu.uit.careerhub.enums.UserRole;
import vn.edu.uit.careerhub.security.AuthContext;
import vn.edu.uit.careerhub.security.AuthPrincipal;
import vn.edu.uit.careerhub.service.SchoolAssistantService;

@RestController
@RequestMapping("/api/v1")
public class SchoolAssistantController {
    private final SchoolAssistantService service;

    public SchoolAssistantController(SchoolAssistantService service) { this.service = service; }

    public record SchoolQuestion(@NotBlank @Size(min = 3, max = 300) String question) {}

    /** A company or UIT staff member asks about the school; answered from uit.edu.vn, anything else is refused (SCHOOL_ASSISTANT). */
    @PostMapping("/school/ask")
    ApiEnvelope<Map<String, Object>> ask(@AuthenticationPrincipal AuthPrincipal principal, @Valid @RequestBody SchoolQuestion input) {
        AuthContext.requireRole(principal, UserRole.COMPANY, UserRole.UIT_ADMIN);
        return ApiEnvelope.of(service.ask(principal, input.question().strip()));
    }
}
