package com.staynest.superadmin.service;

import com.staynest.superadmin.entity.AdminActivityLog;
import com.staynest.superadmin.repository.AdminActivityLogRepository;
import com.staynest.superadmin.security.AdminPrincipal;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
public class SuperAdminAuditService {

    private final AdminActivityLogRepository auditRepo;

    public SuperAdminAuditService(AdminActivityLogRepository auditRepo) {
        this.auditRepo = auditRepo;
    }

    public void log(AdminPrincipal actor, String action, String targetType, String targetId, String beforeState, String afterState, String ip) {
        AdminActivityLog entry = new AdminActivityLog();
        entry.setAdminId(actor != null ? actor.getId() : null);
        entry.setAdminEmail(actor != null ? actor.getEmail() : "system@staynests.com");
        entry.setAction(action);
        entry.setTargetType(targetType);
        entry.setTargetId(targetId);
        entry.setBeforeState(beforeState);
        entry.setAfterState(afterState);
        entry.setIpAddress(ip);
        auditRepo.save(entry);
    }

    public void log(UUID adminId, String email, String action, String targetType, String targetId, String beforeState, String afterState, String ip) {
        AdminActivityLog entry = new AdminActivityLog();
        entry.setAdminId(adminId);
        entry.setAdminEmail(email);
        entry.setAction(action);
        entry.setTargetType(targetType);
        entry.setTargetId(targetId);
        entry.setBeforeState(beforeState);
        entry.setAfterState(afterState);
        entry.setIpAddress(ip);
        auditRepo.save(entry);
    }
}
