const fs = require('fs');
const path = require('path');

const TRANSLATIONS = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'translations.json'), 'utf8')
);

function parseCookies(req, _res, next) {
  const raw = req.headers.cookie || '';
  const out = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try { out[key] = decodeURIComponent(val); } catch { out[key] = val; }
  }
  req.cookies = out;
  next();
}

function clean(value, max = 500) {
  return String(value ?? '').replace(/\0/g, '').trim().slice(0, max);
}

function isValidPhone(phone) {
  return /^[+\d][\d\s()-]{7,19}$/.test(phone);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function whatsappLink(number, text) {
  const digits = String(number || '').replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function getLang(req) {
  if (req.query?.lang === 'hi' || req.query?.lang === 'en') return req.query.lang;
  if (req.cookies?.gj_lang === 'hi') return 'hi';
  return 'en';
}

function t(lang) {
  return { ...TRANSLATIONS.en, ...(TRANSLATIONS[lang] || {}) };
}

// Simple in-memory rate limiter for public forms
const hits = new Map();
function rateLimit(max = 8, windowMs = 10 * 60 * 1000) {
  return (req, res, next) => {
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const entry = hits.get(key) || { count: 0, resetAt: now + windowMs };
    if (now > entry.resetAt) { entry.count = 0; entry.resetAt = now + windowMs; }
    entry.count += 1;
    hits.set(key, entry);
    if (entry.count > max) {
      return res.status(429).json({ ok: false, error: 'Too many submissions. Please try again later.' });
    }
    next();
  };
}

const ICONS = {
  home: '<path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6M9 10h.01M15 10h.01"/>',
  room: '<path d="M4 20V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v15M15 10h4a1 1 0 0 1 1 1v9M2 20h20M7 8h5M7 12h5M7 16h5"/>',
  wood: '<path d="M4 18c3-1 4-4 7-6s5-3 9-5M4 12c3-1 4-4 7-6s5-3 9-5M4 21c3-1 4-4 7-6s5-3 9-5"/>',
  sparkle: '<path d="m12 3 2.2 5.6L20 11l-5.8 2.4L12 19l-2.2-5.6L4 11l5.8-2.4L12 3Z"/><path d="M19 17v4M17 19h4"/>',
  metal: '<path d="M4 20V10l8-6 8 6v10M2 20h20M8 20v-6h8v6M4 10h16"/>',
  texture: '<path d="M3 15c3 0 3-6 6-6s3 6 6 6 3-6 6-6M3 20h18M3 10V4h18v6"/>',
  paint: '<path d="M12 3a9 9 0 1 0 9 9c0 1.7-1.3 3-3 3h-2a2 2 0 0 0-1.5 3.3A2 2 0 0 1 13 21a9 9 0 0 1-9-9 9 9 0 0 1 8-9Z"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15.5" cy="8.5" r="1"/>'
};

function iconSvg(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.paint}</svg>`;
}

module.exports = {
  parseCookies, clean, isValidPhone, isValidEmail,
  whatsappLink, getLang, t, rateLimit, iconSvg, ICONS
};
