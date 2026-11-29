package com.staynest.superadmin.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "subscription_transactions")
public class SubscriptionTransaction {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "owner_id", nullable = false)
    private UUID ownerId;

    @Column(name = "subscription_id")
    private UUID subscriptionId;

    @Column(name = "plan_id")
    private UUID planId;

    @Column(name = "amount_paise", nullable = false)
    private long amountPaise;

    @Column(name = "gst_paise", nullable = false)
    private long gstPaise = 0;

    @Column(nullable = false, length = 10)
    private String currency = "INR";

    @Column(nullable = false, length = 30)
    private String status = "SUCCESS";

    @Column(name = "payment_gateway", nullable = false, length = 40)
    private String paymentGateway = "RAZORPAY";

    @Column(name = "gateway_txn_id", length = 120)
    private String gatewayTxnId;

    @Column(name = "invoice_number", length = 80)
    private String invoiceNumber;

    @Column(name = "refund_status", nullable = false, length = 30)
    private String refundStatus = "NONE";

    @Column(name = "refund_reason", length = 300)
    private String refundReason;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    public UUID getId() { return id; }
    public UUID getOwnerId() { return ownerId; }
    public void setOwnerId(UUID ownerId) { this.ownerId = ownerId; }
    public UUID getSubscriptionId() { return subscriptionId; }
    public void setSubscriptionId(UUID subscriptionId) { this.subscriptionId = subscriptionId; }
    public UUID getPlanId() { return planId; }
    public void setPlanId(UUID planId) { this.planId = planId; }
    public long getAmountPaise() { return amountPaise; }
    public void setAmountPaise(long amountPaise) { this.amountPaise = amountPaise; }
    public long getGstPaise() { return gstPaise; }
    public void setGstPaise(long gstPaise) { this.gstPaise = gstPaise; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getPaymentGateway() { return paymentGateway; }
    public void setPaymentGateway(String paymentGateway) { this.paymentGateway = paymentGateway; }
    public String getGatewayTxnId() { return gatewayTxnId; }
    public void setGatewayTxnId(String gatewayTxnId) { this.gatewayTxnId = gatewayTxnId; }
    public String getInvoiceNumber() { return invoiceNumber; }
    public void setInvoiceNumber(String invoiceNumber) { this.invoiceNumber = invoiceNumber; }
    public String getRefundStatus() { return refundStatus; }
    public void setRefundStatus(String refundStatus) { this.refundStatus = refundStatus; }
    public String getRefundReason() { return refundReason; }
    public void setRefundReason(String refundReason) { this.refundReason = refundReason; }
    public Instant getCreatedAt() { return createdAt; }
}
