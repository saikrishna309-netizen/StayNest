package com.staynest.superadmin.repository;

import com.staynest.superadmin.entity.MaintenanceSchedule;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface MaintenanceScheduleRepository extends JpaRepository<MaintenanceSchedule, UUID> {
    List<MaintenanceSchedule> findAllByOrderByCreatedAtDesc();
}
