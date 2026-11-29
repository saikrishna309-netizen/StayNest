package com.staynest.superadmin.repository;

import com.staynest.superadmin.entity.AdminLoginHistory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;

public interface AdminLoginHistoryRepository extends JpaRepository<AdminLoginHistory, UUID> {
    Page<AdminLoginHistory> findAllByOrderByCreatedAtDesc(Pageable pageable);
    Page<AdminLoginHistory> findByAdminIdOrderByCreatedAtDesc(UUID adminId, Pageable pageable);
}
