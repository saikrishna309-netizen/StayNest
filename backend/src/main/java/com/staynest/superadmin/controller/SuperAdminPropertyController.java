package com.staynest.superadmin.controller;

import com.staynest.superadmin.repository.AdminActivityLogRepository;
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
@RequestMapping("/api/v1/super-admin/properties")
public class SuperAdminPropertyController {

    private final JdbcTemplate jdbc;
    private final SuperAdminAuditService auditService;
    private final AdminActivityLogRepository activityRepo;

    public SuperAdminPropertyController(JdbcTemplate jdbc, SuperAdminAuditService auditService, AdminActivityLogRepository activityRepo) {
        this.jdbc = jdbc;
        this.auditService = auditService;
        this.activityRepo = activityRepo;
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> listProperties(
            @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "ALL") String propertyType,
            @RequestParam(defaultValue = "ALL") String approvalStatus,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size) {

        String like = "%" + search.trim().toLowerCase() + "%";
        StringBuilder where = new StringBuilder("""
                WHERE (LOWER(p.name) LIKE ? OR LOWER(COALESCE(c.name, '')) LIKE ?
                       OR LOWER(COALESCE(u.full_name, '')) LIKE ? OR CAST(p.id AS TEXT) LIKE ?)
                """);
        List<Object> args = new ArrayList<>(List.of(like, like, like, like));
        if (!"ALL".equalsIgnoreCase(propertyType)) {
            where.append(" AND p.property_type = ? ");
            args.add(propertyType);
        }
        if (!"ALL".equalsIgnoreCase(approvalStatus)) {
            where.append(" AND p.approval_status = ? ");
            args.add(approvalStatus);
        }

        Long total = jdbc.queryForObject(
                "SELECT COUNT(*) FROM properties p LEFT JOIN users u ON p.owner_id = u.id LEFT JOIN cities c ON p.city_id = c.id " + where,
                Long.class, args.toArray());

        List<Object> listArgs = new ArrayList<>(args);
        listArgs.add(size);
        listArgs.add(page * size);

        List<Map<String, Object>> items = jdbc.queryForList("""
                SELECT p.id, p.name, p.property_type AS "propertyType", p.approval_status AS "approvalStatus",
                       p.published, p.address_line AS "addressLine", p.created_at AS "createdAt",
                       c.name AS "cityName", c.state AS "stateName",
                       u.id AS "ownerId", u.full_name AS "ownerName", u.phone AS "ownerPhone",
                       (SELECT COUNT(*) FROM rooms r WHERE r.property_id = p.id) AS "roomCount",
                       (SELECT COUNT(*) FROM beds b JOIN rooms r ON b.room_id = r.id WHERE r.property_id = p.id) AS "totalBeds",
                       (SELECT COUNT(*) FROM beds b JOIN rooms r ON b.room_id = r.id WHERE r.property_id = p.id AND b.status = 'OCCUPIED') AS "occupiedBeds",
                       (SELECT COUNT(*) FROM beds b JOIN rooms r ON b.room_id = r.id WHERE r.property_id = p.id AND b.status = 'AVAILABLE') AS "vacantBeds",
                       (SELECT COUNT(*) FROM beds b JOIN rooms r ON b.room_id = r.id WHERE r.property_id = p.id AND b.status = 'MAINTENANCE') AS "maintenanceBeds"
                FROM properties p
                LEFT JOIN users u ON p.owner_id = u.id
                LEFT JOIN cities c ON p.city_id = c.id
                """ + where + """
                ORDER BY p.created_at DESC
                LIMIT ? OFFSET ?
                """, listArgs.toArray());

        return ResponseEntity.ok(Map.of(
                "items", items,
                "total", total != null ? total : 0,
                "page", page,
                "size", size
        ));
    }

    @GetMapping("/{id}")
    public ResponseEntity<Map<String, Object>> getPropertyDetail(@PathVariable UUID id) {
        List<Map<String, Object>> list = jdbc.queryForList("""
                SELECT p.*, c.name AS "cityName", c.state AS "stateName",
                       u.full_name AS "ownerName", u.email AS "ownerEmail", u.phone AS "ownerPhone"
                FROM properties p
                LEFT JOIN users u ON p.owner_id = u.id
                LEFT JOIN cities c ON p.city_id = c.id
                WHERE p.id = ?
                """, id);
        if (list.isEmpty()) return ResponseEntity.notFound().build();

        List<Map<String, Object>> rooms = jdbc.queryForList("""
                SELECT r.id, r.room_number AS "roomNumber", r.floor_number AS "floorNumber",
                       r.sharing_type AS "sharingType", r.capacity, r.rent_monthly_paise AS "rentMonthlyPaise",
                       (SELECT COUNT(*) FROM beds b WHERE b.room_id = r.id AND b.status = 'OCCUPIED') AS "occupiedBeds",
                       (SELECT COUNT(*) FROM beds b WHERE b.room_id = r.id AND b.status = 'AVAILABLE') AS "availableBeds",
                       (SELECT COUNT(*) FROM beds b WHERE b.room_id = r.id AND b.status = 'MAINTENANCE') AS "maintenanceBeds"
                FROM rooms r WHERE r.property_id = ? ORDER BY r.floor_number, r.room_number
                """, id);

        List<Map<String, Object>> tenants = jdbc.queryForList("""
                SELECT t.id, t.full_name AS "fullName", t.phone, t.email,
                       t.id_proof_type AS "idProofType",
                       CASE WHEN t.id_proof_number IS NOT NULL AND LENGTH(t.id_proof_number) >= 4
                            THEN CONCAT('XXXX-XXXX-', RIGHT(t.id_proof_number, 4))
                            ELSE 'NOT_PROVIDED' END AS "maskedIdProof",
                       (t.id_proof_number IS NOT NULL AND t.id_proof_number <> '') AS "kycVerified",
                       r.room_number AS "roomNumber", b.bed_label AS "bedLabel",
                       ts.status AS "stayStatus", ts.check_in AS "checkIn",
                       ts.monthly_rent_paise AS "monthlyRentPaise",
                       ts.security_deposit_paise AS "securityDepositPaise"
                FROM tenant_stays ts
                JOIN tenants t ON ts.tenant_id = t.id
                LEFT JOIN rooms r ON ts.room_id = r.id
                LEFT JOIN beds b ON ts.bed_id = b.id
                WHERE ts.property_id = ?
                ORDER BY CASE WHEN ts.status = 'ACTIVE' THEN 0 ELSE 1 END, r.room_number, t.full_name
                """, id);

        return ResponseEntity.ok(Map.of(
                "property", list.get(0),
                "rooms", rooms,
                "tenants", tenants,
                "activityLogs", activityRepo.findByTargetTypeAndTargetIdOrderByCreatedAtDesc("PROPERTY", id.toString(), PageRequest.of(0, 30)).getContent()
        ));
    }

    @PatchMapping("/{id}/status")
    @Transactional
    public ResponseEntity<?> updatePropertyStatus(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            @RequestBody Map<String, Object> body,
            HttpServletRequest req) {
        String approvalStatus = String.valueOf(body.getOrDefault("approvalStatus", "APPROVED"));
        Boolean published = body.containsKey("published") ? Boolean.valueOf(String.valueOf(body.get("published"))) : null;
        String reason = String.valueOf(body.getOrDefault("reason", ""));

        String prev = jdbc.queryForObject("SELECT approval_status FROM properties WHERE id = ?", String.class, id);
        if (published != null) {
            jdbc.update("UPDATE properties SET approval_status = ?, published = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                    approvalStatus, published, id);
        } else {
            jdbc.update("UPDATE properties SET approval_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                    approvalStatus, id);
        }
        auditService.log(actor, "PROPERTY_STATUS_CHANGED", "PROPERTY", id.toString(), prev, approvalStatus + (reason.isBlank() ? "" : " | " + reason), req.getRemoteAddr());
        return ResponseEntity.ok(Map.of("id", id, "approvalStatus", approvalStatus));
    }
}
