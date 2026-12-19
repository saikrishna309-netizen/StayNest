package com.staynest.payment.service;

import com.staynest.auth.service.WhatsAppService;
import com.staynest.common.exception.BadRequestException;
import com.staynest.common.exception.ForbiddenException;
import com.staynest.common.exception.ResourceNotFoundException;
import com.staynest.owner.entity.OwnerProfile;
import com.staynest.owner.repository.OwnerProfileRepository;
import com.staynest.rent.dto.RecordRentPaymentRequest;
import com.staynest.rent.service.TenantFinanceService;
import com.staynest.tenant.repository.TenantRepository;
import com.staynest.user.entity.User;
import com.staynest.user.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.text.NumberFormat;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Pattern;

@Service
public class UpiPayProofService {

    private static final Logger log = LoggerFactory.getLogger(UpiPayProofService.class);
    private static final Pattern UPI_PATTERN = Pattern.compile("^[a-zA-Z0-9.\\-_]{2,256}@[a-zA-Z]{2,64}$");
    private static final Pattern UTR_PATTERN = Pattern.compile("^[A-Za-z0-9]{6,35}$");
    private static final String TOKEN_CHARS = "abcdefghjkmnpqrstuvwxyz23456789";
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int MAX_SCREENSHOT_CHARS = 2_600_000;

    private final JdbcTemplate jdbc;
    private final OwnerProfileRepository ownerProfileRepository;
    private final UserRepository userRepository;
    private final TenantRepository tenantRepository;
    private final TenantFinanceService tenantFinanceService;
    private final WhatsAppService whatsAppService;

    @Value("${staynest.web.public-base-url:https://staynests.com}")
    private String publicWebBaseUrl;

    private volatile boolean schemaInitialized = false;

    public UpiPayProofService(
            JdbcTemplate jdbc,
            OwnerProfileRepository ownerProfileRepository,
            UserRepository userRepository,
            TenantRepository tenantRepository,
            TenantFinanceService tenantFinanceService,
            WhatsAppService whatsAppService) {
        this.jdbc = jdbc;
        this.ownerProfileRepository = ownerProfileRepository;
        this.userRepository = userRepository;
        this.tenantRepository = tenantRepository;
        this.tenantFinanceService = tenantFinanceService;
        this.whatsAppService = whatsAppService;
    }

    private void ensureSchemaReady() {
        if (schemaInitialized) return;
        synchronized (this) {
            if (schemaInitialized) return;
            try {
                jdbc.execute("""
                        CREATE TABLE IF NOT EXISTS rent_pay_links (
                            id UUID PRIMARY KEY,
                            token VARCHAR(32) NOT NULL UNIQUE,
                            owner_id UUID NOT NULL,
                            tenant_id VARCHAR(120) NOT NULL,
                            property_id VARCHAR(120),
                            property_name VARCHAR(200) NOT NULL,
                            owner_name VARCHAR(150),
                            tenant_name VARCHAR(150) NOT NULL,
                            tenant_phone VARCHAR(30),
                            room_label VARCHAR(100),
                            billing_month VARCHAR(30),
                            amount_paise BIGINT NOT NULL,
                            breakdown TEXT,
                            upi_id VARCHAR(120) NOT NULL,
                            status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
                            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
                        )
                        """);
                jdbc.execute("""
                        CREATE TABLE IF NOT EXISTS rent_upi_proofs (
                            id UUID PRIMARY KEY,
                            pay_link_id UUID,
                            token VARCHAR(32),
                            owner_id UUID NOT NULL,
                            tenant_id VARCHAR(120) NOT NULL,
                            property_id VARCHAR(120),
                            property_name VARCHAR(200),
                            tenant_name VARCHAR(150) NOT NULL,
                            tenant_phone VARCHAR(30),
                            room_label VARCHAR(100),
                            billing_month VARCHAR(30),
                            amount_paise BIGINT NOT NULL,
                            utr_number VARCHAR(64) NOT NULL,
                            payer_upi_app VARCHAR(40),
                            screenshot_data TEXT,
                            tenant_note TEXT,
                            status VARCHAR(30) NOT NULL DEFAULT 'PENDING_APPROVAL',
                            rejection_reason TEXT,
                            receipt_number VARCHAR(64),
                            reviewed_at TIMESTAMPTZ,
                            submitted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
                        )
                        """);
                schemaInitialized = true;
            } catch (Exception e) {
                log.warn("Could not verify rent_pay_links/rent_upi_proofs tables: {}", e.getMessage());
            }
        }
    }

    public Map<String, Object> getOwnerPayoutProfile(UUID ownerId) {
        User owner = userRepository.findById(ownerId).orElse(null);
        OwnerProfile profile = ownerProfileRepository.findByUserId(ownerId).orElse(null);
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("upiId", profile != null && profile.getPayoutUpi() != null ? profile.getPayoutUpi() : "");
        res.put("businessName", profile != null && profile.getBusinessName() != null
                ? profile.getBusinessName()
                : (owner != null && owner.getFullName() != null ? owner.getFullName() : ""));
        res.put("bankAccountNumber", profile != null && profile.getBankAccountNumber() != null ? profile.getBankAccountNumber() : "");
        res.put("bankIfsc", profile != null && profile.getBankIfsc() != null ? profile.getBankIfsc() : "");
        return res;
    }

    @Transactional
    public Map<String, Object> saveOwnerPayoutProfile(UUID ownerId, Map<String, Object> body) {
        String upiId = str(body.get("upiId"));
        if (!upiId.isEmpty() && !UPI_PATTERN.matcher(upiId).matches()) {
            throw new BadRequestException("INVALID_UPI_ID", "Enter a valid UPI ID (e.g. name@okaxis or owner@ybl).");
        }
        User owner = userRepository.findById(ownerId)
                .orElseThrow(() -> new ResourceNotFoundException("User", ownerId));

        OwnerProfile profile = ownerProfileRepository.findByUserId(ownerId)
                .orElseGet(() -> new OwnerProfile(ownerId, owner.getFullName()));

        if (body.containsKey("upiId")) {
            profile.setPayoutUpi(upiId);
        }
        String businessName = str(body.get("businessName"));
        if (!businessName.isEmpty()) {
            profile.setBusinessName(businessName);
        }
        if (body.containsKey("bankAccountNumber")) {
            profile.setBankAccountNumber(str(body.get("bankAccountNumber")));
        }
        if (body.containsKey("bankIfsc")) {
            profile.setBankIfsc(str(body.get("bankIfsc")).toUpperCase(Locale.ROOT));
        }
        ownerProfileRepository.save(profile);
        return getOwnerPayoutProfile(ownerId);
    }

    @Transactional
    public Map<String, Object> createOrGetPayLink(UUID ownerId, Map<String, Object> body) {
        ensureSchemaReady();

        User owner = userRepository.findById(ownerId)
                .orElseThrow(() -> new ResourceNotFoundException("User", ownerId));
        OwnerProfile profile = ownerProfileRepository.findByUserId(ownerId).orElse(null);

        String requestedUpi = str(body.get("upiId"));
        String ownerSavedUpi = profile != null ? str(profile.getPayoutUpi()) : "";
        String effectiveUpi = !requestedUpi.isEmpty() ? requestedUpi : ownerSavedUpi;

        if (effectiveUpi.isEmpty() || !UPI_PATTERN.matcher(effectiveUpi).matches()) {
            throw new BadRequestException(
                    "OWNER_UPI_REQUIRED",
                    "Please add your valid UPI ID in Profile -> Payout Settings before creating a rent pay link."
            );
        }

        // Persist valid UPI ID back to owner_profiles so future sessions always remember it
        if (!effectiveUpi.equals(ownerSavedUpi)) {
            OwnerProfile toSave = profile != null ? profile : new OwnerProfile(ownerId, owner.getFullName());
            toSave.setPayoutUpi(effectiveUpi);
            ownerProfileRepository.save(toSave);
        }

        String tenantId = str(body.get("tenantId"));
        String tenantName = str(body.get("tenantName"));
        if (tenantId.isEmpty() || tenantName.isEmpty()) {
            throw new BadRequestException("TENANT_REQUIRED", "Tenant ID and name are required.");
        }

        long amountPaise = resolveAmountPaise(body);
        if (amountPaise <= 0) {
            throw new BadRequestException("AMOUNT_REQUIRED", "Pending due amount must be greater than ₹0.");
        }

        String propertyId = str(body.get("propertyId"));
        String propertyName = resolveCleanPropertyName(ownerId, tenantId, propertyId, str(body.get("propertyName")));
        String ownerName = !str(body.get("ownerName")).isEmpty()
                ? str(body.get("ownerName"))
                : (owner.getFullName() != null && !owner.getFullName().isBlank() ? owner.getFullName().trim() : propertyName);
        String tenantPhone = str(body.get("tenantPhone"));
        String roomLabel = !str(body.get("roomLabel")).isEmpty() ? str(body.get("roomLabel")) : "Room";
        String billingMonth = !str(body.get("billingMonth")).isEmpty()
                ? str(body.get("billingMonth"))
                : DateTimeFormatter.ofPattern("MMMM yyyy", Locale.ENGLISH).format(LocalDate.now(ZoneId.of("Asia/Kolkata")));
        String breakdown = str(body.get("breakdown"));

        // Reuse existing active link for the exact same tenant/month/amount/UPI so reminders don't bloat DB
        List<Map<String, Object>> existing = jdbc.queryForList("""
                SELECT token, upi_id, amount_paise, property_name, owner_name, tenant_name, room_label, billing_month, breakdown, status
                FROM rent_pay_links
                WHERE owner_id = ? AND tenant_id = ? AND COALESCE(billing_month, '') = ? AND amount_paise = ? AND upi_id = ?
                  AND status IN ('ACTIVE', 'PROOF_SUBMITTED')
                ORDER BY created_at DESC
                LIMIT 1
                """, ownerId, tenantId, billingMonth, amountPaise, effectiveUpi);

        String token;
        String currentStatus = "ACTIVE";
        if (!existing.isEmpty()) {
            token = String.valueOf(existing.get(0).get("token"));
            currentStatus = str(existing.get(0).get("status"));
            if (currentStatus.isEmpty()) currentStatus = "ACTIVE";
            jdbc.update("""
                    UPDATE rent_pay_links
                    SET property_name = ?, owner_name = ?, tenant_name = ?, tenant_phone = ?, room_label = ?, breakdown = ?, updated_at = CURRENT_TIMESTAMP
                    WHERE token = ?
                    """, propertyName, ownerName, tenantName, tenantPhone, roomLabel, breakdown, token);
        } else {
            token = generateShortToken();
            jdbc.update("""
                    INSERT INTO rent_pay_links
                    (id, token, owner_id, tenant_id, property_id, property_name, owner_name, tenant_name, tenant_phone, room_label, billing_month, amount_paise, breakdown, upi_id, status, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                    """, UUID.randomUUID(), token, ownerId, tenantId, propertyId, propertyName, ownerName, tenantName, tenantPhone, roomLabel, billingMonth, amountPaise, breakdown, effectiveUpi);
        }

        return buildPayLinkResponse(token, effectiveUpi, ownerName, propertyName, tenantName, roomLabel, billingMonth, amountPaise, breakdown, currentStatus);
    }

    public Map<String, Object> dispatchPayLinkViaWhatsApp(UUID ownerId, String token, Map<String, Object> body) {
        ensureSchemaReady();
        Map<String, Object> link = findOwnedPayLink(ownerId, token);

        String phone = !str(body.get("phone")).isEmpty()
                ? str(body.get("phone"))
                : str(link.get("tenant_phone"));

        long amountPaise = toLong(link.get("amount_paise"));
        long amountRupees = Math.max(1L, Math.round(amountPaise / 100.0));
        String propertyName = str(link.get("property_name"));
        String tenantName = str(link.get("tenant_name"));
        String roomLabel = str(link.get("room_label"));
        String billingMonth = str(link.get("billing_month"));
        String upiId = str(link.get("upi_id"));
        String payUrl = buildPublicPayUrl(token);

        String shareMessage = buildWhatsAppShareMessage(propertyName, tenantName, roomLabel, billingMonth, amountRupees, upiId, payUrl);

        boolean deliveredViaGateway = false;
        String gatewayNote = "";
        if (!phone.isEmpty()) {
            try {
                WhatsAppService.WhatsAppResult res = whatsAppService.sendCustomMessage(phone, shareMessage);
                deliveredViaGateway = res.success();
                gatewayNote = res.message() != null ? res.message() : "";
            } catch (Exception e) {
                gatewayNote = e.getMessage() != null ? e.getMessage() : "Gateway unavailable";
            }
        }

        String waPhone = normalizeIndiaWaPhone(phone);
        String whatsappDeepLink = waPhone.length() >= 10
                ? "https://wa.me/" + waPhone + "?text=" + urlEncode(shareMessage)
                : "https://wa.me/?text=" + urlEncode(shareMessage);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("token", token);
        out.put("payUrl", payUrl);
        out.put("deliveredViaGateway", deliveredViaGateway);
        out.put("gatewayNote", gatewayNote);
        out.put("shareMessage", shareMessage);
        out.put("whatsappDeepLink", whatsappDeepLink);
        return out;
    }

    public Map<String, Object> getPublicPayPageData(String token) {
        ensureSchemaReady();
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT id, token, property_name, owner_name, tenant_name, room_label, billing_month, amount_paise, breakdown, upi_id, status, created_at
                FROM rent_pay_links
                WHERE token = ?
                LIMIT 1
                """, token.trim());
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Payment Link", token);
        }
        Map<String, Object> row = rows.get(0);
        long amountPaise = toLong(row.get("amount_paise"));
        String upiId = str(row.get("upi_id"));
        String ownerName = !str(row.get("owner_name")).isEmpty() ? str(row.get("owner_name")) : str(row.get("property_name"));
        String propertyName = str(row.get("property_name"));
        String tenantName = str(row.get("tenant_name"));
        String roomLabel = str(row.get("room_label"));
        String billingMonth = str(row.get("billing_month"));
        String breakdown = str(row.get("breakdown"));
        String status = str(row.get("status"));

        Map<String, Object> out = buildPayLinkResponse(token.trim(), upiId, ownerName, propertyName, tenantName, roomLabel, billingMonth, amountPaise, breakdown, status);

        List<Map<String, Object>> proofs = jdbc.queryForList("""
                SELECT id, utr_number, payer_upi_app, tenant_note, status, rejection_reason, receipt_number, submitted_at, reviewed_at
                FROM rent_upi_proofs
                WHERE token = ?
                ORDER BY submitted_at DESC
                LIMIT 1
                """, token.trim());

        if (!proofs.isEmpty()) {
            Map<String, Object> p = proofs.get(0);
            Map<String, Object> latest = new LinkedHashMap<>();
            latest.put("id", String.valueOf(p.get("id")));
            latest.put("utrNumber", str(p.get("utr_number")));
            latest.put("payerUpiApp", str(p.get("payer_upi_app")));
            latest.put("tenantNote", str(p.get("tenant_note")));
            latest.put("status", str(p.get("status")));
            latest.put("rejectionReason", p.get("rejection_reason") != null ? String.valueOf(p.get("rejection_reason")) : null);
            latest.put("receiptNumber", p.get("receipt_number") != null ? String.valueOf(p.get("receipt_number")) : null);
            latest.put("submittedAt", p.get("submitted_at") != null ? String.valueOf(p.get("submitted_at")) : null);
            latest.put("reviewedAt", p.get("reviewed_at") != null ? String.valueOf(p.get("reviewed_at")) : null);
            out.put("latestProof", latest);
        } else {
            out.put("latestProof", null);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> submitPublicUpiProof(String token, Map<String, Object> body) {
        ensureSchemaReady();
        List<Map<String, Object>> links = jdbc.queryForList("""
                SELECT id, token, owner_id, tenant_id, property_id, property_name, owner_name, tenant_name, tenant_phone, room_label, billing_month, amount_paise, status
                FROM rent_pay_links
                WHERE token = ?
                LIMIT 1
                """, token.trim());
        if (links.isEmpty()) {
            throw new ResourceNotFoundException("Payment Link", token);
        }

        Map<String, Object> link = links.get(0);
        String linkStatus = str(link.get("status"));
        if ("PAID".equalsIgnoreCase(linkStatus)) {
            throw new BadRequestException("ALREADY_PAID", "This rent payment has already been verified by the PG Owner.");
        }
        if ("CANCELLED".equalsIgnoreCase(linkStatus)) {
            throw new BadRequestException("LINK_CANCELLED", "This payment link is no longer active. Please request a fresh link from your PG owner.");
        }

        String rawUtr = str(body.get("utrNumber")).replaceAll("\\s+", "").toUpperCase(Locale.ROOT);
        if (!UTR_PATTERN.matcher(rawUtr).matches()) {
            throw new BadRequestException(
                    "INVALID_UTR",
                    "Please enter a valid 12-digit UPI Ref / UTR number from your payment app (e.g. 435112345678)."
            );
        }

        UUID ownerId = (UUID) link.get("owner_id");
        List<Map<String, Object>> duplicateUtr = jdbc.queryForList("""
                SELECT id, status FROM rent_upi_proofs
                WHERE owner_id = ? AND UPPER(utr_number) = ? AND status IN ('PENDING_APPROVAL', 'APPROVED')
                LIMIT 1
                """, ownerId, rawUtr);
        if (!duplicateUtr.isEmpty()) {
            throw new BadRequestException(
                    "DUPLICATE_UTR",
                    "This UTR / Transaction Reference (" + rawUtr + ") has already been submitted."
            );
        }

        String payerUpiApp = !str(body.get("payerUpiApp")).isEmpty() ? str(body.get("payerUpiApp")) : "UPI";
        String tenantNote = str(body.get("tenantNote"));
        String screenshotData = body.get("screenshotData") != null ? String.valueOf(body.get("screenshotData")).trim() : null;
        if (screenshotData != null && screenshotData.length() > MAX_SCREENSHOT_CHARS) {
            throw new BadRequestException("SCREENSHOT_TOO_LARGE", "Screenshot image is too large. Please upload a smaller image under 1.5 MB.");
        }
        if (screenshotData != null && screenshotData.isEmpty()) {
            screenshotData = null;
        }

        UUID proofId = UUID.randomUUID();
        UUID payLinkId = (UUID) link.get("id");
        String tenantId = str(link.get("tenant_id"));
        String propertyId = str(link.get("property_id"));
        String propertyName = str(link.get("property_name"));
        String tenantName = str(link.get("tenant_name"));
        String tenantPhone = str(link.get("tenant_phone"));
        String roomLabel = str(link.get("room_label"));
        String billingMonth = str(link.get("billing_month"));
        long amountPaise = toLong(link.get("amount_paise"));

        jdbc.update("""
                INSERT INTO rent_upi_proofs
                (id, pay_link_id, token, owner_id, tenant_id, property_id, property_name, tenant_name, tenant_phone, room_label, billing_month, amount_paise, utr_number, payer_upi_app, screenshot_data, tenant_note, status, submitted_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_APPROVAL', CURRENT_TIMESTAMP)
                """, proofId, payLinkId, token.trim(), ownerId, tenantId, propertyId, propertyName, tenantName, tenantPhone, roomLabel, billingMonth, amountPaise, rawUtr, payerUpiApp, screenshotData, tenantNote);

        jdbc.update("""
                UPDATE rent_pay_links SET status = 'PROOF_SUBMITTED', updated_at = CURRENT_TIMESTAMP WHERE id = ?
                """, payLinkId);

        notifyOwnerOfProofAsync(ownerId, tenantName, roomLabel, amountPaise, rawUtr, payerUpiApp);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("submitted", true);
        out.put("proofId", proofId.toString());
        out.put("status", "PENDING_APPROVAL");
        out.put("utrNumber", rawUtr);
        out.put("payerUpiApp", payerUpiApp);
        out.put("submittedAt", Instant.now().toString());
        out.put("message", "Payment proof submitted! Your PG owner will confirm it shortly.");
        return out;
    }

    public Map<String, Object> listOwnerProofs(UUID ownerId, String statusFilter) {
        ensureSchemaReady();
        String normFilter = statusFilter != null ? statusFilter.trim().toUpperCase(Locale.ROOT) : "ALL";

        List<Map<String, Object>> rows;
        if (!normFilter.isEmpty() && !"ALL".equals(normFilter)) {
            rows = jdbc.queryForList("""
                    SELECT id, pay_link_id, token, tenant_id, property_id, property_name, tenant_name, tenant_phone,
                           room_label, billing_month, amount_paise, utr_number, payer_upi_app, screenshot_data,
                           tenant_note, status, rejection_reason, receipt_number, reviewed_at, submitted_at
                    FROM rent_upi_proofs
                    WHERE owner_id = ? AND status = ?
                    ORDER BY submitted_at DESC
                    LIMIT 100
                    """, ownerId, normFilter);
        } else {
            rows = jdbc.queryForList("""
                    SELECT id, pay_link_id, token, tenant_id, property_id, property_name, tenant_name, tenant_phone,
                           room_label, billing_month, amount_paise, utr_number, payer_upi_app, screenshot_data,
                           tenant_note, status, rejection_reason, receipt_number, reviewed_at, submitted_at
                    FROM rent_upi_proofs
                    WHERE owner_id = ?
                    ORDER BY CASE WHEN status = 'PENDING_APPROVAL' THEN 0 ELSE 1 END, submitted_at DESC
                    LIMIT 100
                    """, ownerId);
        }

        Integer pendingCnt = 0;
        try {
            pendingCnt = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM rent_upi_proofs WHERE owner_id = ? AND status = 'PENDING_APPROVAL'",
                    Integer.class,
                    ownerId
            );
        } catch (Exception ignored) {}

        List<Map<String, Object>> mapped = new ArrayList<>(rows.size());
        for (Map<String, Object> r : rows) {
            mapped.add(mapProofRow(r));
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("pendingCount", pendingCnt != null ? pendingCnt : 0);
        out.put("proofs", mapped);
        return out;
    }

    @Transactional
    public Map<String, Object> approveProof(UUID ownerId, UUID proofId, Map<String, Object> body) {
        ensureSchemaReady();
        Map<String, Object> row = findOwnedProof(ownerId, proofId);
        String currentStatus = str(row.get("status"));

        if ("APPROVED".equalsIgnoreCase(currentStatus)) {
            Map<String, Object> resp = new LinkedHashMap<>();
            resp.put("approved", true);
            resp.put("alreadyApproved", true);
            resp.put("receiptNumber", str(row.get("receipt_number")));
            resp.put("proof", mapProofRow(row));
            return resp;
        }

        String utrNumber = str(row.get("utr_number"));
        String payerApp = str(row.get("payer_upi_app"));
        String tenantIdStr = str(row.get("tenant_id"));
        long amountPaise = toLong(row.get("amount_paise"));
        if (body != null && body.get("amountPaidPaise") instanceof Number n && n.longValue() > 0) {
            amountPaise = n.longValue();
        }

        String receiptNumber = "REC-UPI-" + utrNumber.substring(Math.max(0, utrNumber.length() - 4))
                + "-" + String.format("%03d", RANDOM.nextInt(900) + 100);

        jdbc.update("""
                UPDATE rent_upi_proofs
                SET status = 'APPROVED', receipt_number = ?, rejection_reason = NULL, reviewed_at = CURRENT_TIMESTAMP
                WHERE id = ? AND owner_id = ?
                """, receiptNumber, proofId, ownerId);

        Object payLinkIdObj = row.get("pay_link_id");
        if (payLinkIdObj instanceof UUID payLinkId) {
            jdbc.update("""
                    UPDATE rent_pay_links SET status = 'PAID', updated_at = CURRENT_TIMESTAMP WHERE id = ?
                    """, payLinkId);
        }

        // Sync official backend rent invoice ledger when tenant exists in Postgres tenants table
        boolean ledgerSynced = false;
        try {
            UUID tenantUuid = UUID.fromString(tenantIdStr);
            if (tenantRepository.findByIdAndOwnerId(tenantUuid, ownerId).isPresent()) {
                RecordRentPaymentRequest req = new RecordRentPaymentRequest();
                req.setAmountPaidPaise(amountPaise);
                req.setPaymentDate(LocalDate.now(ZoneId.of("Asia/Kolkata")));
                req.setPaymentMethod("UPI");
                req.setReferenceNumber(utrNumber);
                req.setNotes("Verified UPI proof via " + payerApp + " (UTR " + utrNumber + ")");
                tenantFinanceService.recordTenantDirectPayment(ownerId, tenantUuid, req);
                ledgerSynced = true;
            }
        } catch (Exception e) {
            log.info("Skipping direct SQL rent ledger sync for tenant {}: {}", tenantIdStr, e.getMessage());
        }

        // Send automated WhatsApp confirmation receipt if session allows (non-blocking)
        String tenantPhone = str(row.get("tenant_phone"));
        String tenantName = str(row.get("tenant_name"));
        String propertyName = str(row.get("property_name"));
        String roomLabel = str(row.get("room_label"));
        String billingMonth = str(row.get("billing_month"));
        boolean whatsappReceiptSent = false;
        if (!tenantPhone.isEmpty()) {
            try {
                long rupees = Math.round(amountPaise / 100.0);
                String msg = String.format(
                        "✅ *Rent Payment Confirmed!*\n\nHello %s,\nYour rent payment of *₹%s* for *%s (%s • %s)* has been verified by the PG Owner.\n\n• *Receipt No:* %s\n• *UPI Ref / UTR:* %s (%s)\n• *Fee:* ₹0\n\nThank you!\n— *%s*",
                        tenantName, formatInr(rupees), propertyName, roomLabel, billingMonth, receiptNumber, utrNumber, payerApp, propertyName
                );
                whatsappReceiptSent = whatsAppService.sendCustomMessage(tenantPhone, msg).success();
            } catch (Exception ignored) {}
        }

        Map<String, Object> updated = findOwnedProof(ownerId, proofId);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("approved", true);
        out.put("ledgerSynced", ledgerSynced);
        out.put("whatsappReceiptSent", whatsappReceiptSent);
        out.put("receiptNumber", receiptNumber);
        out.put("proof", mapProofRow(updated));
        return out;
    }

    @Transactional
    public Map<String, Object> rejectProof(UUID ownerId, UUID proofId, Map<String, Object> body) {
        ensureSchemaReady();
        Map<String, Object> row = findOwnedProof(ownerId, proofId);
        if ("APPROVED".equalsIgnoreCase(str(row.get("status")))) {
            throw new BadRequestException("ALREADY_APPROVED", "This payment proof has already been approved.");
        }

        String reason = body != null ? str(body.get("reason")) : "";
        if (reason.isEmpty()) {
            reason = "Amount not received in bank yet. Please double-check the 12-digit UTR number.";
        }

        jdbc.update("""
                UPDATE rent_upi_proofs
                SET status = 'REJECTED', rejection_reason = ?, reviewed_at = CURRENT_TIMESTAMP
                WHERE id = ? AND owner_id = ?
                """, reason, proofId, ownerId);

        // Allow tenant to resubmit a corrected UTR on the same link
        Object payLinkIdObj = row.get("pay_link_id");
        if (payLinkIdObj instanceof UUID payLinkId) {
            jdbc.update("""
                    UPDATE rent_pay_links SET status = 'ACTIVE', updated_at = CURRENT_TIMESTAMP WHERE id = ?
                    """, payLinkId);
        }

        Map<String, Object> updated = findOwnedProof(ownerId, proofId);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("rejected", true);
        out.put("reason", reason);
        out.put("proof", mapProofRow(updated));
        return out;
    }

    private Map<String, Object> findOwnedPayLink(UUID ownerId, String token) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT id, token, owner_id, tenant_id, property_id, property_name, owner_name, tenant_name, tenant_phone, room_label, billing_month, amount_paise, breakdown, upi_id, status
                FROM rent_pay_links
                WHERE token = ?
                LIMIT 1
                """, token.trim());
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Payment Link", token);
        }
        Map<String, Object> link = rows.get(0);
        if (!ownerId.equals(link.get("owner_id"))) {
            throw new ForbiddenException("You do not own this payment link.");
        }
        return link;
    }

    private Map<String, Object> findOwnedProof(UUID ownerId, UUID proofId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT id, pay_link_id, token, owner_id, tenant_id, property_id, property_name, tenant_name, tenant_phone,
                       room_label, billing_month, amount_paise, utr_number, payer_upi_app, screenshot_data,
                       tenant_note, status, rejection_reason, receipt_number, reviewed_at, submitted_at
                FROM rent_upi_proofs
                WHERE id = ?
                LIMIT 1
                """, proofId);
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("UPI Proof", proofId);
        }
        Map<String, Object> row = rows.get(0);
        if (!ownerId.equals(row.get("owner_id"))) {
            throw new ForbiddenException("You do not own this payment proof.");
        }
        return row;
    }

    private Map<String, Object> mapProofRow(Map<String, Object> r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", String.valueOf(r.get("id")));
        m.put("token", str(r.get("token")));
        m.put("tenantId", str(r.get("tenant_id")));
        m.put("propertyId", str(r.get("property_id")));
        m.put("propertyName", str(r.get("property_name")));
        m.put("tenantName", str(r.get("tenant_name")));
        m.put("tenantPhone", str(r.get("tenant_phone")));
        m.put("roomLabel", str(r.get("room_label")));
        m.put("billingMonth", str(r.get("billing_month")));
        long amountPaise = toLong(r.get("amount_paise"));
        m.put("amountPaise", amountPaise);
        m.put("amountRupees", Math.round(amountPaise / 100.0));
        m.put("utrNumber", str(r.get("utr_number")));
        m.put("payerUpiApp", str(r.get("payer_upi_app")));
        String shot = r.get("screenshot_data") != null ? String.valueOf(r.get("screenshot_data")) : null;
        m.put("screenshotData", shot);
        m.put("hasScreenshot", shot != null && !shot.isBlank());
        m.put("tenantNote", str(r.get("tenant_note")));
        m.put("status", str(r.get("status")));
        m.put("rejectionReason", r.get("rejection_reason") != null ? String.valueOf(r.get("rejection_reason")) : null);
        m.put("receiptNumber", r.get("receipt_number") != null ? String.valueOf(r.get("receipt_number")) : null);
        m.put("submittedAt", formatTs(r.get("submitted_at")));
        m.put("reviewedAt", formatTs(r.get("reviewed_at")));
        return m;
    }

    private void notifyOwnerOfProofAsync(UUID ownerId, String tenantName, String roomLabel, long amountPaise, String utr, String app) {
        try {
            User owner = userRepository.findById(ownerId).orElse(null);
            if (owner != null && owner.getPhone() != null && !owner.getPhone().isBlank()) {
                long rupees = Math.round(amountPaise / 100.0);
                String msg = String.format(
                        "🔔 *UPI Payment Proof Received*\n\nResident *%s* (%s) submitted *₹%s* via *%s*.\n• *UTR Ref:* %s\n\nOpen StayNests Owner App to verify & mark Paid.",
                        tenantName, roomLabel, formatInr(rupees), app, utr
                );
                whatsAppService.sendCustomMessage(owner.getPhone(), msg);
            }
        } catch (Exception ignored) {}
    }

    private Map<String, Object> buildPayLinkResponse(
            String token,
            String upiId,
            String ownerName,
            String propertyName,
            String tenantName,
            String roomLabel,
            String billingMonth,
            long amountPaise,
            String breakdown,
            String status) {
        long rupees = Math.max(1L, Math.round(amountPaise / 100.0));
        String note = "Rent " + billingMonth + " " + roomLabel;
        if (note.length() > 45) note = note.substring(0, 45).trim();
        String upiUri = String.format(
                "upi://pay?pa=%s&pn=%s&am=%d&cu=INR&tn=%s",
                urlEncode(upiId),
                urlEncode(ownerName),
                rupees,
                urlEncode(note)
        );

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("token", token);
        res.put("payUrl", buildPublicPayUrl(token));
        res.put("upiUri", upiUri);
        res.put("upiId", upiId);
        res.put("ownerName", ownerName);
        res.put("propertyName", propertyName);
        res.put("tenantName", tenantName);
        res.put("roomLabel", roomLabel);
        res.put("billingMonth", billingMonth);
        res.put("amountPaise", amountPaise);
        res.put("amountRupees", rupees);
        res.put("breakdown", breakdown);
        res.put("status", status);
        return res;
    }

    private String buildPublicPayUrl(String token) {
        String base = publicWebBaseUrl != null ? publicWebBaseUrl.trim() : "https://staynests.com";
        if (base.endsWith("/")) base = base.substring(0, base.length() - 1);
        return base + "/pay/" + token;
    }

    private String buildWhatsAppShareMessage(
            String propertyName,
            String tenantName,
            String roomLabel,
            String billingMonth,
            long amountRupees,
            String upiId,
            String payUrl) {
        return String.format(
                "🏠 *%s — Rent Payment (0%% Extra Fee)*\n\nHello %s,\nYour rent for *%s • %s* is *₹%s*.\n\n1️⃣ Tap link to pay directly to Owner UPI (*%s*) via PhonePe / GPay / Paytm & upload UTR:\n👉 %s\n\nAfter paying, just enter your 12-digit UTR on that link for an instant rent receipt! 🙏",
                propertyName, tenantName, roomLabel, billingMonth, formatInr(amountRupees), upiId, payUrl
        );
    }

    private String resolveCleanPropertyName(UUID ownerId, String tenantId, String propertyId, String requestedName) {
        if (!requestedName.isEmpty() && !isPlaceholder(requestedName)) {
            return requestedName;
        }
        if (!propertyId.isEmpty()) {
            try {
                UUID pid = UUID.fromString(propertyId);
                List<Map<String, Object>> rows = jdbc.queryForList("SELECT name FROM properties WHERE id = ? AND owner_id = ? LIMIT 1", pid, ownerId);
                if (!rows.isEmpty() && rows.get(0).get("name") != null) {
                    String n = String.valueOf(rows.get(0).get("name")).trim();
                    if (!isPlaceholder(n)) return n;
                }
            } catch (Exception ignored) {}
        }
        if (!tenantId.isEmpty()) {
            try {
                UUID tid = UUID.fromString(tenantId);
                List<Map<String, Object>> rows = jdbc.queryForList("""
                        SELECT p.name FROM tenant_stays ts JOIN properties p ON ts.property_id = p.id
                        WHERE ts.tenant_id = ? AND p.owner_id = ? LIMIT 1
                        """, tid, ownerId);
                if (!rows.isEmpty() && rows.get(0).get("name") != null) {
                    String n = String.valueOf(rows.get(0).get("name")).trim();
                    if (!isPlaceholder(n)) return n;
                }
            } catch (Exception ignored) {}
        }
        return "PG Accommodation";
    }

    private static boolean isPlaceholder(String s) {
        String lower = s.trim().toLowerCase(Locale.ROOT);
        return lower.equals("staynests") || lower.equals("staynest") || lower.equals("staynests pg") || lower.equals("all properties");
    }

    private static long resolveAmountPaise(Map<String, Object> body) {
        if (body.get("amountPaise") instanceof Number n && n.longValue() > 0) {
            return n.longValue();
        }
        if (body.get("amountRupees") instanceof Number n && n.doubleValue() > 0) {
            return Math.round(n.doubleValue() * 100.0);
        }
        return 0L;
    }

    private static String generateShortToken() {
        StringBuilder sb = new StringBuilder("p");
        for (int i = 0; i < 11; i++) {
            sb.append(TOKEN_CHARS.charAt(RANDOM.nextInt(TOKEN_CHARS.length())));
        }
        return sb.toString();
    }

    private static String str(Object o) {
        return o != null ? String.valueOf(o).trim() : "";
    }

    private static long toLong(Object o) {
        if (o instanceof Number n) return n.longValue();
        try {
            return o != null ? Long.parseLong(String.valueOf(o)) : 0L;
        } catch (Exception e) {
            return 0L;
        }
    }

    private static String formatTs(Object ts) {
        if (ts == null) return null;
        if (ts instanceof Timestamp t) return t.toInstant().toString();
        return String.valueOf(ts);
    }

    private static String formatInr(long amount) {
        return NumberFormat.getIntegerInstance(Locale.forLanguageTag("en-IN")).format(amount);
    }

    private static String urlEncode(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8).replace("+", "%20");
    }

    private static String normalizeIndiaWaPhone(String phone) {
        String digits = phone.replaceAll("[^0-9]", "");
        if (digits.length() == 10) return "91" + digits;
        if (digits.length() == 11 && digits.startsWith("0")) return "91" + digits.substring(1);
        return digits;
    }
}
