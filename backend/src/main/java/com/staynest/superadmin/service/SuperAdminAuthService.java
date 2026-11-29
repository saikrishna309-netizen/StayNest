package com.staynest.superadmin.service;

import com.staynest.common.exception.BadRequestException;
import com.staynest.common.exception.UnauthorizedException;
import com.staynest.superadmin.entity.AdminLoginHistory;
import com.staynest.superadmin.entity.AdminSession;
import com.staynest.superadmin.entity.AdminUser;
import com.staynest.superadmin.repository.AdminLoginHistoryRepository;
import com.staynest.superadmin.repository.AdminSessionRepository;
import com.staynest.superadmin.repository.AdminUserRepository;
import com.staynest.superadmin.security.AdminPrincipal;
import com.staynest.superadmin.security.SuperAdminJwtService;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class SuperAdminAuthService {

    private static final int MAX_FAILED_ATTEMPTS = 5;
    private static final int LOCK_MINUTES = 15;

    private final AdminUserRepository adminRepo;
    private final AdminSessionRepository sessionRepo;
    private final AdminLoginHistoryRepository loginHistoryRepo;
    private final PasswordEncoder passwordEncoder;
    private final SuperAdminJwtService jwtService;
    private final SuperAdminAuditService auditService;

    public SuperAdminAuthService(
            AdminUserRepository adminRepo,
            AdminSessionRepository sessionRepo,
            AdminLoginHistoryRepository loginHistoryRepo,
            PasswordEncoder passwordEncoder,
            SuperAdminJwtService jwtService,
            SuperAdminAuditService auditService) {
        this.adminRepo = adminRepo;
        this.sessionRepo = sessionRepo;
        this.loginHistoryRepo = loginHistoryRepo;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.auditService = auditService;
    }

    @Transactional
    public Map<String, Object> login(String email, String password, String ip, String userAgent) {
        String cleanEmail = email == null ? "" : email.trim().toLowerCase();
        Optional<AdminUser> opt = adminRepo.findByEmailIgnoreCase(cleanEmail);
        if (opt.isEmpty()) {
            recordLogin(null, cleanEmail, false, ip, userAgent, "Account not found");
            throw new UnauthorizedException("Invalid admin credentials");
        }

        AdminUser admin = opt.get();
        if (!admin.isActive()) {
            recordLogin(admin.getId(), cleanEmail, false, ip, userAgent, "Account deactivated");
            throw new UnauthorizedException("Admin account is deactivated");
        }
        if (admin.getLockedUntil() != null && admin.getLockedUntil().isAfter(Instant.now())) {
            recordLogin(admin.getId(), cleanEmail, false, ip, userAgent, "Account locked");
            throw new UnauthorizedException("Account locked due to repeated failed attempts. Try again later.");
        }

        if (!passwordEncoder.matches(password, admin.getPasswordHash())) {
            int attempts = admin.getFailedLoginAttempts() + 1;
            admin.setFailedLoginAttempts(attempts);
            if (attempts >= MAX_FAILED_ATTEMPTS) {
                admin.setLockedUntil(Instant.now().plus(LOCK_MINUTES, ChronoUnit.MINUTES));
            }
            adminRepo.save(admin);
            recordLogin(admin.getId(), cleanEmail, false, ip, userAgent, "Incorrect password");
            throw new UnauthorizedException("Invalid admin credentials");
        }

        admin.setFailedLoginAttempts(0);
        admin.setLockedUntil(null);

        if (admin.isTwoFactorEnabled()) {
            String code = String.valueOf((int) (Math.random() * 900000) + 100000);
            admin.setTwoFactorCode(code);
            admin.setTwoFactorExpiry(Instant.now().plus(10, ChronoUnit.MINUTES));
            adminRepo.save(admin);
            return Map.of(
                    "requiresTwoFactor", true,
                    "email", admin.getEmail(),
                    "message", "2FA verification code required"
            );
        }

        return issueSession(admin, ip, userAgent);
    }

    @Transactional
    public Map<String, Object> verifyTwoFactor(String email, String code, String ip, String userAgent) {
        AdminUser admin = adminRepo.findByEmailIgnoreCase(email.trim())
                .orElseThrow(() -> new UnauthorizedException("Invalid verification request"));
        if (admin.getTwoFactorCode() == null || admin.getTwoFactorExpiry() == null
                || admin.getTwoFactorExpiry().isBefore(Instant.now())
                || !admin.getTwoFactorCode().equals(code.trim())) {
            recordLogin(admin.getId(), admin.getEmail(), false, ip, userAgent, "Invalid 2FA code");
            throw new BadRequestException("INVALID_2FA", "Invalid or expired 2FA code");
        }
        admin.setTwoFactorCode(null);
        admin.setTwoFactorExpiry(null);
        return issueSession(admin, ip, userAgent);
    }

    private Map<String, Object> issueSession(AdminUser admin, String ip, String userAgent) {
        String jti = UUID.randomUUID().toString();
        String token = jwtService.generateAdminToken(admin, jti);

        AdminSession session = new AdminSession();
        session.setAdminId(admin.getId());
        session.setTokenJti(jti);
        session.setIpAddress(ip);
        session.setUserAgent(userAgent != null && userAgent.length() > 380 ? userAgent.substring(0, 380) : userAgent);
        session.setExpiresAt(Instant.now().plusMillis(jwtService.getSessionExpirationMs()));
        sessionRepo.save(session);

        admin.setLastLoginAt(Instant.now());
        adminRepo.save(admin);

        recordLogin(admin.getId(), admin.getEmail(), true, ip, userAgent, null);
        auditService.log(admin.getId(), admin.getEmail(), "ADMIN_LOGIN", "ADMIN_USER", admin.getId().toString(), null, "Session started", ip);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("accessToken", token);
        res.put("expiresAt", session.getExpiresAt());
        res.put("admin", toAdminDto(admin));
        return res;
    }

    @Transactional
    public void logout(AdminPrincipal principal, String ip) {
        sessionRepo.findByTokenJti(principal.getSessionJti()).ifPresent(s -> {
            s.setRevoked(true);
            sessionRepo.save(s);
        });
        auditService.log(principal, "ADMIN_LOGOUT", "ADMIN_USER", principal.getId().toString(), null, "Session ended", ip);
    }

    @Transactional
    public Map<String, Object> forgotPassword(String email) {
        adminRepo.findByEmailIgnoreCase(email.trim()).ifPresent(admin -> {
            admin.setPasswordResetToken(UUID.randomUUID().toString());
            admin.setPasswordResetExpiry(Instant.now().plus(30, ChronoUnit.MINUTES));
            adminRepo.save(admin);
        });
        return Map.of("message", "If an admin account exists for this email, reset instructions have been generated.");
    }

    @Transactional
    public Map<String, Object> resetPassword(String token, String newPassword) {
        AdminUser admin = adminRepo.findByPasswordResetToken(token)
                .orElseThrow(() -> new BadRequestException("INVALID_TOKEN", "Invalid or expired reset token"));
        if (admin.getPasswordResetExpiry() == null || admin.getPasswordResetExpiry().isBefore(Instant.now())) {
            throw new BadRequestException("EXPIRED_TOKEN", "Reset token has expired");
        }
        admin.setPasswordHash(passwordEncoder.encode(newPassword));
        admin.setPasswordResetToken(null);
        admin.setPasswordResetExpiry(null);
        admin.setFailedLoginAttempts(0);
        admin.setLockedUntil(null);
        adminRepo.save(admin);
        return Map.of("message", "Password updated successfully");
    }

    public Map<String, Object> getProfile(UUID adminId) {
        AdminUser admin = adminRepo.findById(adminId)
                .orElseThrow(() -> new UnauthorizedException("Admin account not found"));
        return toAdminDto(admin);
    }

    public List<AdminSession> listSessions(UUID adminId) {
        return sessionRepo.findByAdminIdOrderByCreatedAtDesc(adminId);
    }

    @Transactional
    public void revokeSession(UUID adminId, UUID sessionId) {
        sessionRepo.findById(sessionId).ifPresent(s -> {
            if (s.getAdminId().equals(adminId)) {
                s.setRevoked(true);
                sessionRepo.save(s);
            }
        });
    }

    public List<AdminLoginHistory> getLoginHistory(int page, int size) {
        return loginHistoryRepo.findAllByOrderByCreatedAtDesc(PageRequest.of(page, size)).getContent();
    }

    @Transactional
    public Map<String, Object> toggleTwoFactor(UUID adminId, boolean enabled) {
        AdminUser admin = adminRepo.findById(adminId).orElseThrow();
        admin.setTwoFactorEnabled(enabled);
        adminRepo.save(admin);
        return toAdminDto(admin);
    }

    private void recordLogin(UUID adminId, String email, boolean success, String ip, String ua, String reason) {
        AdminLoginHistory h = new AdminLoginHistory();
        h.setAdminId(adminId);
        h.setEmail(email);
        h.setSuccess(success);
        h.setIpAddress(ip);
        h.setUserAgent(ua != null && ua.length() > 380 ? ua.substring(0, 380) : ua);
        h.setFailureReason(reason);
        loginHistoryRepo.save(h);
    }

    public static Map<String, Object> toAdminDto(AdminUser a) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", a.getId());
        m.put("email", a.getEmail());
        m.put("fullName", a.getFullName());
        m.put("role", a.getRole().name());
        m.put("permissionsJson", a.getPermissionsJson());
        m.put("active", a.isActive());
        m.put("emailVerified", a.isEmailVerified());
        m.put("twoFactorEnabled", a.isTwoFactorEnabled());
        m.put("lastLoginAt", a.getLastLoginAt());
        m.put("createdAt", a.getCreatedAt());
        return m;
    }
}
