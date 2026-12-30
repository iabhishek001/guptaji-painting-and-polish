require('dotenv').config();
const path = require('path');
const express = require('express');
const { seed } = require('./src/db');
const { parseCookies } = require('./src/helpers');
const { getSessionAdmin, sameOrigin } = require('./src/auth');
const publicRoutes = require('./src/routes/public');
const adminRoutes = require('./src/routes/admin');

seed();

const app = express();
app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(parseCookies);
app.use((req, _res, next) => { req.admin = getSessionAdmin(req); next(); });
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '200kb' }));
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));
app.use('/uploads', express.static(process.env.UPLOAD_DIR || path.join(__dirname, 'public', 'uploads'), { maxAge: '7d' }));
app.use(sameOrigin);

app.use('/', publicRoutes);
app.use('/', adminRoutes);

app.use((_req, res) => res.status(404).send('Page not found'));
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).send('Something went wrong. Please try again later.');
});

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, () => console.log(`Gupta Ji website running at http://localhost:${PORT}`));
