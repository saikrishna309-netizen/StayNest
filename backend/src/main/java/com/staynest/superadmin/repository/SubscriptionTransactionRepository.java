package com.staynest.superadmin.repository;

import com.staynest.superadmin.entity.SubscriptionTransaction;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface SubscriptionTransactionRepository extends JpaRepository<SubscriptionTransaction, UUID> {
    Page<SubscriptionTransaction> findAllByOrderByCreatedAtDesc(Pageable pageable);
    Page<SubscriptionTransaction> findByStatusOrderByCreatedAtDesc(String status, Pageable pageable);
    List<SubscriptionTransaction> findByOwnerIdOrderByCreatedAtDesc(UUID ownerId);
}
