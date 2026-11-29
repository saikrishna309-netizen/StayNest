package com.staynest.superadmin.repository;

import com.staynest.superadmin.entity.AdminUser;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.util.UUID;

public interface AdminUserRepository extends JpaRepository<AdminUser, UUID> {
    Optional<AdminUser> findByEmailIgnoreCase(String email);
    Optional<AdminUser> findByPasswordResetToken(String token);
    boolean existsByEmailIgnoreCase(String email);
}
