package com.staynest.payment.service;

import com.staynest.common.exception.BadRequestException;
import com.staynest.user.entity.User;
import com.staynest.user.entity.UserRole;
import com.staynest.user.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Transactional
class UpiPayProofServiceTest {

    @Autowired
    private UpiPayProofService upiPayProofService;

    @Autowired
    private UserRepository userRepository;

    @Test
    void fullZeroFeeUpiLinkProofRejectResubmitAndApproveFlow() {
        User owner = new User();
        owner.setFullName("Test PG Owner");
        owner.setEmail("upi-test-" + UUID.randomUUID() + "@staynests.com");
        owner.setPhone("9998887766");
        owner.setPasswordHash("hashed-test-pw");
        owner.setRole(UserRole.ROLE_OWNER);
        owner = userRepository.save(owner);

        // 1. Missing UPI should fail cleanly
        UUID ownerId = owner.getId();
        assertThatThrownBy(() -> upiPayProofService.createOrGetPayLink(ownerId, Map.of(
                "tenantId", "t-1",
                "tenantName", "Rohan",
                "amountRupees", 8500
        ))).isInstanceOf(BadRequestException.class);

        // 2. Save payout UPI and create tagged payment link
        upiPayProofService.saveOwnerPayoutProfile(ownerId, Map.of("upiId", "srisai.pg@okaxis"));
        Map<String, Object> link = upiPayProofService.createOrGetPayLink(ownerId, Map.of(
                "tenantId", "t-1",
                "tenantName", "Rohan",
                "tenantPhone", "9876543210",
                "propertyName", "Sri Sai PG",
                "roomLabel", "Room 101 (Bed A)",
                "billingMonth", "December 2026",
                "amountRupees", 8500,
                "breakdown", "Rent ₹8,000, Elec ₹500"
        ));

        String token = String.valueOf(link.get("token"));
        assertThat(token).startsWith("p");
        assertThat(String.valueOf(link.get("payUrl"))).endsWith("/pay/" + token);
        assertThat(String.valueOf(link.get("upiUri"))).contains("pa=srisai.pg%40okaxis").contains("am=8500");

        // 3. Public lookup succeeds cleanly without exposing phone
        Map<String, Object> publicData = upiPayProofService.getPublicPayPageData(token);
        assertThat(publicData.get("status")).isEqualTo("ACTIVE");
        assertThat(publicData.containsKey("tenantPhone")).isFalse();

        // 4. Invalid UTR rejected
        assertThatThrownBy(() -> upiPayProofService.submitPublicUpiProof(token, Map.of(
                "utrNumber", "123",
                "payerUpiApp", "PhonePe"
        ))).isInstanceOf(BadRequestException.class);

        // 5. Submit valid UTR proof
        Map<String, Object> proofRes = upiPayProofService.submitPublicUpiProof(token, Map.of(
                "utrNumber", "435112345678",
                "payerUpiApp", "PhonePe",
                "tenantNote", "Paid on time"
        ));
        assertThat(proofRes.get("status")).isEqualTo("PENDING_APPROVAL");
        UUID proofId = UUID.fromString(String.valueOf(proofRes.get("proofId")));

        // 6. Duplicate UTR blocked
        assertThatThrownBy(() -> upiPayProofService.submitPublicUpiProof(token, Map.of(
                "utrNumber", "435112345678",
                "payerUpiApp", "GPay"
        ))).isInstanceOf(BadRequestException.class);

        // 7. Reject reopens link for corrected UTR submission
        upiPayProofService.rejectProof(ownerId, proofId, Map.of("reason", "Wrong UTR digit"));
        Map<String, Object> afterReject = upiPayProofService.getPublicPayPageData(token);
        assertThat(afterReject.get("status")).isEqualTo("ACTIVE");

        Map<String, Object> resubmitted = upiPayProofService.submitPublicUpiProof(token, Map.of(
                "utrNumber", "435199887766",
                "payerUpiApp", "Google Pay"
        ));
        UUID secondProofId = UUID.fromString(String.valueOf(resubmitted.get("proofId")));

        // 8. Owner approves -> marks link PAID + generates receipt
        Map<String, Object> approved = upiPayProofService.approveProof(ownerId, secondProofId, Map.of());
        assertThat(approved.get("approved")).isEqualTo(true);
        assertThat(String.valueOf(approved.get("receiptNumber"))).startsWith("REC-UPI-");

        Map<String, Object> listed = upiPayProofService.listOwnerProofs(ownerId, "PENDING_APPROVAL");
        assertThat(listed.get("pendingCount")).isEqualTo(0);
        assertThat((List<?>) listed.get("proofs")).isEmpty();

        Map<String, Object> afterApprove = upiPayProofService.getPublicPayPageData(token);
        assertThat(afterApprove.get("status")).isEqualTo("PAID");
    }
}
