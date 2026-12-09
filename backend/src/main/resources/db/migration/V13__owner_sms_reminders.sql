CREATE TABLE IF NOT EXISTS owner_sms_reminders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL,
    tenant_id VARCHAR(120) NOT NULL,
    tenant_name VARCHAR(200),
    phone VARCHAR(20) NOT NULL,
    due_amount_rupees BIGINT NOT NULL DEFAULT 0,
    reason VARCHAR(255),
    message TEXT NOT NULL,
    month_key VARCHAR(10) NOT NULL,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_owner_sms_reminders_owner_month
    ON owner_sms_reminders(owner_id, month_key);

CREATE INDEX IF NOT EXISTS idx_owner_sms_reminders_owner_tenant_sent
    ON owner_sms_reminders(owner_id, tenant_id, sent_at DESC);
