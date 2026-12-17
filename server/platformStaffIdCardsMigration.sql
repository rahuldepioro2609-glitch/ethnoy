-- Platform Staff ID Card & Online Verification Profile (Super Admin managed).
-- Stores official ID card details (designation, contact, joining date, photo) linked to platform_staff_accounts.
CREATE TABLE IF NOT EXISTS platform_staff_profiles (
  account_id TEXT PRIMARY KEY REFERENCES platform_staff_accounts(id) ON DELETE CASCADE,
  designation TEXT NOT NULL DEFAULT '',
  contact_email TEXT NOT NULL DEFAULT '',
  contact_phone TEXT NOT NULL DEFAULT '',
  joining_date TEXT NOT NULL DEFAULT '',
  photo_data_url TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
