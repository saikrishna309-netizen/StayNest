package com.staynest.superadmin.controller;

import com.staynest.security.UserPrincipal;
import com.staynest.subscription.dto.OwnerSubscriptionResponse;
import com.staynest.subscription.service.SubscriptionService;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.*;

@RestController
@RequestMapping("/api/v1/owner")
public class OwnerPortalSyncController {

    private final JdbcTemplate jdbc;
    private final SubscriptionService subscriptionService;

    public OwnerPortalSyncController(JdbcTemplate jdbc, SubscriptionService subscriptionService) {
        this.jdbc = jdbc;
        this.subscriptionService = subscriptionService;
    }

    @GetMapping("/config")
    public ResponseEntity<Map<String, Object>> getOwnerAppConfig(@AuthenticationPrincipal UserPrincipal currentUser) {
        UUID ownerId = currentUser.getId();
        Map<String, Object> out = new LinkedHashMap<>();

        // 1. Maintenance Mode from Super Admin settings
        boolean maintenanceMode = false;
        String maintenanceMessage = "StayNest is undergoing scheduled maintenance. We will be back shortly.";
        try {
            List<Map<String, Object>> settings = jdbc.queryForList(
                    "SELECT setting_key, setting_value FROM system_settings WHERE setting_key IN ('MAINTENANCE_MODE','MAINTENANCE_MESSAGE','APP_VERSION','API_VERSION')");
            for (Map<String, Object> s : settings) {
                String k = String.valueOf(s.get("setting_key"));
                String v = String.valueOf(s.get("setting_value"));
                if ("MAINTENANCE_MODE".equals(k)) maintenanceMode = Boolean.parseBoolean(v);
                if ("MAINTENANCE_MESSAGE".equals(k)) maintenanceMessage = v;
                if ("APP_VERSION".equals(k)) out.put("appVersion", v);
                if ("API_VERSION".equals(k)) out.put("apiVersion", v);
            }
        } catch (Exception ignored) {}
        out.put("maintenanceMode", maintenanceMode);
        out.put("maintenanceMessage", maintenanceMessage);

        // 2. Owner account & KYC status
        String accountStatus = "ACTIVE";
        String kycStatus = "PENDING";
        String kycRejectionReason = null;
        try {
            List<Map<String, Object>> rows = jdbc.queryForList("""
                    SELECT u.status AS "accountStatus",
                           COALESCE(op.verification_status, 'PENDING') AS "kycStatus",
                           op.kyc_rejection_reason AS "kycRejectionReason"
                    FROM users u
                    LEFT JOIN owner_profiles op ON op.user_id = u.id
                    WHERE u.id = ?
                    """, ownerId);
            if (!rows.isEmpty()) {
                accountStatus = String.valueOf(rows.get(0).get("accountStatus"));
                kycStatus = String.valueOf(rows.get(0).get("kycStatus"));
                kycRejectionReason = rows.get(0).get("kycRejectionReason") != null
                        ? String.valueOf(rows.get(0).get("kycRejectionReason")) : null;
            }
        } catch (Exception ignored) {}
        out.put("accountStatus", accountStatus);
        out.put("kycStatus", kycStatus);
        out.put("kycRejectionReason", kycRejectionReason);

        // 3. Subscription & Plan Limits
        OwnerSubscriptionResponse sub = subscriptionService.getCurrentSubscription(ownerId);
        out.put("subscription", sub);

        // 4. Feature Flags evaluated per owner + plan
        Map<String, Boolean> flags = new LinkedHashMap<>();
        String planCode = sub.getPlanCode() != null ? sub.getPlanCode().toUpperCase() : "FREE";
        try {
            List<Map<String, Object>> flagRows = jdbc.queryForList(
                    "SELECT flag_key, enabled_globally, beta_owner_ids, allowed_plans FROM feature_flags");
            for (Map<String, Object> f : flagRows) {
                String key = String.valueOf(f.get("flag_key"));
                boolean global = Boolean.TRUE.equals(f.get("enabled_globally"));
                String betaOwners = String.valueOf(f.getOrDefault("beta_owner_ids", "[]"));
                String allowedPlans = String.valueOf(f.getOrDefault("allowed_plans", "[]"));
                boolean isBeta = betaOwners.contains(ownerId.toString());
                boolean planAllowed = sub.isHasFullAccess() && (allowedPlans.contains(planCode) || "PRO_TRIAL".equals(sub.getPlanTier()) || "PRO_149".equals(planCode));
                flags.put(key, global && (isBeta || planAllowed || !sub.isTrialExpired()));
            }
        } catch (Exception ignored) {}
        out.put("featureFlags", flags);

        // 5. Latest Announcement / Notification Campaign
        try {
            List<Map<String, Object>> camps = jdbc.queryForList("""
                    SELECT id, title, message, channel, created_at AS "createdAt"
                    FROM notification_campaigns
                    ORDER BY created_at DESC
                    LIMIT 1
                    """);
            out.put("latestAnnouncement", camps.isEmpty() ? null : camps.get(0));
        } catch (Exception ignored) {
            out.put("latestAnnouncement", null);
        }

        return ResponseEntity.ok(out);
    }
}
