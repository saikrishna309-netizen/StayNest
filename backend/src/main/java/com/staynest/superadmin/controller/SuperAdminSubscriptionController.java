package com.staynest.superadmin.controller;

import com.staynest.subscription.service.SubscriptionService;
import com.staynest.superadmin.entity.DiscountCoupon;
import com.staynest.superadmin.repository.DiscountCouponRepository;
import com.staynest.superadmin.security.AdminPrincipal;
import com.staynest.superadmin.service.SuperAdminAuditService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/v1/super-admin")
public class SuperAdminSubscriptionController {

    private final JdbcTemplate jdbc;
    private final DiscountCouponRepository couponRepo;
    private final SuperAdminAuditService auditService;
    private final SubscriptionService subscriptionService;

    public SuperAdminSubscriptionController(
            JdbcTemplate jdbc,
            DiscountCouponRepository couponRepo,
            SuperAdminAuditService auditService,
            SubscriptionService subscriptionService) {
        this.jdbc = jdbc;
        this.couponRepo = couponRepo;
        this.auditService = auditService;
        this.subscriptionService = subscriptionService;
    }

    @GetMapping("/subscriptions/autopay-tracking")
    public ResponseEntity<Map<String, Object>> getAutopayTracking(
            @RequestParam(required = false) String month,
            @RequestParam(defaultValue = "false") boolean sync) {
        if (sync) {
            subscriptionService.syncLiveRazorpaySubscriptions();
        }
        return ResponseEntity.ok(subscriptionService.getAdminAutopayTracking(month));
    }

    @PostMapping("/subscriptions/sync-razorpay")
    public ResponseEntity<Map<String, Object>> syncRazorpayMandates() {
        return ResponseEntity.ok(subscriptionService.syncLiveRazorpaySubscriptions());
    }

    // ── PLANS ──
    @GetMapping("/plans")
    public ResponseEntity<List<Map<String, Object>>> listPlans() {
        return ResponseEntity.ok(jdbc.queryForList("""
                SELECT id, plan_code AS "planCode", name, description,
                       price_monthly_paise AS "priceMonthlyPaise",
                       price_annual_paise AS "priceAnnualPaise",
                       max_properties AS "maxProperties",
                       max_rooms AS "maxRooms",
                       max_beds AS "maxBeds",
                       max_staff_seats AS "maxStaffSeats",
                       trial_days AS "trialDays",
                       duration_days AS "durationDays",
                       features_json AS "featuresJson",
                       reports_access AS "reportsAccess",
                       export_access AS "exportAccess",
                       active, archived
                FROM subscription_plans
                ORDER BY price_monthly_paise ASC
                """));
    }

    @PostMapping("/plans")
    @Transactional
    public ResponseEntity<?> createPlan(
            @AuthenticationPrincipal AdminPrincipal actor,
            @RequestBody Map<String, Object> body,
            HttpServletRequest req) {
        UUID id = UUID.randomUUID();
        String code = String.valueOf(body.getOrDefault("planCode", "PLAN_" + System.currentTimeMillis())).toUpperCase();
        String name = String.valueOf(body.get("name"));
        String desc = String.valueOf(body.getOrDefault("description", ""));
        long monthlyPaise = toLong(body.get("priceMonthlyPaise"), 0L);
        long annualPaise = toLong(body.get("priceAnnualPaise"), monthlyPaise * 10);
        int maxProps = (int) toLong(body.get("maxProperties"), 1);
        int maxRooms = (int) toLong(body.get("maxRooms"), 20);
        int maxBeds = (int) toLong(body.get("maxBeds"), 50);
        int maxStaff = (int) toLong(body.get("maxStaffSeats"), 2);
        int trialDays = (int) toLong(body.get("trialDays"), 14);
        int durationDays = (int) toLong(body.get("durationDays"), 30);
        String featuresJson = String.valueOf(body.getOrDefault("featuresJson", "[]"));
        boolean reports = Boolean.parseBoolean(String.valueOf(body.getOrDefault("reportsAccess", "true")));
        boolean exports = Boolean.parseBoolean(String.valueOf(body.getOrDefault("exportAccess", "false")));

        jdbc.update("""
                INSERT INTO subscription_plans
                (id, plan_code, name, description, price_monthly_paise, price_annual_paise,
                 max_properties, max_rooms, max_beds, max_staff_seats, trial_days, duration_days,
                 features_json, reports_access, export_access, active, archived)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, FALSE)
                """, id, code, name, desc, monthlyPaise, annualPaise, maxProps, maxRooms, maxBeds, maxStaff, trialDays, durationDays, featuresJson, reports, exports);

        auditService.log(actor, "PLAN_CREATED", "SUBSCRIPTION_PLAN", id.toString(), null, name, req.getRemoteAddr());
        return ResponseEntity.ok(Map.of("id", id, "planCode", code, "name", name));
    }

    @PutMapping("/plans/{id}")
    @Transactional
    public ResponseEntity<?> updatePlan(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            @RequestBody Map<String, Object> body,
            HttpServletRequest req) {
        jdbc.update("""
                UPDATE subscription_plans SET
                    name = COALESCE(?, name),
                    description = COALESCE(?, description),
                    price_monthly_paise = COALESCE(?, price_monthly_paise),
                    price_annual_paise = COALESCE(?, price_annual_paise),
                    max_properties = COALESCE(?, max_properties),
                    max_rooms = COALESCE(?, max_rooms),
                    max_beds = COALESCE(?, max_beds),
                    max_staff_seats = COALESCE(?, max_staff_seats),
                    trial_days = COALESCE(?, trial_days),
                    duration_days = COALESCE(?, duration_days),
                    features_json = COALESCE(?, features_json),
                    active = COALESCE(?, active)
                WHERE id = ?
                """,
                body.get("name"),
                body.get("description"),
                body.containsKey("priceMonthlyPaise") ? toLong(body.get("priceMonthlyPaise"), 0L) : null,
                body.containsKey("priceAnnualPaise") ? toLong(body.get("priceAnnualPaise"), 0L) : null,
                body.containsKey("maxProperties") ? (int) toLong(body.get("maxProperties"), 1) : null,
                body.containsKey("maxRooms") ? (int) toLong(body.get("maxRooms"), 10) : null,
                body.containsKey("maxBeds") ? (int) toLong(body.get("maxBeds"), 50) : null,
                body.containsKey("maxStaffSeats") ? (int) toLong(body.get("maxStaffSeats"), 1) : null,
                body.containsKey("trialDays") ? (int) toLong(body.get("trialDays"), 14) : null,
                body.containsKey("durationDays") ? (int) toLong(body.get("durationDays"), 30) : null,
                body.get("featuresJson"),
                body.containsKey("active") ? Boolean.valueOf(String.valueOf(body.get("active"))) : null,
                id);
        auditService.log(actor, "PLAN_UPDATED", "SUBSCRIPTION_PLAN", id.toString(), null, String.valueOf(body.get("name")), req.getRemoteAddr());
        return ResponseEntity.ok(Map.of("id", id, "updated", true));
    }

    @PatchMapping("/plans/{id}/archive")
    @Transactional
    public ResponseEntity<?> archivePlan(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            @RequestBody Map<String, Boolean> body,
            HttpServletRequest req) {
        boolean archived = Boolean.TRUE.equals(body.get("archived"));
        jdbc.update("UPDATE subscription_plans SET archived = ?, active = ? WHERE id = ?", archived, !archived, id);
        auditService.log(actor, archived ? "PLAN_ARCHIVED" : "PLAN_RESTORED", "SUBSCRIPTION_PLAN", id.toString(), null, String.valueOf(archived), req.getRemoteAddr());
        return ResponseEntity.ok(Map.of("id", id, "archived", archived));
    }

    // ── OWNER SUBSCRIPTIONS ──
    @GetMapping("/subscriptions")
    public ResponseEntity<List<Map<String, Object>>> listSubscriptions(
            @RequestParam(defaultValue = "ALL") String status) {
        subscriptionService.syncLiveRazorpaySubscriptionsIfStale();
        String clause = "ALL".equalsIgnoreCase(status) ? "" : " WHERE os.status = ? ";
        Object[] args = "ALL".equalsIgnoreCase(status) ? new Object[]{} : new Object[]{status};
        return ResponseEntity.ok(jdbc.queryForList("""
                SELECT os.id, os.owner_id AS "ownerId", os.plan_id AS "planId",
                       os.status, os.plan_tier AS "planTier", os.autopay_status AS "autopayStatus",
                       os.last_payment_status AS "lastPaymentStatus", os.gateway_subscription_id AS "gatewaySubscriptionId",
                       os.start_date AS "startDate", os.end_date AS "endDate",
                       os.auto_renew AS "autoRenew", os.admin_notes AS "adminNotes", os.created_at AS "createdAt",
                       os.grace_period_days AS "gracePeriodDays", os.is_complimentary AS "isComplimentary",
                       os.complimentary_reason AS "complimentaryReason", os.scheduled_cancel_at AS "scheduledCancelAt",
                       u.full_name AS "ownerName", u.email AS "ownerEmail", u.phone AS "ownerPhone",
                       sp.name AS "planName", sp.plan_code AS "planCode", sp.price_monthly_paise AS "priceMonthlyPaise"
                FROM owner_subscriptions os
                JOIN users u ON os.owner_id = u.id
                JOIN subscription_plans sp ON os.plan_id = sp.id
                """ + clause + """
                ORDER BY os.created_at DESC
                """, args));
    }

    @GetMapping("/subscriptions/adjustments")
    public ResponseEntity<List<Map<String, Object>>> listAdjustments(
            @RequestParam(required = false) UUID ownerId) {
        if (ownerId != null) {
            return ResponseEntity.ok(jdbc.queryForList("""
                    SELECT sa.id, sa.subscription_id AS "subscriptionId", sa.owner_id AS "ownerId",
                           sa.admin_email AS "adminEmail", sa.adjustment_type AS "adjustmentType",
                           sa.reason, sa.before_state AS "beforeState", sa.after_state AS "afterState",
                           sa.created_at AS "createdAt", u.full_name AS "ownerName"
                    FROM subscription_adjustments sa
                    LEFT JOIN users u ON sa.owner_id = u.id
                    WHERE sa.owner_id = ?
                    ORDER BY sa.created_at DESC
                    """, ownerId));
        }
        return ResponseEntity.ok(jdbc.queryForList("""
                SELECT sa.id, sa.subscription_id AS "subscriptionId", sa.owner_id AS "ownerId",
                       sa.admin_email AS "adminEmail", sa.adjustment_type AS "adjustmentType",
                       sa.reason, sa.before_state AS "beforeState", sa.after_state AS "afterState",
                       sa.created_at AS "createdAt", u.full_name AS "ownerName"
                FROM subscription_adjustments sa
                LEFT JOIN users u ON sa.owner_id = u.id
                ORDER BY sa.created_at DESC
                LIMIT 100
                """));
    }

    @PostMapping("/subscriptions/assign")
    @Transactional
    public ResponseEntity<?> assignSubscription(
            @AuthenticationPrincipal AdminPrincipal actor,
            @RequestBody Map<String, Object> body,
            HttpServletRequest req) {
        UUID ownerId = UUID.fromString(String.valueOf(body.get("ownerId")));
        UUID planId = UUID.fromString(String.valueOf(body.get("planId")));
        int days = (int) toLong(body.get("durationDays"), 30);
        String status = String.valueOf(body.getOrDefault("status", "ACTIVE"));
        boolean isComplimentary = Boolean.parseBoolean(String.valueOf(body.getOrDefault("isComplimentary", "false")));
        String compReason = String.valueOf(body.getOrDefault("complimentaryReason", "")).trim();
        String paymentTxnId = body.get("paymentTxnId") != null ? String.valueOf(body.get("paymentTxnId")).trim() : "";
        int graceDays = (int) toLong(body.get("gracePeriodDays"), 3);
        String notes = String.valueOf(body.getOrDefault("notes", "Assigned by Super Admin"));

        Long planPrice = jdbc.queryForObject("SELECT price_monthly_paise FROM subscription_plans WHERE id = ?", Long.class, planId);
        if (planPrice != null && planPrice > 0 && "ACTIVE".equalsIgnoreCase(status) && !isComplimentary && paymentTxnId.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "message", "Paid plan access requires either a verified payment transaction ID or an explicit complimentary entitlement reason."
            ));
        }

        jdbc.update("UPDATE owner_subscriptions SET status = 'REPLACED' WHERE owner_id = ? AND status IN ('ACTIVE','TRIAL','PAUSED')", ownerId);

        UUID subId = UUID.randomUUID();
        LocalDate start = LocalDate.now();
        LocalDate end = body.get("customExpiryDate") != null && !String.valueOf(body.get("customExpiryDate")).isBlank()
                ? LocalDate.parse(String.valueOf(body.get("customExpiryDate")))
                : start.plusDays(days);

        String planTier = "TRIAL".equalsIgnoreCase(status) ? "PRO_TRIAL" : "PRO_ACTIVE";
        jdbc.update("""
                INSERT INTO owner_subscriptions (id, owner_id, plan_id, status, plan_tier, start_date, end_date, auto_renew, admin_notes, grace_period_days, is_complimentary, complimentary_reason, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, TRUE, ?, ?, ?, ?, NOW(), NOW())
                """, subId, ownerId, planId, status, planTier, start, end, notes, graceDays, isComplimentary, isComplimentary ? compReason : null);

        String adjReason = isComplimentary ? ("Complimentary: " + compReason) : notes;
        recordAdjustment(subId, ownerId, actor, "ASSIGN_" + status, adjReason, null, "Plan=" + planId + " End=" + end);
        auditService.log(actor, "SUBSCRIPTION_ASSIGNED", "OWNER_SUBSCRIPTION", subId.toString(), null,
                "Owner=" + ownerId + " Plan=" + planId + " End=" + end + " Comp=" + isComplimentary, req.getRemoteAddr());
        return ResponseEntity.ok(Map.of("id", subId, "status", status, "endDate", end));
    }

    @PostMapping("/subscriptions/send-autopay")
    @Transactional
    public ResponseEntity<?> sendUpiAutoPayRequest(
            @AuthenticationPrincipal AdminPrincipal actor,
            @RequestBody Map<String, Object> body,
            HttpServletRequest req) {
        UUID ownerId = UUID.fromString(String.valueOf(body.get("ownerId")));
        UUID planId = UUID.fromString(String.valueOf(body.get("planId")));
        String upiId = String.valueOf(body.getOrDefault("upiId", "")).trim();
        if (!upiId.contains("@")) {
            return ResponseEntity.badRequest().body(Map.of("message", "Please enter a valid customer UPI ID (e.g. name@okaxis)"));
        }
        Map<String, Object> mandate = subscriptionService.createAutoPayMandate(ownerId, "UPI", planId);
        String gwSubId = String.valueOf(mandate.getOrDefault("subscriptionId", ""));
        jdbc.update("""
                UPDATE owner_subscriptions
                SET plan_id = ?, customer_upi_id = ?, admin_notes = ?
                WHERE owner_id = ? AND gateway_subscription_id = ?
                """, planId, upiId, "Razorpay AutoPay request sent to " + upiId, ownerId, gwSubId);

        recordAdjustment(null, ownerId, actor, "SEND_UPI_AUTOPAY", "Razorpay AutoPay request sent to UPI " + upiId, null, "Mandate=" + gwSubId);
        auditService.log(actor, "RAZORPAY_AUTOPAY_REQUEST_SENT", "OWNER", ownerId.toString(), null, "UPI=" + upiId + " Mandate=" + gwSubId, req.getRemoteAddr());

        Map<String, Object> res = new LinkedHashMap<>(mandate);
        res.put("upiId", upiId);
        res.put("planId", planId);
        return ResponseEntity.ok(res);
    }

    @PatchMapping("/subscriptions/{id}/extend")
    @Transactional
    public ResponseEntity<?> extendSubscription(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            @RequestBody Map<String, Object> body,
            HttpServletRequest req) {
        Map<String, Object> cur = jdbc.queryForMap("SELECT owner_id, end_date, status FROM owner_subscriptions WHERE id = ?", id);
        UUID ownerId = (UUID) cur.get("owner_id");
        String before = "endDate=" + cur.get("end_date") + ", status=" + cur.get("status");
        String reason = String.valueOf(body.getOrDefault("reason", "Manual extension by Super Admin"));

        if (body.get("customExpiryDate") != null && !String.valueOf(body.get("customExpiryDate")).isBlank()) {
            LocalDate customDate = LocalDate.parse(String.valueOf(body.get("customExpiryDate")));
            jdbc.update("UPDATE owner_subscriptions SET end_date = ?, status = 'ACTIVE' WHERE id = ?", customDate, id);
            recordAdjustment(id, ownerId, actor, "CUSTOM_EXPIRY", reason, before, "endDate=" + customDate + ", status=ACTIVE");
            auditService.log(actor, "SUBSCRIPTION_EXTENDED", "OWNER_SUBSCRIPTION", id.toString(), before, "endDate=" + customDate, req.getRemoteAddr());
            return ResponseEntity.ok(Map.of("id", id, "endDate", customDate));
        }

        int extraDays = (int) toLong(body.get("days"), 30);
        jdbc.update("UPDATE owner_subscriptions SET end_date = end_date + (? * INTERVAL '1 day'), status = 'ACTIVE' WHERE id = ?", extraDays, id);
        recordAdjustment(id, ownerId, actor, "EXTEND_" + extraDays + "D", reason, before, "+" + extraDays + " days");
        auditService.log(actor, "SUBSCRIPTION_EXTENDED", "OWNER_SUBSCRIPTION", id.toString(), before, "+" + extraDays + " days", req.getRemoteAddr());
        return ResponseEntity.ok(Map.of("id", id, "extendedDays", extraDays));
    }

    @PatchMapping("/subscriptions/{id}/status")
    @Transactional
    public ResponseEntity<?> updateSubscriptionStatus(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            @RequestBody Map<String, Object> body,
            HttpServletRequest req) {
        Map<String, Object> cur = jdbc.queryForMap("SELECT owner_id, plan_id, status, grace_period_days FROM owner_subscriptions WHERE id = ?", id);
        UUID ownerId = (UUID) cur.get("owner_id");
        String before = "plan=" + cur.get("plan_id") + ", status=" + cur.get("status") + ", grace=" + cur.get("grace_period_days");

        String status = body.get("status") != null ? String.valueOf(body.get("status")) : null;
        UUID newPlanId = body.get("planId") != null && !String.valueOf(body.get("planId")).isBlank()
                ? UUID.fromString(String.valueOf(body.get("planId"))) : null;
        Integer graceDays = body.get("gracePeriodDays") != null ? (int) toLong(body.get("gracePeriodDays"), 3) : null;
        String scheduledCancelAt = body.get("scheduledCancelAt") != null ? String.valueOf(body.get("scheduledCancelAt")) : null;
        String reason = String.valueOf(body.getOrDefault("reason", "Modified by Super Admin"));

        if (newPlanId != null) {
            jdbc.update("UPDATE owner_subscriptions SET plan_id = ?, status = COALESCE(?, status) WHERE id = ?", newPlanId, status, id);
        } else if (graceDays != null) {
            jdbc.update("UPDATE owner_subscriptions SET grace_period_days = ? WHERE id = ?", graceDays, id);
        } else if (scheduledCancelAt != null && !scheduledCancelAt.isBlank()) {
            jdbc.update("UPDATE owner_subscriptions SET scheduled_cancel_at = ?, auto_renew = FALSE WHERE id = ?", LocalDate.parse(scheduledCancelAt), id);
        } else if (status != null) {
            if ("PAUSED".equalsIgnoreCase(status)) {
                jdbc.update("UPDATE owner_subscriptions SET status = 'PAUSED', paused_at = CURRENT_TIMESTAMP WHERE id = ?", id);
            } else if ("CANCELLED".equalsIgnoreCase(status)) {
                jdbc.update("UPDATE owner_subscriptions SET status = 'CANCELLED', cancelled_at = CURRENT_TIMESTAMP, auto_renew = FALSE WHERE id = ?", id);
            } else {
                jdbc.update("UPDATE owner_subscriptions SET status = ? WHERE id = ?", status, id);
            }
        }

        String after = "plan=" + (newPlanId != null ? newPlanId : cur.get("plan_id")) + ", status=" + (status != null ? status : cur.get("status"));
        recordAdjustment(id, ownerId, actor, "STATUS_OR_PLAN_UPDATE", reason, before, after);
        auditService.log(actor, "SUBSCRIPTION_MODIFIED", "OWNER_SUBSCRIPTION", id.toString(), before, after, req.getRemoteAddr());
        return ResponseEntity.ok(Map.of("id", id, "updated", true));
    }

    private void recordAdjustment(UUID subId, UUID ownerId, AdminPrincipal actor, String type, String reason, String before, String after) {
        jdbc.update("""
                INSERT INTO subscription_adjustments (id, subscription_id, owner_id, admin_id, admin_email, adjustment_type, reason, before_state, after_state)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, UUID.randomUUID(), subId, ownerId, actor.getId(), actor.getEmail(), type, reason, before, after);
    }

    // ── COUPONS ──
    @GetMapping("/coupons")
    public ResponseEntity<List<DiscountCoupon>> listCoupons() {
        return ResponseEntity.ok(couponRepo.findAll());
    }

    @PostMapping("/coupons")
    @Transactional
    public ResponseEntity<DiscountCoupon> createCoupon(
            @AuthenticationPrincipal AdminPrincipal actor,
            @RequestBody DiscountCoupon reqBody,
            HttpServletRequest req) {
        reqBody.setCode(reqBody.getCode().trim().toUpperCase());
        DiscountCoupon saved = couponRepo.save(reqBody);
        auditService.log(actor, "COUPON_CREATED", "COUPON", saved.getId().toString(), null, saved.getCode(), req.getRemoteAddr());
        return ResponseEntity.ok(saved);
    }

    @PatchMapping("/coupons/{id}/toggle")
    @Transactional
    public ResponseEntity<DiscountCoupon> toggleCoupon(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            HttpServletRequest req) {
        DiscountCoupon c = couponRepo.findById(id).orElseThrow();
        c.setActive(!c.isActive());
        DiscountCoupon saved = couponRepo.save(c);
        auditService.log(actor, "COUPON_TOGGLED", "COUPON", id.toString(), null, String.valueOf(saved.isActive()), req.getRemoteAddr());
        return ResponseEntity.ok(saved);
    }

    private long toLong(Object v, long def) {
        if (v == null) return def;
        try { return Long.parseLong(String.valueOf(v)); } catch (Exception e) { return def; }
    }
}
