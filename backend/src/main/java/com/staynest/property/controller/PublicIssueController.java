package com.staynest.property.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/public")
public class PublicIssueController {

    private final JdbcTemplate jdbc;

    public PublicIssueController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @PostMapping("/issues")
    @Transactional
    public ResponseEntity<Map<String, Object>> submitPublicQrIssue(@RequestBody Map<String, Object> body) {
        String propertyIdStr = body.get("propertyId") != null ? String.valueOf(body.get("propertyId")).trim() : "";
        String propertyName = body.get("propertyName") != null ? String.valueOf(body.get("propertyName")).trim() : "StayNests PG";
        String roomNumber = body.get("roomNumber") != null ? String.valueOf(body.get("roomNumber")).trim() : "Common Area";
        String issueCategory = body.get("issueCategory") != null ? String.valueOf(body.get("issueCategory")).trim() : "Other";
        String selectedOption = body.get("selectedOption") != null ? String.valueOf(body.get("selectedOption")).trim() : issueCategory;
        String description = body.get("description") != null ? String.valueOf(body.get("description")).trim() : "";
        String photosJson = body.get("photosJson") != null ? String.valueOf(body.get("photosJson")) : "[]";
        String priority = body.get("priority") != null ? String.valueOf(body.get("priority")).trim() : "Medium";

        UUID ownerId = null;
        try {
            if (!propertyIdStr.isBlank()) {
                UUID propUuid = UUID.fromString(propertyIdStr);
                List<Map<String, Object>> propRows = jdbc.queryForList(
                        "SELECT owner_id, name FROM properties WHERE id = ? LIMIT 1", propUuid);
                if (!propRows.isEmpty()) {
                    ownerId = (UUID) propRows.get(0).get("owner_id");
                    if (propRows.get(0).get("name") != null) {
                        propertyName = String.valueOf(propRows.get(0).get("name"));
                    }
                }
            }
        } catch (Exception ignored) {}

        if (ownerId == null) {
            try {
                List<Map<String, Object>> ownerRows = jdbc.queryForList(
                        "SELECT id FROM users WHERE role = 'ROLE_OWNER' ORDER BY created_at ASC LIMIT 1");
                if (!ownerRows.isEmpty()) {
                    ownerId = (UUID) ownerRows.get(0).get("id");
                }
            } catch (Exception ignored) {}
        }

        if (ownerId == null) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", "Property owner not found"));
        }

        UUID issueId = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO owner_maintenance_issues
                (id, owner_id, property_id, property_name, room_number, issue_category, selected_option, description, photos_json, handled_by, priority, status, reported_date)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', NOW())
                """,
                issueId,
                ownerId,
                propertyIdStr,
                propertyName,
                roomNumber,
                issueCategory,
                selectedOption,
                description,
                photosJson,
                "QR Resident Report",
                priority
        );

        return ResponseEntity.ok(Map.of(
                "success", true,
                "id", issueId.toString(),
                "message", "Issue logged successfully"
        ));
    }
}
