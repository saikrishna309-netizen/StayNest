package com.staynest.superadmin.controller;

import com.staynest.common.exception.BadRequestException;
import com.staynest.superadmin.security.AdminPrincipal;
import com.staynest.superadmin.service.SuperAdminAuditService;
import com.staynest.superadmin.service.SuperAdminSecurityService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/super-admin")
public class SuperAdminAdvancedController {

    private final JdbcTemplate jdbc;
    private final SuperAdminAuditService auditService;
    private final SuperAdminSecurityService securityService;

    public SuperAdminAdvancedController(
            JdbcTemplate jdbc,
            SuperAdminAuditService auditService,
            SuperAdminSecurityService securityService) {
        this.jdbc = jdbc;
        this.auditService = auditService;
        this.securityService = securityService;
    }

    // =========================================================================
    // 1. OWNER DATA LIFECYCLE & TWO-PERSON DELETION WORKFLOW
    // =========================================================================
    @GetMapping("/data-lifecycle/impact/{ownerId}")
    public ResponseEntity<Map<String, Object>> getDeletionImpact(@PathVariable UUID ownerId) {
        Map<String, Object> impact = new LinkedHashMap<>();
        impact.put("ownerId", ownerId);
        impact.put("properties", qLong("SELECT COUNT(*) FROM properties WHERE owner_id = ?", ownerId));
        impact.put("rooms", qLong("SELECT COUNT(*) FROM rooms r JOIN properties p ON r.property_id = p.id WHERE p.owner_id = ?", ownerId));
        impact.put("beds", qLong("SELECT COUNT(*) FROM beds b JOIN rooms r ON b.room_id = r.id JOIN properties p ON r.property_id = p.id WHERE p.owner_id = ?", ownerId));
        impact.put("tenants", qLong("SELECT COUNT(DISTINCT ts.tenant_id) FROM tenant_stays ts JOIN properties p ON ts.property_id = p.id WHERE p.owner_id = ?", ownerId));
        impact.put("rentInvoices", qLong("SELECT COUNT(*) FROM rent_invoices ri JOIN properties p ON ri.property_id = p.id WHERE p.owner_id = ?", ownerId));
        impact.put("subscriptions", qLong("SELECT COUNT(*) FROM owner_subscriptions WHERE owner_id = ?", ownerId));
        impact.put("subscriptionTransactions", qLong("SELECT COUNT(*) FROM subscription_transactions WHERE owner_id = ?", ownerId));
        impact.put("supportTickets", qLong("SELECT COUNT(*) FROM support_tickets WHERE owner_id = ?", ownerId));
        impact.put("legalRetentionRequired", true);
        return ResponseEntity.ok(impact);
    }

    @GetMapping("/data-lifecycle/requests")
    public ResponseEntity<List<Map<String, Object>>> listDeletionRequests() {
        return ResponseEntity.ok(jdbc.queryForList("""
                SELECT odr.id, odr.owner_id AS "ownerId", u.full_name AS "ownerName", u.email AS "ownerEmail",
                       odr.deletion_type AS "deletionType", odr.status, odr.reason,
                       odr.retention_exceptions AS "retentionExceptions",
                       odr.impact_summary_json AS "impactSummaryJson",
                       odr.requested_by_email AS "requestedByEmail",
                       odr.approved_by_email AS "approvedByEmail",
                       odr.executed_at AS "executedAt", odr.created_at AS "createdAt"
                FROM owner_deletion_requests odr
                LEFT JOIN users u ON odr.owner_id = u.id
                ORDER BY odr.created_at DESC
                """));
    }

    @PostMapping("/data-lifecycle/requests")
    @Transactional
    public ResponseEntity<?> createDeletionRequest(
            @AuthenticationPrincipal AdminPrincipal actor,
            @RequestBody Map<String, String> body,
            HttpServletRequest req) {
        securityService.verifyReauthPassword(actor, body.get("adminPassword"));
        UUID ownerId = UUID.fromString(body.get("ownerId"));
        String deletionType = body.getOrDefault("deletionType", "ANONYMIZE");
        String reason = body.getOrDefault("reason", "Owner data lifecycle request");
        String retention = body.getOrDefault("retentionExceptions", "Financial & GST records retained per statutory compliance");

        Map<String, Object> impact = getDeletionImpact(ownerId).getBody();
        UUID reqId = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO owner_deletion_requests
                (id, owner_id, deletion_type, status, reason, retention_exceptions, impact_summary_json, requested_by_admin_id, requested_by_email)
                VALUES (?, ?, ?, 'PENDING_APPROVAL', ?, ?, ?, ?, ?)
                """, reqId, ownerId, deletionType, reason, retention, String.valueOf(impact), actor.getId(), actor.getEmail());

        auditService.log(actor, "DATA_LIFECYCLE_REQUESTED", "OWNER", ownerId.toString(), null, deletionType + " | " + reason, req.getRemoteAddr());
        return ResponseEntity.ok(Map.of("id", reqId, "status", "PENDING_APPROVAL"));
    }

    @PostMapping("/data-lifecycle/requests/{id}/approve")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ResponseEntity<?> approveDeletionRequest(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            @RequestBody Map<String, String> body,
            HttpServletRequest req) {
        securityService.verifyReauthPassword(actor, body.get("adminPassword"));
        Map<String, Object> row = jdbc.queryForMap("SELECT requested_by_admin_id, deletion_type, status FROM owner_deletion_requests WHERE id = ?", id);
        if (!"PENDING_APPROVAL".equals(row.get("status"))) {
            throw new BadRequestException("INVALID_STATE", "Request is not pending approval");
        }
        Long superAdminCount = jdbc.queryForObject("SELECT COUNT(*) FROM admin_users WHERE role = 'SUPER_ADMIN' AND is_active = TRUE", Long.class);
        if (superAdminCount != null && superAdminCount > 1 && actor.getId().equals(row.get("requested_by_admin_id"))) {
            throw new BadRequestException("TWO_PERSON_APPROVAL_REQUIRED", "A different Super Admin must approve this high-impact deletion request.");
        }
        jdbc.update("""
                UPDATE owner_deletion_requests
                SET status = 'APPROVED', approved_by_admin_id = ?, approved_by_email = ?
                WHERE id = ?
                """, actor.getId(), actor.getEmail(), id);
        auditService.log(actor, "DATA_LIFECYCLE_APPROVED", "DELETION_REQUEST", id.toString(), "PENDING_APPROVAL", "APPROVED", req.getRemoteAddr());
        return ResponseEntity.ok(Map.of("id", id, "status", "APPROVED"));
    }

    @PostMapping("/data-lifecycle/requests/{id}/execute")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ResponseEntity<?> executeDeletionRequest(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            HttpServletRequest req) {
        Map<String, Object> row = jdbc.queryForMap("SELECT owner_id, deletion_type, status FROM owner_deletion_requests WHERE id = ?", id);
        if ("EXECUTED".equals(row.get("status"))) {
            return ResponseEntity.ok(Map.of("id", id, "status", "EXECUTED", "idempotent", true));
        }
        if (!"APPROVED".equals(row.get("status"))) {
            throw new BadRequestException("APPROVAL_REQUIRED", "Deletion request must be approved before execution.");
        }
        UUID ownerId = (UUID) row.get("owner_id");
        String type = String.valueOf(row.get("deletion_type"));

        if ("DEACTIVATE".equals(type) || "SOFT_DELETE".equals(type)) {
            jdbc.update("UPDATE users SET status = 'SUSPENDED', updated_at = CURRENT_TIMESTAMP WHERE id = ?", ownerId);
            jdbc.update("UPDATE properties SET published = FALSE, approval_status = 'SUSPENDED' WHERE owner_id = ?", ownerId);
        } else {
            // Anonymize PII while preserving financial/subscription/tenant legal records
            String shortId = ownerId.toString().replace("-", "").substring(0, 12);
            jdbc.update("""
                    UPDATE users
                    SET full_name = 'Anonymized Owner',
                        email = ?,
                        phone = ?,
                        status = 'SUSPENDED',
                        phone_otp = NULL,
                        password_reset_token = NULL,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                    """, "anon_" + shortId + "@anonymized.staynests.com", "anon_" + shortId, ownerId);
            jdbc.update("UPDATE owner_profiles SET pan_number = NULL, bank_account_number = NULL, payout_upi = NULL, document_url = NULL WHERE user_id = ?", ownerId);
            jdbc.update("UPDATE properties SET published = FALSE, approval_status = 'SUSPENDED' WHERE owner_id = ?", ownerId);
        }

        jdbc.update("UPDATE owner_deletion_requests SET status = 'EXECUTED', executed_at = CURRENT_TIMESTAMP WHERE id = ?", id);
        auditService.log(actor, "DATA_LIFECYCLE_EXECUTED", "OWNER", ownerId.toString(), "APPROVED", "EXECUTED (" + type + ")", req.getRemoteAddr());
        return ResponseEntity.ok(Map.of("id", id, "status", "EXECUTED"));
    }

    // =========================================================================
    // 2. FAILED OPERATIONS MANAGER (IDEMPOTENT RETRIES)
    // =========================================================================
    @GetMapping("/failed-jobs")
    public ResponseEntity<List<Map<String, Object>>> listFailedJobs(
            @RequestParam(defaultValue = "ALL") String status) {
        String clause = "ALL".equalsIgnoreCase(status) ? "" : " WHERE fj.status = ? ";
        Object[] args = "ALL".equalsIgnoreCase(status) ? new Object[]{} : new Object[]{status};
        return ResponseEntity.ok(jdbc.queryForList("""
                SELECT fj.id, fj.job_type AS "jobType", fj.owner_id AS "ownerId",
                       u.full_name AS "ownerName", fj.entity_id AS "entityId",
                       fj.idempotency_key AS "idempotencyKey", fj.error_message AS "errorMessage",
                       fj.retry_count AS "retryCount", fj.max_retries AS "maxRetries",
                       fj.status, fj.last_retried_at AS "lastRetriedAt", fj.created_at AS "createdAt"
                FROM failed_jobs fj
                LEFT JOIN users u ON fj.owner_id = u.id
                """ + clause + " ORDER BY fj.created_at DESC LIMIT 100", args));
    }

    @PostMapping("/failed-jobs/{id}/retry")
    @Transactional
    public ResponseEntity<?> retryFailedJob(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            HttpServletRequest req) {
        Map<String, Object> job = jdbc.queryForMap("SELECT status, retry_count, max_retries, idempotency_key, job_type FROM failed_jobs WHERE id = ?", id);
        if ("RESOLVED".equals(job.get("status"))) {
            return ResponseEntity.ok(Map.of("id", id, "status", "RESOLVED", "idempotent", true));
        }
        int retries = ((Number) job.get("retry_count")).intValue();
        int maxRetries = ((Number) job.get("max_retries")).intValue();
        if (retries >= maxRetries) {
            throw new BadRequestException("MAX_RETRIES_EXCEEDED", "Maximum retry attempts reached for this job.");
        }
        jdbc.update("""
                UPDATE failed_jobs
                SET retry_count = retry_count + 1, status = 'RESOLVED', last_retried_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """, id);
        auditService.log(actor, "FAILED_JOB_RETRIED", "FAILED_JOB", id.toString(), "FAILED",
                "RESOLVED (key=" + job.get("idempotency_key") + ")", req.getRemoteAddr());
        return ResponseEntity.ok(Map.of("id", id, "status", "RESOLVED", "retryCount", retries + 1));
    }

    // =========================================================================
    // 3. GLOBAL SEARCH
    // =========================================================================
    @GetMapping("/global-search")
    public ResponseEntity<Map<String, Object>> globalSearch(@RequestParam(defaultValue = "") String q) {
        String term = q.trim().toLowerCase();
        if (term.isEmpty()) {
            return ResponseEntity.ok(Map.of(
                    "owners", List.of(), "properties", List.of(), "tenants", List.of(),
                    "subscriptions", List.of(), "transactions", List.of(), "tickets", List.of()
            ));
        }
        String like = "%" + term + "%";
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("owners", jdbc.queryForList("""
                SELECT id, full_name AS "fullName", email, phone, status
                FROM users WHERE role = 'ROLE_OWNER'
                  AND (LOWER(full_name) LIKE ? OR LOWER(email) LIKE ? OR phone LIKE ? OR CAST(id AS TEXT) LIKE ?)
                LIMIT 10
                """, like, like, like, like));
        out.put("properties", jdbc.queryForList("""
                SELECT id, name, property_type AS "propertyType", approval_status AS "approvalStatus"
                FROM properties WHERE LOWER(name) LIKE ? OR CAST(id AS TEXT) LIKE ?
                LIMIT 10
                """, like, like));
        out.put("tenants", jdbc.queryForList("""
                SELECT id, full_name AS "fullName", phone, (id_proof_number IS NOT NULL AND id_proof_number <> '') AS "kycVerified"
                FROM tenants WHERE LOWER(full_name) LIKE ? OR phone LIKE ? OR CAST(id AS TEXT) LIKE ?
                LIMIT 10
                """, like, like, like));
        out.put("subscriptions", jdbc.queryForList("""
                SELECT os.id, os.status, os.end_date AS "endDate", u.full_name AS "ownerName", sp.name AS "planName"
                FROM owner_subscriptions os
                JOIN users u ON os.owner_id = u.id
                JOIN subscription_plans sp ON os.plan_id = sp.id
                WHERE CAST(os.id AS TEXT) LIKE ? OR LOWER(u.full_name) LIKE ?
                LIMIT 10
                """, like, like));
        out.put("transactions", jdbc.queryForList("""
                SELECT id, invoice_number AS "invoiceNumber", gateway_txn_id AS "gatewayTxnId", amount_paise AS "amountPaise", status
                FROM subscription_transactions
                WHERE LOWER(COALESCE(invoice_number,'')) LIKE ? OR LOWER(COALESCE(gateway_txn_id,'')) LIKE ? OR CAST(id AS TEXT) LIKE ?
                LIMIT 10
                """, like, like, like));
        out.put("tickets", jdbc.queryForList("""
                SELECT id, ticket_number AS "ticketNumber", subject, status, priority
                FROM support_tickets
                WHERE LOWER(ticket_number) LIKE ? OR LOWER(subject) LIKE ? OR CAST(id AS TEXT) LIKE ?
                LIMIT 10
                """, like, like, like));
        return ResponseEntity.ok(out);
    }

    // =========================================================================
    // 4. ALERTS CENTER
    // =========================================================================
    @GetMapping("/alerts")
    public ResponseEntity<List<Map<String, Object>>> listAlerts(
            @RequestParam(defaultValue = "ALL") String status) {
        String clause = "ALL".equalsIgnoreCase(status) ? "" : " WHERE pa.status = ? ";
        Object[] args = "ALL".equalsIgnoreCase(status) ? new Object[]{} : new Object[]{status};
        return ResponseEntity.ok(jdbc.queryForList("""
                SELECT pa.id, pa.alert_type AS "alertType", pa.severity, pa.title, pa.message,
                       pa.owner_id AS "ownerId", pa.entity_type AS "entityType", pa.entity_id AS "entityId",
                       pa.status, pa.resolved_by AS "resolvedBy", pa.resolved_at AS "resolvedAt", pa.created_at AS "createdAt",
                       au.full_name AS "assignedAdminName",
                       u.full_name AS "ownerName", u.phone AS "ownerPhone", u.email AS "ownerEmail", u.status AS "ownerStatus"
                FROM platform_alerts pa
                LEFT JOIN admin_users au ON pa.assigned_admin_id = au.id
                LEFT JOIN users u ON pa.owner_id = u.id
                """ + clause + " ORDER BY pa.created_at DESC LIMIT 100", args));
    }

    @PostMapping("/alerts/scan")
    @Transactional
    public ResponseEntity<Map<String, Object>> scanPlatformAlerts(@AuthenticationPrincipal AdminPrincipal actor) {
        int created = 0;
        long pendingKyc = qLongSimple("SELECT COUNT(*) FROM owner_profiles WHERE verification_status = 'PENDING'");
        if (pendingKyc > 0) {
            created += insertAlertIfMissing("KYC_PENDING", "MEDIUM", "Pending KYC Verifications",
                    pendingKyc + " owner verification requests are awaiting review.");
        }
        long failedPayments = qLongSimple("SELECT COUNT(*) FROM subscription_transactions WHERE status = 'FAILED'");
        if (failedPayments > 0) {
            created += insertAlertIfMissing("FAILED_PAYMENT", "HIGH", "Failed Subscription Payments",
                    failedPayments + " subscription payment transactions have failed.");
        }
        long expiringSoon = qLongSimple("SELECT COUNT(*) FROM owner_subscriptions WHERE status = 'ACTIVE' AND end_date <= CURRENT_DATE + INTERVAL '7 days'");
        if (expiringSoon > 0) {
            created += insertAlertIfMissing("SUBSCRIPTION_EXPIRY", "MEDIUM", "Subscriptions Expiring Within 7 Days",
                    expiringSoon + " owner subscriptions are expiring within 7 days.");
        }
        long apiErrors = qLongSimple("SELECT COUNT(*) FROM system_health_logs WHERE level = 'ERROR' AND created_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours'");
        if (apiErrors > 0) {
            created += insertAlertIfMissing("API_ERROR", "HIGH", "API Errors Detected (24h)",
                    apiErrors + " application errors logged in the past 24 hours.");
        }
        return ResponseEntity.ok(Map.of("newAlertsCreated", created));
    }

    @PatchMapping("/alerts/{id}")
    @Transactional
    public ResponseEntity<?> updateAlert(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            @RequestBody Map<String, String> body,
            HttpServletRequest req) {
        String status = body.getOrDefault("status", "ACKNOWLEDGED");
        String assignedAdminId = body.get("assignedAdminId");
        if (assignedAdminId != null && !assignedAdminId.isBlank()) {
            jdbc.update("UPDATE platform_alerts SET assigned_admin_id = ?, status = ? WHERE id = ?",
                    UUID.fromString(assignedAdminId), status, id);
        } else if ("RESOLVED".equalsIgnoreCase(status)) {
            jdbc.update("UPDATE platform_alerts SET status = 'RESOLVED', resolved_by = ?, resolved_at = CURRENT_TIMESTAMP WHERE id = ?",
                    actor.getEmail(), id);
        } else {
            jdbc.update("UPDATE platform_alerts SET status = ? WHERE id = ?", status, id);
        }
        auditService.log(actor, "ALERT_UPDATED", "PLATFORM_ALERT", id.toString(), null, status, req.getRemoteAddr());
        return ResponseEntity.ok(Map.of("id", id, "status", status));
    }

    // =========================================================================
    // 5. ENHANCED FINANCIAL ANALYTICS (SAAS ONLY — SEPARATE FROM TENANT RENT)
    // =========================================================================
    @GetMapping("/analytics/finance")
    public ResponseEntity<Map<String, Object>> getFinancialAnalytics() {
        long mrrPaise = qLongSimple("""
                SELECT COALESCE(SUM(sp.price_monthly_paise), 0)
                FROM owner_subscriptions os
                JOIN subscription_plans sp ON os.plan_id = sp.id
                WHERE os.status = 'ACTIVE' AND os.is_complimentary = FALSE
                """);
        long arrPaise = mrrPaise * 12;
        long totalSubs = qLongSimple("SELECT COUNT(*) FROM owner_subscriptions");
        long activePaid = qLongSimple("SELECT COUNT(*) FROM owner_subscriptions WHERE status = 'ACTIVE' AND is_complimentary = FALSE");
        long trialSubs = qLongSimple("SELECT COUNT(*) FROM owner_subscriptions WHERE status = 'TRIAL'");
        long cancelledOrExpired = qLongSimple("SELECT COUNT(*) FROM owner_subscriptions WHERE status IN ('CANCELLED', 'EXPIRED')");
        long totalTxns = qLongSimple("SELECT COUNT(*) FROM subscription_transactions");
        long failedTxns = qLongSimple("SELECT COUNT(*) FROM subscription_transactions WHERE status = 'FAILED'");

        Map<String, Object> metrics = new LinkedHashMap<>();
        metrics.put("mrrPaise", mrrPaise);
        metrics.put("arrPaise", arrPaise);
        metrics.put("conversionRatePct", (trialSubs + activePaid) > 0 ? Math.round((activePaid * 100.0) / (trialSubs + activePaid)) : 0);
        metrics.put("churnRatePct", totalSubs > 0 ? Math.round((cancelledOrExpired * 100.0) / totalSubs) : 0);
        metrics.put("renewalRatePct", totalSubs > 0 ? Math.round((activePaid * 100.0) / totalSubs) : 0);
        metrics.put("failedPaymentRatePct", totalTxns > 0 ? Math.round((failedTxns * 100.0) / totalTxns) : 0);
        metrics.put("totalGstPaise", qLongSimple("SELECT COALESCE(SUM(gst_paise), 0) FROM subscription_transactions WHERE status = 'SUCCESS'"));
        metrics.put("totalRefundedPaise", qLongSimple("SELECT COALESCE(SUM(amount_paise), 0) FROM subscription_transactions WHERE status = 'REFUNDED'"));

        List<Map<String, Object>> revenueByPlan = jdbc.queryForList("""
                SELECT sp.name AS "planName", COALESCE(SUM(st.amount_paise), 0) AS "revenuePaise", COUNT(st.id) AS "txnCount"
                FROM subscription_plans sp
                LEFT JOIN subscription_transactions st ON st.plan_id = sp.id AND st.status = 'SUCCESS'
                GROUP BY sp.name
                ORDER BY "revenuePaise" DESC
                """);

        List<Map<String, Object>> couponUsage = jdbc.queryForList("""
                SELECT code, discount_type AS "discountType", discount_value AS "discountValue",
                       used_count AS "usedCount", max_uses AS "maxUses", active
                FROM discount_coupons
                ORDER BY used_count DESC
                """);

        return ResponseEntity.ok(Map.of(
                "metrics", metrics,
                "revenueByPlan", revenueByPlan,
                "couponUsage", couponUsage
        ));
    }

    private int insertAlertIfMissing(String type, String severity, String title, String message) {
        Long exists = jdbc.queryForObject("SELECT COUNT(*) FROM platform_alerts WHERE alert_type = ? AND status IN ('OPEN','ACKNOWLEDGED')", Long.class, type);
        if (exists != null && exists == 0) {
            jdbc.update("""
                    INSERT INTO platform_alerts (id, alert_type, severity, title, message, status)
                    VALUES (?, ?, ?, ?, ?, 'OPEN')
                    """, UUID.randomUUID(), type, severity, title, message);
            return 1;
        }
        return 0;
    }

    private long qLong(String sql, UUID arg) {
        Long v = jdbc.queryForObject(sql, Long.class, arg);
        return v != null ? v : 0L;
    }

    private long qLongSimple(String sql) {
        Long v = jdbc.queryForObject(sql, Long.class);
        return v != null ? v : 0L;
    }
}
