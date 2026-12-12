-- Track Razorpay order_id, payment_id, and billing_month (YYYY-MM) for monthly AutoPay reconciliation
ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS razorpay_order_id VARCHAR(120);
ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS razorpay_payment_id VARCHAR(120);

ALTER TABLE subscription_transactions ADD COLUMN IF NOT EXISTS razorpay_order_id VARCHAR(120);
ALTER TABLE subscription_transactions ADD COLUMN IF NOT EXISTS billing_month VARCHAR(7);
CREATE INDEX IF NOT EXISTS idx_sub_txn_billing_month ON subscription_transactions(billing_month, status);
