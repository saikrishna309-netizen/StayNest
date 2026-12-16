package com.staynest.subscription.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.staynest.common.exception.BadRequestException;
import com.staynest.common.exception.ResourceNotFoundException;
import com.staynest.subscription.dto.CreateOwnerSubscriptionRequest;
import com.staynest.subscription.dto.OwnerSubscriptionResponse;
import com.staynest.subscription.dto.SubscriptionPlanResponse;
import com.staynest.subscription.entity.OwnerSubscription;
import com.staynest.subscription.entity.SubscriptionPlan;
import com.staynest.subscription.repository.OwnerSubscriptionRepository;
import com.staynest.subscription.repository.SubscriptionPlanRepository;
import com.staynest.user.entity.User;
import com.staynest.user.repository.UserRepository;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HexFormat;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.Collectors;

@Service
public class SubscriptionService {

    private static final Logger log = LoggerFactory.getLogger(SubscriptionService.class);
    private static final String RAZORPAY_API_BASE = "https://api.razorpay.com/v1";

    @Value("${staynest.subscription.merchant-upi-id:staynest.subscription@okaxis}")
    private String merchantUpiId;

    @Value("${staynest.subscription.razorpay-key-id:}")
    private String razorpayKeyId;

    @Value("${staynest.subscription.razorpay-key-secret:}")
    private String razorpayKeySecret;

    @Value("${staynest.subscription.razorpay-plan-id:}")
    private String razorpayPlanId;

    @Value("${staynest.subscription.razorpay-webhook-secret:}")
    private String razorpayWebhookSecret;

    private final SubscriptionPlanRepository subscriptionPlanRepository;
    private final OwnerSubscriptionRepository ownerSubscriptionRepository;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    @Autowired(required = false)
    private JdbcTemplate jdbcTemplate;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();
    private final AtomicLong lastRazorpayAutoSyncMs = new AtomicLong(0L);

    public SubscriptionService(SubscriptionPlanRepository subscriptionPlanRepository,
                               OwnerSubscriptionRepository ownerSubscriptionRepository,
                               UserRepository userRepository,
                               ObjectMapper objectMapper) {
        this.subscriptionPlanRepository = subscriptionPlanRepository;
        this.ownerSubscriptionRepository = ownerSubscriptionRepository;
        this.userRepository = userRepository;
        this.objectMapper = objectMapper;
    }

    @PostConstruct
    public void ensureSubscriptionTrackingSchema() {
        if (jdbcTemplate == null) return;
        try {
            jdbcTemplate.execute("ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS payment_method VARCHAR(80)");
            jdbcTemplate.execute("ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS last_payment_status VARCHAR(40)");
            jdbcTemplate.execute("ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS last_payment_error VARCHAR(500)");
            jdbcTemplate.execute("ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS razorpay_order_id VARCHAR(120)");
            jdbcTemplate.execute("ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS razorpay_payment_id VARCHAR(120)");
            jdbcTemplate.execute("ALTER TABLE subscription_transactions ADD COLUMN IF NOT EXISTS payment_method VARCHAR(80)");
            jdbcTemplate.execute("ALTER TABLE subscription_transactions ADD COLUMN IF NOT EXISTS failure_reason VARCHAR(500)");
            jdbcTemplate.execute("ALTER TABLE subscription_transactions ADD COLUMN IF NOT EXISTS razorpay_order_id VARCHAR(120)");
            jdbcTemplate.execute("ALTER TABLE subscription_transactions ADD COLUMN IF NOT EXISTS billing_month VARCHAR(7)");
        } catch (Exception ex) {
            log.warn("Subscription schema auto-sync skipped or partial: {}", ex.getMessage());
        }
    }

    @Transactional(readOnly = true)
    public List<SubscriptionPlanResponse> listPlans() {
        return subscriptionPlanRepository.findByActiveTrue().stream()
                .map(SubscriptionPlanResponse::from)
                .collect(Collectors.toList());
    }

    @Transactional
    public OwnerSubscriptionResponse createOrChangeSubscription(UUID ownerId, CreateOwnerSubscriptionRequest request) {
        SubscriptionPlan plan = subscriptionPlanRepository.findById(request.getPlanId())
                .orElseThrow(() -> new ResourceNotFoundException("Subscription Plan", request.getPlanId()));

        if (jdbcTemplate != null) {
            jdbcTemplate.update("UPDATE owner_subscriptions SET status = 'REPLACED' WHERE owner_id = ? AND status IN ('ACTIVE','TRIAL','PAUSED')", ownerId);
        }

        boolean isYearly = "YEARLY".equalsIgnoreCase(request.getBillingCycle());
        LocalDate start = LocalDate.now();
        LocalDate end = isYearly ? start.plusYears(1) : start.plusMonths(1);

        OwnerSubscription sub = new OwnerSubscription(ownerId, plan.getId(), start, end);
        sub.setAutoRenew(request.isAutoRenew());
        sub.setStatus("ACTIVE");
        sub.setPlanTier("PRO_ACTIVE");

        sub = ownerSubscriptionRepository.save(sub);

        long amount = isYearly
                ? (plan.getPriceAnnualPaise() != null && plan.getPriceAnnualPaise() > 0
                    ? plan.getPriceAnnualPaise()
                    : Math.round(plan.getPriceMonthlyPaise() * 12 * 0.9))
                : plan.getPriceMonthlyPaise();
        if (jdbcTemplate != null && amount > 0) {
            long gst = Math.round((amount * 18.0) / 118.0);
            String invNo = "SN-INV-" + System.currentTimeMillis();
            jdbcTemplate.update("""
                    INSERT INTO subscription_transactions
                    (id, owner_id, subscription_id, plan_id, amount_paise, gst_paise, currency, status, payment_gateway, gateway_txn_id, invoice_number)
                    VALUES (?, ?, ?, ?, ?, ?, 'INR', 'SUCCESS', 'RAZORPAY', ?, ?)
                    """, UUID.randomUUID(), ownerId, sub.getId(), plan.getId(), amount, gst, "app_" + UUID.randomUUID().toString().substring(0, 10), invNo);
        }

        OwnerSubscriptionResponse res = OwnerSubscriptionResponse.from(sub, plan);
        res.setHasFullAccess(true);
        res.setTrialExpired(false);
        res.setTrialDaysLeft(isYearly ? 365L : 30L);
        return res;
    }

    private LocalDate resolveAccountCreatedDate(UUID ownerId) {
        return userRepository.findById(ownerId)
                .map(User::getCreatedAt)
                .map(inst -> inst.atZone(ZoneId.systemDefault()).toLocalDate())
                .orElse(LocalDate.now());
    }

    @Transactional(readOnly = true)
    public OwnerSubscriptionResponse getCurrentSubscription(UUID ownerId) {
        LocalDate today = LocalDate.now();
        LocalDate trialStart = resolveAccountCreatedDate(ownerId);
        LocalDate trialEnd = trialStart.plusDays(30);

        OwnerSubscription sub = ownerSubscriptionRepository.findTopByOwnerIdOrderByCreatedAtDesc(ownerId).orElse(null);
        if (sub != null) {
            String st = sub.getStatus();
            String tier = sub.getPlanTier();
            SubscriptionPlan plan = subscriptionPlanRepository.findById(sub.getPlanId()).orElse(null);

            if ("FAILED".equalsIgnoreCase(st) || "PAST_DUE".equalsIgnoreCase(st)) {
                OwnerSubscriptionResponse res = OwnerSubscriptionResponse.from(sub, plan);
                res.setStatus("FAILED");
                res.setPlanTier("FREE");
                res.setAutopayStatus("FAILED");
                res.setLastPaymentStatus(sub.getLastPaymentStatus() != null ? sub.getLastPaymentStatus() : "FAILED");
                res.setLastPaymentError(sub.getLastPaymentError() != null ? sub.getLastPaymentError() : "Payment failed. Plan was not activated.");
                res.setPaymentActivated(false);
                res.setHasFullAccess(inAccountTrialCheck(trialEnd, today));
                res.setTrialExpired(!inAccountTrialCheck(trialEnd, today));
                res.setTrialDaysLeft(inAccountTrialCheck(trialEnd, today) ? Math.max(1L, ChronoUnit.DAYS.between(today, trialEnd)) : 0L);
                res.setMaxProperties(inAccountTrialCheck(trialEnd, today) ? 2 : 1);
                return res;
            }

            if ("PAUSED".equalsIgnoreCase(st) || "CANCELLED".equalsIgnoreCase(st) || "EXPIRED".equalsIgnoreCase(st) || (plan != null && !plan.isActive())) {
                OwnerSubscriptionResponse res = OwnerSubscriptionResponse.from(sub, plan);
                res.setStatus(plan != null && !plan.isActive() ? "PLAN_DEACTIVATED" : st);
                res.setPlanTier("FREE");
                res.setHasFullAccess(false);
                res.setPaymentActivated(false);
                res.setLastPaymentStatus(sub.getLastPaymentStatus() != null ? sub.getLastPaymentStatus() : "CANCELLED");
                res.setTrialExpired(true);
                res.setTrialDaysLeft(0L);
                res.setMaxProperties(1);
                return res;
            }

            boolean isPaidOrVerified = ("ACTIVE".equalsIgnoreCase(st) || "TRIAL".equalsIgnoreCase(st) || "CANCEL_AT_PERIOD_END".equalsIgnoreCase(st))
                    && ("PRO_TRIAL".equalsIgnoreCase(tier) || "PRO_ACTIVE".equalsIgnoreCase(tier) || "ACTIVE".equalsIgnoreCase(st) || "TRIAL".equalsIgnoreCase(st))
                    && sub.getEndDate() != null
                    && !sub.getEndDate().isBefore(today);

            if (isPaidOrVerified) {
                OwnerSubscriptionResponse res = OwnerSubscriptionResponse.from(sub, plan);
                if (res.getPlanTier() == null || "FREE".equalsIgnoreCase(res.getPlanTier())) {
                    res.setPlanTier("TRIAL".equalsIgnoreCase(st) ? "PRO_TRIAL" : "PRO_ACTIVE");
                }
                res.setHasFullAccess(true);
                res.setPaymentActivated(true);
                if (res.getLastPaymentStatus() == null) {
                    res.setLastPaymentStatus("PRO_ACTIVE".equalsIgnoreCase(res.getPlanTier()) ? "PAID" : "MANDATE_AUTHORIZED");
                }
                res.setTrialEndDate(trialEnd);
                LocalDate billingStart = ("PRO_TRIAL".equalsIgnoreCase(res.getPlanTier()) && trialEnd.isAfter(today))
                        ? trialEnd
                        : sub.getStartDate();
                res.setPlanBillingStartDate(billingStart);
                res.setTrialExpired(false);
                res.setTrialDaysLeft(Math.max(0L, ChronoUnit.DAYS.between(today, sub.getEndDate())));
                return res;
            }
        }

        // Fallback to 30-day account-creation free trial
        boolean inAccountTrial = !today.isAfter(trialEnd);
        long daysLeft = inAccountTrial ? Math.max(1L, ChronoUnit.DAYS.between(today, trialEnd)) : 0L;

        OwnerSubscriptionResponse res = new OwnerSubscriptionResponse();
        res.setOwnerId(ownerId);
        res.setPlanName("StayNests Pro");
        res.setPlanCode("PRO_149");
        res.setStartDate(trialStart);
        res.setEndDate(trialEnd);
        res.setAutoRenew(sub != null && sub.isAutoRenew());
        res.setAutopayStatus(sub != null && sub.getAutopayStatus() != null ? sub.getAutopayStatus() : "NONE");
        res.setGatewaySubscriptionId(sub != null ? sub.getGatewaySubscriptionId() : null);
        res.setPaymentMethod(sub != null ? sub.getPaymentMethod() : null);
        res.setLastPaymentStatus(sub != null ? sub.getLastPaymentStatus() : "NONE");
        res.setLastPaymentError(sub != null ? sub.getLastPaymentError() : null);
        res.setPaymentActivated(false);
        res.setTrialEndDate(trialEnd);
        res.setPlanBillingStartDate(trialEnd);

        if (inAccountTrial) {
            res.setStatus("ACTIVE");
            res.setPlanTier("PRO_TRIAL");
            res.setPlanName("StayNests Pro (Up to 2 Properties)");
            res.setMaxProperties(2);
            res.setHasFullAccess(true);
            res.setTrialExpired(false);
            res.setTrialDaysLeft(daysLeft);
        } else {
            res.setStatus("TRIAL_EXPIRED");
            res.setPlanTier("FREE");
            res.setMaxProperties(1);
            res.setHasFullAccess(false);
            res.setTrialExpired(true);
            res.setTrialDaysLeft(0L);
        }
        return res;
    }

    private boolean inAccountTrialCheck(LocalDate trialEnd, LocalDate today) {
        return !today.isAfter(trialEnd);
    }

    @Transactional(readOnly = true)
    public boolean hasActiveProSubscription(UUID ownerId) {
        return getCurrentSubscription(ownerId).isHasFullAccess();
    }

    private boolean isRazorpayConfigured() {
        return razorpayKeyId != null && !razorpayKeyId.isBlank()
                && razorpayKeySecret != null && !razorpayKeySecret.isBlank();
    }

    private HttpResponse<String> postRazorpaySubscription(
            String planId,
            boolean isYearly,
            UUID ownerId,
            String preferredApp,
            boolean hasRemainingTrial,
            LocalDate today,
            LocalDate trialEnd
    ) throws Exception {
        Map<String, Object> reqBody = new LinkedHashMap<>();
        reqBody.put("plan_id", planId);
        reqBody.put("total_count", isYearly ? 5 : 12);
        reqBody.put("quantity", 1);
        reqBody.put("customer_notify", 1);
        if (hasRemainingTrial) {
            long remainingDays = ChronoUnit.DAYS.between(today, trialEnd);
            reqBody.put("start_at", Instant.now().plus(remainingDays, ChronoUnit.DAYS).getEpochSecond());
        }
        reqBody.put("notes", Map.of(
                "owner_id", ownerId.toString(),
                "preferred_app", preferredApp != null ? preferredApp : "UPI"
        ));

        String jsonBody = objectMapper.writeValueAsString(reqBody);
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(RAZORPAY_API_BASE + "/subscriptions"))
                .header("Authorization", razorpayAuthHeader())
                .header("Content-Type", "application/json")
                .timeout(Duration.ofSeconds(15))
                .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
                .build();
        return httpClient.send(request, HttpResponse.BodyHandlers.ofString());
    }

    private String createRazorpayPlan(SubscriptionPlan plan, boolean isYearly) throws Exception {
        long monthlyPaise = Math.max(plan.getPriceMonthlyPaise(), 100L);
        long amountPaise = isYearly
                ? (plan.getPriceAnnualPaise() != null && plan.getPriceAnnualPaise() > 0
                    ? plan.getPriceAnnualPaise()
                    : Math.round(monthlyPaise * 12 * 0.9))
                : monthlyPaise;
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("name", plan.getName());
        item.put("amount", amountPaise);
        item.put("currency", "INR");
        item.put("description", "StayNests " + plan.getName());

        Map<String, Object> planBody = new LinkedHashMap<>();
        planBody.put("period", isYearly ? "yearly" : "monthly");
        planBody.put("interval", 1);
        planBody.put("item", item);

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(RAZORPAY_API_BASE + "/plans"))
                .header("Authorization", razorpayAuthHeader())
                .header("Content-Type", "application/json")
                .timeout(Duration.ofSeconds(15))
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(planBody)))
                .build();
        HttpResponse<String> resp = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new IllegalStateException("Razorpay plan creation failed (HTTP " + resp.statusCode() + "): " + extractRazorpayError(resp.body()));
        }
        Map<String, Object> parsed = objectMapper.readValue(resp.body(), new TypeReference<>() {});
        return String.valueOf(parsed.get("id"));
    }

    @SuppressWarnings("unchecked")
    private String extractRazorpayError(String body) {
        try {
            Map<String, Object> parsed = objectMapper.readValue(body, new TypeReference<>() {});
            Object err = parsed.get("error");
            if (err instanceof Map<?, ?> errMap && errMap.get("description") != null) {
                return String.valueOf(errMap.get("description"));
            }
        } catch (Exception ignored) {
        }
        return body;
    }

    private String razorpayAuthHeader() {
        String creds = razorpayKeyId.trim() + ":" + razorpayKeySecret.trim();
        return "Basic " + Base64.getEncoder().encodeToString(creds.getBytes(StandardCharsets.UTF_8));
    }

    private String hmacSha256Hex(String data, String secret) throws Exception {
        Mac sha256Hmac = Mac.getInstance("HmacSHA256");
        sha256Hmac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] hash = sha256Hmac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        return HexFormat.of().formatHex(hash);
    }

    @Transactional
    public Map<String, Object> createAutoPayMandate(UUID ownerId, String preferredApp) {
        return createAutoPayMandate(ownerId, preferredApp, null, "MONTHLY");
    }

    @Transactional
    public Map<String, Object> createAutoPayMandate(UUID ownerId, String preferredApp, UUID targetPlanId) {
        return createAutoPayMandate(ownerId, preferredApp, targetPlanId, "MONTHLY");
    }

    @Transactional
    public Map<String, Object> createAutoPayMandate(UUID ownerId, String preferredApp, UUID targetPlanId, String billingCycle) {
        SubscriptionPlan proPlan = (targetPlanId != null
                ? subscriptionPlanRepository.findById(targetPlanId)
                : java.util.Optional.<SubscriptionPlan>empty())
                .or(() -> subscriptionPlanRepository.findByActiveTrue().stream()
                        .filter(p -> p.getPriceMonthlyPaise() >= 14900L || "PRO".equalsIgnoreCase(p.getPlanCode()) || "PRO_149".equalsIgnoreCase(p.getPlanCode()))
                        .findFirst())
                .orElseGet(() -> subscriptionPlanRepository.save(
                        new SubscriptionPlan("PRO_149", "StayNests Pro Plan", 14900L, 999, 9999, 10, true)
                ));

        boolean isYearly = "YEARLY".equalsIgnoreCase(billingCycle)
                || (proPlan.getPlanCode() != null && proPlan.getPlanCode().toUpperCase().contains("YEAR"));
        LocalDate today = LocalDate.now();
        LocalDate trialEnd = resolveAccountCreatedDate(ownerId).plusDays(30);
        boolean hasRemainingTrial = !isYearly && trialEnd.isAfter(today);
        LocalDate nextBilling = hasRemainingTrial ? trialEnd : (isYearly ? today.plusYears(1) : today.plusDays(30));
        String gatewaySubId = "sub_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14);
        String shortUrl = null;
        String gatewayMode = "SANDBOX_FALLBACK";

        if (isRazorpayConfigured()) {
            try {
                String effectiveRzpPlanId = (targetPlanId == null && !isYearly && razorpayPlanId != null && !razorpayPlanId.isBlank())
                        ? razorpayPlanId.trim()
                        : createRazorpayPlan(proPlan, isYearly);

                HttpResponse<String> response = postRazorpaySubscription(effectiveRzpPlanId, isYearly, ownerId, preferredApp, hasRemainingTrial, today, trialEnd);
                if (response.statusCode() == 400 || response.statusCode() == 404) {
                    // Configured fallback plan_id may not exist in the active Razorpay account; auto-create a matching plan and retry once
                    log.warn("Razorpay subscription rejected plan {} ({}): {}. Creating matching Razorpay plan.", effectiveRzpPlanId, response.statusCode(), response.body());
                    effectiveRzpPlanId = createRazorpayPlan(proPlan, isYearly);
                    response = postRazorpaySubscription(effectiveRzpPlanId, isYearly, ownerId, preferredApp, hasRemainingTrial, today, trialEnd);
                }
                if ((response.statusCode() == 400) && hasRemainingTrial) {
                    // Some Razorpay Live UPI AutoPay accounts reject deferred start_at; retry with immediate start
                    log.warn("Razorpay subscription rejected deferred start_at ({}): {}. Retrying without start_at.", response.statusCode(), response.body());
                    response = postRazorpaySubscription(effectiveRzpPlanId, isYearly, ownerId, preferredApp, false, today, trialEnd);
                }

                if (response.statusCode() >= 200 && response.statusCode() < 300) {
                    Map<String, Object> rzpResp = objectMapper.readValue(response.body(), new TypeReference<>() {});
                    if (rzpResp.get("id") != null) {
                        gatewaySubId = String.valueOf(rzpResp.get("id"));
                    }
                    if (rzpResp.get("short_url") != null) {
                        shortUrl = String.valueOf(rzpResp.get("short_url"));
                    }
                    gatewayMode = "RAZORPAY";
                } else {
                    log.error("Razorpay create subscription failed ({}): {}", response.statusCode(), response.body());
                    String detail = extractRazorpayError(response.body());
                    throw new BadRequestException("RAZORPAY_ERROR", "Razorpay subscription failed (HTTP " + response.statusCode() + "): " + detail);
                }
            } catch (BadRequestException ex) {
                throw ex;
            } catch (Exception ex) {
                log.error("Failed to create Razorpay subscription for owner {}", ownerId, ex);
                throw new BadRequestException("RAZORPAY_ERROR", "Unable to initiate Razorpay AutoPay: " + ex.getMessage());
            }
        }

        if (jdbcTemplate != null) {
            try {
                jdbcTemplate.update("UPDATE owner_subscriptions SET status = 'CANCELLED', autopay_status = 'CANCELLED' WHERE owner_id = ? AND status = 'PENDING'", ownerId);
            } catch (Exception ignored) {}
        }

        // Always start in PENDING / FREE until verified by Razorpay callback or webhook
        OwnerSubscription sub = new OwnerSubscription(ownerId, proPlan.getId(), today, nextBilling);
        sub.setStatus("PENDING");
        sub.setPlanTier("FREE");
        sub.setAutopayStatus("PENDING");
        sub.setAutoRenew(true);
        sub.setGatewaySubscriptionId(gatewaySubId);
        sub.setPaymentMethod(preferredApp != null ? preferredApp : "UPI");
        sub.setLastPaymentStatus("PENDING");
        sub.setLastPaymentError(null);
        ownerSubscriptionRepository.save(sub);

        String cleanMerchantUpi = merchantUpiId != null && !merchantUpiId.isBlank()
                ? merchantUpiId.trim()
                : "staynest.subscription@okaxis";
        String tn = URLEncoder.encode("StayNests Pro AutoPay 149/mo", StandardCharsets.UTF_8);
        String pn = URLEncoder.encode("StayNests PG", StandardCharsets.UTF_8);
        String mandateUrl = String.format(
                "upi://mandate?pa=%s&pn=%s&am=149.00&cu=INR&recur=MONTHLY&tr=%s&tn=%s",
                cleanMerchantUpi, pn, gatewaySubId, tn
        );

        long monthlyRupees = Math.max(1L, proPlan.getPriceMonthlyPaise() / 100L);
        long displayRupees = isYearly
                ? (proPlan.getPriceAnnualPaise() != null && proPlan.getPriceAnnualPaise() > 0
                    ? proPlan.getPriceAnnualPaise() / 100L
                    : Math.round(monthlyRupees * 12 * 0.9))
                : monthlyRupees;

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("subscriptionId", gatewaySubId);
        resp.put("plan", "FREE");
        resp.put("planCode", proPlan.getPlanCode());
        resp.put("status", "PENDING");
        resp.put("autopayStatus", "PENDING");
        resp.put("trialAmountRupees", hasRemainingTrial ? 0 : displayRupees);
        resp.put("monthlyAmountRupees", displayRupees);
        resp.put("billingCycle", isYearly ? "YEARLY" : "MONTHLY");
        resp.put("totalCount", 120);
        resp.put("startAt", nextBilling.toString());
        resp.put("nextBillingDate", nextBilling.toString());
        resp.put("shortUrl", shortUrl);
        resp.put("mandateAuthUrl", shortUrl != null ? shortUrl : mandateUrl);
        resp.put("gatewayMode", gatewayMode);
        resp.put("razorpayKeyId", razorpayKeyId != null && !razorpayKeyId.isBlank() ? razorpayKeyId : null);
        resp.put("preferredApp", preferredApp != null ? preferredApp : "PHONEPE");
        return resp;
    }

    @Transactional
    public Map<String, Object> verifyMandate(UUID ownerId, String subscriptionId, String paymentId, String signature) {
        OwnerSubscription sub = (subscriptionId != null && !subscriptionId.isBlank())
                ? ownerSubscriptionRepository.findByGatewaySubscriptionId(subscriptionId.trim())
                    .orElseThrow(() -> new ResourceNotFoundException("Subscription not found: " + subscriptionId))
                : ownerSubscriptionRepository.findTopByOwnerIdOrderByCreatedAtDesc(ownerId)
                    .orElseThrow(() -> new ResourceNotFoundException("No subscription found for owner: " + ownerId));

        if (!sub.getOwnerId().equals(ownerId)) {
            throw new IllegalArgumentException("Subscription does not belong to authenticated owner");
        }

        boolean verified = "ACTIVE".equalsIgnoreCase(sub.getStatus())
                && ("PRO_TRIAL".equalsIgnoreCase(sub.getPlanTier()) || "PRO_ACTIVE".equalsIgnoreCase(sub.getPlanTier()));

        // 1. Verify Razorpay SDK signature if provided
        if (!verified && paymentId != null && !paymentId.isBlank() && signature != null && !signature.isBlank()
                && razorpayKeySecret != null && !razorpayKeySecret.isBlank()) {
            try {
                String expected = hmacSha256Hex(paymentId.trim() + "|" + sub.getGatewaySubscriptionId(), razorpayKeySecret.trim());
                if (expected.equalsIgnoreCase(signature.trim())) {
                    sub.setPlanTier("PRO_TRIAL");
                    sub.setAutopayStatus("ACTIVE");
                    sub.setStatus("ACTIVE");
                    if (sub.getEndDate() == null) {
                        sub.setEndDate(LocalDate.now().plusDays(30));
                    }
                    ownerSubscriptionRepository.save(sub);
                    verified = true;
                } else {
                    throw new IllegalArgumentException("Invalid Razorpay payment signature");
                }
            } catch (IllegalArgumentException ex) {
                throw ex;
            } catch (Exception ex) {
                log.error("Signature verification error for subscription {}", sub.getGatewaySubscriptionId(), ex);
            }
        }

        boolean cancelled = false;
        String paymentStatus = verified ? "PAID" : "PENDING";
        String gatewayStatus = "";

        // 2. Otherwise poll Razorpay Subscriptions API (for hosted short_url checkout)
        if (!verified && isRazorpayConfigured() && sub.getGatewaySubscriptionId() != null) {
            try {
                HttpRequest request = HttpRequest.newBuilder()
                        .uri(URI.create(RAZORPAY_API_BASE + "/subscriptions/" + sub.getGatewaySubscriptionId()))
                        .header("Authorization", razorpayAuthHeader())
                        .timeout(Duration.ofSeconds(15))
                        .GET()
                        .build();

                HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
                if (response.statusCode() >= 200 && response.statusCode() < 300) {
                    Map<String, Object> rzpSub = objectMapper.readValue(response.body(), new TypeReference<>() {});
                    gatewayStatus = String.valueOf(rzpSub.getOrDefault("status", "")).toLowerCase();
                    if ("authenticated".equals(gatewayStatus) || "active".equals(gatewayStatus)) {
                        String resolvedMethod = resolveRazorpayPaymentMethod(paymentId, sub.getGatewaySubscriptionId(), sub.getPaymentMethod());
                        LocalDate razorpayDebitDate = extractRazorpayChargeDate(rzpSub);
                        sub.setPlanTier("active".equals(gatewayStatus) ? "PRO_ACTIVE" : "PRO_TRIAL");
                        sub.setAutopayStatus("ACTIVE");
                        sub.setStatus("ACTIVE");
                        sub.setPaymentMethod(resolvedMethod);
                        sub.setLastPaymentStatus("active".equals(gatewayStatus) ? "PAID" : "MANDATE_AUTHORIZED");
                        sub.setLastPaymentError(null);
                        if (razorpayDebitDate != null) {
                            sub.setEndDate(razorpayDebitDate);
                        } else if (sub.getEndDate() == null) {
                            sub.setEndDate(LocalDate.now().plusDays(30));
                        }
                        ownerSubscriptionRepository.save(sub);
                        verified = true;
                        paymentStatus = sub.getLastPaymentStatus();
                        if ("active".equals(gatewayStatus) || (paymentId != null && !paymentId.isBlank())) {
                            long amt = subscriptionPlanRepository.findById(sub.getPlanId())
                                    .map(SubscriptionPlan::getPriceMonthlyPaise).orElse(14900L);
                            recordSubscriptionTransaction(sub, amt, "SUCCESS",
                                    paymentId != null && !paymentId.isBlank() ? paymentId : sub.getGatewaySubscriptionId(),
                                    resolvedMethod, null);
                        }
                    } else if ("cancelled".equals(gatewayStatus) || "halted".equals(gatewayStatus) || "expired".equals(gatewayStatus)) {
                        boolean isFailed = "halted".equals(gatewayStatus);
                        String failMsg = isFailed
                                ? "Payment failed or halted by bank/Razorpay. Plan was not activated."
                                : "Payment was cancelled before completion. Plan was not activated.";
                        sub.setPlanTier("FREE");
                        sub.setAutopayStatus(isFailed ? "FAILED" : "CANCELLED");
                        sub.setStatus(isFailed ? "FAILED" : "CANCELLED");
                        sub.setAutoRenew(false);
                        sub.setLastPaymentStatus(isFailed ? "FAILED" : "CANCELLED");
                        sub.setLastPaymentError(failMsg);
                        ownerSubscriptionRepository.save(sub);
                        cancelled = true;
                        paymentStatus = isFailed ? "FAILED" : "PAYMENT_NOT_DONE";
                        long amt = subscriptionPlanRepository.findById(sub.getPlanId())
                                .map(SubscriptionPlan::getPriceMonthlyPaise).orElse(14900L);
                        recordSubscriptionTransaction(sub, amt, isFailed ? "FAILED" : "CANCELLED",
                                sub.getGatewaySubscriptionId(), sub.getPaymentMethod(), failMsg);
                    }
                }
            } catch (Exception ex) {
                log.warn("Could not poll Razorpay subscription {}: {}", sub.getGatewaySubscriptionId(), ex.getMessage());
            }
        }

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("verified", verified);
        resp.put("cancelled", cancelled);
        resp.put("paymentReceived", verified && ("active".equals(gatewayStatus) || (paymentId != null && !paymentId.isBlank())));
        resp.put("paymentStatus", paymentStatus);
        resp.put("paymentMethod", sub.getPaymentMethod());
        resp.put("lastPaymentError", sub.getLastPaymentError());
        resp.put("gatewayStatus", gatewayStatus);
        resp.put("subscriptionId", sub.getGatewaySubscriptionId());
        resp.put("plan", verified ? sub.getPlanTier() : "FREE");
        resp.put("status", sub.getStatus());
        resp.put("autopayStatus", sub.getAutopayStatus());
        resp.put("nextBillingDate", sub.getEndDate() != null ? sub.getEndDate().toString() : LocalDate.now().plusDays(30).toString());
        return resp;
    }

    @Transactional
    public Map<String, Object> cancelAutoPay(UUID ownerId) {
        OwnerSubscription sub = ownerSubscriptionRepository.findTopByOwnerIdOrderByCreatedAtDesc(ownerId)
                .orElse(null);

        if (sub == null) {
            Map<String, Object> resp = new LinkedHashMap<>();
            resp.put("subscriptionId", null);
            resp.put("plan", "PRO_TRIAL");
            resp.put("autopayStatus", "CANCELLED");
            resp.put("status", "TRIAL_ACTIVE");
            resp.put("nextBillingDate", resolveAccountCreatedDate(ownerId).plusDays(30).toString());
            return resp;
        }

        // Also cancel in Razorpay if this is a live/test Razorpay subscription ID
        if (isRazorpayConfigured() && sub.getGatewaySubscriptionId() != null
                && sub.getGatewaySubscriptionId().startsWith("sub_")) {
            try {
                String cancelBody = objectMapper.writeValueAsString(Map.of("cancel_at_cycle_end", 1));
                HttpRequest request = HttpRequest.newBuilder()
                        .uri(URI.create(RAZORPAY_API_BASE + "/subscriptions/" + sub.getGatewaySubscriptionId() + "/cancel"))
                        .header("Authorization", razorpayAuthHeader())
                        .header("Content-Type", "application/json")
                        .timeout(Duration.ofSeconds(15))
                        .POST(HttpRequest.BodyPublishers.ofString(cancelBody))
                        .build();
                HttpResponse<String> rzpResp = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
                if (rzpResp.statusCode() >= 400) {
                    log.warn("Razorpay cancel returned HTTP {} for {}: {}", rzpResp.statusCode(), sub.getGatewaySubscriptionId(), rzpResp.body());
                }
            } catch (Exception ex) {
                log.warn("Failed to call Razorpay cancel for {}: {}", sub.getGatewaySubscriptionId(), ex.getMessage());
            }
        }

        sub.setAutoRenew(false);
        sub.setAutopayStatus("CANCELLED");
        if ("PENDING".equalsIgnoreCase(sub.getStatus())) {
            sub.setStatus("CANCELLED");
            sub.setPlanTier("FREE");
        } else {
            sub.setStatus("CANCEL_AT_PERIOD_END");
        }
        ownerSubscriptionRepository.save(sub);

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("subscriptionId", sub.getGatewaySubscriptionId());
        resp.put("plan", sub.getPlanTier() != null ? sub.getPlanTier() : "PRO_TRIAL");
        resp.put("autopayStatus", "CANCELLED");
        resp.put("status", sub.getStatus());
        resp.put("nextBillingDate", sub.getEndDate() != null ? sub.getEndDate().toString() : LocalDate.now().toString());
        return resp;
    }

    @Transactional
    public void handleSubscriptionWebhook(String provider, Map<String, Object> payload) {
        handleSubscriptionWebhook(provider, null, null, payload);
    }

    @Transactional
    public void handleSubscriptionWebhook(String provider, String signature, String rawBody, Map<String, Object> payload) {
        log.info("Processing subscription webhook from provider: {}", provider);

        if (razorpayWebhookSecret != null && !razorpayWebhookSecret.isBlank()) {
            if (signature == null || rawBody == null) {
                throw new IllegalArgumentException("Missing webhook signature or payload");
            }
            try {
                String expected = hmacSha256Hex(rawBody, razorpayWebhookSecret.trim());
                if (!expected.equalsIgnoreCase(signature.trim())) {
                    throw new IllegalArgumentException("Invalid webhook signature");
                }
            } catch (IllegalArgumentException ex) {
                throw ex;
            } catch (Exception ex) {
                throw new IllegalStateException("Webhook signature verification failed", ex);
            }
        }

        if (payload == null && rawBody != null && !rawBody.isBlank()) {
            try {
                payload = objectMapper.readValue(rawBody, new TypeReference<>() {});
            } catch (Exception ex) {
                log.warn("Failed to parse webhook JSON body: {}", ex.getMessage());
                return;
            }
        }

        if (payload == null) return;
        String event = String.valueOf(payload.getOrDefault("event", ""));
        String subId = extractGatewaySubId(payload);
        if (subId == null) return;

        final Map<String, Object> finalPayload = payload;
        ownerSubscriptionRepository.findByGatewaySubscriptionId(subId).ifPresent(sub -> {
            Map<String, Object> payEntity = extractPaymentEntity(finalPayload);
            String whMethod = payEntity != null && payEntity.get("method") != null
                    ? String.valueOf(payEntity.get("method")).toUpperCase()
                    : sub.getPaymentMethod();
            String whPayId = payEntity != null && payEntity.get("id") != null
                    ? String.valueOf(payEntity.get("id"))
                    : sub.getGatewaySubscriptionId();
            String whErr = payEntity != null && payEntity.get("error_description") != null
                    ? String.valueOf(payEntity.get("error_description"))
                    : null;
            long amt = payEntity != null && payEntity.get("amount") instanceof Number n
                    ? n.longValue()
                    : subscriptionPlanRepository.findById(sub.getPlanId()).map(SubscriptionPlan::getPriceMonthlyPaise).orElse(14900L);

            if ("subscription.authenticated".equalsIgnoreCase(event)) {
                Map<String, Object> subEntity = extractSubscriptionEntity(finalPayload);
                LocalDate razorpayDebitDate = extractRazorpayChargeDate(subEntity);
                sub.setPlanTier("PRO_TRIAL");
                sub.setAutopayStatus("ACTIVE");
                sub.setStatus("ACTIVE");
                sub.setPaymentMethod(whMethod);
                sub.setLastPaymentStatus("MANDATE_AUTHORIZED");
                sub.setLastPaymentError(null);
                if (razorpayDebitDate != null) {
                    sub.setEndDate(razorpayDebitDate);
                } else if (sub.getEndDate() == null) {
                    sub.setEndDate(LocalDate.now().plusDays(30));
                }
                ownerSubscriptionRepository.save(sub);
            } else if ("subscription.charged".equalsIgnoreCase(event)) {
                sub.setPlanTier("PRO_ACTIVE");
                sub.setAutopayStatus("ACTIVE");
                sub.setStatus("ACTIVE");
                sub.setPaymentMethod(whMethod);
                sub.setLastPaymentStatus("PAID");
                sub.setLastPaymentError(null);
                sub.setEndDate(LocalDate.now().plusDays(30));
                ownerSubscriptionRepository.save(sub);
                recordSubscriptionTransaction(sub, amt, "SUCCESS", whPayId, whMethod, null);
            } else if ("subscription.halted".equalsIgnoreCase(event) || "payment.failed".equalsIgnoreCase(event)) {
                String reason = whErr != null && !whErr.isBlank() ? whErr : "Payment failed or halted by Razorpay.";
                sub.setPlanTier("FREE");
                sub.setAutopayStatus("FAILED");
                sub.setStatus("FAILED");
                sub.setPaymentMethod(whMethod);
                sub.setLastPaymentStatus("FAILED");
                sub.setLastPaymentError(reason);
                ownerSubscriptionRepository.save(sub);
                recordSubscriptionTransaction(sub, amt, "FAILED", whPayId, whMethod, reason);
            } else if ("subscription.cancelled".equalsIgnoreCase(event)) {
                boolean wasPending = "PENDING".equalsIgnoreCase(sub.getStatus()) || "FREE".equalsIgnoreCase(sub.getPlanTier());
                sub.setAutopayStatus("CANCELLED");
                sub.setAutoRenew(false);
                sub.setStatus(wasPending ? "CANCELLED" : "CANCEL_AT_PERIOD_END");
                if (wasPending) {
                    sub.setPlanTier("FREE");
                    sub.setLastPaymentStatus("CANCELLED");
                    sub.setLastPaymentError("AutoPay setup was cancelled before activation.");
                    recordSubscriptionTransaction(sub, amt, "CANCELLED", whPayId, whMethod, "Cancelled before activation");
                }
                ownerSubscriptionRepository.save(sub);
            }
        });
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listOwnerTransactions(UUID ownerId) {
        if (jdbcTemplate == null) return List.of();
        try {
            return jdbcTemplate.queryForList("""
                    SELECT st.id,
                           st.amount_paise AS "amountPaise",
                           st.currency,
                           st.status,
                           st.payment_gateway AS "paymentGateway",
                           COALESCE(st.payment_method, 'UPI') AS "paymentMethod",
                           st.gateway_txn_id AS "gatewayTxnId",
                           st.razorpay_order_id AS "razorpayOrderId",
                           st.billing_month AS "billingMonth",
                           st.invoice_number AS "invoiceNumber",
                           st.failure_reason AS "failureReason",
                           COALESCE(sp.name, 'StayNests Plan') AS "planName",
                           st.created_at AS "createdAt"
                    FROM subscription_transactions st
                    LEFT JOIN subscription_plans sp ON sp.id = st.plan_id
                    WHERE st.owner_id = ?
                    ORDER BY st.created_at DESC
                    LIMIT 20
                    """, ownerId);
        } catch (Exception ex) {
            log.warn("Could not list subscription transactions for {}: {}", ownerId, ex.getMessage());
            return List.of();
        }
    }

    @Transactional
    public void syncLiveRazorpaySubscriptionsIfStale() {
        if (!isRazorpayConfigured()) return;
        long now = System.currentTimeMillis();
        long prev = lastRazorpayAutoSyncMs.get();
        if (now - prev < 60_000L) return;
        if (lastRazorpayAutoSyncMs.compareAndSet(prev, now)) {
            try {
                syncLiveRazorpaySubscriptions();
            } catch (Exception ex) {
                log.debug("Background Razorpay sync skipped: {}", ex.getMessage());
            }
        }
    }

    private SubscriptionPlan resolveDefaultProPlan(long amountPaiseHint) {
        List<SubscriptionPlan> allPlans = subscriptionPlanRepository.findByActiveTrue();
        if (amountPaiseHint > 0) {
            for (SubscriptionPlan p : allPlans) {
                if (p.getPriceMonthlyPaise() == amountPaiseHint || (p.getPriceAnnualPaise() != null && p.getPriceAnnualPaise() == amountPaiseHint)) {
                    return p;
                }
            }
        }
        return allPlans.stream()
                .filter(p -> "PRO_149".equalsIgnoreCase(p.getPlanCode()) || p.getPriceMonthlyPaise() == 14900L)
                .findFirst()
                .or(() -> allPlans.stream().findFirst())
                .orElseGet(() -> subscriptionPlanRepository.save(
                        new SubscriptionPlan("PRO_149", "StayNests Pro Plan", 14900L, 2, 100, 3, true)
                ));
    }

    private boolean applyRazorpaySubscriptionState(OwnerSubscription sub, Map<String, Object> rzpSub) {
        String gwStatus = String.valueOf(rzpSub.getOrDefault("status", "")).toLowerCase();
        LocalDate debitDate = extractRazorpayChargeDate(rzpSub);
        if ("authenticated".equals(gwStatus)) {
            sub.setPlanTier("PRO_TRIAL");
            sub.setAutopayStatus("ACTIVE");
            sub.setStatus("ACTIVE");
            sub.setAutoRenew(true);
            sub.setLastPaymentStatus("MANDATE_AUTHORIZED");
            sub.setLastPaymentError(null);
            if (debitDate != null) sub.setEndDate(debitDate);
            ownerSubscriptionRepository.save(sub);
            return true;
        } else if ("active".equals(gwStatus)) {
            sub.setPlanTier("PRO_ACTIVE");
            sub.setAutopayStatus("ACTIVE");
            sub.setStatus("ACTIVE");
            sub.setAutoRenew(true);
            sub.setLastPaymentStatus("PAID");
            sub.setLastPaymentError(null);
            if (debitDate != null) sub.setEndDate(debitDate);
            ownerSubscriptionRepository.save(sub);
            return true;
        } else if ("cancelled".equals(gwStatus) || "halted".equals(gwStatus) || "expired".equals(gwStatus)) {
            boolean isFailed = "halted".equals(gwStatus);
            String prevStatus = sub.getStatus();
            sub.setAutopayStatus(isFailed ? "FAILED" : "CANCELLED");
            sub.setAutoRenew(false);
            sub.setStatus(isFailed ? "FAILED" : gwStatus.toUpperCase());
            if (isFailed || "PENDING".equalsIgnoreCase(prevStatus) || "FREE".equalsIgnoreCase(sub.getPlanTier())) {
                sub.setPlanTier("FREE");
            }
            sub.setLastPaymentStatus(isFailed ? "FAILED" : gwStatus.toUpperCase());
            ownerSubscriptionRepository.save(sub);
            return true;
        }
        return false;
    }

    @Transactional
    public Map<String, Object> syncLiveRazorpaySubscriptions() {
        int checked = 0;
        int synced = 0;
        int authenticatedFound = 0;
        if (!isRazorpayConfigured()) {
            return Map.of("configured", false, "checked", 0, "synced", 0, "authenticatedFound", 0);
        }

        Set<String> checkedSubIds = new HashSet<>();

        // 1. Fetch recent subscriptions directly from Razorpay collection so unlinked or stale local rows are discovered too
        try {
            HttpRequest listReq = HttpRequest.newBuilder()
                    .uri(URI.create(RAZORPAY_API_BASE + "/subscriptions?count=50"))
                    .header("Authorization", razorpayAuthHeader())
                    .timeout(Duration.ofSeconds(12))
                    .GET()
                    .build();
            HttpResponse<String> listResp = httpClient.send(listReq, HttpResponse.BodyHandlers.ofString());
            if (listResp.statusCode() >= 200 && listResp.statusCode() < 300) {
                Map<String, Object> body = objectMapper.readValue(listResp.body(), new TypeReference<>() {});
                Object itemsObj = body.get("items");
                if (itemsObj instanceof List<?> rzpItems) {
                    for (Object itemObj : rzpItems) {
                        if (!(itemObj instanceof Map<?, ?> rawMap)) continue;
                        @SuppressWarnings("unchecked")
                        Map<String, Object> rzpSub = (Map<String, Object>) rawMap;
                        String rzpSubId = rzpSub.get("id") != null ? String.valueOf(rzpSub.get("id")) : null;
                        if (rzpSubId == null || !rzpSubId.startsWith("sub_")) continue;
                        checkedSubIds.add(rzpSubId);
                        checked++;

                        String gwStatus = String.valueOf(rzpSub.getOrDefault("status", "")).toLowerCase();
                        OwnerSubscription sub = ownerSubscriptionRepository.findByGatewaySubscriptionId(rzpSubId).orElse(null);
                        if (sub == null && ("authenticated".equals(gwStatus) || "active".equals(gwStatus))) {
                            UUID ownerId = resolveOwnerIdFromRazorpaySub(rzpSub);
                            if (ownerId != null) {
                                SubscriptionPlan plan = resolveDefaultProPlan(0L);
                                LocalDate debitDate = extractRazorpayChargeDate(rzpSub);
                                sub = new OwnerSubscription(ownerId, plan.getId(), LocalDate.now(),
                                        debitDate != null ? debitDate : LocalDate.now().plusDays(30));
                                sub.setGatewaySubscriptionId(rzpSubId);
                                sub.setPaymentMethod("UPI");
                            }
                        }
                        if (sub != null) {
                            if ("authenticated".equals(gwStatus)) authenticatedFound++;
                            if (applyRazorpaySubscriptionState(sub, rzpSub)) synced++;
                        }
                    }
                }
            }
        } catch (Exception ex) {
            log.warn("Razorpay subscriptions collection sync warning: {}", ex.getMessage());
        }

        // 2. Also inspect any older local subscriptions not returned in top 50
        List<OwnerSubscription> candidates = ownerSubscriptionRepository.findAll().stream()
                .filter(s -> s.getGatewaySubscriptionId() != null && s.getGatewaySubscriptionId().startsWith("sub_"))
                .filter(s -> !"REPLACED".equalsIgnoreCase(s.getStatus()))
                .filter(s -> !checkedSubIds.contains(s.getGatewaySubscriptionId()))
                .toList();

        for (OwnerSubscription sub : candidates) {
            checked++;
            try {
                HttpRequest request = HttpRequest.newBuilder()
                        .uri(URI.create(RAZORPAY_API_BASE + "/subscriptions/" + sub.getGatewaySubscriptionId()))
                        .header("Authorization", razorpayAuthHeader())
                        .timeout(Duration.ofSeconds(12))
                        .GET()
                        .build();
                HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
                if (response.statusCode() < 200 || response.statusCode() >= 300) continue;

                Map<String, Object> rzpSub = objectMapper.readValue(response.body(), new TypeReference<>() {});
                String gwStatus = String.valueOf(rzpSub.getOrDefault("status", "")).toLowerCase();
                if ("authenticated".equals(gwStatus)) authenticatedFound++;
                if (applyRazorpaySubscriptionState(sub, rzpSub)) synced++;
            } catch (Exception ex) {
                log.warn("Razorpay sync skipped for {}: {}", sub.getGatewaySubscriptionId(), ex.getMessage());
            }
        }
        return Map.of("configured", true, "checked", checked, "synced", synced, "authenticatedFound", authenticatedFound);
    }

    private UUID resolveOwnerIdFromRazorpaySub(Map<String, Object> rzpSub) {
        try {
            Object notesObj = rzpSub.get("notes");
            if (notesObj instanceof Map<?, ?> notesMap && notesMap.get("owner_id") != null) {
                UUID uid = UUID.fromString(String.valueOf(notesMap.get("owner_id")).trim());
                if (userRepository.existsById(uid)) return uid;
            }
        } catch (Exception ignored) {}
        try {
            Object custIdObj = rzpSub.get("customer_id");
            if (custIdObj != null && !String.valueOf(custIdObj).isBlank() && isRazorpayConfigured()) {
                HttpRequest custReq = HttpRequest.newBuilder()
                        .uri(URI.create(RAZORPAY_API_BASE + "/customers/" + String.valueOf(custIdObj).trim()))
                        .header("Authorization", razorpayAuthHeader())
                        .timeout(Duration.ofSeconds(8))
                        .GET()
                        .build();
                HttpResponse<String> custResp = httpClient.send(custReq, HttpResponse.BodyHandlers.ofString());
                if (custResp.statusCode() >= 200 && custResp.statusCode() < 300) {
                    Map<String, Object> cust = objectMapper.readValue(custResp.body(), new TypeReference<>() {});
                    Object emailObj = cust.get("email");
                    if (emailObj != null && !String.valueOf(emailObj).isBlank()) {
                        var byEmail = userRepository.findByEmail(String.valueOf(emailObj).trim().toLowerCase());
                        if (byEmail.isPresent()) return byEmail.get().getId();
                    }
                    Object contactObj = cust.get("contact");
                    if (contactObj != null) {
                        String digits = String.valueOf(contactObj).replaceAll("[^0-9]", "");
                        String phone10 = digits.length() > 10 ? digits.substring(digits.length() - 10) : digits;
                        if (!phone10.isBlank()) {
                            var byPhone = userRepository.findByPhone(phone10)
                                    .or(() -> userRepository.findByPhone("+91" + phone10));
                            if (byPhone.isPresent()) return byPhone.get().getId();
                        }
                    }
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    @Transactional
    public Map<String, Object> getAdminAutopayTracking(String monthKey) {
        syncLiveRazorpaySubscriptionsIfStale();
        String targetMonth = (monthKey != null && monthKey.matches("^\\d{4}-\\d{2}$"))
                ? monthKey
                : LocalDate.now().toString().substring(0, 7);
        if (jdbcTemplate == null) {
            return Map.of("month", targetMonth, "summary", Map.of(), "owners", List.of(), "upcomingByDate", List.of());
        }
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("""
                SELECT u.id AS "ownerId",
                       u.full_name AS "ownerName",
                       u.phone,
                       u.email,
                       u.created_at AS "accountCreatedAt",
                       os.id AS "subscriptionId",
                       os.status AS "subscriptionStatus",
                       os.plan_tier AS "planTier",
                       os.autopay_status AS "autopayStatus",
                       os.auto_renew AS "autoRenew",
                       os.last_payment_status AS "lastPaymentStatus",
                       os.payment_method AS "mandatePaymentMethod",
                       os.gateway_subscription_id AS "gatewaySubscriptionId",
                       os.start_date AS "startDate",
                       os.end_date AS "nextBillingDate",
                       COALESCE(sp.name, 'Free Trial') AS "planName",
                       COALESCE(sp.plan_code, 'PRO_149') AS "planCode",
                       COALESCE(sp.price_monthly_paise, 0) AS "priceMonthlyPaise",
                       COALESCE(sp.price_annual_paise, 0) AS "priceAnnualPaise",
                       st.status AS "monthTxnStatus",
                       st.amount_paise AS "monthTxnAmountPaise",
                       COALESCE(st.payment_method, os.payment_method) AS "paymentMethod",
                       st.gateway_txn_id AS "razorpayPaymentId",
                       st.razorpay_order_id AS "razorpayOrderId",
                       st.failure_reason AS "failureReason",
                       st.created_at AS "lastChargedAt"
                FROM users u
                LEFT JOIN LATERAL (
                    SELECT * FROM owner_subscriptions s
                    WHERE s.owner_id = u.id AND COALESCE(s.status, '') <> 'REPLACED'
                    ORDER BY CASE WHEN s.status IN ('ACTIVE','TRIAL','CANCEL_AT_PERIOD_END') THEN 0 ELSE 1 END, s.created_at DESC
                    LIMIT 1
                ) os ON true
                LEFT JOIN subscription_plans sp ON sp.id = os.plan_id
                LEFT JOIN LATERAL (
                    SELECT * FROM subscription_transactions t
                    WHERE t.owner_id = u.id AND t.billing_month = ?
                    ORDER BY t.created_at DESC
                    LIMIT 1
                ) st ON true
                WHERE u.role = 'ROLE_OWNER'
                ORDER BY COALESCE(os.end_date, DATE '2099-12-31') ASC, u.created_at DESC
                """, targetMonth);

        int paidCount = 0;
        int failedOrNotPaidCount = 0;
        int cancelledCount = 0;
        int trialCount = 0;
        int autopayActiveCount = 0;
        int authenticatedCount = 0;
        int activePaidRecurringCount = 0;
        long authenticatedAmountPaise = 0L;
        long activePaidRecurringPaise = 0L;
        long expectedNextMonthPaise = 0L;
        long collectedThisMonthPaise = 0L;

        Map<String, List<Map<String, Object>>> debitScheduleMap = new TreeMap<>();

        for (Map<String, Object> row : rows) {
            String txnStatus = row.get("monthTxnStatus") != null ? String.valueOf(row.get("monthTxnStatus")) : "";
            String subStatus = row.get("subscriptionStatus") != null ? String.valueOf(row.get("subscriptionStatus")) : "";
            String planTier = row.get("planTier") != null ? String.valueOf(row.get("planTier")) : "";
            String lastPayStatus = row.get("lastPaymentStatus") != null ? String.valueOf(row.get("lastPaymentStatus")) : "";
            String autopay = row.get("autopayStatus") != null ? String.valueOf(row.get("autopayStatus")) : "NONE";
            long monthlyPaise = row.get("priceMonthlyPaise") instanceof Number n ? n.longValue() : 0L;
            long txnAmountPaise = row.get("monthTxnAmountPaise") instanceof Number n ? n.longValue() : 0L;

            if ("ACTIVE".equalsIgnoreCase(autopay)) {
                autopayActiveCount++;
            }

            // Compute 30-day account-creation trial end date
            Object createdObj = row.get("accountCreatedAt");
            LocalDate trialEndDate = LocalDate.now().plusDays(30);
            if (createdObj instanceof java.sql.Timestamp ts) {
                trialEndDate = ts.toInstant().atZone(ZoneId.systemDefault()).toLocalDate().plusDays(30);
            } else if (createdObj instanceof Instant inst) {
                trialEndDate = inst.atZone(ZoneId.systemDefault()).toLocalDate().plusDays(30);
            }
            row.put("trialEndDate", trialEndDate.toString());
            row.put("autopayActivated", "ACTIVE".equalsIgnoreCase(autopay));

            boolean isAuthenticatedMandate = "ACTIVE".equalsIgnoreCase(autopay)
                    && ("ACTIVE".equalsIgnoreCase(subStatus) || "TRIAL".equalsIgnoreCase(subStatus))
                    && ("PRO_TRIAL".equalsIgnoreCase(planTier) || "MANDATE_AUTHORIZED".equalsIgnoreCase(lastPayStatus));
            boolean isActivePaidRecurring = "ACTIVE".equalsIgnoreCase(autopay)
                    && "ACTIVE".equalsIgnoreCase(subStatus)
                    && "PRO_ACTIVE".equalsIgnoreCase(planTier)
                    && !"MANDATE_AUTHORIZED".equalsIgnoreCase(lastPayStatus);

            String nextDebitDateStr = row.get("nextBillingDate") != null
                    ? String.valueOf(row.get("nextBillingDate"))
                    : (isAuthenticatedMandate ? trialEndDate.toString() : null);

            long expectedDebitPaise = 0L;
            if (isAuthenticatedMandate) {
                authenticatedCount++;
                authenticatedAmountPaise += monthlyPaise;
                expectedDebitPaise = monthlyPaise;
            } else if (isActivePaidRecurring) {
                activePaidRecurringCount++;
                activePaidRecurringPaise += monthlyPaise;
                expectedDebitPaise = monthlyPaise;
            }
            expectedNextMonthPaise += expectedDebitPaise;

            row.put("authenticated", isAuthenticatedMandate);
            row.put("nextDebitDate", nextDebitDateStr);
            row.put("expectedDebitPaise", expectedDebitPaise);

            if ((isAuthenticatedMandate || isActivePaidRecurring) && nextDebitDateStr != null && expectedDebitPaise > 0) {
                debitScheduleMap.computeIfAbsent(nextDebitDateStr, k -> new ArrayList<>()).add(Map.of(
                        "ownerId", row.get("ownerId"),
                        "ownerName", row.get("ownerName") != null ? row.get("ownerName") : "Owner",
                        "phone", row.get("phone") != null ? row.get("phone") : "",
                        "planName", row.get("planName"),
                        "stage", isAuthenticatedMandate ? "AUTHENTICATED" : "ACTIVE_PAID",
                        "amountPaise", expectedDebitPaise
                ));
            }

            boolean paidForMonth = "SUCCESS".equalsIgnoreCase(txnStatus);
            if (paidForMonth) {
                collectedThisMonthPaise += (txnAmountPaise > 0 ? txnAmountPaise : monthlyPaise);
            }

            String computedStatus;
            if (isAuthenticatedMandate) {
                computedStatus = "AUTHENTICATED";
                trialCount++;
            } else if (paidForMonth || isActivePaidRecurring) {
                computedStatus = "PAID";
                paidCount++;
            } else if ("CANCELLED".equalsIgnoreCase(subStatus) || "CANCEL_AT_PERIOD_END".equalsIgnoreCase(subStatus) || "CANCELLED".equalsIgnoreCase(autopay)) {
                computedStatus = "CANCELLED";
                cancelledCount++;
            } else if ("FAILED".equalsIgnoreCase(txnStatus) || "FAILED".equalsIgnoreCase(subStatus) || "PAST_DUE".equalsIgnoreCase(subStatus)) {
                computedStatus = "FAILED";
                failedOrNotPaidCount++;
            } else if (row.get("subscriptionId") == null) {
                computedStatus = "IN_FREE_TRIAL_NO_AUTOPAY";
                trialCount++;
            } else {
                computedStatus = "NOT_PAID_YET";
                failedOrNotPaidCount++;
            }
            row.put("paidForMonth", paidForMonth);
            row.put("monthPaymentStatus", computedStatus);
        }

        List<Map<String, Object>> upcomingByDate = new ArrayList<>();
        for (Map.Entry<String, List<Map<String, Object>>> entry : debitScheduleMap.entrySet()) {
            long totalForDate = entry.getValue().stream()
                    .mapToLong(o -> ((Number) o.get("amountPaise")).longValue())
                    .sum();
            upcomingByDate.add(Map.of(
                    "date", entry.getKey(),
                    "count", entry.getValue().size(),
                    "totalPaise", totalForDate,
                    "owners", entry.getValue()
            ));
        }

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalOwners", rows.size());
        summary.put("paidCount", paidCount);
        summary.put("autopayActiveCount", autopayActiveCount);
        summary.put("authenticatedCount", authenticatedCount);
        summary.put("authenticatedAmountPaise", authenticatedAmountPaise);
        summary.put("activePaidRecurringCount", activePaidRecurringCount);
        summary.put("activePaidRecurringPaise", activePaidRecurringPaise);
        summary.put("expectedNextMonthPaise", expectedNextMonthPaise);
        summary.put("collectedThisMonthPaise", collectedThisMonthPaise);
        summary.put("notPaidOrFailedCount", failedOrNotPaidCount);
        summary.put("cancelledCount", cancelledCount);
        summary.put("trialCount", trialCount);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("month", targetMonth);
        out.put("summary", summary);
        out.put("owners", rows);
        out.put("upcomingByDate", upcomingByDate);
        return out;
    }

    private void recordSubscriptionTransaction(OwnerSubscription sub, long amountPaise, String status, String txnId, String method, String failureReason) {
        if (jdbcTemplate == null) return;
        try {
            if (txnId != null && !txnId.isBlank()) {
                Integer existing = jdbcTemplate.queryForObject(
                        "SELECT COUNT(*) FROM subscription_transactions WHERE gateway_txn_id = ? AND status = ?",
                        Integer.class, txnId, status);
                if (existing != null && existing > 0) return;
            }
            long gst = "SUCCESS".equalsIgnoreCase(status) ? Math.round((amountPaise * 18.0) / 118.0) : 0L;
            String invNo = "SN-INV-" + System.currentTimeMillis();
            String billingMonth = LocalDate.now().toString().substring(0, 7);
            String orderId = "order_sub_" + (sub.getGatewaySubscriptionId() != null ? sub.getGatewaySubscriptionId() : UUID.randomUUID().toString().substring(0, 8));
            jdbcTemplate.update("""
                    INSERT INTO subscription_transactions
                    (id, owner_id, subscription_id, plan_id, amount_paise, gst_paise, currency, status, payment_gateway, payment_method, gateway_txn_id, razorpay_order_id, billing_month, invoice_number, failure_reason)
                    VALUES (?, ?, ?, ?, ?, ?, 'INR', ?, 'RAZORPAY', ?, ?, ?, ?, ?, ?)
                    """, UUID.randomUUID(), sub.getOwnerId(), sub.getId(), sub.getPlanId(), amountPaise, gst, status,
                    method != null ? method : "UPI", txnId, orderId, billingMonth, invNo, failureReason);
        } catch (Exception ex) {
            log.warn("Could not record subscription transaction: {}", ex.getMessage());
        }
    }

    private String resolveRazorpayPaymentMethod(String paymentId, String subscriptionId, String fallback) {
        if (!isRazorpayConfigured()) return fallback != null ? fallback : "UPI";
        try {
            if (paymentId != null && !paymentId.isBlank()) {
                HttpRequest req = HttpRequest.newBuilder()
                        .uri(URI.create(RAZORPAY_API_BASE + "/payments/" + paymentId.trim()))
                        .header("Authorization", razorpayAuthHeader())
                        .timeout(Duration.ofSeconds(10))
                        .GET()
                        .build();
                HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
                if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                    Map<String, Object> pay = objectMapper.readValue(resp.body(), new TypeReference<>() {});
                    if (pay.get("method") != null) {
                        return String.valueOf(pay.get("method")).toUpperCase();
                    }
                }
            }
        } catch (Exception ignored) {}
        return fallback != null ? fallback : "UPI";
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> extractPaymentEntity(Map<String, Object> payload) {
        try {
            Object pObj = payload.get("payload");
            if (pObj instanceof Map<?, ?> pMap) {
                Object payWrap = pMap.get("payment");
                if (payWrap instanceof Map<?, ?> pwMap && pwMap.get("entity") instanceof Map<?, ?> eMap) {
                    return (Map<String, Object>) eMap;
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> extractSubscriptionEntity(Map<String, Object> payload) {
        try {
            Object pObj = payload != null ? payload.get("payload") : null;
            if (pObj instanceof Map<?, ?> pMap) {
                Object subWrap = pMap.get("subscription");
                if (subWrap instanceof Map<?, ?> sMap && sMap.get("entity") instanceof Map<?, ?> eMap) {
                    return (Map<String, Object>) eMap;
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    private LocalDate extractRazorpayChargeDate(Map<String, Object> rzpSub) {
        if (rzpSub == null) return null;
        for (String key : List.of("charge_at", "current_end", "start_at")) {
            Object raw = rzpSub.get(key);
            if (raw instanceof Number n && n.longValue() > 0) {
                return Instant.ofEpochSecond(n.longValue())
                        .atZone(ZoneId.of("Asia/Kolkata"))
                        .toLocalDate();
            }
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    private String extractGatewaySubId(Map<String, Object> payload) {
        if (payload.get("subscription_id") != null) {
            return String.valueOf(payload.get("subscription_id"));
        }
        Object pObj = payload.get("payload");
        if (pObj instanceof Map<?, ?> pMap) {
            Object subWrap = pMap.get("subscription");
            if (subWrap instanceof Map<?, ?> sMap) {
                Object entity = sMap.get("entity");
                if (entity instanceof Map<?, ?> eMap && eMap.get("id") != null) {
                    return String.valueOf(eMap.get("id"));
                }
            }
        }
        return null;
    }
}

