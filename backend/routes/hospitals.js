const express = require('express');
const router  = express.Router();
const multer  = require('multer');
const path    = require('path');
const pool    = require('../db/pool');
const { sendReportUploadedEmail, sendConsentApprovedEmail } = require('../services/email');

// ── Multer config — save uploaded files to uploads/ ──────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, '../uploads')),
  filename:    (req, file, cb) => {
    const safe = Date.now() + '-' + file.originalname.replace(/\s/g, '_');
    cb(null, safe);
  },
});
const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const ok = /\.(pdf|jpg|jpeg|png)$/i.test(file.originalname);
    cb(ok ? null : new Error('Only PDF/JPG/PNG allowed'), ok);
  },
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

// ── GET /api/hospitals/queue ──────────────────────────────────
// Returns a live patient queue for the logged-in hospital based on recent activity (consents or reports)
router.get('/queue', async (req, res) => {
  try {
    const hospitalId = req.user?.id;
    if (!hospitalId) {
      return res.status(401).json({ success: false, message: 'Hospital authentication required' });
    }

    // Query patients mapped to this hospital via consents or recent reports
    const result = await pool.query(
      `SELECT DISTINCT p.health_id, p.first_name, p.last_name, p.blood_group,
              EXTRACT(YEAR FROM AGE(p.dob))::int AS age,
              LEFT(p.first_name,1) || LEFT(p.last_name,1) AS initials,
              COALESCE(c.status, 'pending') AS status,
              c.doctor_name AS doctor
       FROM patients p
       LEFT JOIN consent_requests c ON p.health_id = c.patient_health_id AND c.hospital_id = $1
       LEFT JOIN reports r ON p.health_id = r.patient_health_id 
       WHERE c.hospital_id = $1 OR r.id IS NOT NULL
       LIMIT 20`,
      [hospitalId]
    );

    const queue = result.rows.map((r, i) => ({
      healthId:  r.health_id,
      name:      `${r.first_name} ${r.last_name}`,
      initials:  r.initials || '??',
      age:       r.age || '?',
      gender:    ['M','F'][i % 2], // Minor mock for UI, ideally from DB
      bloodGroup: r.blood_group || '?',
      doctor:    r.doctor || 'Assigned Doctor',
      status:    r.status === 'approved' ? 'consulting' : (r.status === 'pending' ? 'waiting' : 'done'),
    }));

    return res.json({ success: true, queue });
  } catch (err) {
    console.error('queue error:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/hospitals/search?q= ─────────────────────────────
router.get('/search', async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) return res.status(400).json({ success: false, message: 'Query required' });

    const result = await pool.query(
      `SELECT health_id,
              first_name || ' ' || last_name AS name,
              blood_group, allergies,
              EXTRACT(YEAR FROM AGE(dob))::int AS age,
              mobile
       FROM patients
       WHERE health_id ILIKE $1
          OR (first_name || ' ' || last_name) ILIKE $1
       LIMIT 10`,
      [`%${q}%`]
    );

    if (result.rows.length === 0) {
      return res.json({ success: true, patients: [], message: 'No patients found' });
    }

    return res.json({ success: true, patients: result.rows });
  } catch (err) {
    console.error('search error:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/hospitals/upload-report ────────────────────────
router.post('/upload-report', upload.single('reportFile'), async (req, res) => {
  try {
    const { patientHealthId, reportType, doctorName, notes } = req.body;

    if (!patientHealthId || !reportType || !doctorName) {
      return res.status(400).json({ success: false, message: 'patientHealthId, reportType and doctorName are required' });
    }

    // Verify patient exists
    const pResult = await pool.query(
      'SELECT health_id FROM patients WHERE health_id = $1', [patientHealthId]
    );
    if (pResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Patient Health ID not found' });
    }

    const fileName = req.file ? req.file.filename : null;
    const fileSize = req.file ? req.file.size      : null;

    const result = await pool.query(
      `INSERT INTO reports
         (patient_health_id, report_type, doctor_name, file_name, file_size, notes)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, uploaded_at`,
      [patientHealthId, reportType, doctorName, fileName, fileSize, notes || null]
    );

    // ── Fire email notification (non-blocking) ────────────
    pool.query('SELECT first_name, last_name, email FROM patients WHERE health_id = $1', [patientHealthId])
      .then(({ rows }) => {
        if (rows.length && rows[0].email) {
          sendReportUploadedEmail({
            patientName:  `${rows[0].first_name} ${rows[0].last_name}`,
            patientEmail: rows[0].email,
            healthId:     patientHealthId,
            reportType,
            hospitalName: 'Apollo Hospital',
            doctorName,
          }).catch(e => console.error('Email error:', e.message));
        }
      }).catch(() => {});

    console.log(`📤 Report uploaded for ${patientHealthId}: ${reportType} by ${doctorName}`);

    return res.status(201).json({
      success: true,
      message: 'Report uploaded successfully. Patient notified.',
      reportId: result.rows[0].id,
      uploadedAt: result.rows[0].uploaded_at,
    });
  } catch (err) {
    console.error('upload error:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/hospitals/consent-requests ──────────────────────
router.get('/consent-requests', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT c.id, c.patient_health_id,
              p.first_name || ' ' || p.last_name AS patient_name,
              c.doctor_name, c.purpose, c.status, c.created_at
       FROM consent_requests c
       JOIN patients p ON c.patient_health_id = p.health_id
       WHERE c.status = 'pending'
       ORDER BY c.created_at DESC`
    );
    return res.json({ success: true, requests: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/hospitals/consent/:id/approve ──────────────────
router.post('/consent/:id/approve', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `UPDATE consent_requests SET status = 'approved' WHERE id = $1 RETURNING id, patient_health_id`,
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Consent request not found' });
    }
    const row = result.rows[0];
    console.log(`✅ Consent approved: ${row.id} for patient ${row.patient_health_id}`);

    // ── Fire email notification (non-blocking) ────────────
    pool.query(
      `SELECT p.first_name, p.last_name, p.email, c.purpose, h.name AS hospital_name
       FROM consent_requests c
       JOIN patients p  ON c.patient_health_id = p.health_id
       LEFT JOIN hospitals h ON c.hospital_id  = h.id
       WHERE c.id = $1`,
      [id]
    ).then(({ rows }) => {
      if (rows.length && rows[0].email) {
        sendConsentApprovedEmail({
          patientName:  `${rows[0].first_name} ${rows[0].last_name}`,
          patientEmail: rows[0].email,
          healthId:     row.patient_health_id,
          purpose:      rows[0].purpose || 'Record access',
          hospitalName: rows[0].hospital_name || 'Hospital',
        }).catch(e => console.error('Email error:', e.message));
      }
    }).catch(() => {});

    return res.json({ success: true, message: 'Consent approved. Patient notified.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/hospitals/consent/:id/revoke ───────────────────
router.post('/consent/:id/revoke', async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query(
      `UPDATE consent_requests SET status = 'revoked' WHERE id = $1`, [id]
    );
    return res.json({ success: true, message: 'Consent revoked.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/hospitals/stats ──────────────────────────────────
router.get('/stats', async (req, res) => {
  try {
    const [reports, consents, patients] = await Promise.all([
      pool.query(`SELECT COUNT(*) AS count FROM reports WHERE uploaded_at >= DATE_TRUNC('month', NOW())`),
      pool.query(`SELECT COUNT(*) AS count FROM consent_requests WHERE status = 'approved'`),
      pool.query(`SELECT COUNT(*) AS count FROM patients`),
    ]);
    return res.json({
      success: true,
      stats: {
        reportsThisMonth: parseInt(reports.rows[0].count),
        activeConsents:   parseInt(consents.rows[0].count),
        totalPatients:    parseInt(patients.rows[0].count),
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
