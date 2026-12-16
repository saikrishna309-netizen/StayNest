package com.staynest.superadmin.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.*;

@RestController
@RequestMapping("/api/v1/super-admin/app-logins")
public class SuperAdminAppLoginsController {

    private final JdbcTemplate jdbc;

    public SuperAdminAppLoginsController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private void ensureSchemaQuietly() {
        try {
            jdbc.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ");
            jdbc.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS login_count INT NOT NULL DEFAULT 0");
            jdbc.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS last_platform VARCHAR(40)");
            jdbc.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS last_app_version VARCHAR(40)");
            jdbc.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS last_device_info VARCHAR(255)");
            jdbc.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_ip VARCHAR(100)");
            jdbc.execute("""
                    CREATE TABLE IF NOT EXISTS app_user_logins (
                        id UUID PRIMARY KEY,
                        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        phone VARCHAR(20),
                        email VARCHAR(150),
                        full_name VARCHAR(100),
                        role VARCHAR(30),
                        login_method VARCHAR(40) NOT NULL DEFAULT 'OTP',
                        platform VARCHAR(40) NOT NULL DEFAULT 'UNKNOWN',
                        app_version VARCHAR(40),
                        device_info VARCHAR(255),
                        ip_address VARCHAR(100),
                        user_agent VARCHAR(400),
                        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
                    )
                    """);
        } catch (Exception ignored) {}
    }

    private long qLong(String sql, Object... args) {
        try {
            Long val = jdbc.queryForObject(sql, Long.class, args);
            return val != null ? val : 0L;
        } catch (Exception ex) {
            return 0L;
        }
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> getAppUsersAndLogins(
            @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "ALL") String role,
            @RequestParam(defaultValue = "ALL") String platform,
            @RequestParam(defaultValue = "ALL") String onboarding,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {

        ensureSchemaQuietly();

        String like = "%" + search.trim().toLowerCase() + "%";
        StringBuilder where = new StringBuilder("""
                WHERE (
                    LOWER(COALESCE(u.full_name, '')) LIKE ?
                    OR LOWER(COALESCE(u.email, '')) LIKE ?
                    OR COALESCE(u.phone, '') LIKE ?
                    OR LOWER(COALESCE(u.last_device_info, '')) LIKE ?
                    OR COALESCE(u.last_login_ip, '') LIKE ?
                )
                """);
        List<Object> args = new ArrayList<>(List.of(like, like, like, like, like));

        if (!"ALL".equalsIgnoreCase(role) && !role.isBlank()) {
            where.append(" AND u.role = ? ");
            args.add(role.trim());
        }
        if (!"ALL".equalsIgnoreCase(platform) && !platform.isBlank()) {
            where.append(" AND UPPER(COALESCE(u.last_platform, '')) = ? ");
            args.add(platform.trim().toUpperCase());
        }
        if ("NO_PROPERTY".equalsIgnoreCase(onboarding)) {
            where.append(" AND (SELECT COUNT(*) FROM properties p WHERE p.owner_id = u.id) = 0 ");
        } else if ("HAS_PROPERTY".equalsIgnoreCase(onboarding)) {
            where.append(" AND (SELECT COUNT(*) FROM properties p WHERE p.owner_id = u.id) > 0 ");
        }

        long total = qLong("SELECT COUNT(*) FROM users u " + where, args.toArray());

        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(Math.min(Math.max(size, 1), 100));
        pageArgs.add(Math.max(page, 0) * Math.min(Math.max(size, 1), 100));

        List<Map<String, Object>> users = jdbc.queryForList("""
                SELECT u.id,
                       u.full_name AS "fullName",
                       u.phone,
                       u.email,
                       u.role,
                       u.status,
                       u.phone_verified AS "phoneVerified",
                       u.email_verified AS "emailVerified",
                       u.is_profile_complete AS "profileComplete",
                       COALESCE(u.login_count, 0) AS "loginCount",
                       COALESCE(u.last_login_at, CASE WHEN u.phone_verified THEN u.updated_at ELSE NULL END) AS "lastLoginAt",
                       COALESCE(u.last_platform, 'MOBILE_APP') AS "lastPlatform",
                       u.last_app_version AS "lastAppVersion",
                       u.last_device_info AS "lastDeviceInfo",
                       u.last_login_ip AS "lastLoginIp",
                       u.created_at AS "createdAt",
                       op.business_name AS "businessName",
                       COALESCE(op.verification_status, 'PENDING') AS "kycStatus",
                       (SELECT COUNT(*) FROM properties p WHERE p.owner_id = u.id) AS "propertyCount",
                       (SELECT os.plan_tier FROM owner_subscriptions os WHERE os.owner_id = u.id ORDER BY os.created_at DESC LIMIT 1) AS "planTier",
                       (SELECT os.status FROM owner_subscriptions os WHERE os.owner_id = u.id ORDER BY os.created_at DESC LIMIT 1) AS "subscriptionStatus",
                       (SELECT sp.name FROM owner_subscriptions os JOIN subscription_plans sp ON os.plan_id = sp.id WHERE os.owner_id = u.id ORDER BY os.created_at DESC LIMIT 1) AS "planName"
                FROM users u
                LEFT JOIN owner_profiles op ON op.user_id = u.id
                """ + where + """
                ORDER BY COALESCE(u.last_login_at, u.created_at) DESC
                LIMIT ? OFFSET ?
                """, pageArgs.toArray());

        LocalDate today = LocalDate.now();
        for (Map<String, Object> row : users) {
            Object createdObj = row.get("createdAt");
            Instant createdInst = createdObj instanceof Timestamp ts ? ts.toInstant() : null;
            long trialDaysLeft = 0L;
            boolean trialExpired = false;
            if (createdInst != null) {
                LocalDate trialEnd = createdInst.atZone(ZoneId.systemDefault()).toLocalDate().plusDays(30);
                trialExpired = today.isAfter(trialEnd);
                trialDaysLeft = trialExpired ? 0L : Math.max(0L, ChronoUnit.DAYS.between(today, trialEnd));
            }
            row.put("trialDaysLeft", trialDaysLeft);
            row.put("trialExpired", trialExpired);
        }

        List<Map<String, Object>> recentLogins;
        try {
            recentLogins = jdbc.queryForList("""
                    SELECT l.id,
                           l.user_id AS "userId",
                           COALESCE(u.full_name, l.full_name) AS "fullName",
                           COALESCE(u.phone, l.phone) AS "phone",
                           COALESCE(u.email, l.email) AS "email",
                           COALESCE(u.role, l.role) AS "role",
                           l.login_method AS "loginMethod",
                           l.platform,
                           l.app_version AS "appVersion",
                           l.device_info AS "deviceInfo",
                           l.ip_address AS "ipAddress",
                           l.created_at AS "createdAt"
                    FROM app_user_logins l
                    LEFT JOIN users u ON u.id = l.user_id
                    ORDER BY l.created_at DESC
                    LIMIT 60
                    """);
        } catch (Exception ex) {
            recentLogins = List.of();
        }

        Timestamp last24h = Timestamp.from(Instant.now().minus(24, ChronoUnit.HOURS));
        Map<String, Object> kpis = new LinkedHashMap<>();
        kpis.put("totalUsers", qLong("SELECT COUNT(*) FROM users"));
        kpis.put("loggedIn24h", qLong("SELECT COUNT(*) FROM users WHERE COALESCE(last_login_at, CASE WHEN phone_verified THEN updated_at ELSE NULL END) >= ?", last24h));
        kpis.put("totalLoginEvents", qLong("SELECT COUNT(*) FROM app_user_logins"));
        kpis.put("androidUsers", qLong("SELECT COUNT(*) FROM users WHERE UPPER(COALESCE(last_platform, '')) = 'ANDROID'"));
        kpis.put("iosUsers", qLong("SELECT COUNT(*) FROM users WHERE UPPER(COALESCE(last_platform, '')) = 'IOS'"));
        kpis.put("pendingOnboardingUsers", qLong("SELECT COUNT(*) FROM users u WHERE u.role = 'ROLE_OWNER' AND (SELECT COUNT(*) FROM properties p WHERE p.owner_id = u.id) = 0"));

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("kpis", kpis);
        out.put("items", users);
        out.put("total", total);
        out.put("page", page);
        out.put("size", size);
        out.put("recentLogins", recentLogins);
        return ResponseEntity.ok(out);
    }
}
