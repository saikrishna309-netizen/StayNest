CREATE TABLE IF NOT EXISTS owner_maintenance_issues (
  id VARCHAR(64) PRIMARY KEY,
  owner_id UUID NOT NULL,
  property_id VARCHAR(100) NOT NULL,
  property_name VARCHAR(255) NOT NULL,
  room_number VARCHAR(100),
  issue_category VARCHAR(50) NOT NULL,
  selected_option VARCHAR(255) NOT NULL,
  description TEXT,
  photos_json TEXT,
  handled_by VARCHAR(120),
  priority VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
  status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
  reported_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_owner_maint_issues_owner ON owner_maintenance_issues(owner_id, reported_date DESC);

CREATE TABLE IF NOT EXISTS owner_electricity_bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL,
  property_id VARCHAR(100) NOT NULL,
  board VARCHAR(255) NOT NULL,
  consumer_number VARCHAR(100) NOT NULL,
  billing_month VARCHAR(20) NOT NULL,
  units INT NOT NULL DEFAULT 0,
  bill_amount_rupees INT NOT NULL DEFAULT 0,
  bill_date VARCHAR(50),
  due_date VARCHAR(50),
  status VARCHAR(40) NOT NULL DEFAULT 'UNPAID',
  sub_meter_rate VARCHAR(20) NOT NULL DEFAULT '10',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_owner_elec_bills_owner_prop ON owner_electricity_bills(owner_id, property_id, updated_at DESC);
