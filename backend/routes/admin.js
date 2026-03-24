/* ===== backend/routes/admin.js ===== */
const express = require('express');
const router  = express.Router();
const pool    = require('../db/pool');

// Very simple admin check — in production use proper admin role + JWT
function isAdmin(req, res, next) {
  const key = req.headers['x-admin-key'] || req.query.key;
  if (key === (process.env.ADMIN_KEY || 'healthid_admin_2026')) return next();
  return res.status(403).json({ success: false, message: 'Admin access denied' });
}

// ── GET /api/admin/stats ──────────────────────────────────────
router.get('/stats', isAdmin, async (req, res) => {
  try {
    const [patients, hospitals, reports, consents, vitals] = await Promise.all([
      pool.query('SELECT COUNT(*) AS count FROM patients'),
      pool.query('SELECT COUNT(*) AS count FROM hospitals'),
      pool.query('SELECT COUNT(*) AS count FROM reports'),
      pool.query("SELECT COUNT(*) AS count FROM consent_requests WHERE status='approved'"),
      pool.query('SELECT COUNT(*) AS count FROM vitals'),
    ]);
    return res.json({
      success: true,
      stats: {
        totalPatients:   parseInt(patients.rows[0].count),
        totalHospitals:  parseInt(hospitals.rows[0].count),
        totalReports:    parseInt(reports.rows[0].count),
        activeConsents:  parseInt(consents.rows[0].count),
        vitalsLogged:    parseInt(vitals.rows[0].count),
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/admin/patients ───────────────────────────────────
router.get('/patients', isAdmin, async (req, res) => {
  try {
    const page  = parseInt(req.query.page)  || 1;
    const limit = parseInt(req.query.limit) || 20;
    const search = req.query.q || '';

    const result = await pool.query(
      `SELECT health_id,
              first_name || ' ' || last_name AS name,
              mobile, blood_group, email,
              created_at,
              CASE WHEN password_hash IS NOT NULL THEN true ELSE false END AS has_login
       FROM patients
       WHERE (first_name || ' ' || last_name) ILIKE $1
          OR health_id ILIKE $1
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [`%${search}%`, limit, (page - 1) * limit]
    );

    const total = await pool.query(
      `SELECT COUNT(*) AS count FROM patients
       WHERE (first_name || ' ' || last_name) ILIKE $1 OR health_id ILIKE $1`,
      [`%${search}%`]
    );

    return res.json({
      success:  true,
      patients: result.rows,
      total:    parseInt(total.rows[0].count),
      page, limit,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/admin/hospitals ──────────────────────────────────
router.get('/hospitals', isAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT h.id, h.name, h.city, h.license_no,
              COUNT(DISTINCT r.id)  AS report_count,
              COUNT(DISTINCT c.id)  AS consent_count
       FROM hospitals h
       LEFT JOIN reports r          ON r.hospital_id = h.id
       LEFT JOIN consent_requests c ON c.hospital_id = h.id
       GROUP BY h.id ORDER BY h.name`
    );
    return res.json({ success: true, hospitals: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/admin/hospitals ─────────────────────────────────
// Register a new hospital (sets their password)
router.post('/hospitals', isAdmin, async (req, res) => {
  try {
    const { name, city, licenseNo, password } = req.body;
    if (!name || !licenseNo || !password) {
      return res.status(400).json({ success: false, message: 'name, licenseNo, and password required' });
    }
    const bcrypt = require('bcryptjs');
    const hash   = await bcrypt.hash(password, 10);

    const result = await pool.query(
      `INSERT INTO hospitals (name, city, license_no, password_hash)
       VALUES ($1,$2,$3,$4) RETURNING id, name, license_no`,
      [name, city || '', licenseNo, hash]
    );
    console.log(`🏥 New hospital added: ${result.rows[0].name} (${result.rows[0].license_no})`);
    return res.status(201).json({ success: true, hospital: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ success: false, message: 'License number already registered' });
    }
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/admin/reports ────────────────────────────────────
router.get('/reports', isAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT r.id, r.patient_health_id, r.report_type, r.doctor_name,
              r.file_name, r.uploaded_at, h.name AS hospital_name
       FROM reports r
       LEFT JOIN hospitals h ON r.hospital_id = h.id
       ORDER BY r.uploaded_at DESC LIMIT 50`
    );
    return res.json({ success: true, reports: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
