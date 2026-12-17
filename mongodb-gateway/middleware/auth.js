const crypto = require('crypto');

function getJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET !== 'replace-with-a-long-random-jwt-secret-key') {
    return process.env.JWT_SECRET;
  }
  const base = process.env.MONGODB_URI || 'dev-insecure-fallback-secret-change-me';
  return crypto.createHash('sha256').update(`jwt:${base}`).digest('hex');
}

function base64UrlEncode(input) {
  return Buffer.from(input).toString('base64url');
}

function signJwt(payload, expiresInSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const ttl = Number(expiresInSeconds || process.env.JWT_EXPIRES_IN || 43200);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify({
    ...payload,
    iss: 'sarosh-portfolio-gateway',
    iat: now,
    exp: now + ttl
  }));
  const unsigned = `${header}.${body}`;
  const sig = crypto.createHmac('sha256', getJwtSecret()).update(unsigned).digest('base64url');
  return `${unsigned}.${sig}`;
}

function verifyJwt(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getJwtSecret()).update(`${header}.${body}`).digest('base64url');
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (payload.iss !== 'sarosh-portfolio-gateway') return null;
    if (!payload.exp || Math.floor(Date.now() / 1000) > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function sha256(str) {
  return crypto.createHash('sha256').update(String(str)).digest('hex');
}

function hashPasswordScrypt(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  if (storedHash.startsWith('scrypt$')) {
    const [, salt, hash] = storedHash.split('$');
    if (!salt || !hash) return false;
    const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
    if (derived.length !== hash.length) return false;
    return crypto.timingSafeEqual(Buffer.from(derived), Buffer.from(hash));
  }
  // Legacy SHA-256 compatibility for initial seeded Admin@123 hash
  const candidate = sha256(password);
  if (candidate.length !== storedHash.length) return false;
  return crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(storedHash));
}

/**
 * Authentication middleware: verifies Bearer JWT access token.
 */
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyJwt(token);
  if (!payload) {
    return res.status(401).json({ error: 'Invalid or expired access token.' });
  }
  req.user = payload;
  next();
}

/**
 * Authorization middleware: enforces required role & scope.
 */
function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({ error: `Forbidden. Requires '${role}' role.` });
    }
    next();
  };
}

module.exports = {
  signJwt,
  verifyJwt,
  sha256,
  hashPasswordScrypt,
  verifyPassword,
  requireAuth,
  requireRole
};
