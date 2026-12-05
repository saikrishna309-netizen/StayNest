-- =============================================================================
-- StayNest V8: Sync ₹149 (Max 2 Properties) & ₹399 (Unlimited Properties) Plans
-- =============================================================================

-- Deactivate legacy seed plans that aren't part of the ₹149 / ₹399 mobile pricing
UPDATE subscription_plans
SET active = FALSE, archived = TRUE
WHERE plan_code IN ('STARTER', 'GROWTH', 'BUSINESS');

-- Upsert ₹149/mo Pro Plan (Up to 2 Properties, Yearly ₹1,609 = 10% off)
INSERT INTO subscription_plans
  (id, plan_code, name, description, price_monthly_paise, price_annual_paise, max_properties, max_rooms, max_beds, max_staff_seats, trial_days, duration_days, reports_access, export_access, active, archived)
VALUES
  ('e1490000-0000-0000-0000-000000000149', 'PRO_149', 'StayNest Pro (Up to 2 Properties)', 'Manage up to 2 PG/Hostel/Rental buildings with full billing, WhatsApp reminders & reports', 14900, 160900, 2, 100, 300, 3, 30, 30, TRUE, TRUE, TRUE, FALSE)
ON CONFLICT (plan_code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  price_monthly_paise = 14900,
  price_annual_paise = 160900,
  max_properties = 2,
  active = TRUE,
  archived = FALSE;

-- Upsert ₹399/mo Pro Plus Plan (More than 2 / Unlimited Properties, Yearly ₹4,309 = 10% off)
INSERT INTO subscription_plans
  (id, plan_code, name, description, price_monthly_paise, price_annual_paise, max_properties, max_rooms, max_beds, max_staff_seats, trial_days, duration_days, reports_access, export_access, active, archived)
VALUES
  ('e3990000-0000-0000-0000-000000000399', 'PRO_399', 'StayNest Pro Plus (Unlimited Properties)', 'Add more than 2 properties with unlimited buildings, rooms, beds, staff & priority support', 39900, 430900, 999, 2000, 10000, 20, 30, 30, TRUE, TRUE, TRUE, FALSE)
ON CONFLICT (plan_code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  price_monthly_paise = 39900,
  price_annual_paise = 430900,
  max_properties = 999,
  active = TRUE,
  archived = FALSE;
