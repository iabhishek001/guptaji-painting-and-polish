const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const DATA_DIR = path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'app.db');

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    must_change_password INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    title_hi TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL,
    description_hi TEXT NOT NULL DEFAULT '',
    icon TEXT NOT NULL DEFAULT 'paint',
    tags TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    title_hi TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL,
    category_hi TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    image TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS enquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    service TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'new',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    service TEXT NOT NULL DEFAULT '',
    preferred_date TEXT NOT NULL,
    preferred_time TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

function seed() {
  const { hashPassword } = require('./auth');
  const count = db.prepare('SELECT COUNT(*) AS c FROM admins').get().c;
  if (count === 0) {
    const email = (process.env.ADMIN_EMAIL || 'admin@guptaji.in').trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || 'ChangeThisPassword@2026';
    db.prepare('INSERT INTO admins (email, password_hash, must_change_password) VALUES (?, ?, 1)')
      .run(email, hashPassword(password));
    console.log(`[init] Admin created: ${email} (change the password after first login)`);
  }

  const settingCount = db.prepare('SELECT COUNT(*) AS c FROM settings').get().c;
  if (settingCount === 0) {
    const defaults = {
      brand_name: 'Gupta Ji',
      brand_name_hi: 'गुप्ता जी',
      brand_sub: 'Painting & Polish',
      brand_sub_hi: 'पेंटिंग और पॉलिश',
      hero_eyebrow: 'Raipur, Chhattisgarh',
      hero_eyebrow_hi: 'रायपुर, छत्तीसगढ़',
      hero_title: 'Where Colour Starts to Shine and Woods Come Alive.',
      hero_title_hi: 'जहाँ रंग चमकते हैं और लकड़ी को नई जान मिलती है।',
      hero_subtitle: 'Premium wood polishing & painting for homes, offices and commercial spaces. From rich PU-polished furniture to textured exterior walls — crafted with passion, backed by quality.',
      hero_subtitle_hi: 'घरों, ऑफिस और कमर्शियल जगहों के लिए प्रीमियम लकड़ी पॉलिश और पेंटिंग। PU-पॉलिश फर्नीचर से लेकर टेक्स्चर वाली बाहरी दीवारों तक — जुनून के साथ, गुणवत्ता के भरोसे।',
      about_title: 'Powered by Passion. Defined by Quality.',
      about_title_hi: 'जुनून से संचालित। गुणवत्ता से पहचाने जाने वाले।',
      about_p1: 'Gupta Ji Painting and Polish is a Raipur-based wood polishing and painting company. We have an upper hand in wood polishing and coating — and our success comes not only from the quality of our work, but from our approach, attitude and dedication towards every single project.',
      about_p1_hi: 'गुप्ता जी पेंटिंग और पॉलिश रायपुर की लकड़ी पॉलिश और पेंटिंग कंपनी है। लकड़ी की पॉलिश और कोटिंग में हमारी पकड़ मजबूत है — और हमारी सफलता सिर्फ काम की गुणवत्ता नहीं, बल्कि हमारे नजरिए, रवैये और हर प्रोजेक्ट के प्रति समर्पण का नतीजा है।',
      about_p2: 'We are one of the trusted names in wood finishes and wall textures, blending old-school craftsmanship with modern tools and advanced coating technology. Whether it is a single door, an entire home, or a commercial facade, we treat every surface with care.',
      about_p2_hi: 'हम लकड़ी की फिनिश और दीवार टेक्स्चर के भरोसेमंद नामों में से एक हैं, जो पारंपरिक कारीगरी को आधुनिक टूल्स और उन्नत कोटिंग तकनीक के साथ जोड़ते हैं। एक दरवाज़ा हो, पूरा घर या कोई कमर्शियल इमारत — हर सतह को हम बड़े ध्यान से बनाते हैं।',
      phone: '+91 79996 15694',
      whatsapp_number: process.env.WHATSAPP_NUMBER || '917999615694',
      email: 'guptaji.work2000@gmail.com',
      address: 'Amlihdih, Raipur, Chhattisgarh',
      address_hi: 'अमलीहडीह, रायपुर, छत्तीसगढ़',
      hours: 'Monday – Saturday, 9:00 AM – 7:00 PM',
      hours_hi: 'सोमवार – शनिवार, सुबह 9:00 – शाम 7:00',
      map_query: 'Amlihdih Raipur Chhattisgarh',
      finishes: 'Monocot, Pearl PU, Acrylic Coatings, White Stone Finish, Satin Metal, Mother of Pearl, Duco, Melamine'
    };
    const insert = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');
    db.transaction(() => {
      for (const [key, value] of Object.entries(defaults)) insert.run(key, value);
    })();
  }

  const serviceCount = db.prepare('SELECT COUNT(*) AS c FROM services').get().c;
  if (serviceCount === 0) {
    const services = [
      {
        title: 'Exterior Painting', title_hi: 'बाहरी पेंटिंग',
        description: "Weather-resistant paints and textures that enhance your building's first impression and extend the life of its walls.",
        description_hi: 'मौसम-प्रतिरोधी पेंट और टेक्स्चर जो इमारत की पहली छाप को बेहतर बनाते हैं और दीवारों की उम्र बढ़ाते हैं।',
        icon: 'home', tags: 'Weatherproof, Facade Painting, Long-lasting', sort_order: 1
      },
      {
        title: 'Interior Painting', title_hi: 'आंतरिक पेंटिंग',
        description: 'Residential and commercial interior painting with clean lines, rich colours and on-time completion.',
        description_hi: 'आवासीय और वाणिज्यिक आंतरिक पेंटिंग — साफ लाइनें, खूबसूरत रंग और समय पर पूरा काम।',
        icon: 'room', tags: 'Residential, Commercial, Smooth Finish', sort_order: 2
      },
      {
        title: 'Wood Polish & Coating', title_hi: 'लकड़ी पॉलिश और कोटिंग',
        description: 'Specialists in Duco, Melamine, PU Polish, Polyester Lamination and all types of furniture & wood polishing.',
        description_hi: 'Duco, Melamine, PU Polish, पॉलिस्टर लैमिनेशन और हर तरह के फर्नीचर व लकड़ी पॉलिश में विशेषज्ञ।',
        icon: 'wood', tags: 'Duco, Melamine, PU Matt, Lamination', sort_order: 3
      },
      {
        title: 'PU Polish', title_hi: 'PU पॉलिश',
        description: 'Our signature wood finishing service — a smooth, durable and luxurious coating for furniture, doors and decorative woodwork.',
        description_hi: 'हमारी खासियत — फर्नीचर, दरवाज़ों और सजावटी लकड़ी के लिए चिकना, टिकाऊ और प्रीमियम PU कोटिंग।',
        icon: 'sparkle', tags: 'Gloss & Matt, Furniture, Doors & Panels', sort_order: 4
      },
      {
        title: 'Metal Paint', title_hi: 'मेटल पेंट',
        description: 'Durable, high-quality protective finishes for gates, railings, grills and decorative metalwork.',
        description_hi: 'गेट, रेलिंग, ग्रिल और सजावटी धातु के काम के लिए टिकाऊ व उच्च गुणवत्ता वाली सुरक्षात्मक पेंटिंग।',
        icon: 'metal', tags: 'Gates & Grills, Railings, Anti-rust Prep', sort_order: 5
      },
      {
        title: 'Wall Texture', title_hi: 'दीवार टेक्स्चर',
        description: 'Rustic, modern and designer wall textures that turn plain walls into a statement piece while protecting them from weather.',
        description_hi: 'रस्टिक, मॉडर्न और डिज़ाइनर दीवार टेक्स्चर जो सादी दीवारों को आकर्षक बनाते हैं और मौसम से बचाते हैं।',
        icon: 'texture', tags: 'Designer, White Stone, Interior & Exterior', sort_order: 6
      }
    ];
    const insert = db.prepare(`INSERT INTO services (title, title_hi, description, description_hi, icon, tags, sort_order)
      VALUES (@title, @title_hi, @description, @description_hi, @icon, @tags, @sort_order)`);
    db.transaction(() => services.forEach(s => insert.run(s)))();
  }

  const projectCount = db.prepare('SELECT COUNT(*) AS c FROM projects').get().c;
  if (projectCount === 0) {
    const projects = [
      { title: 'Furniture & Door Finish', title_hi: 'फर्नीचर और दरवाज़ा फिनिश', category: 'Wood Polish', category_hi: 'लकड़ी पॉलिश', sort_order: 1 },
      { title: 'Luxury Wood Coating', title_hi: 'प्रीमियम लकड़ी कोटिंग', category: 'PU Polish', category_hi: 'PU पॉलिश', sort_order: 2 },
      { title: 'Designer Feature Wall', title_hi: 'डिज़ाइनर फीचर वॉल', category: 'Wall Texture', category_hi: 'दीवार टेक्स्चर', sort_order: 3 },
      { title: 'Residential Interiors', title_hi: 'आवासीय इंटीरियर', category: 'Interior Painting', category_hi: 'आंतरिक पेंटिंग', sort_order: 4 },
      { title: 'Weatherproof Facade', title_hi: 'मौसम-प्रतिरोधी फसाड', category: 'Exterior Painting', category_hi: 'बाहरी पेंटिंग', sort_order: 5 },
      { title: 'Gates, Grills & Railings', title_hi: 'गेट, ग्रिल और रेलिंग', category: 'Metal Paint', category_hi: 'मेटल पेंट', sort_order: 6 }
    ];
    const insert = db.prepare(`INSERT INTO projects (title, title_hi, category, category_hi, sort_order)
      VALUES (@title, @title_hi, @category, @category_hi, @sort_order)`);
    db.transaction(() => projects.forEach(p => insert.run(p)))();
  }
}

function getSettings(lang = 'en') {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const map = Object.fromEntries(rows.map(r => [r.key, r.value]));
  if (lang === 'hi') {
    for (const key of Object.keys(map)) {
      if (!key.endsWith('_hi') && map[`${key}_hi`]) map[key] = map[`${key}_hi`];
    }
  }
  return map;
}

module.exports = { db, seed, getSettings, DB_PATH };
