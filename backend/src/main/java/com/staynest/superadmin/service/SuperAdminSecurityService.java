package com.staynest.superadmin.service;

import com.staynest.common.exception.BadRequestException;
import com.staynest.common.exception.UnauthorizedException;
import com.staynest.superadmin.entity.AdminUser;
import com.staynest.superadmin.repository.AdminUserRepository;
import com.staynest.superadmin.security.AdminPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;

@Service
public class SuperAdminSecurityService {

    private final AdminUserRepository adminRepo;
    private final PasswordEncoder passwordEncoder;
    private final ConcurrentHashMap<String, Deque<Long>> rateWindows = new ConcurrentHashMap<>();

    public SuperAdminSecurityService(AdminUserRepository adminRepo, PasswordEncoder passwordEncoder) {
        this.adminRepo = adminRepo;
        this.passwordEncoder = passwordEncoder;
    }

    public void checkRateLimit(String key, int maxRequests, long windowMs) {
        long now = Instant.now().toEpochMilli();
        Deque<Long> q = rateWindows.computeIfAbsent(key, k -> new ConcurrentLinkedDeque<>());
        while (!q.isEmpty() && now - q.peekFirst() > windowMs) {
            q.pollFirst();
        }
        if (q.size() >= maxRequests) {
            throw new BadRequestException("RATE_LIMITED", "Too many requests. Please wait before trying again.");
        }
        q.addLast(now);
    }

    public void verifyReauthPassword(AdminPrincipal actor, String password) {
        if (actor == null || password == null || password.isBlank()) {
            throw new UnauthorizedException("Admin password re-authentication is required for this destructive action.");
        }
        AdminUser admin = adminRepo.findById(actor.getId())
                .orElseThrow(() -> new UnauthorizedException("Admin account not found."));
        if (!passwordEncoder.matches(password, admin.getPasswordHash())) {
            throw new UnauthorizedException("Incorrect admin password for re-authentication.");
        }
    }
}
