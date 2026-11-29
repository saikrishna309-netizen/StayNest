package com.staynest.superadmin.controller;

import com.staynest.superadmin.entity.SubscriptionTransaction;
import com.staynest.superadmin.repository.SubscriptionTransactionRepository;
import com.staynest.superadmin.security.AdminPrincipal;
import com.staynest.superadmin.service.SuperAdminAuditService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/super-admin/payments")
public class SuperAdminFinanceController {

    private final JdbcTemplate jdbc;
    private final SubscriptionTransactionRepository txnRepo;
    private final SuperAdminAuditService auditService;

    public SuperAdminFinanceController(
            JdbcTemplate jdbc,
            SubscriptionTransactionRepository txnRepo,
            SuperAdminAuditService auditService) {
        this.jdbc = jdbc;
        this.txnRepo = txnRepo;
        this.auditService = auditService;
    }

    @GetMapping("/overview")
    public ResponseEntity<Map<String, Object>> getFinanceOverview() {
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalRevenuePaise", qLong("SELECT COALESCE(SUM(amount_paise),0) FROM subscription_transactions WHERE status = 'SUCCESS'"));
        summary.put("todayRevenuePaise", qLong("SELECT COALESCE(SUM(amount_paise),0) FROM subscription_transactions WHERE status = 'SUCCESS' AND created_at >= CURRENT_DATE"));
        summary.put("monthlyRevenuePaise", qLong("SELECT COALESCE(SUM(amount_paise),0) FROM subscription_transactions WHERE status = 'SUCCESS' AND created_at >= DATE_TRUNC('month', CURRENT_DATE)"));
        summary.put("annualRevenuePaise", qLong("SELECT COALESCE(SUM(amount_paise),0) FROM subscription_transactions WHERE status = 'SUCCESS' AND created_at >= DATE_TRUNC('year', CURRENT_DATE)"));
        summary.put("totalGstPaise", qLong("SELECT COALESCE(SUM(gst_paise),0) FROM subscription_transactions WHERE status = 'SUCCESS'"));
        summary.put("successfulCount", qLong("SELECT COUNT(*) FROM subscription_transactions WHERE status = 'SUCCESS'"));
        summary.put("pendingCount", qLong("SELECT COUNT(*) FROM subscription_transactions WHERE status = 'PENDING'"));
        summary.put("failedCount", qLong("SELECT COUNT(*) FROM subscription_transactions WHERE status = 'FAILED'"));
        summary.put("refundRequestsCount", qLong("SELECT COUNT(*) FROM subscription_transactions WHERE refund_status = 'REQUESTED'"));

        List<Map<String, Object>> transactions = jdbc.queryForList("""
                SELECT st.id, st.owner_id AS "ownerId", u.full_name AS "ownerName", u.email AS "ownerEmail",
                       sp.name AS "planName", st.amount_paise AS "amountPaise", st.gst_paise AS "gstPaise",
                       st.currency, st.status, st.payment_gateway AS "paymentGateway",
                       st.gateway_txn_id AS "gatewayTxnId", st.invoice_number AS "invoiceNumber",
                       st.refund_status AS "refundStatus", st.refund_reason AS "refundReason",
                       st.created_at AS "createdAt"
                FROM subscription_transactions st
                LEFT JOIN users u ON st.owner_id = u.id
                LEFT JOIN subscription_plans sp ON st.plan_id = sp.id
                ORDER BY st.created_at DESC
                LIMIT 100
                """);

        return ResponseEntity.ok(Map.of("summary", summary, "transactions", transactions));
    }

    @PatchMapping("/{id}/refund")
    @Transactional
    public ResponseEntity<?> processRefund(
            @AuthenticationPrincipal AdminPrincipal actor,
            @PathVariable UUID id,
            @RequestBody Map<String, String> body,
            HttpServletRequest req) {
        SubscriptionTransaction txn = txnRepo.findById(id).orElseThrow();
        String prev = txn.getRefundStatus();
        String nextStatus = body.getOrDefault("refundStatus", "APPROVED");
        txn.setRefundStatus(nextStatus);
        txn.setRefundReason(body.getOrDefault("reason", txn.getRefundReason()));
        if ("APPROVED".equals(nextStatus) || "REFUNDED".equals(nextStatus)) {
            txn.setStatus("REFUNDED");
        }
        txnRepo.save(txn);
        auditService.log(actor, "SUBSCRIPTION_REFUND_UPDATED", "SUBSCRIPTION_TXN", id.toString(), prev, nextStatus, req.getRemoteAddr());
        return ResponseEntity.ok(txn);
    }

    @GetMapping("/export.csv")
    public ResponseEntity<String> exportCsv() {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT st.invoice_number, u.full_name, u.email, sp.name AS plan_name,
                       st.amount_paise, st.gst_paise, st.status, st.payment_gateway, st.gateway_txn_id, st.created_at
                FROM subscription_transactions st
                LEFT JOIN users u ON st.owner_id = u.id
                LEFT JOIN subscription_plans sp ON st.plan_id = sp.id
                ORDER BY st.created_at DESC
                """);
        StringBuilder sb = new StringBuilder("Invoice,Owner,Email,Plan,Amount(INR),GST(INR),Status,Gateway,TransactionID,Date\n");
        for (Map<String, Object> r : rows) {
            long amt = r.get("amount_paise") != null ? ((Number) r.get("amount_paise")).longValue() / 100 : 0;
            long gst = r.get("gst_paise") != null ? ((Number) r.get("gst_paise")).longValue() / 100 : 0;
            sb.append(csv(r.get("invoice_number"))).append(',')
              .append(csv(r.get("full_name"))).append(',')
              .append(csv(r.get("email"))).append(',')
              .append(csv(r.get("plan_name"))).append(',')
              .append(amt).append(',')
              .append(gst).append(',')
              .append(csv(r.get("status"))).append(',')
              .append(csv(r.get("payment_gateway"))).append(',')
              .append(csv(r.get("gateway_txn_id"))).append(',')
              .append(csv(r.get("created_at"))).append('\n');
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"staynest-platform-revenue.csv\"")
                .contentType(MediaType.parseMediaType("text/csv"))
                .body(sb.toString());
    }

    private String csv(Object v) {
        if (v == null) return "\"\"";
        return "\"" + String.valueOf(v).replace("\"", "\"\"") + "\"";
    }

    private long qLong(String sql) {
        Long v = jdbc.queryForObject(sql, Long.class);
        return v != null ? v : 0L;
    }
}
