-- HealthID India — PostgreSQL Schema
-- Run: psql healthid_india < backend/db/schema.sql

-- ── Extensions ────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ── Patients ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS patients (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  health_id               VARCHAR(20)  UNIQUE NOT NULL,
  first_name              VARCHAR(80)  NOT NULL,
  last_name               VARCHAR(80)  NOT NULL,
  dob                     DATE         NOT NULL,
  mobile                  VARCHAR(15)  NOT NULL,
  blood_group             VARCHAR(5)   NOT NULL DEFAULT 'Unknown',
  allergies               TEXT         DEFAULT 'None',
  aadhaar_hash            CHAR(64)     NOT NULL,          -- SHA-256 hex
  language_pref           VARCHAR(20)  DEFAULT 'English',
  consent_otp_required    BOOLEAN      DEFAULT TRUE,
  notify_on_upload        BOOLEAN      DEFAULT TRUE,
  emergency_access        BOOLEAN      DEFAULT FALSE,
  medicine_reminders      BOOLEAN      DEFAULT TRUE,
  created_at              TIMESTAMPTZ  DEFAULT NOW()
);

-- ── Hospitals ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS hospitals (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        VARCHAR(150) NOT NULL,
  city        VARCHAR(80),
  license_no  VARCHAR(40)  UNIQUE,
  created_at  TIMESTAMPTZ  DEFAULT NOW()
);

-- ── Medical Reports ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS reports (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_health_id VARCHAR(20)  NOT NULL REFERENCES patients(health_id) ON DELETE CASCADE,
  hospital_id      UUID         REFERENCES hospitals(id),
  report_type      VARCHAR(40)  NOT NULL DEFAULT 'Lab Report',
  doctor_name      VARCHAR(100) NOT NULL,
  file_name        VARCHAR(255),
  file_size        INT,
  notes            TEXT,
  uploaded_at      TIMESTAMPTZ  DEFAULT NOW()
);

-- ── Consent Requests ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS consent_requests (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_health_id VARCHAR(20)  NOT NULL REFERENCES patients(health_id) ON DELETE CASCADE,
  hospital_id      UUID         REFERENCES hospitals(id),
  doctor_name      VARCHAR(100),
  purpose          VARCHAR(150),
  status           VARCHAR(20)  DEFAULT 'pending'
                                CHECK (status IN ('pending','approved','revoked')),
  created_at       TIMESTAMPTZ  DEFAULT NOW()
);

-- ── OTP Sessions ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS otp_sessions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target      VARCHAR(50)  NOT NULL,    -- mobile or health_id
  otp_code    CHAR(6)      NOT NULL,
  purpose     VARCHAR(40)  DEFAULT 'verify',
  expires_at  TIMESTAMPTZ  NOT NULL DEFAULT (NOW() + INTERVAL '5 minutes'),
  used        BOOLEAN      DEFAULT FALSE,
  created_at  TIMESTAMPTZ  DEFAULT NOW()
);

-- ── Indexes ───────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_reports_patient   ON reports(patient_health_id);
CREATE INDEX IF NOT EXISTS idx_consent_patient   ON consent_requests(patient_health_id);
CREATE INDEX IF NOT EXISTS idx_consent_status    ON consent_requests(status);
CREATE INDEX IF NOT EXISTS idx_otp_target        ON otp_sessions(target);

\echo '✅ Schema created successfully'
