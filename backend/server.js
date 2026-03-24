/* ===== server.js — HealthID India Backend ===== */
require('dotenv').config();
const express       = require('express');
const cors          = require('cors');
const path          = require('path');
const cookieParser  = require('cookie-parser');
const pool          = require('./db/pool');

const app  = express();
const PORT = process.env.PORT || 3001;

/* ── CORS (allow cookies) ─────────────────────── */
app.use(cors({
  origin: [
    'http://localhost:3001',
    'http://localhost:3000',
    'http://127.0.0.1:5500',
    'http://127.0.0.1:3001',
  ],
  credentials: true,
  methods: ['GET','POST','PUT','DELETE','OPTIONS','PATCH'],
  allowedHeaders: ['Content-Type','Authorization','X-Admin-Key'],
}));

/* ── Middleware ───────────────────────────────── */
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

/* ── Static files ─────────────────────────────── */
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(path.join(__dirname, '..')));

/* ── API Routes ───────────────────────────────── */
app.use('/api/auth',      require('./routes/auth'));
app.use('/api/patients',  require('./routes/patients'));
app.use('/api/hospitals', require('./routes/hospitals'));
app.use('/api/otp',       require('./routes/otp'));
app.use('/api/cards',     require('./routes/cards'));
app.use('/api/vitals',    require('./routes/vitals'));
app.use('/api/admin',     require('./routes/admin'));
app.use('/api/parse',     require('./routes/parse'));

/* ── Health check ─────────────────────────────── */
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.json({ status: 'ok', db: 'connected', timestamp: new Date().toISOString() });
  } catch (err) {
    return res.status(503).json({ status: 'error', db: 'disconnected', error: err.message });
  }
});

/* ── 404 fallback for API ─────────────────────── */
app.use('/api/*', (req, res) => {
  res.status(404).json({ success: false, message: `API route not found: ${req.originalUrl}` });
});

/* ── SPA fallback ─────────────────────────────── */
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'index.html'));
});

/* ── Global error handler ─────────────────────── */
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.message);
  res.status(err.status || 500).json({ success: false, message: err.message });
});

/* ── Start ────────────────────────────────────── */
app.listen(PORT, () => {
  console.log(`\n🚀 HealthID India Backend — http://localhost:${PORT}`);
  console.log(`   AUTH:     POST /api/auth/patient/login  |  POST /api/auth/hospital/login`);
  console.log(`   PATIENTS: POST /api/patients/register   |  GET  /api/patients/:id`);
  console.log(`   VITALS:   POST /api/vitals/:id          |  GET  /api/vitals/:id`);
  console.log(`   CARDS:    GET  /api/cards/:id/qr        |  GET  /api/cards/:id/card`);
  console.log(`   ADMIN:    GET  /api/admin/stats  (key: ${process.env.ADMIN_KEY || 'healthid_admin_2026'})\n`);
  pool.query('SELECT 1').then(() => console.log('✅ PostgreSQL connected')).catch(e => console.error('❌ DB error:', e.message));
});
