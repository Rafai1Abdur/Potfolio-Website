require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { ObjectId } = require('mongodb');
const { DB_NAME, getDb, ensureSeeded, sanitizePublicData } = require('./db');
const {
  signJwt,
  sha256,
  hashPasswordScrypt,
  verifyPassword,
  requireAuth,
  requireRole
} = require('./middleware/auth');
const { createRateLimiter } = require('./middleware/rateLimit');

const app = express();
const PORT = Number(process.env.PORT || 4000);

/* ---------- Security Headers & Body Parser ---------- */
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

app.use(express.json({ limit: '6mb' }));

/* ---------- Strict CORS Allowlist ---------- */
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    // Allow non-browser requests (curl/healthchecks) or configured origins; if none configured, allow all in dev
    if (!origin || !allowedOrigins.length || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`Origin '${origin}' not allowed by CORS policy.`));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 12,
  message: 'Too many login attempts. Try again in 15 minutes.'
});

const contactLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many messages sent. Please wait a bit before sending another.'
});

/* ============================================================
   PUBLIC ROUTES (No Admin Token Required)
   ============================================================ */

app.get('/api/health', async (req, res) => {
  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    return res.json({
      ok: true,
      gateway: 'online',
      database: DB_NAME,
      connected: true
    });
  } catch (err) {
    return res.status(503).json({
      ok: false,
      gateway: 'online',
      connected: false,
      message: err.message
    });
  }
});

// Read-only live website data (strips admin credentials, never leaks draft)
app.get('/api/public/site-data', async (req, res) => {
  try {
    const db = await getDb();
    const { liveDoc } = await ensureSeeded(db);
    return res.json(sanitizePublicData(liveDoc.data));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Public Contact Form submission
app.post('/api/public/contact', contactLimiter, async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim();
    const projectType = String(req.body.projectType || '').trim();
    const budget = String(req.body.budget || '').trim();
    const message = String(req.body.message || '').trim();

    if (!name || !email || !message) {
      return res.status(400).json({ error: 'Name, email, and message are required.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }

    const db = await getDb();
    const doc = {
      name: name.slice(0, 120),
      email: email.slice(0, 160),
      projectType: projectType.slice(0, 80),
      budget: budget.slice(0, 80),
      message: message.slice(0, 4000),
      read: false,
      createdAt: new Date().toISOString()
    };
    const result = await db.collection('messages').insertOne(doc);
    return res.status(201).json({
      ok: true,
      id: String(result.insertedId),
      message: 'Message received! Thank you for reaching out.'
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

/* ============================================================
   AUTHENTICATION ROUTES
   ============================================================ */

app.post('/api/auth/login', loginLimiter, async (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');

    const db = await getDb();
    const { liveDoc } = await ensureSeeded(db);
    const adminCfg = (liveDoc.data && liveDoc.data.admin) || {};
    const expectedUser = adminCfg.username || 'admin';
    const expectedHash = adminCfg.passwordHash || sha256('Admin@123');

    if (username !== expectedUser || !verifyPassword(password, expectedHash)) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const token = signJwt({
      sub: expectedUser,
      role: 'admin',
      scopes: ['site:read', 'site:write', 'site:publish', 'messages:read', 'messages:write']
    });

    return res.json({
      ok: true,
      token,
      user: { username: expectedUser, role: 'admin' }
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get('/api/auth/me', requireAuth, requireRole('admin'), (req, res) => {
  res.json({
    authenticated: true,
    user: { username: req.user.sub, role: req.user.role, scopes: req.user.scopes }
  });
});

app.post('/api/auth/change-password', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }

    const db = await getDb();
    const { liveDoc, draftDoc } = await ensureSeeded(db);
    const col = db.collection('site_content');
    const adminCfg = (liveDoc.data && liveDoc.data.admin) || {};
    const expectedHash = adminCfg.passwordHash || sha256('Admin@123');

    if (!verifyPassword(currentPassword, expectedHash)) {
      return res.status(403).json({ error: 'Current password is incorrect.' });
    }

    // Upgrade stored hash to salted scrypt
    const nextHash = hashPasswordScrypt(newPassword);
    const nextLive = JSON.parse(JSON.stringify(liveDoc.data));
    const nextDraft = JSON.parse(JSON.stringify(draftDoc.data));
    nextLive.admin = { ...(nextLive.admin || {}), username: adminCfg.username || 'admin', passwordHash: nextHash, isDefaultPassword: false };
    nextDraft.admin = { ...(nextDraft.admin || {}), username: adminCfg.username || 'admin', passwordHash: nextHash, isDefaultPassword: false };

    await col.updateOne({ _id: 'live' }, { $set: { data: nextLive, updatedAt: new Date() } });
    await col.updateOne({ _id: 'draft' }, { $set: { data: nextDraft, updatedAt: new Date() } });

    return res.json({ ok: true, message: 'Password updated securely (scrypt) in MongoDB Atlas.' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

/* ============================================================
   PROTECTED ADMIN ROUTES (Authentication + 'admin' Role Required)
   ============================================================ */

app.get('/api/admin/site-data', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const db = await getDb();
    const { liveDoc, draftDoc } = await ensureSeeded(db);
    const snapDoc = await db.collection('site_content').findOne({ _id: 'snapshots' });
    return res.json({
      live: sanitizePublicData(liveDoc.data),
      draft: sanitizePublicData(draftDoc.data),
      snapshots: (snapDoc && snapDoc.items) || []
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/draft', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    if (!req.body || !req.body.data || typeof req.body.data !== 'object') {
      return res.status(400).json({ error: 'Missing data payload.' });
    }
    const db = await getDb();
    const { liveDoc, draftDoc } = await ensureSeeded(db);
    const nextDraft = JSON.parse(JSON.stringify(req.body.data));
    nextDraft.admin = (draftDoc.data && draftDoc.data.admin) || (liveDoc.data && liveDoc.data.admin);

    await db.collection('site_content').updateOne(
      { _id: 'draft' },
      { $set: { data: nextDraft, updatedAt: new Date() } },
      { upsert: true }
    );
    return res.json({ ok: true, draft: sanitizePublicData(nextDraft) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/publish', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const db = await getDb();
    const { liveDoc, draftDoc } = await ensureSeeded(db);
    const col = db.collection('site_content');

    const sourceData = req.body && req.body.data && typeof req.body.data === 'object'
      ? JSON.parse(JSON.stringify(req.body.data))
      : JSON.parse(JSON.stringify(draftDoc.data));
    sourceData.admin = (liveDoc.data && liveDoc.data.admin) || (draftDoc.data && draftDoc.data.admin);

    const snapDoc = await col.findOne({ _id: 'snapshots' });
    const snapshots = (snapDoc && Array.isArray(snapDoc.items)) ? snapDoc.items : [];
    snapshots.unshift({
      date: new Date().toISOString(),
      theme: (liveDoc.data && liveDoc.data.theme) || 'charcoal-orange',
      data: sanitizePublicData(liveDoc.data)
    });
    const trimmedSnapshots = snapshots.slice(0, 5);

    await col.updateOne({ _id: 'snapshots' }, { $set: { items: trimmedSnapshots, updatedAt: new Date() } }, { upsert: true });
    await col.updateOne({ _id: 'draft' }, { $set: { data: sourceData, updatedAt: new Date() } }, { upsert: true });
    await col.updateOne({ _id: 'live' }, { $set: { data: sourceData, updatedAt: new Date() } }, { upsert: true });

    return res.json({
      ok: true,
      live: sanitizePublicData(sourceData),
      draft: sanitizePublicData(sourceData),
      snapshots: trimmedSnapshots
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/discard', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const db = await getDb();
    const { liveDoc } = await ensureSeeded(db);
    await db.collection('site_content').updateOne(
      { _id: 'draft' },
      { $set: { data: liveDoc.data, updatedAt: new Date() } },
      { upsert: true }
    );
    return res.json({ ok: true, draft: sanitizePublicData(liveDoc.data) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/restore-snapshot', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const idx = Number(req.body.index);
    const db = await getDb();
    const { liveDoc, draftDoc } = await ensureSeeded(db);
    const col = db.collection('site_content');
    const snapDoc = await col.findOne({ _id: 'snapshots' });
    const snapshots = (snapDoc && snapDoc.items) || [];

    if (!Number.isInteger(idx) || !snapshots[idx]) {
      return res.status(404).json({ error: 'Snapshot not found.' });
    }
    const restored = JSON.parse(JSON.stringify(snapshots[idx].data));
    restored.admin = (liveDoc.data && liveDoc.data.admin) || (draftDoc.data && draftDoc.data.admin);

    await col.updateOne({ _id: 'draft' }, { $set: { data: restored, updatedAt: new Date() } }, { upsert: true });
    return res.json({ ok: true, draft: sanitizePublicData(restored) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/messages', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const db = await getDb();
    const docs = await db.collection('messages').find({}).sort({ createdAt: -1 }).limit(100).toArray();
    return res.json({ messages: docs.map((d) => ({ ...d, _id: String(d._id) })) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/admin/messages/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const db = await getDb();
    await db.collection('messages').updateOne(
      { _id: new ObjectId(String(req.params.id)) },
      { $set: { read: Boolean(req.body.read) } }
    );
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/messages/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const db = await getDb();
    await db.collection('messages').deleteOne({ _id: new ObjectId(String(req.params.id)) });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

/* ---------- Error Handler ---------- */
app.use((err, req, res, next) => {
  res.status(403).json({ error: err.message || 'Request blocked.' });
});

app.listen(PORT, () => {
  console.log(`MongoDB API Gateway listening on port ${PORT}`);
});
