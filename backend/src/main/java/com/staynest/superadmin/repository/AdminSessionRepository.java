package com.staynest.superadmin.repository;

import com.staynest.superadmin.entity.AdminSession;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AdminSessionRepository extends JpaRepository<AdminSession, UUID> {
    Optional<AdminSession> findByTokenJti(String tokenJti);
    List<AdminSession> findByAdminIdOrderByCreatedAtDesc(UUID adminId);
}
