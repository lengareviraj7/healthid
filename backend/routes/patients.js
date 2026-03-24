const express = require('express');
const router  = express.Router();
const crypto  = require('crypto');
const { v4: uuidv4 } = require('uuid');
const pool    = require('../db/pool');

// ── Helper: generate Health ID ────────────────────────────────
function makeHealthId() {
  const year = new Date().getFullYear();
  const num  = Math.floor(10000 + Math.random() * 89999);
  return `MH-${year}-${num}`;
}

// ── POST /api/patients/register ───────────────────────────────
router.post('/register', async (req, res) => {
  try {
    const { firstName, lastName, dob, mobile, bloodGroup, allergies,
            aadhaar, languagePref, consentOtpRequired, notifyOnUpload,
            emergencyAccess, medicineReminders } = req.body;

    if (!firstName || !lastName || !dob || !mobile || !aadhaar) {
      return res.status(400).json({ success: false, message: 'Missing required fields' });
    }

    // SHA-256 hash the Aadhaar — never store raw
    const aadhaarHash = crypto.createHash('sha256')
      .update(aadhaar.replace(/\s/g, ''))
      .digest('hex');

    // Ensure unique health ID
    let healthId, tries = 0;
    do {
      healthId = makeHealthId();
      tries++;
    } while (tries < 10);

    const result = await pool.query(
      `INSERT INTO patients
         (health_id, first_name, last_name, dob, mobile, blood_group, allergies,
          aadhaar_hash, language_pref, consent_otp_required, notify_on_upload,
          emergency_access, medicine_reminders)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       RETURNING health_id, first_name, last_name, blood_group, created_at`,
      [
        healthId,
        firstName.trim(), lastName.trim(),
        dob, mobile.replace(/\D/g, '').slice(-10),
        bloodGroup || 'Unknown',
        allergies   || 'None',
        aadhaarHash,
        languagePref        || 'English',
        consentOtpRequired  !== false,
        notifyOnUpload      !== false,
        !!emergencyAccess,
        medicineReminders   !== false,
      ]
    );

    const patient = result.rows[0];
    console.log(`✅ New patient registered: ${patient.health_id} — ${patient.first_name} ${patient.last_name}`);

    return res.status(201).json({
      success:  true,
      healthId: patient.health_id,
      name:     `${patient.first_name} ${patient.last_name}`,
      issuedAt: patient.created_at,
    });
  } catch (err) {
    console.error('register error:', err.message);
    return res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
});

// ── GET /api/patients/:healthId ───────────────────────────────
router.get('/:healthId', async (req, res) => {
  try {
    const { healthId } = req.params;
    const result = await pool.query(
      `SELECT health_id, first_name, last_name, dob, mobile,
              blood_group, allergies, language_pref, created_at
       FROM patients WHERE health_id = $1`,
      [healthId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Patient not found' });
    }
    const p = result.rows[0];
    const age = new Date().getFullYear() - new Date(p.dob).getFullYear();
    return res.json({
      success: true,
      patient: {
        healthId:   p.health_id,
        name:       `${p.first_name} ${p.last_name}`,
        age,
        bloodGroup: p.blood_group,
        allergies:  p.allergies,
        mobile:     p.mobile,
        memberSince: p.created_at,
      }
    });
  } catch (err) {
    console.error('get patient error:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/patients/:healthId/reports ──────────────────────
router.get('/:healthId/reports', async (req, res) => {
  try {
    const { healthId } = req.params;
    const result = await pool.query(
      `SELECT r.id, r.report_type, r.doctor_name, r.file_name,
              r.file_size, r.notes, r.uploaded_at, h.name AS hospital_name
       FROM reports r
       LEFT JOIN hospitals h ON r.hospital_id = h.id
       WHERE r.patient_health_id = $1
       ORDER BY r.uploaded_at DESC`,
      [healthId]
    );
    return res.json({ success: true, reports: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/patients/:healthId/consents ─────────────────────
router.get('/:healthId/consents', async (req, res) => {
  try {
    const { healthId } = req.params;
    const result = await pool.query(
      `SELECT c.id, c.doctor_name, c.purpose, c.status, c.created_at, h.name AS hospital_name
       FROM consent_requests c
       LEFT JOIN hospitals h ON c.hospital_id = h.id
       WHERE c.patient_health_id = $1
       ORDER BY c.created_at DESC`,
      [healthId]
    );
    return res.json({ success: true, consents: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
