package com.staynest.superadmin.controller;

import com.staynest.superadmin.entity.FeatureFlag;
import com.staynest.superadmin.entity.NotificationCampaign;
import com.staynest.superadmin.entity.NotificationTemplate;
import com.staynest.superadmin.repository.FeatureFlagRepository;
import com.staynest.superadmin.repository.NotificationCampaignRepository;
import com.staynest.superadmin.repository.NotificationTemplateRepository;
import com.staynest.superadmin.security.AdminPrincipal;
import com.staynest.superadmin.service.SuperAdminAuditService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/super-admin")
public class SuperAdminOperationsController {

    private final JdbcTemplate jdbc;
    private final FeatureFlagRepository flagRepo;
    private final NotificationCampaignRepository campaignRepo;
    private final NotificationTemplateRepository templateRepo;
    private final SuperAdminAuditService auditService;

    public SuperAdminOperationsController(
            JdbcTemplate jdbc,
            FeatureFlagRepository flagRepo,
            NotificationCampaignRepository campaignRepo,
            NotificationTemplateRepository templateRepo,
            SuperAdminAuditService auditService) {
        this.jdbc = jdbc;
        this.flagRepo = flagRepo;
        this.campaignRepo = campaignRepo;
        this.templateRepo = templateRepo;
        this.auditService = auditService;
    }

    // ── KYC & VERIFICATION ──
    @GetMapping("/kyc")
    public ResponseEntity<List<Map<String, Object>>> listKycRequests(
            @RequestParam(defaultValue = "ALL") String status) {
        String clause = "ALL".equalsIgnoreCase(status) ? ""
                : "ESCALATED".equalsIgnoreCase(status) ? " WHERE op.kyc_escalated = TRUE "
                : " WHERE op.verification_status = ? ";
        Object[] args = ("ALL".equalsIgnoreCase(status) || "ESCALATED".equalsIgnoreCase(status))
                ? new Object[]{} : new Object[]{status};
        return ResponseEntity.ok(jdbc.queryForList("""
                SELECT op.id, op.user_id AS "ownerId", u.full_name AS "ownerName", u.email, u.phone,
                       op.business_name AS "businessName",
                       CASE WHEN op.pan_number IS NOT NULL AND LENGTH(op.pan_number) >= 4 THEN CONCAT('XXXXXX', RIGHT(op.pan_number, 4)) ELSE NULL END AS "panMasked",
                       op.gst_number AS "gstNumber", op.verification_status AS "kycStatus",
                       op.kyc_rejection_reason AS "rejectionReason",
                       op.kyc_reviewed_at AS "reviewedAt",
                       op.kyc_escalated AS "kycEscalated",
                       op.kyc_escalated_at AS "kycEscalatedAt",
                       op.document_type AS "documentType",
                       COALESCE(op.aadhaar_masked, op.document_masked_number) AS "documentMaskedNumber",
                       (op.aadhaar_front_image IS NOT NULL AND op.aadhaar_front_image <> '') AS "hasFrontImage",
                       (op.aadhaar_back_image IS NOT NULL AND op.aadhaar_back_image <> '') AS "hasBackImage",
                       op.kyc_submitted_at AS "submittedAt"
                FROM owner_profiles op
                JOIN users u ON op.user_id = u.id
                """ + clause + """
                ORDER BY CASE WHEN op.kyc_escalated = TRUE THEN 0 WHEN op.verification_status = 'PENDING' THEN 1 ELSE 2 END, u.created_at DESC
                """, args));
    }

    @PatchMapping("/kyc/{ownerId}")
    @Transactional
    public ResponseEntity<?> reviewKyc(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID ownerId,
            @RequestBody Map<String, String> body,
            HttpServletRequest req) {
        String nextStatus = body.getOrDefault("status", "VERIFIED");
        String reason = body.getOrDefault("reason", "");
        String prev = jdbc.queryForObject("SELECT verification_status FROM owner_profiles WHERE user_id = ?", String.class, ownerId);
        jdbc.update("""
                UPDATE owner_profiles
                SET verification_status = ?, kyc_rejection_reason = ?, kyc_reviewed_by = ?, kyc_reviewed_at = CURRENT_TIMESTAMP, kyc_escalated = FALSE
                WHERE user_id = ?
                """, nextStatus, "REJECTED".equals(nextStatus) ? reason : null, actor.getId(), ownerId);

        try {
            jdbc.update("""
                    UPDATE platform_alerts
                    SET status = 'RESOLVED', resolved_at = CURRENT_TIMESTAMP
                    WHERE owner_id = ? AND alert_type = 'NEW_OWNER_KYC' AND status <> 'RESOLVED'
                    """, ownerId);
        } catch (Exception ignored) {}

        auditService.log(actor, "KYC_" + nextStatus, "OWNER_KYC", ownerId.toString(), prev, nextStatus + (reason.isBlank() ? "" : " | " + reason), req.getRemoteAddr());
        return ResponseEntity.ok(Map.of("ownerId", ownerId, "kycStatus", nextStatus));
    }

    @PostMapping("/kyc/{ownerId}/escalate")
    @Transactional
    public ResponseEntity<?> escalateKyc(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID ownerId,
            @RequestBody(required = false) Map<String, String> body,
            HttpServletRequest req) {
        String reason = body != null ? body.getOrDefault("reason", "Escalated for Senior Admin review") : "Escalated for Senior Admin review";
        jdbc.update("UPDATE owner_profiles SET kyc_escalated = TRUE, kyc_escalated_at = CURRENT_TIMESTAMP WHERE user_id = ?", ownerId);
        auditService.log(actor, "KYC_ESCALATED", "OWNER_KYC", ownerId.toString(), null, reason, req.getRemoteAddr());
        return ResponseEntity.ok(Map.of("ownerId", ownerId, "escalated", true));
    }

    @GetMapping("/kyc/{ownerId}/document-preview")
    @Transactional
    public ResponseEntity<Map<String, Object>> previewKycDocument(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID ownerId,
            @RequestParam(defaultValue = "Verification review") String reason) {
        jdbc.update("""
                INSERT INTO kyc_access_logs (id, owner_id, admin_id, admin_email, action, reason)
                VALUES (?, ?, ?, ?, 'DOCUMENT_PREVIEW', ?)
                """, UUID.randomUUID(), ownerId, actor.getId(), actor.getEmail(), reason);

        Map<String, Object> doc = jdbc.queryForMap("""
                SELECT op.user_id AS "ownerId", u.full_name AS "ownerName", op.business_name AS "businessName",
                       CASE WHEN op.pan_number IS NOT NULL AND LENGTH(op.pan_number) >= 4 THEN CONCAT('XXXXXX', RIGHT(op.pan_number, 4)) ELSE 'NOT_PROVIDED' END AS "panMasked",
                       op.gst_number AS "gstNumber", COALESCE(op.document_type, 'AADHAAR') AS "documentType",
                       COALESCE(op.aadhaar_masked, op.document_masked_number, 'XXXX-XXXX-****') AS "documentMaskedNumber",
                       op.aadhaar_front_image AS "aadhaarFrontImage",
                       op.aadhaar_back_image AS "aadhaarBackImage",
                       op.document_url AS "documentUrl", op.verification_status AS "kycStatus"
                FROM owner_profiles op
                JOIN users u ON op.user_id = u.id
                WHERE op.user_id = ?
                """, ownerId);
        return ResponseEntity.ok(doc);
    }

    @GetMapping("/kyc/access-logs")
    public ResponseEntity<List<Map<String, Object>>> listKycAccessLogs() {
        return ResponseEntity.ok(jdbc.queryForList("""
                SELECT kal.id, kal.owner_id AS "ownerId", u.full_name AS "ownerName",
                       kal.admin_email AS "adminEmail", kal.action, kal.reason, kal.created_at AS "createdAt"
                FROM kyc_access_logs kal
                LEFT JOIN users u ON kal.owner_id = u.id
                ORDER BY kal.created_at DESC
                LIMIT 50
                """));
    }

    // ── FEATURE FLAGS ──
    @GetMapping("/features")
    public ResponseEntity<List<FeatureFlag>> listFeatures() {
        return ResponseEntity.ok(flagRepo.findAll());
    }

    @PostMapping("/features")
    @Transactional
    public ResponseEntity<FeatureFlag> upsertFeature(
            @AuthenticationPrincipal AdminPrincipal actor,
            @RequestBody FeatureFlag body,
            HttpServletRequest req) {
        FeatureFlag flag = flagRepo.findByFlagKey(body.getFlagKey()).orElse(new FeatureFlag());
        String prev = flag.getId() != null ? String.valueOf(flag.isEnabledGlobally()) : null;
        flag.setFlagKey(body.getFlagKey().trim().toUpperCase());
        flag.setName(body.getName());
        flag.setDescription(body.getDescription());
        flag.setEnabledGlobally(body.isEnabledGlobally());
        if (body.getBetaOwnerIds() != null) flag.setBetaOwnerIds(body.getBetaOwnerIds());
        if (body.getAllowedPlans() != null) flag.setAllowedPlans(body.getAllowedPlans());
        FeatureFlag saved = flagRepo.save(flag);
        auditService.log(actor, "FEATURE_FLAG_UPDATED", "FEATURE_FLAG", saved.getFlagKey(), prev, String.valueOf(saved.isEnabledGlobally()), req.getRemoteAddr());
        return ResponseEntity.ok(saved);
    }

    @PatchMapping("/features/{id}/toggle")
    @Transactional
    public ResponseEntity<FeatureFlag> toggleFeature(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            HttpServletRequest req) {
        FeatureFlag flag = flagRepo.findById(id).orElseThrow();
        String prev = String.valueOf(flag.isEnabledGlobally());
        flag.setEnabledGlobally(!flag.isEnabledGlobally());
        FeatureFlag saved = flagRepo.save(flag);
        auditService.log(actor, "FEATURE_FLAG_TOGGLED", "FEATURE_FLAG", saved.getFlagKey(), prev, String.valueOf(saved.isEnabledGlobally()), req.getRemoteAddr());
        return ResponseEntity.ok(saved);
    }

    // ── NOTIFICATIONS & TEMPLATES ──
    @GetMapping("/campaigns")
    public ResponseEntity<List<NotificationCampaign>> listCampaigns() {
        return ResponseEntity.ok(campaignRepo.findAllByOrderByCreatedAtDesc());
    }

    @PostMapping("/campaigns")
    @Transactional
    public ResponseEntity<NotificationCampaign> sendCampaign(
            @AuthenticationPrincipal AdminPrincipal actor,
            @RequestBody NotificationCampaign body,
            HttpServletRequest req) {
        Long recipientCount = jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE role = 'ROLE_OWNER' AND status = 'ACTIVE'", Long.class);
        body.setSentCount(recipientCount != null ? recipientCount.intValue() : 0);
        body.setFailedCount(0);
        body.setStatus("SENT");
        body.setCreatedBy(actor.getEmail());
        NotificationCampaign saved = campaignRepo.save(body);
        auditService.log(actor, "NOTIFICATION_CAMPAIGN_SENT", "CAMPAIGN", saved.getId().toString(), null, saved.getTitle(), req.getRemoteAddr());
        return ResponseEntity.ok(saved);
    }

    @GetMapping("/templates")
    public ResponseEntity<List<NotificationTemplate>> listTemplates() {
        return ResponseEntity.ok(templateRepo.findAll());
    }

    @PostMapping("/templates")
    @Transactional
    public ResponseEntity<NotificationTemplate> saveTemplate(
            @AuthenticationPrincipal AdminPrincipal actor,
            @RequestBody NotificationTemplate body,
            HttpServletRequest req) {
        NotificationTemplate t = templateRepo.findByTemplateKey(body.getTemplateKey()).orElse(new NotificationTemplate());
        t.setTemplateKey(body.getTemplateKey().trim().toUpperCase());
        t.setName(body.getName());
        t.setChannel(body.getChannel());
        t.setSubject(body.getSubject());
        t.setBody(body.getBody());
        NotificationTemplate saved = templateRepo.save(t);
        auditService.log(actor, "TEMPLATE_UPDATED", "NOTIFICATION_TEMPLATE", saved.getTemplateKey(), null, saved.getName(), req.getRemoteAddr());
        return ResponseEntity.ok(saved);
    }
}
