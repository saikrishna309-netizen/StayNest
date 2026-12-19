package com.staynest.payment.controller;

import com.staynest.payment.service.UpiPayProofService;
import com.staynest.security.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Direct UPI Pay & Proof Verification", description = "Zero-fee direct UPI pay links, tenant UTR proof submissions, and owner 1-tap verification")
public class UpiPayProofController {

    private final UpiPayProofService upiPayProofService;

    public UpiPayProofController(UpiPayProofService upiPayProofService) {
        this.upiPayProofService = upiPayProofService;
    }

    @GetMapping("/owner/payout-profile")
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN')")
    @Operation(summary = "Get owner's saved UPI & payout details")
    public ResponseEntity<Map<String, Object>> getOwnerPayoutProfile(
            @AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok(upiPayProofService.getOwnerPayoutProfile(currentUser.getId()));
    }

    @PutMapping("/owner/payout-profile")
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN')")
    @Operation(summary = "Save owner's UPI ID and bank payout details")
    public ResponseEntity<Map<String, Object>> saveOwnerPayoutProfile(
            @AuthenticationPrincipal UserPrincipal currentUser,
            @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(upiPayProofService.saveOwnerPayoutProfile(currentUser.getId(), body));
    }

    @PostMapping("/owner/upi-pay-links")
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN')")
    @Operation(summary = "Create or reuse a zero-fee tagged UPI rent payment link for a tenant")
    public ResponseEntity<Map<String, Object>> createPayLink(
            @AuthenticationPrincipal UserPrincipal currentUser,
            @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(upiPayProofService.createOrGetPayLink(currentUser.getId(), body));
    }

    @PostMapping("/owner/upi-pay-links/{token}/send-whatsapp")
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN')")
    @Operation(summary = "Dispatch payment link on WhatsApp and return shareable fallback payload")
    public ResponseEntity<Map<String, Object>> sendPayLinkWhatsApp(
            @AuthenticationPrincipal UserPrincipal currentUser,
            @PathVariable String token,
            @RequestBody(required = false) Map<String, Object> body) {
        return ResponseEntity.ok(upiPayProofService.dispatchPayLinkViaWhatsApp(
                currentUser.getId(), token, body != null ? body : Map.of()));
    }

    @GetMapping("/owner/upi-proofs")
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN')")
    @Operation(summary = "List tenant UPI payment proofs awaiting approval or recently reviewed")
    public ResponseEntity<Map<String, Object>> listOwnerProofs(
            @AuthenticationPrincipal UserPrincipal currentUser,
            @RequestParam(required = false, defaultValue = "ALL") String status) {
        return ResponseEntity.ok(upiPayProofService.listOwnerProofs(currentUser.getId(), status));
    }

    @PostMapping("/owner/upi-proofs/{proofId}/approve")
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN')")
    @Operation(summary = "Approve tenant UPI proof, update rent ledger, and notify tenant")
    public ResponseEntity<Map<String, Object>> approveProof(
            @AuthenticationPrincipal UserPrincipal currentUser,
            @PathVariable UUID proofId,
            @RequestBody(required = false) Map<String, Object> body) {
        return ResponseEntity.ok(upiPayProofService.approveProof(currentUser.getId(), proofId, body));
    }

    @PostMapping("/owner/upi-proofs/{proofId}/reject")
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN')")
    @Operation(summary = "Reject tenant UPI proof and reopen payment link for resubmission")
    public ResponseEntity<Map<String, Object>> rejectProof(
            @AuthenticationPrincipal UserPrincipal currentUser,
            @PathVariable UUID proofId,
            @RequestBody(required = false) Map<String, Object> body) {
        return ResponseEntity.ok(upiPayProofService.rejectProof(currentUser.getId(), proofId, body));
    }

    @GetMapping("/public/pay/{token}")
    @Operation(summary = "Public tenant rent payment details and status lookup")
    public ResponseEntity<Map<String, Object>> getPublicPayPage(@PathVariable String token) {
        return ResponseEntity.ok(upiPayProofService.getPublicPayPageData(token));
    }

    @PostMapping("/public/pay/{token}/proof")
    @Operation(summary = "Public tenant submission of UPI UTR number and optional screenshot")
    public ResponseEntity<Map<String, Object>> submitPublicProof(
            @PathVariable String token,
            @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(upiPayProofService.submitPublicUpiProof(token, body));
    }
}
