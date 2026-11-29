package com.staynest.superadmin.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "feature_flags")
public class FeatureFlag {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "flag_key", nullable = false, unique = true, length = 80)
    private String flagKey;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(length = 500)
    private String description;

    @Column(name = "enabled_globally", nullable = false)
    private boolean enabledGlobally = false;

    @Column(name = "beta_owner_ids", nullable = false, columnDefinition = "TEXT")
    private String betaOwnerIds = "[]";

    @Column(name = "allowed_plans", nullable = false, columnDefinition = "TEXT")
    private String allowedPlans = "[\"BASIC\",\"STANDARD\",\"PREMIUM\",\"ENTERPRISE\"]";

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @PreUpdate
    public void preUpdate() { this.updatedAt = Instant.now(); }

    public UUID getId() { return id; }
    public String getFlagKey() { return flagKey; }
    public void setFlagKey(String flagKey) { this.flagKey = flagKey; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public boolean isEnabledGlobally() { return enabledGlobally; }
    public void setEnabledGlobally(boolean enabledGlobally) { this.enabledGlobally = enabledGlobally; }
    public String getBetaOwnerIds() { return betaOwnerIds; }
    public void setBetaOwnerIds(String betaOwnerIds) { this.betaOwnerIds = betaOwnerIds; }
    public String getAllowedPlans() { return allowedPlans; }
    public void setAllowedPlans(String allowedPlans) { this.allowedPlans = allowedPlans; }
    public Instant getUpdatedAt() { return updatedAt; }
}
