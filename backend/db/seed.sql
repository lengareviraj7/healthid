-- HealthID India — Seed Data
-- Run AFTER schema.sql: psql healthid_india < backend/db/seed.sql

-- ── Hospital ─────────────────────────────────────────────────
INSERT INTO hospitals (id, name, city, license_no) VALUES
  ('00000000-0000-0000-0000-000000000001', 'Apollo Hospital', 'Mumbai', 'MH-HOSP-2020-001')
ON CONFLICT (license_no) DO NOTHING;

-- ── Demo Patients ────────────────────────────────────────────
-- aadhaar_hash = SHA-256 of 'DEMO_AADHAAR_<name>' — never real Aadhaar
INSERT INTO patients (health_id, first_name, last_name, dob, mobile, blood_group, allergies, aadhaar_hash) VALUES
  ('MH-2025-48291', 'Rahul',  'Sharma',   '1990-03-15', '9876543210', 'B+',  'None',       '6b86b273ff34fce19d6b804eff5a3f574abb4a16c97d55b8a83db66a9c15e1a'),
  ('MH-2025-19034', 'Priya',  'Malhotra', '1997-07-22', '9123456789', 'A+',  'Penicillin', '73b8c2a2c5b05b4c8b0e1ed327a70a1b985b3ea68a614fedf3d96e421c9b6f2'),
  ('MH-2024-77201', 'Arjun',  'Kumar',    '1973-11-08', '9988776655', 'O+',  'Aspirin',    'a4c2d6e9f8b1c3e5d7a0b2c4e6f8a0b2c4e6f8a0b2c4e6f8a0b2c4e6f8a0b2'),
  ('MH-2025-33891', 'Sunita', 'Gupta',    '1981-05-19', '9765432100', 'AB-', 'Ibuprofen',  'b3c5d7e9f1a3c5e7d9b1c3e5f7a9b1c3e5f7a9b1c3e5f7a9b1c3e5f7a9b1c3'),
  ('MH-2023-52149', 'Vijay',  'Joshi',    '1958-09-03', '9654321098', 'B-',  'None',       'c4d6e8f0a2c4e6f8d0b2c4e6f8a0b2c4e6f8a0b2c4e6f8a0b2c4e6f8a0b2c4')
ON CONFLICT (health_id) DO NOTHING;

-- ── Sample Reports ───────────────────────────────────────────
INSERT INTO reports (patient_health_id, hospital_id, report_type, doctor_name, file_name, notes) VALUES
  ('MH-2025-48291', '00000000-0000-0000-0000-000000000001', 'Lab Report',         'Dr. Rajesh Mehra',  'CBC_Rahul_Mar2026.pdf',          'Complete blood count — within normal range'),
  ('MH-2025-48291', '00000000-0000-0000-0000-000000000001', 'Prescription',       'Dr. Rajesh Mehra',  'Rx_Rahul_Feb2026.pdf',           'Metformin 500mg / Amlodipine 5mg'),
  ('MH-2025-48291', '00000000-0000-0000-0000-000000000001', 'X-Ray / Radiology',  'Dr. Neha Shah',     'Chest_Xray_Rahul_Jan2026.pdf',   'Chest X-Ray — clear'),
  ('MH-2025-19034', '00000000-0000-0000-0000-000000000001', 'Lab Report',         'Dr. Neha Shah',     'Thyroid_Priya_Feb2026.pdf',      'TSH levels slightly elevated'),
  ('MH-2024-77201', '00000000-0000-0000-0000-000000000001', 'Discharge Summary',  'Dr. Rajesh Mehra',  'Discharge_Arjun_Dec2025.pdf',    'Post-bypass recovery — stable')
ON CONFLICT DO NOTHING;

-- ── Consent Requests ─────────────────────────────────────────
INSERT INTO consent_requests (patient_health_id, hospital_id, doctor_name, purpose, status) VALUES
  ('MH-2025-48291', '00000000-0000-0000-0000-000000000001', 'Dr. Rajesh Mehra', 'Full history access', 'pending'),
  ('MH-2025-19034', '00000000-0000-0000-0000-000000000001', 'Dr. Neha Shah',    'Lab results upload',  'pending'),
  ('MH-2024-77201', '00000000-0000-0000-0000-000000000001', 'Dr. Rajesh Mehra', 'Prescription write',  'pending')
ON CONFLICT DO NOTHING;

\echo '✅ Seed data inserted'
