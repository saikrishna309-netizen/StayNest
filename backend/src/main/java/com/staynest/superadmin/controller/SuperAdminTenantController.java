package com.staynest.superadmin.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/super-admin/tenants")
public class SuperAdminTenantController {

    private final JdbcTemplate jdbc;

    public SuperAdminTenantController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> listTenants(
            @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        String like = "%" + search.trim().toLowerCase() + "%";
        Long total = jdbc.queryForObject(
                "SELECT COUNT(*) FROM tenants t WHERE LOWER(t.full_name) LIKE ? OR t.phone LIKE ?",
                Long.class, like, like);

        List<Map<String, Object>> items = jdbc.queryForList("""
                SELECT t.id, t.full_name AS "fullName", t.phone, t.email,
                       (t.id_proof_number IS NOT NULL AND t.id_proof_number <> '') AS "kycVerified",
                       t.id_proof_type AS "idProofType",
                       CASE WHEN t.id_proof_number IS NOT NULL AND LENGTH(t.id_proof_number) >= 4
                            THEN CONCAT('XXXX-XXXX-', RIGHT(t.id_proof_number, 4))
                            ELSE 'NOT_PROVIDED' END AS "maskedIdProof",
                       t.created_at AS "createdAt",
                       p.name AS "propertyName", r.room_number AS "roomNumber",
                       ts.status AS "stayStatus", ts.monthly_rent_paise AS "monthlyRentPaise"
                FROM tenants t
                LEFT JOIN tenant_stays ts ON ts.tenant_id = t.id AND ts.status = 'ACTIVE'
                LEFT JOIN properties p ON ts.property_id = p.id
                LEFT JOIN rooms r ON ts.room_id = r.id
                WHERE LOWER(t.full_name) LIKE ? OR t.phone LIKE ?
                ORDER BY t.created_at DESC
                LIMIT ? OFFSET ?
                """, like, like, size, page * size);

        return ResponseEntity.ok(Map.of(
                "items", items,
                "total", total != null ? total : 0,
                "page", page,
                "size", size
        ));
    }
}
