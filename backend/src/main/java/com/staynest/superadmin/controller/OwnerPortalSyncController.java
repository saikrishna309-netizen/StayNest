package com.staynest.superadmin.controller;

import com.staynest.auth.service.WhatsAppService;
import com.staynest.security.UserPrincipal;
import com.staynest.subscription.dto.OwnerSubscriptionResponse;
import com.staynest.subscription.service.SubscriptionService;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/owner")
public class OwnerPortalSyncController {

    private final JdbcTemplate jdbc;
    private final SubscriptionService subscriptionService;
    private final WhatsAppService whatsAppService;

    public OwnerPortalSyncController(JdbcTemplate jdbc, SubscriptionService subscriptionService, WhatsAppService whatsAppService) {
        this.jdbc = jdbc;
        this.subscriptionService = subscriptionService;
        this.whatsAppService = whatsAppService;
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

    @GetMapping("/kyc")
    public ResponseEntity<Map<String, Object>> getMyKyc(@AuthenticationPrincipal UserPrincipal currentUser) {
        UUID ownerId = currentUser.getId();
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT verification_status AS "kycStatus",
                       kyc_rejection_reason AS "rejectionReason",
                       aadhaar_masked AS "aadhaarMasked",
                       business_name AS "businessName",
                       (aadhaar_front_image IS NOT NULL AND aadhaar_front_image <> '') AS "hasFrontImage",
                       (aadhaar_back_image IS NOT NULL AND aadhaar_back_image <> '') AS "hasBackImage",
                       kyc_submitted_at AS "submittedAt"
                FROM owner_profiles
                WHERE user_id = ?
                """, ownerId);
        if (rows.isEmpty()) {
            return ResponseEntity.ok(Map.of(
                    "kycStatus", "PENDING",
                    "hasFrontImage", false,
                    "hasBackImage", false
            ));
        }
        return ResponseEntity.ok(rows.get(0));
    }

    @PostMapping("/kyc")
    @Transactional
    public ResponseEntity<Map<String, Object>> submitMyKyc(
            @AuthenticationPrincipal UserPrincipal currentUser,
            @RequestBody Map<String, String> body) {
        UUID ownerId = currentUser.getId();
        String rawAadhaar = body.getOrDefault("aadhaarNumber", "").replaceAll("\\D", "");
        if (rawAadhaar.length() != 12) {
            return ResponseEntity.badRequest().body(Map.of("message", "Please enter a valid 12-digit Aadhaar number."));
        }
        String frontImg = body.getOrDefault("aadhaarFrontImage", "");
        String backImg = body.getOrDefault("aadhaarBackImage", "");
        if (frontImg.isBlank() || backImg.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Please upload both Aadhaar front and back photos."));
        }
        String businessName = body.getOrDefault("businessName", "").trim();
        String masked = "XXXX-XXXX-" + rawAadhaar.substring(8);

        Long exists = jdbc.queryForObject("SELECT COUNT(*) FROM owner_profiles WHERE user_id = ?", Long.class, ownerId);
        if (exists != null && exists > 0) {
            String curStatus = jdbc.queryForObject("SELECT verification_status FROM owner_profiles WHERE user_id = ?", String.class, ownerId);
            if ("VERIFIED".equalsIgnoreCase(curStatus) || "APPROVED".equalsIgnoreCase(curStatus)) {
                return ResponseEntity.badRequest().body(Map.of("message", "Your Aadhaar KYC is already approved and cannot be edited."));
            }
            jdbc.update("""
                    UPDATE owner_profiles
                    SET aadhaar_masked = ?, document_type = 'AADHAAR', document_masked_number = ?,
                        aadhaar_front_image = ?, aadhaar_back_image = ?,
                        business_name = COALESCE(NULLIF(?, ''), business_name),
                        verification_status = 'PENDING', kyc_rejection_reason = NULL, kyc_submitted_at = CURRENT_TIMESTAMP,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE user_id = ?
                    """, masked, masked, frontImg, backImg, businessName, ownerId);
        } else {
            jdbc.update("""
                    INSERT INTO owner_profiles
                    (id, user_id, business_name, verification_status, document_type, document_masked_number, aadhaar_masked, aadhaar_front_image, aadhaar_back_image, kyc_submitted_at, created_at, updated_at)
                    VALUES (?, ?, ?, 'PENDING', 'AADHAAR', ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                    """, UUID.randomUUID(), ownerId, businessName.isBlank() ? null : businessName, masked, masked, frontImg, backImg);
        }

        try {
            jdbc.update("""
                    INSERT INTO platform_alerts (id, alert_type, severity, title, message, owner_id, entity_type, entity_id, status)
                    VALUES (?, 'NEW_OWNER_KYC', 'MEDIUM', 'Owner Aadhaar KYC Submitted', ?, ?, 'OWNER', ?, 'OPEN')
                    """, UUID.randomUUID(), "Owner submitted Aadhaar (" + masked + ") for verification", ownerId, ownerId.toString());
        } catch (Exception ignored) {}

        return ResponseEntity.ok(Map.of(
                "kycStatus", "PENDING",
                "aadhaarMasked", masked,
                "message", "KYC submitted for Super Admin verification."
        ));
    }

    @GetMapping("/profile-photos")
    public ResponseEntity<Map<String, Object>> getProfilePhotos(@AuthenticationPrincipal UserPrincipal currentUser) {
        UUID ownerId = currentUser.getId();
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT COALESCE(avatar_url, '') AS "avatarUrl",
                       COALESCE(banner_url, '') AS "bannerUrl"
                FROM owner_profiles
                WHERE user_id = ?
                """, ownerId);
        if (rows.isEmpty()) {
            return ResponseEntity.ok(Map.of("avatarUrl", "", "bannerUrl", ""));
        }
        return ResponseEntity.ok(rows.get(0));
    }

    @PostMapping("/profile-photos")
    @Transactional
    public ResponseEntity<Map<String, Object>> saveProfilePhotos(
            @AuthenticationPrincipal UserPrincipal currentUser,
            @RequestBody Map<String, String> body) {
        UUID ownerId = currentUser.getId();
        String avatarUrl = body.get("avatarUrl");
        String bannerUrl = body.get("bannerUrl");

        Long exists = jdbc.queryForObject("SELECT COUNT(*) FROM owner_profiles WHERE user_id = ?", Long.class, ownerId);
        if (exists != null && exists > 0) {
            jdbc.update("""
                    UPDATE owner_profiles
                    SET avatar_url = COALESCE(?, avatar_url),
                        banner_url = COALESCE(?, banner_url),
                        updated_at = CURRENT_TIMESTAMP
                    WHERE user_id = ?
                    """, avatarUrl, bannerUrl, ownerId);
        } else {
            jdbc.update("""
                    INSERT INTO owner_profiles (id, user_id, verification_status, avatar_url, banner_url, created_at, updated_at)
                    VALUES (?, ?, 'PENDING', ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                    """, UUID.randomUUID(), ownerId, avatarUrl, bannerUrl);
        }
        return ResponseEntity.ok(Map.of(
                "avatarUrl", avatarUrl != null ? avatarUrl : "",
                "bannerUrl", bannerUrl != null ? bannerUrl : ""
        ));
    }

    @GetMapping("/tenants/{tenantId}/payments")
    public ResponseEntity<List<Map<String, Object>>> getTenantPaymentHistory(
            @PathVariable UUID tenantId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT rp.id,
                       rp.amount_paid_paise AS "amountPaidPaise",
                       rp.payment_date AS "paymentDate",
                       rp.payment_method AS "paymentMethod",
                       COALESCE(rp.notes, '') AS "notes",
                       COALESCE(ri.billing_month, '') AS "billingMonth",
                       rp.created_at AS "createdAt"
                FROM rent_payments rp
                LEFT JOIN rent_invoices ri ON rp.invoice_id = ri.id
                WHERE rp.tenant_id = ?
                ORDER BY rp.payment_date DESC, rp.created_at DESC
                LIMIT 50
                """, tenantId);
        return ResponseEntity.ok(rows);
    }

    @PostMapping("/whatsapp/send-reminder")
    public ResponseEntity<Map<String, Object>> sendWhatsAppReminder(
            @RequestBody Map<String, String> body) {
        String phone = body.getOrDefault("phone", "").trim();
        String message = body.getOrDefault("message", "").trim();
        if (phone.isBlank() || message.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("sent", false, "message", "Phone and message are required."));
        }
        WhatsAppService.WhatsAppResult result = whatsAppService.sendCustomMessage(phone, message);
        return ResponseEntity.ok(Map.of(
                "sent", result.success(),
                "message", result.message()
        ));
    }
}
