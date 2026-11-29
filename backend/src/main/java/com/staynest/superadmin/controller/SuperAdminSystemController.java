package com.staynest.superadmin.controller;

import com.staynest.superadmin.entity.*;
import com.staynest.superadmin.repository.*;
import com.staynest.superadmin.security.AdminPrincipal;
import com.staynest.superadmin.service.SuperAdminAuditService;
import com.staynest.superadmin.service.SuperAdminAuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.lang.management.ManagementFactory;
import java.util.*;

@RestController
@RequestMapping("/api/v1/super-admin/system")
public class SuperAdminSystemController {

    private final JdbcTemplate jdbc;
    private final SystemHealthLogRepository healthLogRepo;
    private final AdminActivityLogRepository auditLogRepo;
    private final SystemSettingRepository settingRepo;
    private final MaintenanceScheduleRepository maintenanceRepo;
    private final AdminUserRepository adminRepo;
    private final PasswordEncoder passwordEncoder;
    private final SuperAdminAuditService auditService;

    public SuperAdminSystemController(
            JdbcTemplate jdbc,
            SystemHealthLogRepository healthLogRepo,
            AdminActivityLogRepository auditLogRepo,
            SystemSettingRepository settingRepo,
            MaintenanceScheduleRepository maintenanceRepo,
            AdminUserRepository adminRepo,
            PasswordEncoder passwordEncoder,
            SuperAdminAuditService auditService) {
        this.jdbc = jdbc;
        this.healthLogRepo = healthLogRepo;
        this.auditLogRepo = auditLogRepo;
        this.settingRepo = settingRepo;
        this.maintenanceRepo = maintenanceRepo;
        this.adminRepo = adminRepo;
        this.passwordEncoder = passwordEncoder;
        this.auditService = auditService;
    }

    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> getSystemHealth() {
        long start = System.currentTimeMillis();
        boolean dbConnected = false;
        String dbVersion = "Unknown";
        try {
            dbVersion = jdbc.queryForObject("SELECT version()", String.class);
            dbConnected = true;
        } catch (Exception ignored) {}
        long dbLatencyMs = System.currentTimeMillis() - start;

        Runtime rt = Runtime.getRuntime();
        long totalMemMb = rt.totalMemory() / (1024 * 1024);
        long freeMemMb = rt.freeMemory() / (1024 * 1024);
        long maxMemMb = rt.maxMemory() / (1024 * 1024);
        long usedMemMb = totalMemMb - freeMemMb;
        long uptimeSeconds = ManagementFactory.getRuntimeMXBean().getUptime() / 1000;

        String maintenanceMode = settingRepo.findById("MAINTENANCE_MODE").map(SystemSetting::getSettingValue).orElse("false");
        String appVersion = settingRepo.findById("APP_VERSION").map(SystemSetting::getSettingValue).orElse("2.4.0");
        String apiVersion = settingRepo.findById("API_VERSION").map(SystemSetting::getSettingValue).orElse("v1.8.0");

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("apiStatus", "UP");
        res.put("databaseStatus", dbConnected ? "CONNECTED" : "DOWN");
        res.put("databaseVersion", dbVersion);
        res.put("databaseLatencyMs", dbLatencyMs);
        res.put("jvmUsedMemoryMb", usedMemMb);
        res.put("jvmMaxMemoryMb", maxMemMb);
        res.put("uptimeSeconds", uptimeSeconds);
        res.put("appVersion", appVersion);
        res.put("apiVersion", apiVersion);
        res.put("maintenanceMode", Boolean.parseBoolean(maintenanceMode));
        res.put("errorLogsCount", healthLogRepo.countByLevel("ERROR"));
        res.put("warnLogsCount", healthLogRepo.countByLevel("WARN"));
        res.put("invoiceFailures", 0);
        res.put("whatsappFailures", 0);
        res.put("webhookFailures", 0);
        res.put("tableStats", jdbc.queryForList("""
                SELECT relname AS "tableName", n_live_tup AS "rowCount"
                FROM pg_stat_user_tables
                ORDER BY n_live_tup DESC
                LIMIT 15
                """));
        return ResponseEntity.ok(res);
    }

    @GetMapping("/logs")
    public ResponseEntity<List<Map<String, Object>>> listSystemLogs(
            @RequestParam(defaultValue = "ALL") String level,
            @RequestParam(defaultValue = "") String module,
            @RequestParam(defaultValue = "") String endpoint,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        List<Object> args = new ArrayList<>();
        if (!"ALL".equalsIgnoreCase(level)) { where.append(" AND level = ? "); args.add(level); }
        if (!module.isBlank()) { where.append(" AND LOWER(module) LIKE ? "); args.add("%" + module.toLowerCase() + "%"); }
        if (!endpoint.isBlank()) { where.append(" AND LOWER(COALESCE(endpoint,'')) LIKE ? "); args.add("%" + endpoint.toLowerCase() + "%"); }
        args.add(size);
        args.add(page * size);

        return ResponseEntity.ok(jdbc.queryForList("""
                SELECT id, level, module, endpoint, owner_id AS "ownerId", status_code AS "statusCode",
                       response_time_ms AS "responseTimeMs", message, created_at AS "createdAt"
                FROM system_health_logs
                """ + where + " ORDER BY created_at DESC LIMIT ? OFFSET ?", args.toArray()));
    }

    @GetMapping("/audit-logs")
    public ResponseEntity<Map<String, Object>> listAuditLogs(
            @RequestParam(defaultValue = "") String action,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size) {
        var pg = action.isBlank()
                ? auditLogRepo.findAllByOrderByCreatedAtDesc(PageRequest.of(page, size))
                : auditLogRepo.findByActionContainingIgnoreCaseOrderByCreatedAtDesc(action.trim(), PageRequest.of(page, size));
        return ResponseEntity.ok(Map.of(
                "items", pg.getContent(),
                "total", pg.getTotalElements(),
                "page", page,
                "size", size
        ));
    }

    @GetMapping("/settings")
    public ResponseEntity<List<SystemSetting>> listSettings() {
        return ResponseEntity.ok(settingRepo.findAll());
    }

    @PutMapping("/settings")
    @Transactional
    public ResponseEntity<?> updateSettings(
            @AuthenticationPrincipal AdminPrincipal actor,
            @RequestBody List<Map<String, String>> updates,
            HttpServletRequest req) {
        for (Map<String, String> u : updates) {
            String key = u.get("settingKey");
            String val = u.get("settingValue");
            if (key != null && val != null) {
                SystemSetting s = settingRepo.findById(key).orElse(new SystemSetting());
                String prev = s.getSettingValue();
                s.setSettingKey(key);
                s.setSettingValue(val);
                if (u.containsKey("category")) s.setCategory(u.get("category"));
                if (u.containsKey("description")) s.setDescription(u.get("description"));
                s.setUpdatedBy(actor.getEmail());
                settingRepo.save(s);
                auditService.log(actor, "SYSTEM_SETTING_UPDATED", "SETTING", key, prev, val, req.getRemoteAddr());
            }
        }
        return ResponseEntity.ok(settingRepo.findAll());
    }

    @GetMapping("/maintenance")
    public ResponseEntity<List<MaintenanceSchedule>> listMaintenance() {
        return ResponseEntity.ok(maintenanceRepo.findAllByOrderByCreatedAtDesc());
    }

    @PostMapping("/maintenance")
    @Transactional
    public ResponseEntity<MaintenanceSchedule> saveMaintenance(
            @AuthenticationPrincipal AdminPrincipal actor,
            @RequestBody MaintenanceSchedule body,
            HttpServletRequest req) {
        body.setCreatedBy(actor.getEmail());
        MaintenanceSchedule saved = maintenanceRepo.save(body);
        SystemSetting mode = settingRepo.findById("MAINTENANCE_MODE").orElse(new SystemSetting());
        mode.setSettingKey("MAINTENANCE_MODE");
        mode.setSettingValue(String.valueOf(saved.isActive()));
        mode.setCategory("SYSTEM");
        mode.setUpdatedBy(actor.getEmail());
        settingRepo.save(mode);
        auditService.log(actor, saved.isActive() ? "MAINTENANCE_ENABLED" : "MAINTENANCE_DISABLED", "MAINTENANCE", saved.getId().toString(), null, saved.getTitle(), req.getRemoteAddr());
        return ResponseEntity.ok(saved);
    }

    // ── ADMIN STAFF & RBAC ──
    @GetMapping("/staff")
    public ResponseEntity<List<Map<String, Object>>> listStaff() {
        return ResponseEntity.ok(adminRepo.findAll().stream().map(SuperAdminAuthService::toAdminDto).toList());
    }

    @PostMapping("/staff")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ResponseEntity<?> createStaff(
            @AuthenticationPrincipal AdminPrincipal actor,
            @RequestBody Map<String, String> body,
            HttpServletRequest req) {
        String email = body.get("email").trim().toLowerCase();
        if (adminRepo.existsByEmailIgnoreCase(email)) {
            return ResponseEntity.badRequest().body(Map.of("message", "Admin email already exists"));
        }
        AdminUser staff = new AdminUser();
        staff.setEmail(email);
        staff.setFullName(body.get("fullName").trim());
        staff.setPasswordHash(passwordEncoder.encode(body.getOrDefault("password", "StayNest@Staff2026")));
        staff.setRole(AdminRole.valueOf(body.getOrDefault("role", "SUPPORT_STAFF")));
        staff.setPermissionsJson(body.getOrDefault("permissionsJson", "[]"));
        staff.setActive(true);
        AdminUser saved = adminRepo.save(staff);
        auditService.log(actor, "ADMIN_STAFF_CREATED", "ADMIN_USER", saved.getId().toString(), null, saved.getEmail() + " (" + saved.getRole() + ")", req.getRemoteAddr());
        return ResponseEntity.ok(SuperAdminAuthService.toAdminDto(saved));
    }

    @PatchMapping("/staff/{id}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ResponseEntity<?> updateStaff(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            @RequestBody Map<String, Object> body,
            HttpServletRequest req) {
        AdminUser staff = adminRepo.findById(id).orElseThrow();
        String prev = staff.getRole().name() + " active=" + staff.isActive();
        if (body.containsKey("role")) staff.setRole(AdminRole.valueOf(String.valueOf(body.get("role"))));
        if (body.containsKey("active")) staff.setActive(Boolean.parseBoolean(String.valueOf(body.get("active"))));
        if (body.containsKey("fullName")) staff.setFullName(String.valueOf(body.get("fullName")));
        if (body.containsKey("permissionsJson")) staff.setPermissionsJson(String.valueOf(body.get("permissionsJson")));
        AdminUser saved = adminRepo.save(staff);
        auditService.log(actor, "ADMIN_STAFF_UPDATED", "ADMIN_USER", id.toString(), prev, saved.getRole().name() + " active=" + saved.isActive(), req.getRemoteAddr());
        return ResponseEntity.ok(SuperAdminAuthService.toAdminDto(saved));
    }
}
