-- =============================================================================
-- StayNest Super Admin Portal - V7 Advanced Operations & Control Center Upgrade
-- Strictly additive & idempotent; preserves all existing tables and data.
-- =============================================================================

-- 1. Extend owner_subscriptions for complimentary access, grace periods, scheduled cancellation
ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS grace_period_days INT NOT NULL DEFAULT 3;
ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS is_complimentary BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS complimentary_reason VARCHAR(300);
ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS scheduled_cancel_at DATE;

-- 2. Immutable Subscription Manual Adjustment History
CREATE TABLE IF NOT EXISTS subscription_adjustments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subscription_id UUID REFERENCES owner_subscriptions(id) ON DELETE SET NULL,
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    admin_email VARCHAR(180) NOT NULL,
    adjustment_type VARCHAR(50) NOT NULL,
    reason VARCHAR(500) NOT NULL,
    before_state TEXT,
    after_state TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_sub_adj_owner ON subscription_adjustments(owner_id, created_at DESC);

-- 3. Extend owner_profiles for KYC escalation & secure document metadata + KYC Access Logs
ALTER TABLE owner_profiles ADD COLUMN IF NOT EXISTS kyc_escalated BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE owner_profiles ADD COLUMN IF NOT EXISTS kyc_escalated_at TIMESTAMPTZ;
ALTER TABLE owner_profiles ADD COLUMN IF NOT EXISTS document_url VARCHAR(500);

CREATE TABLE IF NOT EXISTS kyc_access_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    admin_email VARCHAR(180) NOT NULL,
    action VARCHAR(60) NOT NULL,
    reason VARCHAR(300),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_kyc_access_owner ON kyc_access_logs(owner_id, created_at DESC);

-- 4. Timed Read-Only Support Access Sessions
CREATE TABLE IF NOT EXISTS admin_support_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    admin_email VARCHAR(180) NOT NULL,
    reason VARCHAR(300) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_support_sess_owner ON admin_support_sessions(owner_id, expires_at DESC);

-- 5. Owner Data Lifecycle & Two-Person Deletion Requests
CREATE TABLE IF NOT EXISTS owner_deletion_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    deletion_type VARCHAR(40) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING_APPROVAL',
    reason VARCHAR(500) NOT NULL,
    retention_exceptions TEXT,
    impact_summary_json TEXT,
    requested_by_admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    requested_by_email VARCHAR(180) NOT NULL,
    approved_by_admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    approved_by_email VARCHAR(180),
    executed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_owner_del_status ON owner_deletion_requests(status, created_at DESC);

-- 6. Failed Operations Manager (Idempotent Retries)
CREATE TABLE IF NOT EXISTS failed_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_type VARCHAR(60) NOT NULL,
    owner_id UUID,
    entity_id VARCHAR(120),
    idempotency_key VARCHAR(160) NOT NULL UNIQUE,
    error_message TEXT NOT NULL,
    retry_count INT NOT NULL DEFAULT 0,
    max_retries INT NOT NULL DEFAULT 5,
    status VARCHAR(30) NOT NULL DEFAULT 'FAILED',
    last_retried_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_failed_jobs_status ON failed_jobs(status, created_at DESC);

-- 7. Platform Alerts Center
CREATE TABLE IF NOT EXISTS platform_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    alert_type VARCHAR(60) NOT NULL,
    severity VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    owner_id UUID,
    entity_type VARCHAR(60),
    entity_id VARCHAR(120),
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
    assigned_admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    resolved_by VARCHAR(180),
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_platform_alerts_status ON platform_alerts(status, severity, created_at DESC);
