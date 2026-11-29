package com.staynest.superadmin.controller;

import com.staynest.superadmin.entity.SupportMessage;
import com.staynest.superadmin.entity.SupportTicket;
import com.staynest.superadmin.repository.SupportMessageRepository;
import com.staynest.superadmin.repository.SupportTicketRepository;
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
@RequestMapping("/api/v1/super-admin/tickets")
public class SuperAdminSupportController {

    private final SupportTicketRepository ticketRepo;
    private final SupportMessageRepository msgRepo;
    private final JdbcTemplate jdbc;
    private final SuperAdminAuditService auditService;

    public SuperAdminSupportController(
            SupportTicketRepository ticketRepo,
            SupportMessageRepository msgRepo,
            JdbcTemplate jdbc,
            SuperAdminAuditService auditService) {
        this.ticketRepo = ticketRepo;
        this.msgRepo = msgRepo;
        this.jdbc = jdbc;
        this.auditService = auditService;
    }

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>> listTickets(
            @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "ALL") String status,
            @RequestParam(defaultValue = "ALL") String priority,
            @RequestParam(defaultValue = "ALL") String category) {
        String like = "%" + search.trim().toLowerCase() + "%";
        StringBuilder where = new StringBuilder(" WHERE (LOWER(st.subject) LIKE ? OR LOWER(st.ticket_number) LIKE ? OR LOWER(COALESCE(u.full_name,'')) LIKE ?) ");
        List<Object> args = new ArrayList<>(List.of(like, like, like));
        if (!"ALL".equalsIgnoreCase(status)) { where.append(" AND st.status = ? "); args.add(status); }
        if (!"ALL".equalsIgnoreCase(priority)) { where.append(" AND st.priority = ? "); args.add(priority); }
        if (!"ALL".equalsIgnoreCase(category)) { where.append(" AND st.category = ? "); args.add(category); }

        return ResponseEntity.ok(jdbc.queryForList("""
                SELECT st.id, st.ticket_number AS "ticketNumber", st.owner_id AS "ownerId",
                       st.category, st.priority, st.status, st.subject, st.description,
                       st.assigned_admin_id AS "assignedAdminId", st.created_at AS "createdAt", st.updated_at AS "updatedAt",
                       u.full_name AS "ownerName", u.email AS "ownerEmail",
                       au.full_name AS "assignedAdminName"
                FROM support_tickets st
                LEFT JOIN users u ON st.owner_id = u.id
                LEFT JOIN admin_users au ON st.assigned_admin_id = au.id
                """ + where + " ORDER BY st.updated_at DESC", args.toArray()));
    }

    @PostMapping
    @Transactional
    public ResponseEntity<SupportTicket> createTicket(
            @AuthenticationPrincipal AdminPrincipal actor,
            @RequestBody Map<String, String> body) {
        SupportTicket t = new SupportTicket();
        t.setTicketNumber("TKT-" + String.valueOf(System.currentTimeMillis()).substring(7));
        if (body.get("ownerId") != null && !body.get("ownerId").isBlank()) {
            t.setOwnerId(UUID.fromString(body.get("ownerId")));
        }
        t.setCategory(body.getOrDefault("category", "GENERAL"));
        t.setPriority(body.getOrDefault("priority", "MEDIUM"));
        t.setStatus("OPEN");
        t.setSubject(body.getOrDefault("subject", "Support Request"));
        t.setDescription(body.getOrDefault("description", ""));
        t.setAssignedAdminId(actor.getId());
        return ResponseEntity.ok(ticketRepo.save(t));
    }

    @GetMapping("/{id}")
    public ResponseEntity<Map<String, Object>> getTicketDetail(@PathVariable UUID id) {
        SupportTicket ticket = ticketRepo.findById(id).orElseThrow();
        List<SupportMessage> messages = msgRepo.findByTicketIdOrderByCreatedAtAsc(id);
        return ResponseEntity.ok(Map.of("ticket", ticket, "messages", messages));
    }

    @PostMapping("/{id}/messages")
    @Transactional
    public ResponseEntity<SupportMessage> addMessage(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            @RequestBody Map<String, Object> body) {
        SupportMessage m = new SupportMessage();
        m.setTicketId(id);
        m.setSenderType("ADMIN");
        m.setSenderId(actor.getId());
        m.setSenderName(actor.getFullName());
        m.setMessage(String.valueOf(body.getOrDefault("message", "")));
        m.setInternalNote(Boolean.parseBoolean(String.valueOf(body.getOrDefault("internalNote", "false"))));
        m.setAttachmentUrl(body.get("attachmentUrl") != null ? String.valueOf(body.get("attachmentUrl")) : null);
        SupportMessage saved = msgRepo.save(m);

        ticketRepo.findById(id).ifPresent(t -> {
            if (!saved.isInternalNote() && "OPEN".equals(t.getStatus())) {
                t.setStatus("IN_PROGRESS");
            }
            ticketRepo.save(t);
        });
        return ResponseEntity.ok(saved);
    }

    @PatchMapping("/{id}/status")
    @Transactional
    public ResponseEntity<?> updateTicketStatus(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            @RequestBody Map<String, String> body,
            HttpServletRequest req) {
        SupportTicket t = ticketRepo.findById(id).orElseThrow();
        String prev = t.getStatus();
        t.setStatus(body.getOrDefault("status", "IN_PROGRESS"));
        if (body.get("assignedAdminId") != null && !body.get("assignedAdminId").isBlank()) {
            t.setAssignedAdminId(UUID.fromString(body.get("assignedAdminId")));
        }
        ticketRepo.save(t);
        auditService.log(actor, "TICKET_STATUS_UPDATED", "SUPPORT_TICKET", id.toString(), prev, t.getStatus(), req.getRemoteAddr());
        return ResponseEntity.ok(t);
    }
}
