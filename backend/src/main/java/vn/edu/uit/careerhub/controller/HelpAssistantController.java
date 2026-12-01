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
import vn.edu.uit.careerhub.service.HelpAssistantService;

@RestController
@RequestMapping("/api/v1")
public class HelpAssistantController {
    private final HelpAssistantService service;

    public HelpAssistantController(HelpAssistantService service) { this.service = service; }

    public record HelpQuestion(@NotBlank @Size(min = 3, max = 300) String question) {}

    /** Any signed-in user asks how to use the system; answered only from the help guide (HELP_ASSISTANT). */
    @PostMapping("/help/ask")
    ApiEnvelope<Map<String, Object>> ask(@AuthenticationPrincipal AuthPrincipal principal, @Valid @RequestBody HelpQuestion input) {
        AuthContext.requireRole(principal, UserRole.STUDENT, UserRole.COMPANY, UserRole.UIT_ADMIN);
        return ApiEnvelope.of(service.ask(principal, input.question().strip()));
    }
}
