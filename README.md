# Gupta Ji Painting and Polish — Dynamic Website

Node.js + Express + SQLite website for **Gupta Ji Painting and Polish, Raipur**.
Includes a full admin panel, enquiry leads, site-visit bookings, photo gallery,
approved customer reviews, English/Hindi switch, and WhatsApp alerts — no external
paid service or database server required.

## Features

**Public website**
- Dynamic Home / About / Services / Projects / Process / Reviews / Booking / Contact
- English by default + Hindi toggle (UI text and main editable content)
- Quote enquiry form → saved to SQLite + one-click WhatsApp alert to business number
- Free site-visit booking form (date, time, address) → saved + WhatsApp alert
- Customer review submission → appears only after admin approval
- Floating WhatsApp button, responsive mobile layout, SEO metadata

**Admin panel (`/admin`)**
- Dashboard with leads, bookings and content counts
- Enquiries: view, reply on WhatsApp, set status (`new / contacted / closed`), delete
- Site visits: view, confirm/complete/cancel, WhatsApp confirmation, delete
- Services: add, edit (English + Hindi), hide/show, reorder, delete
- Projects: add/edit with photo upload (JPG/PNG/WebP/GIF, max 5 MB), delete
- Reviews: approve, reject, delete
- Content & settings: edit hero, about, phone, email, address, hours, finishes, etc.
- Change admin password + one-click database backup download

## Run locally

Requirements: Node.js 20+ (tested on Node 26).

```powershell
cd guptaji-website
npm install
Copy-Item .env.example .env      # edit ADMIN_EMAIL / ADMIN_PASSWORD / SESSION_SECRET
npm start
```

Open `http://localhost:3000` for the website and `http://localhost:3000/admin` for admin.

**Default admin login (first run only):**
- Email: `admin@guptaji.in`
- Password: `ChangeThisPassword@2026`

You will be prompted to change it in **Admin → Content & Settings → Change Admin Password**.
Before deploying, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in your host's environment variables.

## Deploy (auto-deploy from GitHub)

GitHub repo: https://github.com/iabhishek001/guptaji-painting-and-polish

One-click Render Blueprint (creates web service + persistent disk + auto-deploy on every push to `main`):  
https://render.com/deploy?repo=https://github.com/iabhishek001/guptaji-painting-and-polish

In Render → Environment, set at least `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
For future pushes from this machine, either update Git Credential Manager or run:

```powershell
$env:GITHUB_TOKEN = "<fresh PAT with repo scope>"
node scripts/deploy-github.js
```

Pick a host with **persistent disk** so SQLite data and uploaded photos survive restarts:

| Host | How |
|---|---|
| **Render** (recommended, easiest) | Push this folder to GitHub → New Web Service → use `render.yaml` → set `ADMIN_EMAIL`, `ADMIN_PASSWORD` in env vars (disk is auto-configured at `/data`) |
| **Railway** | New Project from GitHub → add a Volume and set `DB_PATH=/data/app.db`, `UPLOAD_DIR=/data/uploads` |
| **VPS** (DigitalOcean / Hostinger VM) | Install Node 20+, clone folder, `npm install`, run with PM2 (`pm2 start server.js`) behind Nginx + free Let's Encrypt SSL |

Then point your domain's `A` / `CNAME` record to the host and enable HTTPS.

> **Important:** Free tiers with ephemeral filesystems (e.g. Render Free) delete `data/app.db`
> and `public/uploads` on restart. Always attach a disk/volume, or switch `DB_PATH` and
> `UPLOAD_DIR` to persistent storage.

## Backup

- Admin panel → **Download DB Backup** (downloads the SQLite file)
- Or run `npm run backup` → creates `backups/guptaji-YYYY-MM-DD.db`
- Keep copies of `data/app.db` and `public/uploads` (or your `UPLOAD_DIR`)

## Project structure

```
server.js                 Express app & middleware
src/db.js                 SQLite schema + initial seed content
src/auth.js               scrypt password hashing & DB-backed sessions
src/helpers.js            validation, translations, rate limiting, icons
src/routes/public.js      Website pages, enquiry/booking/review endpoints
src/routes/admin.js       Admin login, CRUD, uploads, backup
views/site.ejs            Public website template
views/admin/*.ejs         Admin panel templates
public/css/               style.css (public), admin.css (admin)
public/js/                main.js (public), admin.js (admin)
public/uploads/           Project photos (default location)
data/translations.json    English/Hindi UI labels
data/app.db               SQLite database (created automatically)
```

## Customising text

Most website text (hero, about, phone, email, address, working hours, finishes) is editable
from **Admin → Content & Settings**. Hindi versions use the same setting key with `_hi` appended
(e.g. `hero_title` and `hero_title_hi`). UI button/label translations live in
`data/translations.json`.

## Security notes

- Passwords hashed with `crypto.scrypt` + random salt; sessions are HttpOnly, SameSite=Lax cookies stored in SQLite.
- All SQL uses prepared statements; uploads are restricted to image MIME types and 5 MB.
- Admin routes reject cross-origin POSTs; public forms are rate-limited.
- Set a strong `SESSION_SECRET` and change the default admin password before going live.
