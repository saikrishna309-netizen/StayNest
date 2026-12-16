package com.staynest.auth.controller;

import com.staynest.auth.dto.*;
import com.staynest.auth.service.AuthService;
import com.staynest.security.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Authentication & Onboarding", description = "User registration, authentication, verification, and password recovery")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    private AuthService.ClientLoginMetadata buildMeta(
            HttpServletRequest req,
            String bodyPlatform,
            String bodyAppVersion,
            String bodyDeviceInfo) {
        String forwarded = req.getHeader("X-Forwarded-For");
        String ip = (forwarded != null && !forwarded.isBlank())
                ? forwarded.split(",")[0].trim()
                : req.getRemoteAddr();
        String platform = bodyPlatform != null && !bodyPlatform.isBlank() ? bodyPlatform : req.getHeader("X-App-Platform");
        String appVer = bodyAppVersion != null && !bodyAppVersion.isBlank() ? bodyAppVersion : req.getHeader("X-App-Version");
        String device = bodyDeviceInfo != null && !bodyDeviceInfo.isBlank() ? bodyDeviceInfo : req.getHeader("X-Device-Info");
        return new AuthService.ClientLoginMetadata(platform, appVer, device, ip, req.getHeader("User-Agent"));
    }

    @PostMapping("/register")
    @Operation(summary = "Register customer or owner account")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request, HttpServletRequest req) {
        return new ResponseEntity<>(authService.register(request, buildMeta(req, null, null, null)), HttpStatus.CREATED);
    }

    @PostMapping("/login")
    @Operation(summary = "Authenticate user and get access/refresh token")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request, HttpServletRequest req) {
        return ResponseEntity.ok(authService.login(request, buildMeta(req, request.getPlatform(), request.getAppVersion(), request.getDeviceInfo())));
    }

    @PostMapping("/logout")
    @Operation(summary = "End session and invalidate token")
    public ResponseEntity<Map<String, String>> logout() {
        return ResponseEntity.ok(Map.of("message", "Logged out successfully"));
    }

    @PostMapping("/refresh")
    @Operation(summary = "Refresh access token using refresh token")
    public ResponseEntity<AuthResponse> refreshToken(@Valid @RequestBody RefreshTokenRequest request) {
        return ResponseEntity.ok(authService.refreshToken(request));
    }

    @PostMapping("/verify-email")
    @Operation(summary = "Verify user email address with token")
    public ResponseEntity<Map<String, String>> verifyEmail(@Valid @RequestBody VerifyEmailRequest request) {
        authService.verifyEmail(request);
        return ResponseEntity.ok(Map.of("message", "Email verified successfully"));
    }

    @PostMapping("/verify-phone")
    @Operation(summary = "Verify phone with OTP")
    public ResponseEntity<Map<String, String>> verifyPhone(@Valid @RequestBody VerifyPhoneRequest request) {
        authService.verifyPhone(request);
        return ResponseEntity.ok(Map.of("message", "Phone number verified successfully"));
    }

    @PostMapping("/otp/send")
    @Operation(summary = "Send OTP to phone number (auto-provisions owner if new)")
    public ResponseEntity<Map<String, String>> sendOtp(@Valid @RequestBody SendOtpRequest request) {
        return ResponseEntity.ok(authService.sendOtp(request));
    }

    @PostMapping("/otp/verify")
    @Operation(summary = "Verify OTP and login, returning JWT access token")
    public ResponseEntity<AuthResponse> verifyOtpAndLogin(@Valid @RequestBody VerifyPhoneRequest request, HttpServletRequest req) {
        return ResponseEntity.ok(authService.verifyOtpAndLogin(request, buildMeta(req, request.getPlatform(), request.getAppVersion(), request.getDeviceInfo())));
    }

    @PostMapping("/app-session")
    @Operation(summary = "Record active app launch/session for an already signed-in user")
    public ResponseEntity<Map<String, Object>> recordAppSession(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody(required = false) Map<String, String> body,
            HttpServletRequest req) {
        if (principal == null) {
            return ResponseEntity.ok(Map.of("tracked", false));
        }
        String p = body != null ? body.get("platform") : null;
        String v = body != null ? body.get("appVersion") : null;
        String d = body != null ? body.get("deviceInfo") : null;
        boolean ok = authService.recordAppSession(principal.getId(), buildMeta(req, p, v, d));
        return ResponseEntity.ok(Map.of("tracked", ok));
    }

    @PostMapping("/forgot-password")
    @Operation(summary = "Start password recovery flow")
    public ResponseEntity<Map<String, String>> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        String token = authService.forgotPassword(request);
        return ResponseEntity.ok(Map.of(
                "message", "Password reset instructions generated",
                "resetToken", token // Returned for API testing convenience
        ));
    }

    @PostMapping("/reset-password")
    @Operation(summary = "Complete password recovery")
    public ResponseEntity<Map<String, String>> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        authService.resetPassword(request);
        return ResponseEntity.ok(Map.of("message", "Password has been successfully updated"));
    }
}

