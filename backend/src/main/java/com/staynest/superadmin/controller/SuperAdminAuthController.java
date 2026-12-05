package com.staynest.superadmin.controller;

import com.staynest.superadmin.security.AdminPrincipal;
import com.staynest.superadmin.service.SuperAdminAuthService;
import com.staynest.superadmin.service.SuperAdminSecurityService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/super-admin/auth")
public class SuperAdminAuthController {

    private final SuperAdminAuthService authService;
    private final SuperAdminSecurityService securityService;

    public SuperAdminAuthController(SuperAdminAuthService authService, SuperAdminSecurityService securityService) {
        this.authService = authService;
        this.securityService = securityService;
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Map<String, String> body, HttpServletRequest req) {
        securityService.checkRateLimit("login:" + req.getRemoteAddr(), 15, 60_000L);
        return ResponseEntity.ok(authService.login(
                body.get("email"),
                body.get("password"),
                req.getRemoteAddr(),
                req.getHeader("User-Agent")
        ));
    }

    @PostMapping("/reauth")
    public ResponseEntity<?> reauth(@AuthenticationPrincipal AdminPrincipal principal, @RequestBody Map<String, String> body) {
        securityService.verifyReauthPassword(principal, body.get("password"));
        return ResponseEntity.ok(Map.of("verified", true));
    }

    @PostMapping("/verify-2fa")
    public ResponseEntity<?> verify2fa(@RequestBody Map<String, String> body, HttpServletRequest req) {
        return ResponseEntity.ok(authService.verifyTwoFactor(
                body.get("email"),
                body.get("code"),
                req.getRemoteAddr(),
                req.getHeader("User-Agent")
        ));
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(authService.forgotPassword(body.getOrDefault("email", "")));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<?> resetPassword(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(authService.resetPassword(body.get("token"), body.get("newPassword")));
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logout(@AuthenticationPrincipal AdminPrincipal principal, HttpServletRequest req) {
        authService.logout(principal, req.getRemoteAddr());
        return ResponseEntity.ok(Map.of("message", "Logged out"));
    }

    @GetMapping("/me")
    public ResponseEntity<?> me(@AuthenticationPrincipal AdminPrincipal principal) {
        return ResponseEntity.ok(authService.getProfile(principal.getId()));
    }

    @GetMapping("/sessions")
    public ResponseEntity<?> sessions(@AuthenticationPrincipal AdminPrincipal principal) {
        return ResponseEntity.ok(authService.listSessions(principal.getId()));
    }

    @DeleteMapping("/sessions/{id}")
    public ResponseEntity<?> revokeSession(@AuthenticationPrincipal AdminPrincipal principal, @PathVariable UUID id) {
        authService.revokeSession(principal.getId(), id);
        return ResponseEntity.ok(Map.of("message", "Session revoked"));
    }

    @GetMapping("/login-history")
    public ResponseEntity<?> loginHistory(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size) {
        return ResponseEntity.ok(authService.getLoginHistory(page, size));
    }

    @PostMapping("/toggle-2fa")
    public ResponseEntity<?> toggle2fa(@AuthenticationPrincipal AdminPrincipal principal, @RequestBody Map<String, Boolean> body) {
        return ResponseEntity.ok(authService.toggleTwoFactor(principal.getId(), Boolean.TRUE.equals(body.get("enabled"))));
    }
}
