package com.staynest.superadmin.repository;

import com.staynest.superadmin.entity.DiscountCoupon;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.util.UUID;

public interface DiscountCouponRepository extends JpaRepository<DiscountCoupon, UUID> {
    Optional<DiscountCoupon> findByCodeIgnoreCase(String code);
}
