-- =============================================================================
-- StayNest Super Admin Portal - V6 Migration
-- Extends existing subscription/kyc tables safely and adds platform admin tables
-- =============================================================================

-- 1. Extend existing subscription_plans cleanly
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS description VARCHAR(500);
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS price_annual_paise BIGINT NOT NULL DEFAULT 0;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS max_beds INT NOT NULL DEFAULT 50;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS trial_days INT NOT NULL DEFAULT 14;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS duration_days INT NOT NULL DEFAULT 30;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS features_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- 2. Extend existing owner_subscriptions
ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS paused_at TIMESTAMPTZ;
ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS admin_notes VARCHAR(500);

-- 3. Extend owner_profiles for KYC audit & rejection reasons
ALTER TABLE owner_profiles ADD COLUMN IF NOT EXISTS kyc_rejection_reason VARCHAR(500);
ALTER TABLE owner_profiles ADD COLUMN IF NOT EXISTS kyc_reviewed_by UUID;
ALTER TABLE owner_profiles ADD COLUMN IF NOT EXISTS kyc_reviewed_at TIMESTAMPTZ;
ALTER TABLE owner_profiles ADD COLUMN IF NOT EXISTS document_type VARCHAR(50);
ALTER TABLE owner_profiles ADD COLUMN IF NOT EXISTS document_masked_number VARCHAR(50);

-- 4. Separate Admin Users & RBAC
CREATE TABLE IF NOT EXISTS admin_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(180) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    role VARCHAR(40) NOT NULL DEFAULT 'ADMIN',
    permissions_json TEXT NOT NULL DEFAULT '[]',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    email_verified BOOLEAN NOT NULL DEFAULT TRUE,
    two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    two_factor_code VARCHAR(12),
    two_factor_expiry TIMESTAMPTZ,
    password_reset_token VARCHAR(120),
    password_reset_expiry TIMESTAMPTZ,
    failed_login_attempts INT NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS admin_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id UUID NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
    token_jti VARCHAR(100) NOT NULL UNIQUE,
    ip_address VARCHAR(100),
    user_agent VARCHAR(400),
    expires_at TIMESTAMPTZ NOT NULL,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin ON admin_sessions(admin_id);

CREATE TABLE IF NOT EXISTS admin_login_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    email VARCHAR(180) NOT NULL,
    success BOOLEAN NOT NULL,
    ip_address VARCHAR(100),
    user_agent VARCHAR(400),
    failure_reason VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_admin_login_hist_created ON admin_login_history(created_at DESC);

-- 5. Immutable Admin Activity Audit Logs
CREATE TABLE IF NOT EXISTS admin_activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    admin_email VARCHAR(180) NOT NULL,
    action VARCHAR(120) NOT NULL,
    target_type VARCHAR(60) NOT NULL,
    target_id VARCHAR(100),
    before_state TEXT,
    after_state TEXT,
    ip_address VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_admin_activity_created ON admin_activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_activity_target ON admin_activity_logs(target_type, target_id);

-- 6. Owner Internal Admin Notes
CREATE TABLE IF NOT EXISTS owner_admin_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    admin_name VARCHAR(150) NOT NULL,
    note TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_owner_admin_notes_owner ON owner_admin_notes(owner_id, created_at DESC);

-- 7. Platform Subscription Transactions & Coupons (strictly separate from tenant rent)
CREATE TABLE IF NOT EXISTS subscription_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subscription_id UUID REFERENCES owner_subscriptions(id) ON DELETE SET NULL,
    plan_id UUID REFERENCES subscription_plans(id) ON DELETE SET NULL,
    amount_paise BIGINT NOT NULL,
    gst_paise BIGINT NOT NULL DEFAULT 0,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    status VARCHAR(30) NOT NULL DEFAULT 'SUCCESS',
    payment_gateway VARCHAR(40) NOT NULL DEFAULT 'RAZORPAY',
    gateway_txn_id VARCHAR(120),
    invoice_number VARCHAR(80),
    refund_status VARCHAR(30) NOT NULL DEFAULT 'NONE',
    refund_reason VARCHAR(300),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_sub_txn_owner ON subscription_transactions(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sub_txn_status ON subscription_transactions(status);

CREATE TABLE IF NOT EXISTS discount_coupons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(40) NOT NULL UNIQUE,
    description VARCHAR(255),
    discount_type VARCHAR(20) NOT NULL DEFAULT 'PERCENTAGE',
    discount_value INT NOT NULL DEFAULT 10,
    max_uses INT NOT NULL DEFAULT 100,
    used_count INT NOT NULL DEFAULT 0,
    valid_until DATE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 8. Integrated Support Ticketing
CREATE TABLE IF NOT EXISTS support_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number VARCHAR(40) NOT NULL UNIQUE,
    owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
    category VARCHAR(50) NOT NULL DEFAULT 'GENERAL',
    priority VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
    subject VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    assigned_admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON support_tickets(status, updated_at DESC);

CREATE TABLE IF NOT EXISTS support_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
    sender_type VARCHAR(20) NOT NULL,
    sender_id UUID,
    sender_name VARCHAR(150) NOT NULL,
    message TEXT NOT NULL,
    is_internal_note BOOLEAN NOT NULL DEFAULT FALSE,
    attachment_url VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_ticket_msgs_ticket ON support_messages(ticket_id, created_at ASC);

-- 9. Notifications & Templates
CREATE TABLE IF NOT EXISTS notification_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    channel VARCHAR(30) NOT NULL DEFAULT 'IN_APP',
    target_audience VARCHAR(40) NOT NULL DEFAULT 'ALL_OWNERS',
    target_plan VARCHAR(50),
    target_status VARCHAR(30),
    sent_count INT NOT NULL DEFAULT 0,
    failed_count INT NOT NULL DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'SENT',
    created_by VARCHAR(150),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notification_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    template_key VARCHAR(80) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    channel VARCHAR(30) NOT NULL DEFAULT 'WHATSAPP',
    subject VARCHAR(255),
    body TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 10. Feature Flags, Settings, Maintenance & System Health Logs
CREATE TABLE IF NOT EXISTS feature_flags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    flag_key VARCHAR(80) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    description VARCHAR(500),
    enabled_globally BOOLEAN NOT NULL DEFAULT FALSE,
    beta_owner_ids TEXT NOT NULL DEFAULT '[]',
    allowed_plans TEXT NOT NULL DEFAULT '["BASIC","STANDARD","PREMIUM","ENTERPRISE"]',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS system_settings (
    setting_key VARCHAR(100) PRIMARY KEY,
    setting_value TEXT NOT NULL,
    category VARCHAR(50) NOT NULL DEFAULT 'GENERAL',
    description VARCHAR(300),
    updated_by VARCHAR(150),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS maintenance_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(200) NOT NULL,
    announcement TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    starts_at TIMESTAMPTZ,
    ends_at TIMESTAMPTZ,
    created_by VARCHAR(150),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS system_health_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    level VARCHAR(20) NOT NULL DEFAULT 'INFO',
    module VARCHAR(60) NOT NULL,
    endpoint VARCHAR(255),
    owner_id UUID,
    status_code INT,
    response_time_ms BIGINT,
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_health_logs_created ON system_health_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_health_logs_level ON system_health_logs(level);

-- Seed default feature flags & global settings safely (idempotent)
INSERT INTO feature_flags (flag_key, name, description, enabled_globally, allowed_plans)
VALUES
  ('WHATSAPP_REMINDERS', 'Automated WhatsApp Rent Reminders', 'Send 1-click and scheduled WhatsApp reminders to tenants', TRUE, '["BASIC","STANDARD","PREMIUM","ENTERPRISE"]'),
  ('SUBMETER_BILLING', 'Electricity Sub-Meter Billing', 'Track monthly electricity readings and auto-include in invoices', TRUE, '["STANDARD","PREMIUM","ENTERPRISE"]'),
  ('BULK_CSV_ONBOARDING', 'Bulk CSV Resident Onboarding', 'Upload CSV spreadsheets to onboard multiple tenants at once', TRUE, '["STANDARD","PREMIUM","ENTERPRISE"]'),
  ('DIGITAL_AGREEMENTS', 'Digital Rental Agreements', 'Generate and download legal PG/flat rental agreements', TRUE, '["PREMIUM","ENTERPRISE"]'),
  ('MULTI_PROPERTY_ANALYTICS', 'Multi-Property Financial Analytics', 'Cross-building P&L, surplus tracking, and CSV exports', TRUE, '["BASIC","STANDARD","PREMIUM","ENTERPRISE"]')
ON CONFLICT (flag_key) DO NOTHING;

INSERT INTO system_settings (setting_key, setting_value, category, description)
VALUES
  ('MAINTENANCE_MODE', 'false', 'SYSTEM', 'Global maintenance mode toggle for StayNest platform'),
  ('MAINTENANCE_MESSAGE', 'StayNest is undergoing scheduled maintenance. We will be back shortly.', 'SYSTEM', 'Public banner message during maintenance mode'),
  ('INVOICE_PREFIX', 'SN-INV', 'BILLING', 'Default prefix for platform subscription GST invoices'),
  ('GST_PERCENTAGE', '18', 'BILLING', 'GST percentage applied to StayNest SaaS subscription invoices'),
  ('REQUIRE_OWNER_KYC', 'true', 'ONBOARDING', 'Require KYC verification before public listing approval'),
  ('APP_VERSION', '2.4.0', 'SYSTEM', 'Current StayNest Owner App version'),
  ('API_VERSION', 'v1.8.0', 'SYSTEM', 'Current StayNest Backend API version')
ON CONFLICT (setting_key) DO NOTHING;
