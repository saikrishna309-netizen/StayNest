-- Track actual Razorpay payment method, status, and failure reasons for subscriptions & transactions
ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS payment_method VARCHAR(80);
ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS last_payment_status VARCHAR(40);
ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS last_payment_error VARCHAR(500);

ALTER TABLE subscription_transactions ADD COLUMN IF NOT EXISTS payment_method VARCHAR(80);
ALTER TABLE subscription_transactions ADD COLUMN IF NOT EXISTS failure_reason VARCHAR(500);
