package vn.edu.uit.careerhub.controller;

import java.util.Map;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import vn.edu.uit.careerhub.dto.response.ApiEnvelope;
import vn.edu.uit.careerhub.enums.UserRole;
import vn.edu.uit.careerhub.security.AuthContext;
import vn.edu.uit.careerhub.security.AuthPrincipal;
import vn.edu.uit.careerhub.service.ProfileTipsService;

@RestController
@RequestMapping("/api/v1")
public class ProfileTipsController {
    private final ProfileTipsService service;

    public ProfileTipsController(ProfileTipsService service) { this.service = service; }

    /** Skills worth adding, from the jobs the student looked at (PROFILE_TIPS). Nothing is saved. */
    @GetMapping("/students/me/profile-tips")
    ApiEnvelope<Map<String, Object>> tips(@AuthenticationPrincipal AuthPrincipal principal) {
        AuthContext.requireRole(principal, UserRole.STUDENT);
        return ApiEnvelope.of(service.tips(principal));
    }
}
