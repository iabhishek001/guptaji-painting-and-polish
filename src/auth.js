const crypto = require('crypto');
const { db } = require('./db');

const COOKIE_NAME = 'gj_admin';
const SESSION_DAYS = 7;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hashHex] = stored.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hashHex, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

function createSession(res, adminId, req) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, admin_id, expires_at) VALUES (?, ?, ?)')
    .run(token, adminId, expiresAt);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure || req.get('x-forwarded-proto') === 'https',
    maxAge: SESSION_DAYS * 86400 * 1000,
    path: '/'
  });
}

function deleteSession(req, res) {
  const token = req.cookies?.[COOKIE_NAME];
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

function getSessionAdmin(req) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;
  const row = db.prepare(`
    SELECT a.id, a.email, a.must_change_password, s.expires_at
    FROM sessions s JOIN admins a ON a.id = s.admin_id
    WHERE s.token = ?
  `).get(token);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return { id: row.id, email: row.email, must_change_password: row.must_change_password };
}

function requireAuth(req, res, next) {
  const admin = getSessionAdmin(req);
  if (!admin) return res.redirect('/admin/login');
  req.admin = admin;
  next();
}

// Light CSRF defence: state-changing admin POSTs must come from the same origin
function sameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (origin) {
    const host = req.get('host');
    try {
      if (new URL(origin).host !== host) return res.status(403).send('Invalid request origin');
    } catch {
      return res.status(403).send('Invalid request origin');
    }
  }
  next();
}

module.exports = {
  COOKIE_NAME, hashPassword, verifyPassword,
  createSession, deleteSession, getSessionAdmin, requireAuth, sameOrigin
};
