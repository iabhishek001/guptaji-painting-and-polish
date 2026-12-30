const fs = require('fs');
const path = require('path');
require('dotenv').config();
const { db, DB_PATH } = require('../src/db');

const dir = path.join(__dirname, '..', 'backups');
fs.mkdirSync(dir, { recursive: true });
db.pragma('wal_checkpoint(TRUNCATE)');
const dest = path.join(dir, `guptaji-${new Date().toISOString().slice(0, 10)}.db`);
fs.copyFileSync(DB_PATH, dest);
console.log('Backup saved to', dest);
