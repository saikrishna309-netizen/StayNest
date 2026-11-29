package com.staynest.superadmin.repository;

import com.staynest.superadmin.entity.AdminActivityLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;

public interface AdminActivityLogRepository extends JpaRepository<AdminActivityLog, UUID> {
    Page<AdminActivityLog> findAllByOrderByCreatedAtDesc(Pageable pageable);
    Page<AdminActivityLog> findByTargetTypeAndTargetIdOrderByCreatedAtDesc(String targetType, String targetId, Pageable pageable);
    Page<AdminActivityLog> findByActionContainingIgnoreCaseOrderByCreatedAtDesc(String action, Pageable pageable);
}
