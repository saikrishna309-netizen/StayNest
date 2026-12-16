-- Track mobile app installs / logins and surface user device & session details in Super Admin
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS login_count INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_platform VARCHAR(40);
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_app_version VARCHAR(40);
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_device_info VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_ip VARCHAR(100);

CREATE TABLE IF NOT EXISTS app_user_logins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    phone VARCHAR(20),
    email VARCHAR(150),
    full_name VARCHAR(100),
    role VARCHAR(30),
    login_method VARCHAR(40) NOT NULL DEFAULT 'OTP',
    platform VARCHAR(40) NOT NULL DEFAULT 'UNKNOWN',
    app_version VARCHAR(40),
    device_info VARCHAR(255),
    ip_address VARCHAR(100),
    user_agent VARCHAR(400),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_app_user_logins_user_created ON app_user_logins(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_user_logins_created ON app_user_logins(created_at DESC);
