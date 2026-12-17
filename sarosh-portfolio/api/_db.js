const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { MongoClient } = require('mongodb');

const DB_NAME = process.env.MONGODB_DB || 'sarosh_portfolio';
const COOKIE_NAME = 'msf_admin_session';

function getClientPromise() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is not configured.');
  }
  if (!global._mongoClientPromise) {
    const client = new MongoClient(uri);
    global._mongoClientPromise = client.connect();
  }
  return global._mongoClientPromise;
}

async function getDb() {
  const client = await getClientPromise();
  return client.db(DB_NAME);
}

function loadSeedData() {
  const candidates = [
    path.join(process.cwd(), 'data', 'site-data.json'),
    path.join(__dirname, '..', 'data', 'site-data.json')
  ];
  const seedPath = candidates.find((p) => fs.existsSync(p));
  if (!seedPath) {
    throw new Error('Seed file data/site-data.json not found.');
  }
  const raw = fs.readFileSync(seedPath, 'utf8');
  return JSON.parse(raw);
}

async function ensureSeeded(db) {
  const col = db.collection('site_content');
  let liveDoc = await col.findOne({ _id: 'live' });
  let draftDoc = await col.findOne({ _id: 'draft' });

  if (!liveDoc) {
    const seed = loadSeedData();
    await col.insertOne({ _id: 'live', data: seed, updatedAt: new Date() });
    liveDoc = { _id: 'live', data: seed };
  }
  if (!draftDoc) {
    await col.insertOne({ _id: 'draft', data: liveDoc.data, updatedAt: new Date() });
    draftDoc = { _id: 'draft', data: liveDoc.data };
  }
  return { liveDoc, draftDoc };
}

function getSessionSecret() {
  if (process.env.ADMIN_SESSION_SECRET) return process.env.ADMIN_SESSION_SECRET;
  const fallbackBase = process.env.MONGODB_URI || 'msf-dev-fallback-secret';
  return crypto.createHash('sha256').update(fallbackBase).digest('hex');
}

function signToken(payloadObj) {
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.exp || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      cookies[k] = decodeURIComponent(v);
    }
  });
  return cookies;
}

function getAdminSession(req) {
  const cookies = parseCookies(req);
  return verifyToken(cookies[COOKIE_NAME]);
}

function setSessionCookie(res, token, maxAgeSec = 60 * 60 * 12) {
  const isProd = process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`
  ];
  if (isProd) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function sha256(str) {
  return crypto.createHash('sha256').update(String(str)).digest('hex');
}

function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

function sanitizePublicData(data) {
  const clone = JSON.parse(JSON.stringify(data));
  if (clone.admin) {
    delete clone.admin.passwordHash;
  }
  return clone;
}

module.exports = {
  DB_NAME,
  getDb,
  ensureSeeded,
  signToken,
  getAdminSession,
  setSessionCookie,
  clearSessionCookie,
  sha256,
  readJsonBody,
  sanitizePublicData
};
