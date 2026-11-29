package com.staynest.superadmin.repository;

import com.staynest.superadmin.entity.OwnerAdminNote;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface OwnerAdminNoteRepository extends JpaRepository<OwnerAdminNote, UUID> {
    List<OwnerAdminNote> findByOwnerIdOrderByCreatedAtDesc(UUID ownerId);
}
