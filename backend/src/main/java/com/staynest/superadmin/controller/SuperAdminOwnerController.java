package com.staynest.superadmin.controller;

import com.staynest.superadmin.entity.OwnerAdminNote;
import com.staynest.superadmin.repository.AdminActivityLogRepository;
import com.staynest.superadmin.repository.OwnerAdminNoteRepository;
import com.staynest.superadmin.repository.SubscriptionTransactionRepository;
import com.staynest.superadmin.repository.SupportTicketRepository;
import com.staynest.superadmin.security.AdminPrincipal;
import com.staynest.superadmin.service.SuperAdminAuditService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/super-admin/owners")
public class SuperAdminOwnerController {

    private final JdbcTemplate jdbc;
    private final OwnerAdminNoteRepository noteRepo;
    private final SubscriptionTransactionRepository txnRepo;
    private final SupportTicketRepository ticketRepo;
    private final AdminActivityLogRepository activityRepo;
    private final SuperAdminAuditService auditService;

    public SuperAdminOwnerController(
            JdbcTemplate jdbc,
            OwnerAdminNoteRepository noteRepo,
            SubscriptionTransactionRepository txnRepo,
            SupportTicketRepository ticketRepo,
            AdminActivityLogRepository activityRepo,
            SuperAdminAuditService auditService) {
        this.jdbc = jdbc;
        this.noteRepo = noteRepo;
        this.txnRepo = txnRepo;
        this.ticketRepo = ticketRepo;
        this.activityRepo = activityRepo;
        this.auditService = auditService;
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> listOwners(
            @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "ALL") String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size) {

        String like = "%" + search.trim().toLowerCase() + "%";
        String statusClause = "ALL".equalsIgnoreCase(status) ? "" : " AND u.status = ? ";

        List<Object> countArgs = new ArrayList<>(List.of(like, like, like, like));
        if (!statusClause.isEmpty()) countArgs.add(status);
        Long total = jdbc.queryForObject(
                "SELECT COUNT(*) FROM users u WHERE u.role = 'ROLE_OWNER' AND (LOWER(u.full_name) LIKE ? OR LOWER(u.email) LIKE ? OR u.phone LIKE ? OR CAST(u.id AS TEXT) LIKE ?)" + statusClause,
                Long.class,
                countArgs.toArray()
        );

        List<Object> queryArgs = new ArrayList<>(List.of(like, like, like, like));
        if (!statusClause.isEmpty()) queryArgs.add(status);
        queryArgs.add(size);
        queryArgs.add(page * size);

        List<Map<String, Object>> items = jdbc.queryForList("""
                SELECT u.id, u.full_name AS "fullName", u.email, u.phone, u.status,
                       u.email_verified AS "emailVerified", u.phone_verified AS "phoneVerified",
                       u.created_at AS "createdAt", u.updated_at AS "updatedAt",
                       op.business_name AS "businessName", op.verification_status AS "kycStatus",
                       (SELECT COUNT(*) FROM properties p WHERE p.owner_id = u.id) AS "propertyCount",
                       (SELECT COUNT(*) FROM beds b JOIN rooms r ON b.room_id = r.id JOIN properties p ON r.property_id = p.id WHERE p.owner_id = u.id) AS "bedCount",
                       (SELECT sp.name FROM owner_subscriptions os JOIN subscription_plans sp ON os.plan_id = sp.id WHERE os.owner_id = u.id ORDER BY os.created_at DESC LIMIT 1) AS "planName",
                       (SELECT os.status FROM owner_subscriptions os WHERE os.owner_id = u.id ORDER BY os.created_at DESC LIMIT 1) AS "subscriptionStatus"
                FROM users u
                LEFT JOIN owner_profiles op ON op.user_id = u.id
                WHERE u.role = 'ROLE_OWNER'
                  AND (LOWER(u.full_name) LIKE ? OR LOWER(u.email) LIKE ? OR u.phone LIKE ? OR CAST(u.id AS TEXT) LIKE ?)
                """ + statusClause + """
                ORDER BY u.created_at DESC
                LIMIT ? OFFSET ?
                """, queryArgs.toArray());

        return ResponseEntity.ok(Map.of(
                "items", items,
                "total", total != null ? total : 0,
                "page", page,
                "size", size
        ));
    }

    @GetMapping("/{id}")
    public ResponseEntity<Map<String, Object>> getOwnerDetail(@PathVariable UUID id) {
        List<Map<String, Object>> owners = jdbc.queryForList("""
                SELECT u.id, u.full_name AS "fullName", u.email, u.phone, u.status,
                       u.email_verified AS "emailVerified", u.phone_verified AS "phoneVerified",
                       u.created_at AS "createdAt", u.updated_at AS "updatedAt",
                       op.business_name AS "businessName", op.verification_status AS "kycStatus",
                       CASE WHEN op.pan_number IS NOT NULL AND LENGTH(op.pan_number) >= 4 THEN CONCAT('XXXXXX', RIGHT(op.pan_number, 4)) ELSE NULL END AS "panMasked", op.gst_number AS "gstNumber",
                       op.kyc_rejection_reason AS "kycRejectionReason"
                FROM users u
                LEFT JOIN owner_profiles op ON op.user_id = u.id
                WHERE u.id = ?
                """, id);
        if (owners.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        Map<String, Object> owner = new LinkedHashMap<>(owners.get(0));

        List<Map<String, Object>> properties = jdbc.queryForList("""
                SELECT p.id, p.name, p.property_type AS "propertyType", p.approval_status AS "approvalStatus",
                       p.published, p.address_line AS "addressLine", p.created_at AS "createdAt",
                       (SELECT COUNT(*) FROM rooms r WHERE r.property_id = p.id) AS "roomCount",
                       (SELECT COUNT(*) FROM beds b JOIN rooms r ON b.room_id = r.id WHERE r.property_id = p.id) AS "bedCount",
                       (SELECT COUNT(*) FROM beds b JOIN rooms r ON b.room_id = r.id WHERE r.property_id = p.id AND b.status = 'OCCUPIED') AS "occupiedBeds"
                FROM properties p WHERE p.owner_id = ? ORDER BY p.created_at DESC
                """, id);

        Long tenantCount = jdbc.queryForObject("""
                SELECT COUNT(DISTINCT ts.tenant_id)
                FROM tenant_stays ts
                JOIN properties p ON ts.property_id = p.id
                WHERE p.owner_id = ? AND ts.status = 'ACTIVE'
                """, Long.class, id);

        List<Map<String, Object>> subscriptions = jdbc.queryForList("""
                SELECT os.id, os.status, os.start_date AS "startDate", os.end_date AS "endDate",
                       os.auto_renew AS "autoRenew", os.created_at AS "createdAt",
                       sp.id AS "planId", sp.name AS "planName", sp.plan_code AS "planCode",
                       sp.price_monthly_paise AS "priceMonthlyPaise"
                FROM owner_subscriptions os
                JOIN subscription_plans sp ON os.plan_id = sp.id
                WHERE os.owner_id = ?
                ORDER BY os.created_at DESC
                """, id);

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("owner", owner);
        resp.put("properties", properties);
        resp.put("activeTenantCount", tenantCount != null ? tenantCount : 0);
        resp.put("subscriptions", subscriptions);
        resp.put("payments", txnRepo.findByOwnerIdOrderByCreatedAtDesc(id));
        resp.put("tickets", ticketRepo.findByOwnerIdOrderByUpdatedAtDesc(id));
        resp.put("notes", noteRepo.findByOwnerIdOrderByCreatedAtDesc(id));
        resp.put("activityLogs", activityRepo.findByTargetTypeAndTargetIdOrderByCreatedAtDesc("OWNER", id.toString(), PageRequest.of(0, 30)).getContent());
        return ResponseEntity.ok(resp);
    }

    @PatchMapping("/{id}/status")
    @Transactional
    public ResponseEntity<?> updateOwnerStatus(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            @RequestBody Map<String, String> body,
            HttpServletRequest req) {
        String newStatus = body.get("status");
        if (!List.of("ACTIVE", "PENDING_VERIFICATION", "SUSPENDED").contains(newStatus)) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid status"));
        }
        String prevStatus = jdbc.queryForObject("SELECT status FROM users WHERE id = ?", String.class, id);
        jdbc.update("UPDATE users SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", newStatus, id);
        auditService.log(actor, "OWNER_STATUS_CHANGED", "OWNER", id.toString(), prevStatus, newStatus, req.getRemoteAddr());
        return ResponseEntity.ok(Map.of("id", id, "status", newStatus));
    }

    @PostMapping("/{id}/notes")
    @Transactional
    public ResponseEntity<OwnerAdminNote> addNote(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            @RequestBody Map<String, String> body,
            HttpServletRequest req) {
        OwnerAdminNote note = new OwnerAdminNote();
        note.setOwnerId(id);
        note.setAdminId(actor.getId());
        note.setAdminName(actor.getFullName());
        note.setNote(body.getOrDefault("note", "").trim());
        OwnerAdminNote saved = noteRepo.save(note);
        auditService.log(actor, "OWNER_NOTE_ADDED", "OWNER", id.toString(), null, saved.getNote(), req.getRemoteAddr());
        return ResponseEntity.ok(saved);
    }

    @PostMapping("/{id}/support-access")
    @Transactional
    public ResponseEntity<Map<String, Object>> readOnlySupportAccess(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            @RequestBody(required = false) Map<String, String> body,
            HttpServletRequest req) {
        String reason = body != null ? body.getOrDefault("reason", "Support troubleshooting") : "Support troubleshooting";
        auditService.log(actor, "READ_ONLY_SUPPORT_ACCESS", "OWNER", id.toString(), null, "Reason: " + reason, req.getRemoteAddr());
        return getOwnerDetail(id);
    }
}
