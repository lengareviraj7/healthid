/* ===== backend/services/email.js ===== */
const nodemailer = require('nodemailer');

// ── Create transporter ────────────────────────────────────────
// Uses Gmail SMTP if credentials provided, otherwise logs to console
function createTransporter() {
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASS) {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASS,   // Gmail App Password (not your account password)
      },
    });
  }
  // Dev mode: log to console instead
  return null;
}

// ── Generic send ──────────────────────────────────────────────
async function sendEmail({ to, subject, html, text }) {
  const transporter = createTransporter();

  if (!transporter) {
    console.log('\n📧 [EMAIL — DEV MODE — not sent, would have sent:]');
    console.log(`   To: ${to}`);
    console.log(`   Subject: ${subject}`);
    console.log(`   Body: ${text || '(html)'}\n`);
    return { success: true, devMode: true };
  }

  const info = await transporter.sendMail({
    from: `"HealthID India" <${process.env.GMAIL_USER}>`,
    to, subject, html, text,
  });
  console.log(`📧 Email sent: ${info.messageId}`);
  return { success: true, messageId: info.messageId };
}

// ── Specific email templates ──────────────────────────────────

async function sendReportUploadedEmail({ patientName, patientEmail, healthId, reportType, hospitalName, doctorName }) {
  return sendEmail({
    to: patientEmail,
    subject: `📋 New Report Uploaded — ${reportType} | HealthID India`,
    text: `Hi ${patientName}, a new ${reportType} was uploaded to your HealthID (${healthId}) by ${doctorName} at ${hospitalName}. Log in at http://localhost:3001/patient.html to view it.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#080c14;color:#f0f6ff;padding:2rem;border-radius:16px;border:1px solid #1e2d42">
        <div style="display:flex;align-items:center;gap:.5rem;margin-bottom:1.5rem">
          <span style="font-size:1.5rem">⚕</span>
          <strong style="color:#00d49a;font-size:1.1rem">HealthID India</strong>
        </div>
        <h2 style="color:#f0f6ff;margin-bottom:.5rem">New Report Uploaded 📋</h2>
        <p style="color:#94a3b8">Hi <strong style="color:#f0f6ff">${patientName}</strong>,</p>
        <p style="color:#94a3b8">A new medical report has been added to your Health ID:</p>
        <div style="background:#111827;border:1px solid #1e2d42;border-radius:12px;padding:1.25rem;margin:1.25rem 0">
          <div style="margin-bottom:.5rem"><span style="color:#64748b;font-size:.8rem">REPORT TYPE</span><br><strong>${reportType}</strong></div>
          <div style="margin-bottom:.5rem"><span style="color:#64748b;font-size:.8rem">UPLOADED BY</span><br><strong>${doctorName} · ${hospitalName}</strong></div>
          <div><span style="color:#64748b;font-size:.8rem">YOUR HEALTH ID</span><br><strong style="color:#00d49a">${healthId}</strong></div>
        </div>
        <a href="http://localhost:3001/patient.html" style="display:inline-block;background:#00d49a;color:#000;padding:.75rem 1.5rem;border-radius:50px;font-weight:700;text-decoration:none;margin-top:.5rem">View Report →</a>
        <p style="color:#64748b;font-size:.75rem;margin-top:1.5rem">HealthID India · Your records, always with you.</p>
      </div>
    `,
  });
}

async function sendConsentApprovedEmail({ patientName, patientEmail, healthId, purpose, hospitalName }) {
  return sendEmail({
    to: patientEmail,
    subject: `✅ Consent Approved — ${hospitalName} | HealthID India`,
    text: `Hi ${patientName}, ${hospitalName} has been granted access to your records for: "${purpose}". Log in to manage consents: http://localhost:3001/patient.html`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#080c14;color:#f0f6ff;padding:2rem;border-radius:16px;border:1px solid #1e2d42">
        <div style="margin-bottom:1.5rem"><span style="font-size:1.5rem">⚕</span> <strong style="color:#00d49a">HealthID India</strong></div>
        <h2>Consent Approved ✅</h2>
        <p style="color:#94a3b8">Hi <strong style="color:#f0f6ff">${patientName}</strong>,</p>
        <p style="color:#94a3b8"><strong style="color:#f0f6ff">${hospitalName}</strong> has been approved to access your records for <em>${purpose}</em>.</p>
        <p style="color:#94a3b8">Health ID: <strong style="color:#00d49a">${healthId}</strong></p>
        <a href="http://localhost:3001/patient.html" style="display:inline-block;background:#00d49a;color:#000;padding:.75rem 1.5rem;border-radius:50px;font-weight:700;text-decoration:none">Manage Consents →</a>
        <p style="color:#64748b;font-size:.75rem;margin-top:1.5rem">To revoke access at any time, visit your dashboard.</p>
      </div>
    `,
  });
}

async function sendWelcomeEmail({ patientName, patientEmail, healthId }) {
  return sendEmail({
    to: patientEmail,
    subject: `🎉 Welcome to HealthID India — Your ID is Ready!`,
    text: `Welcome ${patientName}! Your Health ID is: ${healthId}. Visit http://localhost:3001/patient.html to access your dashboard.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#080c14;color:#f0f6ff;padding:2rem;border-radius:16px;border:1px solid #1e2d42">
        <div style="margin-bottom:1.5rem"><span style="font-size:1.5rem">⚕</span> <strong style="color:#00d49a">HealthID India</strong></div>
        <h2>Your Health ID is Ready! 🎉</h2>
        <p style="color:#94a3b8">Welcome, <strong style="color:#f0f6ff">${patientName}</strong>!</p>
        <div style="background:linear-gradient(135deg,#0f2027,#1a3a4a);border:1px solid rgba(0,212,154,.3);border-radius:16px;padding:1.5rem;text-align:center;margin:1.25rem 0">
          <div style="font-size:.7rem;color:#00d49a;font-weight:700;letter-spacing:.1em;margin-bottom:.5rem">YOUR HEALTH ID</div>
          <div style="font-size:1.6rem;font-weight:900;color:#00d49a;letter-spacing:.08em">${healthId}</div>
          <div style="font-size:.9rem;color:#94a3b8;margin-top:.3rem">${patientName}</div>
        </div>
        <a href="http://localhost:3001/patient.html" style="display:inline-block;background:#00d49a;color:#000;padding:.75rem 1.5rem;border-radius:50px;font-weight:700;text-decoration:none">Open Dashboard →</a>
        <p style="color:#64748b;font-size:.75rem;margin-top:1.5rem">Save this email — your Health ID is permanent.</p>
      </div>
    `,
  });
}

module.exports = { sendEmail, sendReportUploadedEmail, sendConsentApprovedEmail, sendWelcomeEmail };
