-- =============================================================================
-- StayNest V9: Owner Aadhaar KYC (Front/Back/Masked), UPI AutoPay ID & Alerts
-- =============================================================================

ALTER TABLE owner_profiles ADD COLUMN IF NOT EXISTS aadhaar_masked VARCHAR(30);
ALTER TABLE owner_profiles ADD COLUMN IF NOT EXISTS aadhaar_front_image TEXT;
ALTER TABLE owner_profiles ADD COLUMN IF NOT EXISTS aadhaar_back_image TEXT;
ALTER TABLE owner_profiles ADD COLUMN IF NOT EXISTS kyc_submitted_at TIMESTAMPTZ;

ALTER TABLE owner_subscriptions ADD COLUMN IF NOT EXISTS customer_upi_id VARCHAR(120);
