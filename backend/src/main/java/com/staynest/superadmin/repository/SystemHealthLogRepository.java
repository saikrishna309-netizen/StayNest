package com.staynest.superadmin.repository;

import com.staynest.superadmin.entity.SystemHealthLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;

public interface SystemHealthLogRepository extends JpaRepository<SystemHealthLog, UUID> {
    Page<SystemHealthLog> findAllByOrderByCreatedAtDesc(Pageable pageable);
    long countByLevel(String level);
}
