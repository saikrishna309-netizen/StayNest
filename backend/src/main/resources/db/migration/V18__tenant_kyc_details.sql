-- Add optional resident Aadhaar KYC details (father name, alternate phone, Aadhaar front/back photos, verification flag)
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS father_name VARCHAR(150);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS alternate_phone VARCHAR(30);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS aadhaar_front_photo TEXT;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS aadhaar_back_photo TEXT;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS aadhaar_verified BOOLEAN NOT NULL DEFAULT FALSE;
