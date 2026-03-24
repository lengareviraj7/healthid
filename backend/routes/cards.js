const express = require('express');
const router  = express.Router();
const QRCode  = require('qrcode');
const PDFDocument = require('pdfkit');
const pool    = require('../db/pool');

// ── GET /api/patients/:healthId/qr ───────────────────────────
// Returns a PNG QR code image encoding the Health ID
router.get('/:healthId/qr', async (req, res) => {
  try {
    const { healthId } = req.params;
    const payload = JSON.stringify({
      healthId,
      system: 'HealthID India',
      scannedAt: new Date().toISOString(),
    });
    const png = await QRCode.toBuffer(payload, {
      errorCorrectionLevel: 'H',
      width: 300,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
    });
    res.set('Content-Type', 'image/png');
    res.set('Cache-Control', 'public, max-age=3600');
    res.send(png);
  } catch (err) {
    console.error('QR generation error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/patients/:healthId/card ─────────────────────────
// Returns a PDF Health ID card for download
router.get('/:healthId/card', async (req, res) => {
  try {
    const { healthId } = req.params;
    const result = await pool.query(
      `SELECT health_id, first_name, last_name, dob, blood_group, allergies, created_at
       FROM patients WHERE health_id = $1`,
      [healthId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Patient not found' });
    }
    const p = result.rows[0];
    const name = `${p.first_name} ${p.last_name}`;
    const dob  = new Date(p.dob).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' });
    const issued = new Date(p.created_at).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' });

    // Build PDF
    const doc = new PDFDocument({ size: [340, 200], margin: 0 });
    res.set('Content-Type', 'application/pdf');
    res.set('Content-Disposition', `attachment; filename="HealthID_${healthId}.pdf"`);
    doc.pipe(res);

    // Background gradient simulation
    doc.rect(0, 0, 340, 200).fill('#0f2027');

    // Accent border
    doc.roundedRect(4, 4, 332, 192, 12).stroke('#00d49a').strokeOpacity(0.6);

    // Header
    doc.fillColor('#00d49a').fontSize(8).font('Helvetica-Bold')
       .text('HEALTHID INDIA', 20, 18, { characterSpacing: 1.5 });
    doc.fillColor('#94a3b8').fontSize(7)
       .text('Government of India · Digital Health Authority', 20, 30);

    // Name + Health ID
    doc.fillColor('#f0f6ff').fontSize(14).font('Helvetica-Bold')
       .text(name, 20, 52);
    doc.fillColor('#00d49a').fontSize(11).font('Helvetica-Bold')
       .text(p.health_id, 20, 70);

    // Details
    doc.fillColor('#64748b').fontSize(7).font('Helvetica')
       .text('Date of Birth', 20, 92)
       .text('Blood Group', 120, 92)
       .text('Allergies', 200, 92);
    doc.fillColor('#f0f6ff').fontSize(9).font('Helvetica-Bold')
       .text(dob, 20, 103)
       .text(p.blood_group, 120, 103);
    doc.fillColor('#ef4444').text(p.allergies || 'None', 200, 103);

    // Footer
    doc.fillColor('#64748b').fontSize(6.5).font('Helvetica')
       .text(`Issued: ${issued}  ·  Govt. Verified  ·  Powered by HealthID India`, 20, 175);

    // QR placeholder box
    doc.roundedRect(255, 45, 65, 65, 4).fill('#ffffff');
    doc.fillColor('#000').fontSize(5).font('Helvetica')
       .text('Scan QR to verify', 255, 115, { width: 65, align: 'center' });

    doc.end();
  } catch (err) {
    console.error('PDF card error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
