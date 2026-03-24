/* ===== backend/middleware/auth.js ===== */
const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'healthid_super_secret_2026';

/**
 * Verifies JWT from:
 *  1. httpOnly cookie  (web browser)
 *  2. Authorization: Bearer <token>  (API clients)
 */
function requireAuth(req, res, next) {
  const token = (req.cookies && req.cookies.healthid_token)
    || (req.headers.authorization || '').replace('Bearer ', '').trim();

  if (!token) {
    // Check if this is an API call or page navigation
    if (req.accepts('html') && !req.path.startsWith('/api')) {
      return res.redirect('/patient-login.html');
    }
    return res.status(401).json({ success: false, message: 'Not authenticated' });
  }

  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch (err) {
    if (req.accepts('html') && !req.path.startsWith('/api')) {
      return res.redirect('/patient-login.html');
    }
    return res.status(401).json({ success: false, message: 'Token invalid or expired' });
  }
}

function requireHospitalAuth(req, res, next) {
  const token = (req.cookies && req.cookies.healthid_hospital_token)
    || (req.headers.authorization || '').replace('Bearer ', '').trim();

  if (!token) {
    if (req.accepts('html') && !req.path.startsWith('/api')) {
      return res.redirect('/hospital-login.html');
    }
    return res.status(401).json({ success: false, message: 'Hospital not authenticated' });
  }

  try {
    const decoded = jwt.verify(token, SECRET);
    if (decoded.role !== 'hospital') {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    req.hospital = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Token invalid or expired' });
  }
}

function signPatientToken(patient) {
  return jwt.sign(
    { healthId: patient.health_id, name: patient.name, role: 'patient' },
    SECRET,
    { expiresIn: '7d' }
  );
}

function signHospitalToken(hospital) {
  return jwt.sign(
    { hospitalId: hospital.id, name: hospital.name, role: 'hospital' },
    SECRET,
    { expiresIn: '12h' }
  );
}

module.exports = { requireAuth, requireHospitalAuth, signPatientToken, signHospitalToken };
