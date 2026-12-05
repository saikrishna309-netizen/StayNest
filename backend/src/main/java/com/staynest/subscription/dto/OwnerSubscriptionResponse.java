package com.staynest.subscription.dto;

import com.staynest.subscription.entity.OwnerSubscription;
import com.staynest.subscription.entity.SubscriptionPlan;

import java.time.LocalDate;
import java.util.UUID;

public class OwnerSubscriptionResponse {
    private UUID id;
    private UUID ownerId;
    private UUID planId;
    private String planName;
    private String planCode;
    private String status;
    private LocalDate startDate;
    private LocalDate endDate;
    private boolean autoRenew;
    private String planTier;
    private String autopayStatus;
    private String gatewaySubscriptionId;
    private long trialDaysLeft;
    private boolean trialExpired;
    private boolean hasFullAccess;
    private int maxProperties = 1;
    private int maxRooms = 10;
    private int maxStaffSeats = 1;
    private boolean reportsAccess = true;
    private boolean exportAccess = false;

    public OwnerSubscriptionResponse() {
    }

    public static OwnerSubscriptionResponse from(OwnerSubscription sub, SubscriptionPlan plan) {
        OwnerSubscriptionResponse res = new OwnerSubscriptionResponse();
        res.setId(sub.getId());
        res.setOwnerId(sub.getOwnerId());
        res.setPlanId(sub.getPlanId());
        if (plan != null) {
            res.setPlanName(plan.getName());
            res.setPlanCode(plan.getPlanCode());
            res.setMaxProperties(plan.getMaxProperties());
            res.setMaxRooms(plan.getMaxRooms());
            res.setMaxStaffSeats(plan.getMaxStaffSeats());
            res.setReportsAccess(plan.isReportsAccess());
            res.setExportAccess(plan.isExportAccess());
        }
        res.setStatus(sub.getStatus());
        res.setStartDate(sub.getStartDate());
        res.setEndDate(sub.getEndDate());
        res.setAutoRenew(sub.isAutoRenew());
        res.setPlanTier(sub.getPlanTier());
        res.setAutopayStatus(sub.getAutopayStatus());
        res.setGatewaySubscriptionId(sub.getGatewaySubscriptionId());
        return res;
    }

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public UUID getOwnerId() {
        return ownerId;
    }

    public void setOwnerId(UUID ownerId) {
        this.ownerId = ownerId;
    }

    public UUID getPlanId() {
        return planId;
    }

    public void setPlanId(UUID planId) {
        this.planId = planId;
    }

    public String getPlanName() {
        return planName;
    }

    public void setPlanName(String planName) {
        this.planName = planName;
    }

    public String getPlanCode() {
        return planCode;
    }

    public void setPlanCode(String planCode) {
        this.planCode = planCode;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public LocalDate getStartDate() {
        return startDate;
    }

    public void setStartDate(LocalDate startDate) {
        this.startDate = startDate;
    }

    public LocalDate getEndDate() {
        return endDate;
    }

    public void setEndDate(LocalDate endDate) {
        this.endDate = endDate;
    }

    public boolean isAutoRenew() {
        return autoRenew;
    }

    public void setAutoRenew(boolean autoRenew) {
        this.autoRenew = autoRenew;
    }

    public String getPlanTier() {
        return planTier;
    }

    public void setPlanTier(String planTier) {
        this.planTier = planTier;
    }

    public String getAutopayStatus() {
        return autopayStatus;
    }

    public void setAutopayStatus(String autopayStatus) {
        this.autopayStatus = autopayStatus;
    }

    public String getGatewaySubscriptionId() {
        return gatewaySubscriptionId;
    }

    public void setGatewaySubscriptionId(String gatewaySubscriptionId) {
        this.gatewaySubscriptionId = gatewaySubscriptionId;
    }

    public long getTrialDaysLeft() {
        return trialDaysLeft;
    }

    public void setTrialDaysLeft(long trialDaysLeft) {
        this.trialDaysLeft = trialDaysLeft;
    }

    public boolean isTrialExpired() {
        return trialExpired;
    }

    public void setTrialExpired(boolean trialExpired) {
        this.trialExpired = trialExpired;
    }

    public boolean isHasFullAccess() {
        return hasFullAccess;
    }

    public void setHasFullAccess(boolean hasFullAccess) {
        this.hasFullAccess = hasFullAccess;
    }

    public int getMaxProperties() { return maxProperties; }
    public void setMaxProperties(int maxProperties) { this.maxProperties = maxProperties; }
    public int getMaxRooms() { return maxRooms; }
    public void setMaxRooms(int maxRooms) { this.maxRooms = maxRooms; }
    public int getMaxStaffSeats() { return maxStaffSeats; }
    public void setMaxStaffSeats(int maxStaffSeats) { this.maxStaffSeats = maxStaffSeats; }
    public boolean isReportsAccess() { return reportsAccess; }
    public void setReportsAccess(boolean reportsAccess) { this.reportsAccess = reportsAccess; }
    public boolean isExportAccess() { return exportAccess; }
    public void setExportAccess(boolean exportAccess) { this.exportAccess = exportAccess; }
}

