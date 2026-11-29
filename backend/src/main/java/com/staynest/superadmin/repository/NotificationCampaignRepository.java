package com.staynest.superadmin.repository;

import com.staynest.superadmin.entity.NotificationCampaign;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface NotificationCampaignRepository extends JpaRepository<NotificationCampaign, UUID> {
    List<NotificationCampaign> findAllByOrderByCreatedAtDesc();
}
