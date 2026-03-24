/* ===== backend/routes/vitals.js ===== */
const express = require('express');
const router  = express.Router();
const pool    = require('../db/pool');

// ── POST /api/vitals/:healthId ────────────────────────────────
// Log a new vitals reading
router.post('/:healthId', async (req, res) => {
  try {
    const { healthId } = req.params;
    const { bpSystolic, bpDiastolic, sugar, weight, temp, spo2, pulse } = req.body;

    if (!bpSystolic && !sugar && !weight && !temp) {
      return res.status(400).json({ success: false, message: 'At least one vital required' });
    }

    // Check patient exists
    const pCheck = await pool.query('SELECT health_id FROM patients WHERE health_id = $1', [healthId]);
    if (pCheck.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Patient not found' });
    }

    const result = await pool.query(
      `INSERT INTO vitals (patient_health_id, bp_systolic, bp_diastolic, sugar, weight, temperature, spo2, pulse)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [healthId,
       bpSystolic  || null, bpDiastolic || null,
       sugar       || null, weight      || null,
       temp        || null, spo2        || null,
       pulse       || null]
    );

    console.log(`💓 Vitals logged for ${healthId}: BP ${bpSystolic}/${bpDiastolic}, Sugar ${sugar}`);

    return res.status(201).json({ success: true, vitals: result.rows[0] });
  } catch (err) {
    console.error('vitals post error:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/vitals/:healthId ─────────────────────────────────
// Get last 3 months of vitals readings (for chart)
router.get('/:healthId', async (req, res) => {
  try {
    const { healthId } = req.params;
    const limit = Math.min(parseInt(req.query.limit) || 30, 100);

    const result = await pool.query(
      `SELECT id, bp_systolic, bp_diastolic, sugar, weight, temperature, spo2, pulse, recorded_at
       FROM vitals
       WHERE patient_health_id = $1
       ORDER BY recorded_at DESC
       LIMIT $2`,
      [healthId, limit]
    );

    return res.json({ success: true, vitals: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/vitals/:healthId/latest ─────────────────────────
// Latest single reading for the dashboard cards
router.get('/:healthId/latest', async (req, res) => {
  try {
    const { healthId } = req.params;
    const result = await pool.query(
      `SELECT bp_systolic, bp_diastolic, sugar, weight, temperature, spo2, pulse, recorded_at
       FROM vitals WHERE patient_health_id = $1 ORDER BY recorded_at DESC LIMIT 1`,
      [healthId]
    );
    if (result.rows.length === 0) {
      return res.json({ success: true, vitals: null });
    }
    return res.json({ success: true, vitals: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
