package com.staynest.superadmin.controller;

import com.staynest.auth.service.SmsService;
import com.staynest.auth.service.WhatsAppService;
import com.staynest.security.UserPrincipal;
import com.staynest.subscription.dto.OwnerSubscriptionResponse;
import com.staynest.subscription.service.SubscriptionService;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.text.NumberFormat;
import java.util.*;

@RestController
@RequestMapping("/api/v1/owner")
public class OwnerPortalSyncController {

    private final JdbcTemplate jdbc;
    private final SubscriptionService subscriptionService;
    private final WhatsAppService whatsAppService;
    private final SmsService smsService;

    public OwnerPortalSyncController(JdbcTemplate jdbc, SubscriptionService subscriptionService, WhatsAppService whatsAppService, SmsService smsService) {
        this.jdbc = jdbc;
        this.subscriptionService = subscriptionService;
        this.whatsAppService = whatsAppService;
        this.smsService = smsService;
    }

    @GetMapping("/config")
    public ResponseEntity<Map<String, Object>> getOwnerAppConfig(@AuthenticationPrincipal UserPrincipal currentUser) {
        UUID ownerId = currentUser.getId();
        Map<String, Object> out = new LinkedHashMap<>();

        // 1. Maintenance Mode from Super Admin settings
        boolean maintenanceMode = false;
        String maintenanceMessage = "StayNests is undergoing scheduled maintenance. We will be back shortly.";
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
            @AuthenticationPrincipal UserPrincipal currentUser,
            @RequestBody Map<String, Object> body) {
        return sendSmsDueReminder(currentUser, body);
    }

    private int resolveMonthlySmsLimit(OwnerSubscriptionResponse sub) {
        if (sub == null) return 5;
        String planCode = sub.getPlanCode() != null ? sub.getPlanCode().toUpperCase() : "";
        if ("PRO_399".equals(planCode) || sub.getMaxProperties() >= 999) {
            return -1; // Unlimited
        }
        if (sub.isHasFullAccess() || "PRO_149".equals(planCode) || "PRO_TRIAL".equals(sub.getPlanTier()) || "PRO_ACTIVE".equals(sub.getPlanTier())) {
            return 50; // ₹149 plan = 50 WhatsApp messages/month
        }
        return 5;
    }

    @GetMapping("/reminders/status")
    public ResponseEntity<Map<String, Object>> getReminderStatus(
            @AuthenticationPrincipal UserPrincipal currentUser) {
        UUID ownerId = currentUser.getId();
        String monthKey = java.time.YearMonth.now(java.time.ZoneOffset.UTC).toString();
        OwnerSubscriptionResponse sub = null;
        try {
            sub = subscriptionService.getCurrentSubscription(ownerId);
        } catch (Exception ignored) {}

        int monthlyLimit = resolveMonthlySmsLimit(sub);
        boolean isUnlimited = monthlyLimit < 0;

        int usedThisMonth = 0;
        Map<String, String> sentTenants = new LinkedHashMap<>();
        try {
            Integer cnt = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM owner_sms_reminders WHERE owner_id = ? AND month_key = ?",
                    Integer.class, ownerId, monthKey);
            usedThisMonth = cnt != null ? cnt : 0;

            List<Map<String, Object>> recent = jdbc.queryForList("""
                    SELECT tenant_id, MAX(sent_at) AS last_sent_at
                    FROM owner_sms_reminders
                    WHERE owner_id = ? AND sent_at > NOW() - INTERVAL '24 hours'
                    GROUP BY tenant_id
                    """, ownerId);
            for (Map<String, Object> row : recent) {
                Object tid = row.get("tenant_id");
                Object ts = row.get("last_sent_at");
                if (tid != null && ts != null) {
                    sentTenants.put(String.valueOf(tid), String.valueOf(ts));
                }
            }
        } catch (Exception ignored) {}

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("usedThisMonth", usedThisMonth);
        out.put("monthlyLimit", monthlyLimit);
        out.put("isUnlimited", isUnlimited);
        out.put("planCode", sub != null ? sub.getPlanCode() : "FREE");
        out.put("sentTenants", sentTenants);
        return ResponseEntity.ok(out);
    }

    @PostMapping("/reminders/send-sms")
    public ResponseEntity<Map<String, Object>> sendSmsDueReminder(
            @AuthenticationPrincipal UserPrincipal currentUser,
            @RequestBody Map<String, Object> body) {
        UUID ownerId = currentUser.getId();
        String tenantId = body.get("tenantId") != null ? String.valueOf(body.get("tenantId")).trim() : "";
        String tenantName = body.get("tenantName") != null ? String.valueOf(body.get("tenantName")).trim() : "Tenant";
        String effectiveTenantName = tenantName.isBlank() ? "Resident" : tenantName;
        String phone = body.get("phone") != null ? String.valueOf(body.get("phone")).trim() : "";
        String message = body.get("message") != null ? String.valueOf(body.get("message")).trim() : "";
        String reason = body.get("reason") != null ? String.valueOf(body.get("reason")).trim() : "";
        String breakdown = body.get("breakdown") != null ? String.valueOf(body.get("breakdown")).trim() : "";
        String propertyName = body.get("propertyName") != null ? String.valueOf(body.get("propertyName")).trim() : "";
        String roomLabel = body.get("roomLabel") != null ? String.valueOf(body.get("roomLabel")).trim() : "";
        String monthLabel = body.get("monthLabel") != null ? String.valueOf(body.get("monthLabel")).trim() : "";
        long dueAmountRupees = 0;
        if (body.get("dueAmountRupees") instanceof Number n) {
            dueAmountRupees = n.longValue();
        }

        if (phone.isBlank() || (message.isBlank() && dueAmountRupees <= 0)) {
            return ResponseEntity.badRequest().body(Map.of("sent", false, "message", "Phone and due amount or message are required."));
        }

        String effectivePgName = resolveActualPgName(ownerId, tenantId, propertyName);
        String stayContext = buildStayContext(roomLabel, monthLabel, reason);
        String effectiveBreakdown = resolveBreakdownText(breakdown, reason, dueAmountRupees);
        String legacyContext = buildDueTemplateContext(effectivePgName, stayContext, effectiveBreakdown);
        String formattedDue = NumberFormat.getIntegerInstance(Locale.forLanguageTag("en-IN"))
                .format(Math.max(0L, dueAmountRupees));
        if (reason.isBlank()) {
            reason = legacyContext;
        }
        if (message.isBlank()) {
            message = String.format(
                    "*%s — Payment Reminder*\n\nHello %s,\nYour pending payment details for *%s*:\n\n• Breakdown: %s\n• Total Due: *₹%s*\n\nPlease pay at your earliest convenience or contact your PG manager. Kindly ignore if already paid.",
                    effectivePgName,
                    effectiveTenantName,
                    stayContext,
                    effectiveBreakdown,
                    formattedDue
            );
        }

        String monthKey = java.time.YearMonth.now(java.time.ZoneOffset.UTC).toString();
        OwnerSubscriptionResponse sub = null;
        try {
            sub = subscriptionService.getCurrentSubscription(ownerId);
        } catch (Exception ignored) {}

        int monthlyLimit = resolveMonthlySmsLimit(sub);
        boolean isUnlimited = monthlyLimit < 0;

        // 1. Enforce 24-hour cooldown per tenant
        if (!tenantId.isBlank()) {
            try {
                List<Map<String, Object>> recent = jdbc.queryForList("""
                        SELECT sent_at FROM owner_sms_reminders
                        WHERE owner_id = ? AND tenant_id = ? AND sent_at > NOW() - INTERVAL '24 hours'
                        ORDER BY sent_at DESC LIMIT 1
                        """, ownerId, tenantId);
                if (!recent.isEmpty()) {
                    Map<String, Object> resp = new LinkedHashMap<>();
                    resp.put("sent", false);
                    resp.put("cooldownActive", true);
                    resp.put("lastSentAt", String.valueOf(recent.get(0).get("sent_at")));
                    resp.put("message", "Reminder already sent to " + tenantName + ". Please try again after 24 hours.");
                    return ResponseEntity.ok(resp);
                }
            } catch (Exception ignored) {}
        }

        // 2. Enforce monthly quota (₹149 = 50/month, ₹399 = Unlimited)
        int usedThisMonth = 0;
        try {
            Integer cnt = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM owner_sms_reminders WHERE owner_id = ? AND month_key = ?",
                    Integer.class, ownerId, monthKey);
            usedThisMonth = cnt != null ? cnt : 0;
        } catch (Exception ignored) {}

        if (!isUnlimited && usedThisMonth >= monthlyLimit) {
            Map<String, Object> resp = new LinkedHashMap<>();
            resp.put("sent", false);
            resp.put("quotaExceeded", true);
            resp.put("usedThisMonth", usedThisMonth);
            resp.put("monthlyLimit", monthlyLimit);
            resp.put("message", "Monthly WhatsApp reminder limit reached (" + usedThisMonth + "/" + monthlyLimit + "). Upgrade to ₹399 Pro Plus for unlimited reminders.");
            return ResponseEntity.ok(resp);
        }

        // 3. Dispatch via Meta WhatsApp template (PG-branded detailed v2 -> 3-param fallback -> session text)
        WhatsAppService.WhatsAppResult waResult = whatsAppService.sendDueReminder(
                phone,
                effectiveTenantName,
                effectivePgName,
                stayContext,
                effectiveBreakdown,
                dueAmountRupees,
                legacyContext,
                message
        );
        if (!waResult.success()) {
            return ResponseEntity.ok(Map.of(
                    "sent", false,
                    "message", waResult.message() != null ? waResult.message() : "WhatsApp gateway failed to deliver."
            ));
        }

        String sentAtIso = java.time.Instant.now().toString();
        try {
            jdbc.update("""
                    INSERT INTO owner_sms_reminders (id, owner_id, tenant_id, tenant_name, phone, due_amount_rupees, reason, message, month_key, sent_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
                    """, UUID.randomUUID(), ownerId, tenantId.isBlank() ? phone : tenantId, tenantName, phone, dueAmountRupees, reason, message, monthKey);
        } catch (Exception ignored) {}

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("sent", true);
        out.put("usedThisMonth", usedThisMonth + 1);
        out.put("monthlyLimit", monthlyLimit);
        out.put("isUnlimited", isUnlimited);
        out.put("tenantId", tenantId);
        out.put("sentAt", sentAtIso);
        out.put("message", "WhatsApp due reminder sent to " + tenantName + " via StayNests.");
        return ResponseEntity.ok(out);
    }

    private static boolean isPlaceholderPgName(String name) {
        if (name == null || name.isBlank()) return true;
        String norm = name.trim().toLowerCase(Locale.ROOT);
        return norm.equals("staynests")
                || norm.equals("staynest")
                || norm.equals("staynests pg")
                || norm.equals("staynests residence")
                || norm.equals("staynests luxury pg")
                || norm.equals("all properties")
                || norm.equals("add property")
                || norm.equals("+ add property");
    }

    private String resolveActualPgName(UUID ownerId, String tenantId, String requestedPropertyName) {
        if (!isPlaceholderPgName(requestedPropertyName)) {
            return requestedPropertyName.trim();
        }
        if (tenantId != null && !tenantId.isBlank()) {
            try {
                UUID tenantUuid = UUID.fromString(tenantId.trim());
                List<Map<String, Object>> rows = jdbc.queryForList("""
                        SELECT p.name
                        FROM tenant_stays ts
                        JOIN properties p ON ts.property_id = p.id
                        WHERE ts.tenant_id = ? AND p.owner_id = ?
                        ORDER BY CASE WHEN ts.status = 'ACTIVE' THEN 0 ELSE 1 END, ts.created_at DESC
                        LIMIT 1
                        """, tenantUuid, ownerId);
                if (!rows.isEmpty() && rows.get(0).get("name") != null) {
                    String dbName = String.valueOf(rows.get(0).get("name")).trim();
                    if (!isPlaceholderPgName(dbName)) return dbName;
                }
            } catch (Exception ignored) {}
        }
        try {
            List<Map<String, Object>> rows = jdbc.queryForList("""
                    SELECT name FROM properties WHERE owner_id = ? ORDER BY created_at ASC LIMIT 1
                    """, ownerId);
            if (!rows.isEmpty() && rows.get(0).get("name") != null) {
                String dbName = String.valueOf(rows.get(0).get("name")).trim();
                if (!isPlaceholderPgName(dbName)) return dbName;
            }
        } catch (Exception ignored) {}
        return "PG Accommodation";
    }

    private static String buildStayContext(String roomLabel, String monthLabel, String reason) {
        if (!roomLabel.isBlank() || !monthLabel.isBlank()) {
            if (!roomLabel.isBlank() && !monthLabel.isBlank()) {
                return roomLabel + " • " + monthLabel;
            }
            return !roomLabel.isBlank() ? roomLabel : monthLabel;
        }
        if (!reason.isBlank()) {
            String stripped = reason
                    .replaceFirst("(?i)^Pending payment for\\s+", "")
                    .replaceFirst("\\s*\\([^)]*\\)\\s*$", "")
                    .trim();
            if (!stripped.isEmpty()) return stripped;
        }
        return "Monthly PG Stay";
    }

    private static String resolveBreakdownText(String breakdown, String reason, long dueAmountRupees) {
        String source = breakdown != null ? breakdown.trim() : "";
        if (source.isEmpty() && reason != null && reason.contains("(") && reason.endsWith(")")) {
            int openIdx = reason.lastIndexOf('(');
            if (openIdx >= 0 && openIdx + 1 < reason.length() - 1) {
                source = reason.substring(openIdx + 1, reason.length() - 1).trim();
            }
        }
        if (!source.isEmpty()) {
            return source.replaceAll("(?i)\\bRs\\.\\s*", "₹");
        }
        String formattedDue = NumberFormat.getIntegerInstance(Locale.forLanguageTag("en-IN"))
                .format(Math.max(0L, dueAmountRupees));
        return "Pending Due ₹" + formattedDue;
    }

    private static String buildDueTemplateContext(
            String pgName,
            String stayContext,
            String breakdown) {
        StringBuilder sb = new StringBuilder(pgName);
        if (!stayContext.isBlank()) {
            sb.append(" (").append(stayContext).append(")");
        }
        if (!breakdown.isBlank()) {
            sb.append(" — ").append(breakdown);
        }
        return sb.toString().trim();
    }

    // ── OWNER MAINTENANCE ISSUES (PERSISTED WITH PHOTOS ACROSS LOGOUT/LOGIN) ──
    @GetMapping("/issues")
    public ResponseEntity<List<Map<String, Object>>> listOwnerIssues(
            @AuthenticationPrincipal UserPrincipal currentUser) {
        UUID ownerId = currentUser.getId();
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT id,
                       property_id AS "propertyId",
                       property_name AS "propertyName",
                       room_number AS "roomNumber",
                       issue_category AS "issueCategory",
                       selected_option AS "selectedOption",
                       description,
                       photos_json AS "photosJson",
                       handled_by AS "handledBy",
                       priority,
                       status,
                       reported_date AS "reportedDate",
                       resolved_date AS "resolvedDate"
                FROM owner_maintenance_issues
                WHERE owner_id = ?
                ORDER BY reported_date DESC
                LIMIT 100
                """, ownerId);
        return ResponseEntity.ok(rows);
    }

    @PostMapping("/issues")
    @Transactional
    public ResponseEntity<Map<String, Object>> createOwnerIssue(
            @AuthenticationPrincipal UserPrincipal currentUser,
            @RequestBody Map<String, Object> body) {
        UUID ownerId = currentUser.getId();
        String id = body.get("id") != null ? String.valueOf(body.get("id")) : ("ISS-" + System.currentTimeMillis());
        String propertyId = String.valueOf(body.getOrDefault("propertyId", "default"));
        String propertyName = String.valueOf(body.getOrDefault("propertyName", "StayNests PG"));
        String roomNumber = String.valueOf(body.getOrDefault("roomNumber", "Common Area"));
        String issueCategory = String.valueOf(body.getOrDefault("issueCategory", "ELECTRICAL"));
        String selectedOption = String.valueOf(body.getOrDefault("selectedOption", "General Issue"));
        String description = body.get("description") != null ? String.valueOf(body.get("description")) : null;
        String photosJson = body.get("photosJson") != null ? String.valueOf(body.get("photosJson")) : null;
        String handledBy = body.get("handledBy") != null ? String.valueOf(body.get("handledBy")) : null;
        String priority = String.valueOf(body.getOrDefault("priority", "MEDIUM"));

        jdbc.update("""
                INSERT INTO owner_maintenance_issues
                (id, owner_id, property_id, property_name, room_number, issue_category, selected_option, description, photos_json, handled_by, priority, status, reported_date)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', CURRENT_TIMESTAMP)
                ON CONFLICT (id) DO UPDATE SET
                  description = EXCLUDED.description,
                  photos_json = COALESCE(EXCLUDED.photos_json, owner_maintenance_issues.photos_json),
                  priority = EXCLUDED.priority
                """, id, ownerId, propertyId, propertyName, roomNumber, issueCategory, selectedOption, description, photosJson, handledBy, priority);

        return ResponseEntity.ok(Map.of("id", id, "status", "OPEN"));
    }

    @PatchMapping("/issues/{issueId}/status")
    @Transactional
    public ResponseEntity<Map<String, Object>> updateOwnerIssueStatus(
            @AuthenticationPrincipal UserPrincipal currentUser,
            @PathVariable String issueId,
            @RequestBody Map<String, String> body) {
        String status = body.getOrDefault("status", "RESOLVED");
        jdbc.update("""
                UPDATE owner_maintenance_issues
                SET status = ?,
                    resolved_date = CASE WHEN ? = 'RESOLVED' THEN CURRENT_TIMESTAMP ELSE NULL END
                WHERE id = ? AND owner_id = ?
                """, status, status, issueId, currentUser.getId());
        return ResponseEntity.ok(Map.of("id", issueId, "status", status));
    }

    // ── OWNER ELECTRICITY / POWER BILL APIs ──
    @GetMapping("/power-bills")
    public ResponseEntity<Map<String, Object>> getPropertyElectricityBill(
            @AuthenticationPrincipal UserPrincipal currentUser,
            @RequestParam(defaultValue = "default") String propertyId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT id,
                       property_id AS "propertyId",
                       board,
                       consumer_number AS "consumerNumber",
                       billing_month AS "billingMonth",
                       units,
                       bill_amount_rupees AS "billAmountRupees",
                       bill_date AS "billDate",
                       due_date AS "dueDate",
                       status,
                       sub_meter_rate AS "subMeterRate",
                       updated_at AS "lastFetchedAt"
                FROM owner_electricity_bills
                WHERE owner_id = ? AND property_id = ?
                ORDER BY updated_at DESC
                LIMIT 1
                """, currentUser.getId(), propertyId);
        if (rows.isEmpty()) {
            return ResponseEntity.ok(Map.of("found", false));
        }
        Map<String, Object> out = new LinkedHashMap<>(rows.get(0));
        out.put("found", true);
        return ResponseEntity.ok(out);
    }

    @PostMapping("/power-bills/save")
    @Transactional
    public ResponseEntity<Map<String, Object>> savePropertyElectricityBill(
            @AuthenticationPrincipal UserPrincipal currentUser,
            @RequestBody Map<String, Object> body) {
        UUID ownerId = currentUser.getId();
        String propertyId = String.valueOf(body.getOrDefault("propertyId", "default"));
        String board = String.valueOf(body.getOrDefault("board", "APCPDCL"));
        String consumerNumber = String.valueOf(body.getOrDefault("consumerNumber", "")).trim();
        String billingMonth = String.valueOf(body.getOrDefault("billingMonth", java.time.YearMonth.now().toString()));
        int units = Integer.parseInt(String.valueOf(body.getOrDefault("units", 0)).replaceAll("\\D", "").isEmpty() ? "0" : String.valueOf(body.getOrDefault("units", 0)).replaceAll("\\D", ""));
        int amount = Integer.parseInt(String.valueOf(body.getOrDefault("billAmountRupees", 0)).replaceAll("\\D", "").isEmpty() ? "0" : String.valueOf(body.getOrDefault("billAmountRupees", 0)).replaceAll("\\D", ""));
        String billDate = String.valueOf(body.getOrDefault("billDate", ""));
        String dueDate = String.valueOf(body.getOrDefault("dueDate", ""));
        String status = String.valueOf(body.getOrDefault("status", "UNPAID"));
        String subMeterRate = String.valueOf(body.getOrDefault("subMeterRate", "10"));

        UUID billId = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO owner_electricity_bills
                (id, owner_id, property_id, board, consumer_number, billing_month, units, bill_amount_rupees, bill_date, due_date, status, sub_meter_rate, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                """, billId, ownerId, propertyId, board, consumerNumber, billingMonth, units, amount, billDate, dueDate, status, subMeterRate);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", billId);
        out.put("propertyId", propertyId);
        out.put("board", board);
        out.put("consumerNumber", consumerNumber);
        out.put("billingMonth", billingMonth);
        out.put("units", units);
        out.put("billAmountRupees", amount);
        out.put("billDate", billDate);
        out.put("dueDate", dueDate);
        out.put("status", status);
        out.put("subMeterRate", subMeterRate);
        return ResponseEntity.ok(out);
    }
}
