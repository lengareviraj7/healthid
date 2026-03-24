const express = require('express');
const router  = express.Router();
const pool    = require('../db/pool');

// ── Generate a random 6-digit OTP ────────────────────────────
function genOTP() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

// ── POST /api/otp/send ────────────────────────────────────────
// Body: { target: "9876543210" | "MH-2025-48291", purpose: "aadhaar_verify" | "report_upload" }
router.post('/send', async (req, res) => {
  try {
    const { target, purpose } = req.body;
    if (!target) return res.status(400).json({ success: false, message: 'target required' });

    const otp = genOTP();

    // Store in DB (expire any previous ones for same target+purpose)
    await pool.query(
      `UPDATE otp_sessions SET used = TRUE
       WHERE target = $1 AND purpose = $2 AND used = FALSE`,
      [target, purpose || 'verify']
    );

    await pool.query(
      `INSERT INTO otp_sessions (target, otp_code, purpose, expires_at)
       VALUES ($1, $2, $3, NOW() + INTERVAL '5 minutes')`,
      [target, otp, purpose || 'verify']
    );

    // In a real system: call UIDAI API / SMS gateway
    // For development we just log it
    console.log(`📱 OTP for ${target} [${purpose}]: ${otp}  (valid 5 min)`);

    return res.json({
      success: true,
      message: `OTP sent to ${target.length > 10 ? target.slice(0, 6) + '****' : target.slice(0,-4) + 'XXXX'}`,
      // Return OTP in dev mode so frontend can display it — remove in production
      devOtp: process.env.NODE_ENV !== 'production' ? otp : undefined,
    });
  } catch (err) {
    console.error('otp send error:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/otp/verify ──────────────────────────────────────
// Body: { target, otp, purpose }
router.post('/verify', async (req, res) => {
  try {
    const { target, otp, purpose } = req.body;
    if (!target || !otp) {
      return res.status(400).json({ success: false, message: 'target and otp required' });
    }

    const result = await pool.query(
      `SELECT id FROM otp_sessions
       WHERE target = $1
         AND otp_code = $2
         AND purpose = $3
         AND used = FALSE
         AND expires_at > NOW()
       LIMIT 1`,
      [target, otp, purpose || 'verify']
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Invalid or expired OTP' });
    }

    // Mark OTP as used
    await pool.query('UPDATE otp_sessions SET used = TRUE WHERE id = $1', [result.rows[0].id]);

    return res.json({ success: true, message: 'OTP verified successfully' });
  } catch (err) {
    console.error('otp verify error:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
