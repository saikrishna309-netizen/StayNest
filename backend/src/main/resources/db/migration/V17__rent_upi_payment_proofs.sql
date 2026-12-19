-- Phase 1: Zero-fee Tagged UPI Payment Links & UTR Proof Verification
CREATE TABLE IF NOT EXISTS rent_pay_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    token VARCHAR(32) NOT NULL UNIQUE,
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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
);

CREATE INDEX IF NOT EXISTS idx_rent_pay_links_owner_tenant
    ON rent_pay_links(owner_id, tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS rent_upi_proofs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pay_link_id UUID REFERENCES rent_pay_links(id) ON DELETE SET NULL,
    token VARCHAR(32),
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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
);

CREATE INDEX IF NOT EXISTS idx_rent_upi_proofs_owner_status
    ON rent_upi_proofs(owner_id, status, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_rent_upi_proofs_token
    ON rent_upi_proofs(token, submitted_at DESC);
