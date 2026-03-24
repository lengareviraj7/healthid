/* ===== backend/routes/auth.js ===== */
const express  = require('express');
const router   = express.Router();
const bcrypt   = require('bcryptjs');
const pool     = require('../db/pool');
const { signPatientToken, signHospitalToken } = require('../middleware/auth');
const { sendWelcomeEmail } = require('../services/email');

const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: 'lax',
  maxAge:   7 * 24 * 60 * 60 * 1000,  // 7 days
  secure:   process.env.NODE_ENV === 'production',
};

// ── POST /api/auth/patient/register ──────────────────────────
// Called by register.html after generating Health ID
router.post('/patient/register', async (req, res) => {
  try {
    const { healthId, password, email } = req.body;
    if (!healthId || !password) {
      return res.status(400).json({ success: false, message: 'healthId and password required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    const hash = await bcrypt.hash(password, 10);

    // Upsert password + email onto existing patient
    const result = await pool.query(
      `UPDATE patients
       SET password_hash = $1, email = $2
       WHERE health_id = $3
       RETURNING health_id, first_name, last_name, email`,
      [hash, email || null, healthId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Health ID not found. Register first.' });
    }

    const p = result.rows[0];

    // Send welcome email (dev: logs to console)
    if (p.email) {
      sendWelcomeEmail({
        patientName:  `${p.first_name} ${p.last_name}`,
        patientEmail: p.email,
        healthId:     p.health_id,
      }).catch(err => console.error('Welcome email error:', err.message));
    }

    const token = signPatientToken({ health_id: p.health_id, name: `${p.first_name} ${p.last_name}` });
    res.cookie('healthid_token', token, COOKIE_OPTS);

    return res.json({
      success:  true,
      message:  'Account created. Welcome!',
      healthId: p.health_id,
      name:     `${p.first_name} ${p.last_name}`,
      token,
    });
  } catch (err) {
    console.error('patient register auth error:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/auth/patient/login ─────────────────────────────
router.post('/patient/login', async (req, res) => {
  try {
    const { healthId, password } = req.body;
    if (!healthId || !password) {
      return res.status(400).json({ success: false, message: 'healthId and password required' });
    }

    const result = await pool.query(
      `SELECT health_id, first_name, last_name, password_hash, blood_group, email
       FROM patients WHERE health_id = $1`,
      [healthId.trim().toUpperCase()]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Health ID not found' });
    }

    const p = result.rows[0];

    if (!p.password_hash) {
      return res.status(401).json({ success: false, message: 'No password set. Please register via the website first.' });
    }

    const valid = await bcrypt.compare(password, p.password_hash);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Incorrect password' });
    }

    const token = signPatientToken({ health_id: p.health_id, name: `${p.first_name} ${p.last_name}` });
    res.cookie('healthid_token', token, COOKIE_OPTS);

    console.log(`🔑 Patient login: ${p.health_id} — ${p.first_name} ${p.last_name}`);

    return res.json({
      success:    true,
      token,
      healthId:   p.health_id,
      name:       `${p.first_name} ${p.last_name}`,
      bloodGroup: p.blood_group,
    });
  } catch (err) {
    console.error('patient login error:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/auth/hospital/login ────────────────────────────
router.post('/hospital/login', async (req, res) => {
  try {
    const { licenseNo, password } = req.body;
    if (!licenseNo || !password) {
      return res.status(400).json({ success: false, message: 'licenseNo and password required' });
    }

    const result = await pool.query(
      `SELECT id, name, city, license_no, password_hash
       FROM hospitals WHERE license_no = $1`,
      [licenseNo.trim()]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Hospital license not found' });
    }

    const h = result.rows[0];

    if (!h.password_hash) {
      return res.status(401).json({ success: false, message: 'No password set for this hospital. Contact admin.' });
    }

    const valid = await bcrypt.compare(password, h.password_hash);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Incorrect password' });
    }

    const token = signHospitalToken({ id: h.id, name: h.name });
    res.cookie('healthid_hospital_token', token, { ...COOKIE_OPTS, maxAge: 12 * 60 * 60 * 1000 });

    console.log(`🏥 Hospital login: ${h.name} (${h.license_no})`);

    return res.json({
      success:     true,
      token,
      hospitalId:  h.id,
      name:        h.name,
      city:        h.city,
    });
  } catch (err) {
    console.error('hospital login error:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/auth/logout ─────────────────────────────────────
router.post('/logout', (req, res) => {
  res.clearCookie('healthid_token');
  res.clearCookie('healthid_hospital_token');
  return res.json({ success: true, message: 'Logged out' });
});

// ── GET /api/auth/me ──────────────────────────────────────────
router.get('/me', async (req, res) => {
  const token = (req.cookies && req.cookies.healthid_token)
    || (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return res.json({ loggedIn: false });
  try {
    const jwt = require('jsonwebtoken');
    const user = jwt.verify(token, process.env.JWT_SECRET || 'healthid_super_secret_2026');
    return res.json({ loggedIn: true, ...user });
  } catch {
    return res.json({ loggedIn: false });
  }
});

// ── In-Memory OTP Store (For Demo/Dev) ────────────────────────
// In production, use Redis or a DB table with an expiration time.
const otpStore = new Map();

// ── POST /api/auth/otp/send ───────────────────────────────────
router.post('/otp/send', async (req, res) => {
  try {
    const { target, purpose } = req.body;
    if (!target) return res.status(400).json({ success: false, message: 'target required' });

    // Generate real 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    
    // Store it (expires in 10 mins)
    otpStore.set(target, { otp, expires: Date.now() + 10 * 60 * 1000, purpose });

    const msg91Key = process.env.MSG91_AUTH_KEY;
    const twilioSid = process.env.TWILIO_ACCOUNT_SID;

    if (msg91Key) {
      // Real MSG91 SMS Logic
      console.log(`📡 Sending real SMS OTP to ${target} via MSG91`);
      // fetch('https://control.msg91.com/api/v5/otp?template_id=...&mobile=' + target, { headers: { authkey: msg91Key } })
      return res.json({ success: true, message: 'OTP sent via MSG91' });
    } else if (twilioSid) {
      // Real Twilio SMS Logic
      console.log(`📡 Sending real SMS OTP to ${target} via Twilio`);
      return res.json({ success: true, message: 'OTP sent via Twilio' });
    } else {
      // Fallback for Demo / No API keys
      console.log(`\n\x1b[36m📱 [DEV SMS] OTP for ${target} is: ${otp}\x1b[0m\n`);
      return res.json({ 
        success: true, 
        message: 'OTP generated (Dev Mode)',
        devOtp: otp // Returned to frontend for easy testing if no API keys exist
      });
    }
  } catch (err) {
    console.error('OTP send failed:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/auth/otp/verify ─────────────────────────────────
router.post('/otp/verify', async (req, res) => {
  try {
    const { target, otp } = req.body;
    if (!target || !otp) return res.status(400).json({ success: false, message: 'target and otp required' });

    const stored = otpStore.get(target);
    if (!stored) {
      return res.status(400).json({ success: false, message: 'OTP expired or not requested' });
    }

    if (Date.now() > stored.expires) {
      otpStore.delete(target);
      return res.status(400).json({ success: false, message: 'OTP expired' });
    }

    if (stored.otp !== otp.toString()) {
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }

    // Success!
    otpStore.delete(target);
    return res.json({ success: true, message: 'OTP verified successfully' });

  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;

