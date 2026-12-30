const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { db, getSettings, DB_PATH } = require('../db');
const { hashPassword, verifyPassword, createSession, deleteSession, requireAuth } = require('../auth');
const { clean, whatsappLink, ICONS } = require('../helpers');

const router = express.Router();
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'public', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '');
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif|avif)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error('Only image files (JPG, PNG, WebP, GIF, AVIF) are allowed.'));
  }
});

function removeImage(filename) {
  if (!filename || !/^[\w.-]+$/.test(filename)) return;
  const full = path.join(UPLOAD_DIR, filename);
  if (fs.existsSync(full)) fs.unlinkSync(full);
}

function flash(res, text, type = 'success') {
  res.cookie('gj_flash', JSON.stringify({ text, type }), { maxAge: 10000, sameSite: 'lax', path: '/' });
}

function render(req, res, view, extra = {}) {
  let flashData = null;
  try { flashData = req.cookies?.gj_flash ? JSON.parse(req.cookies.gj_flash) : null; } catch { /* ignore */ }
  if (flashData) res.clearCookie('gj_flash', { path: '/' });
  res.render(`admin/${view}`, {
    admin: req.admin,
    active: extra.active || view,
    flash: flashData,
    year: new Date().getFullYear(),
    ...extra
  });
}

function handleUpload(req, res, next) {
  upload.single('image')(req, res, err => {
    if (err) {
      flash(res, err.message || 'Upload failed.', 'error');
      return res.redirect('/admin/projects');
    }
    next();
  });
}

// ---------- Login / Logout ----------
router.get('/admin/login', (req, res) => {
  if (req.admin) return res.redirect('/admin');
  res.render('admin/login', { error: null });
});

router.post('/admin/login', (req, res) => {
  const email = clean(req.body?.email, 150).toLowerCase();
  const password = String(req.body?.password || '');
  const admin = db.prepare('SELECT * FROM admins WHERE email = ?').get(email);
  if (!admin || !verifyPassword(password, admin.password_hash)) {
    return res.status(401).render('admin/login', { error: 'Invalid email or password.' });
  }
  createSession(res, admin.id, req);
  res.redirect('/admin');
});

router.post('/admin/logout', requireAuth, (req, res) => {
  deleteSession(req, res);
  res.redirect('/admin/login');
});

// ---------- Dashboard ----------
router.get('/admin', requireAuth, (req, res) => {
  const stats = {
    enquiries: db.prepare('SELECT COUNT(*) AS c FROM enquiries').get().c,
    newEnquiries: db.prepare("SELECT COUNT(*) AS c FROM enquiries WHERE status = 'new'").get().c,
    bookings: db.prepare('SELECT COUNT(*) AS c FROM bookings').get().c,
    pendingBookings: db.prepare("SELECT COUNT(*) AS c FROM bookings WHERE status = 'pending'").get().c,
    services: db.prepare('SELECT COUNT(*) AS c FROM services WHERE active = 1').get().c,
    projects: db.prepare('SELECT COUNT(*) AS c FROM projects WHERE active = 1').get().c,
    pendingReviews: db.prepare("SELECT COUNT(*) AS c FROM reviews WHERE status = 'pending'").get().c,
    approvedReviews: db.prepare("SELECT COUNT(*) AS c FROM reviews WHERE status = 'approved'").get().c
  };
  const recentEnquiries = db.prepare('SELECT * FROM enquiries ORDER BY id DESC LIMIT 5').all();
  const recentBookings = db.prepare('SELECT * FROM bookings ORDER BY id DESC LIMIT 5').all();
  render(req, res, 'dashboard', { active: 'dashboard', stats, recentEnquiries, recentBookings });
});

router.post('/admin/password', requireAuth, (req, res) => {
  const current = String(req.body?.current_password || '');
  const next = String(req.body?.new_password || '');
  const confirm = String(req.body?.confirm_password || '');
  const admin = db.prepare('SELECT * FROM admins WHERE id = ?').get(req.admin.id);
  if (!verifyPassword(current, admin.password_hash)) {
    flash(res, 'Current password is incorrect.', 'error');
  } else if (next.length < 8) {
    flash(res, 'New password must be at least 8 characters.', 'error');
  } else if (next !== confirm) {
    flash(res, 'New passwords do not match.', 'error');
  } else {
    db.prepare('UPDATE admins SET password_hash = ?, must_change_password = 0 WHERE id = ?')
      .run(hashPassword(next), req.admin.id);
    flash(res, 'Password updated successfully.');
  }
  res.redirect('/admin/settings');
});

// ---------- Enquiries ----------
router.get('/admin/leads', requireAuth, (req, res) => {
  const leads = db.prepare('SELECT * FROM enquiries ORDER BY id DESC').all();
  const settings = getSettings('en');
  render(req, res, 'leads', { active: 'leads', leads, settings, whatsappLink });
});

router.post('/admin/leads/:id/status', requireAuth, (req, res) => {
  const status = ['new', 'contacted', 'closed'].includes(req.body?.status) ? req.body.status : 'new';
  db.prepare('UPDATE enquiries SET status = ? WHERE id = ?').run(status, Number(req.params.id));
  flash(res, 'Enquiry status updated.');
  res.redirect('/admin/leads');
});

router.post('/admin/leads/:id/delete', requireAuth, (req, res) => {
  db.prepare('DELETE FROM enquiries WHERE id = ?').run(Number(req.params.id));
  flash(res, 'Enquiry deleted.');
  res.redirect('/admin/leads');
});

// ---------- Bookings ----------
router.get('/admin/bookings', requireAuth, (req, res) => {
  const bookings = db.prepare('SELECT * FROM bookings ORDER BY id DESC').all();
  const settings = getSettings('en');
  render(req, res, 'bookings', { active: 'bookings', bookings, settings, whatsappLink });
});

router.post('/admin/bookings/:id/status', requireAuth, (req, res) => {
  const status = ['pending', 'confirmed', 'completed', 'cancelled'].includes(req.body?.status)
    ? req.body.status : 'pending';
  db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(status, Number(req.params.id));
  flash(res, 'Booking status updated.');
  res.redirect('/admin/bookings');
});

router.post('/admin/bookings/:id/delete', requireAuth, (req, res) => {
  db.prepare('DELETE FROM bookings WHERE id = ?').run(Number(req.params.id));
  flash(res, 'Booking deleted.');
  res.redirect('/admin/bookings');
});

// ---------- Services ----------
router.get('/admin/services', requireAuth, (req, res) => {
  const services = db.prepare('SELECT * FROM services ORDER BY sort_order, id').all();
  render(req, res, 'services', { active: 'services', services, icons: Object.keys(ICONS) });
});

router.post('/admin/services', requireAuth, (req, res) => {
  const title = clean(req.body?.title, 120);
  const description = clean(req.body?.description, 1000);
  if (!title || !description) return flashAndBack(res, 'Title and description are required.', '/admin/services', 'error');
  db.prepare(`INSERT INTO services (title, title_hi, description, description_hi, icon, tags, sort_order, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
    title, clean(req.body?.title_hi, 120), description, clean(req.body?.description_hi, 1000),
    clean(req.body?.icon, 30) || 'paint', clean(req.body?.tags, 300),
    Number(req.body?.sort_order) || 0, req.body?.active ? 1 : 0
  );
  flash(res, 'Service added.');
  res.redirect('/admin/services');
});

router.post('/admin/services/:id/update', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const title = clean(req.body?.title, 120);
  const description = clean(req.body?.description, 1000);
  if (!title || !description) return flashAndBack(res, 'Title and description are required.', '/admin/services', 'error');
  db.prepare(`UPDATE services SET title=?, title_hi=?, description=?, description_hi=?, icon=?, tags=?, sort_order=?, active=?
    WHERE id=?`).run(
    title, clean(req.body?.title_hi, 120), description, clean(req.body?.description_hi, 1000),
    clean(req.body?.icon, 30) || 'paint', clean(req.body?.tags, 300),
    Number(req.body?.sort_order) || 0, req.body?.active ? 1 : 0, id
  );
  flash(res, 'Service updated.');
  res.redirect('/admin/services');
});

router.post('/admin/services/:id/delete', requireAuth, (req, res) => {
  db.prepare('DELETE FROM services WHERE id = ?').run(Number(req.params.id));
  flash(res, 'Service deleted.');
  res.redirect('/admin/services');
});

// ---------- Projects ----------
router.get('/admin/projects', requireAuth, (req, res) => {
  const projects = db.prepare('SELECT * FROM projects ORDER BY sort_order, id').all();
  render(req, res, 'projects', { active: 'projects', projects });
});

router.post('/admin/projects', requireAuth, handleUpload, (req, res) => {
  const title = clean(req.body?.title, 150);
  const category = clean(req.body?.category, 100);
  if (!title) return flashAndBack(res, 'Project title is required.', '/admin/projects', 'error');
  db.prepare(`INSERT INTO projects (title, title_hi, category, category_hi, description, image, sort_order, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
    title, clean(req.body?.title_hi, 150), category, clean(req.body?.category_hi, 100),
    clean(req.body?.description, 1000), req.file ? req.file.filename : '',
    Number(req.body?.sort_order) || 0, req.body?.active ? 1 : 0
  );
  flash(res, 'Project added.');
  res.redirect('/admin/projects');
});

router.post('/admin/projects/:id/update', requireAuth, handleUpload, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT image FROM projects WHERE id = ?').get(id);
  if (!existing) return res.redirect('/admin/projects');
  const title = clean(req.body?.title, 150);
  if (!title) return flashAndBack(res, 'Project title is required.', '/admin/projects', 'error');
  const image = req.file ? req.file.filename : existing.image;
  db.prepare(`UPDATE projects SET title=?, title_hi=?, category=?, category_hi=?, description=?, image=?, sort_order=?, active=?
    WHERE id=?`).run(
    title, clean(req.body?.title_hi, 150), clean(req.body?.category, 100), clean(req.body?.category_hi, 100),
    clean(req.body?.description, 1000), image,
    Number(req.body?.sort_order) || 0, req.body?.active ? 1 : 0, id
  );
  if (req.file) removeImage(existing.image);
  flash(res, 'Project updated.');
  res.redirect('/admin/projects');
});

router.post('/admin/projects/:id/delete', requireAuth, (req, res) => {
  const row = db.prepare('SELECT image FROM projects WHERE id = ?').get(Number(req.params.id));
  if (row) {
    db.prepare('DELETE FROM projects WHERE id = ?').run(Number(req.params.id));
    removeImage(row.image);
  }
  flash(res, 'Project deleted.');
  res.redirect('/admin/projects');
});

// ---------- Reviews ----------
router.get('/admin/reviews', requireAuth, (req, res) => {
  const reviews = db.prepare('SELECT * FROM reviews ORDER BY id DESC').all();
  render(req, res, 'reviews', { active: 'reviews', reviews });
});

router.post('/admin/reviews/:id/status', requireAuth, (req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(req.body?.status) ? req.body.status : 'pending';
  db.prepare('UPDATE reviews SET status = ? WHERE id = ?').run(status, Number(req.params.id));
  flash(res, 'Review status updated.');
  res.redirect('/admin/reviews');
});

router.post('/admin/reviews/:id/delete', requireAuth, (req, res) => {
  db.prepare('DELETE FROM reviews WHERE id = ?').run(Number(req.params.id));
  flash(res, 'Review deleted.');
  res.redirect('/admin/reviews');
});

// ---------- Settings ----------
router.get('/admin/settings', requireAuth, (req, res) => {
  const settings = db.prepare('SELECT key, value FROM settings ORDER BY key').all();
  render(req, res, 'settings', { active: 'settings', settings });
});

router.post('/admin/settings', requireAuth, (req, res) => {
  const update = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  const body = { ...(req.body || {}) };
  if (body.new_key && body.new_value) {
    const key = clean(body.new_key, 60).toLowerCase();
    if (/^[a-z0-9_]{2,60}$/.test(key)) body[key] = body.new_value;
    delete body.new_key;
    delete body.new_value;
  }
  db.transaction(() => {
    for (const [key, value] of Object.entries(body)) {
      if (/^[a-z0-9_]{2,60}$/.test(key) && typeof value === 'string') update.run(key, clean(value, 3000));
    }
  })();
  flash(res, 'Website content updated.');
  res.redirect('/admin/settings');
});

// ---------- Database backup ----------
router.get('/admin/backup', requireAuth, (req, res) => {
  db.pragma('wal_checkpoint(TRUNCATE)');
  res.download(DB_PATH, `guptaji-backup-${new Date().toISOString().slice(0, 10)}.db`);
});

function flashAndBack(res, text, url, type) {
  flash(res, text, type);
  return res.redirect(url);
}

module.exports = router;
