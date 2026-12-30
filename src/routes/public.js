const express = require('express');
const { db, getSettings } = require('../db');
const { clean, isValidPhone, isValidEmail, whatsappLink, getLang, t, rateLimit, iconSvg } = require('../helpers');

const router = express.Router();
const formLimit = rateLimit(10, 10 * 60 * 1000);

function localizeRows(rows, lang, fields) {
  if (lang !== 'hi') return rows;
  return rows.map(row => {
    const out = { ...row };
    for (const field of fields) {
      if (out[`${field}_hi`]) out[field] = out[`${field}_hi`];
    }
    return out;
  });
}

router.get('/', (req, res) => {
  const lang = getLang(req);
  const settings = getSettings(lang);
  const rawServices = db.prepare('SELECT * FROM services WHERE active = 1 ORDER BY sort_order, id').all();
  const rawProjects = db.prepare('SELECT * FROM projects WHERE active = 1 ORDER BY sort_order, id').all();
  const reviews = db.prepare("SELECT id, name, location, rating, comment, created_at FROM reviews WHERE status = 'approved' ORDER BY id DESC LIMIT 12").all();

  res.render('site', {
    lang,
    t: t(lang),
    s: settings,
    services: localizeRows(rawServices, lang, ['title', 'description']),
    projects: localizeRows(rawProjects, lang, ['title', 'category']),
    reviews,
    iconSvg,
    year: new Date().getFullYear()
  });
});

router.post('/set-language', (req, res) => {
  const lang = req.body?.lang === 'hi' ? 'hi' : 'en';
  res.cookie('gj_lang', lang, { maxAge: 365 * 86400 * 1000, sameSite: 'lax', path: '/' });
  const back = req.get('referer');
  res.redirect(back && back.includes(req.get('host')) ? back : '/');
});

router.post('/enquiry', formLimit, (req, res) => {
  const name = clean(req.body?.name, 100);
  const phone = clean(req.body?.phone, 30);
  const email = clean(req.body?.email, 120);
  const service = clean(req.body?.service, 120);
  const message = clean(req.body?.message, 2000);

  if (!name || !phone || !isValidPhone(phone)) {
    return res.status(400).json({ ok: false, error: 'Please enter your name and a valid phone number.' });
  }
  if (email && !isValidEmail(email)) {
    return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
  }

  const info = db.prepare('INSERT INTO enquiries (name, phone, email, service, message) VALUES (?, ?, ?, ?, ?)')
    .run(name, phone, email, service, message);

  const settings = getSettings('en');
  const leadText = `New enquiry on Gupta Ji website (#${info.lastInsertRowid})\nName: ${name}\nPhone: ${phone}` +
    (email ? `\nEmail: ${email}` : '') + (service ? `\nService: ${service}` : '') +
    (message ? `\nDetails: ${message}` : '');

  return res.json({
    ok: true,
    id: info.lastInsertRowid,
    whatsappUrl: whatsappLink(settings.whatsapp_number || settings.phone, leadText)
  });
});

router.post('/booking', formLimit, (req, res) => {
  const name = clean(req.body?.name, 100);
  const phone = clean(req.body?.phone, 30);
  const service = clean(req.body?.service, 120);
  const preferredDate = clean(req.body?.preferred_date, 20);
  const preferredTime = clean(req.body?.preferred_time, 40);
  const address = clean(req.body?.address, 300);
  const notes = clean(req.body?.notes, 1000);

  if (!name || !phone || !isValidPhone(phone) || !/^\d{4}-\d{2}-\d{2}$/.test(preferredDate)) {
    return res.status(400).json({ ok: false, error: 'Please enter your name, valid phone number and preferred date.' });
  }

  const info = db.prepare(`INSERT INTO bookings (name, phone, service, preferred_date, preferred_time, address, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(name, phone, service, preferredDate, preferredTime, address, notes);

  const settings = getSettings('en');
  const leadText = `New site visit booking (#${info.lastInsertRowid})\nName: ${name}\nPhone: ${phone}` +
    (service ? `\nService: ${service}` : '') + `\nDate: ${preferredDate}` +
    (preferredTime ? `\nTime: ${preferredTime}` : '') + (address ? `\nAddress: ${address}` : '') +
    (notes ? `\nNotes: ${notes}` : '');

  return res.json({
    ok: true,
    id: info.lastInsertRowid,
    whatsappUrl: whatsappLink(settings.whatsapp_number || settings.phone, leadText)
  });
});

router.post('/review', formLimit, (req, res) => {
  const name = clean(req.body?.name, 100);
  const location = clean(req.body?.location, 100);
  const rating = Number(req.body?.rating);
  const comment = clean(req.body?.comment, 1500);

  if (!name || !comment || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ ok: false, error: 'Please enter your name, a rating and your review.' });
  }

  db.prepare('INSERT INTO reviews (name, location, rating, comment, status) VALUES (?, ?, ?, ?, \'pending\')')
    .run(name, location, rating, comment);
  return res.json({ ok: true });
});

module.exports = router;
