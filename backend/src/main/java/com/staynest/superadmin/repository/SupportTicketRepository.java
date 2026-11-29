package com.staynest.superadmin.repository;

import com.staynest.superadmin.entity.SupportTicket;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface SupportTicketRepository extends JpaRepository<SupportTicket, UUID> {
    Page<SupportTicket> findAllByOrderByUpdatedAtDesc(Pageable pageable);
    List<SupportTicket> findByOwnerIdOrderByUpdatedAtDesc(UUID ownerId);
    long countByStatusIn(List<String> statuses);
}
