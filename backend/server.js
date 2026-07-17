require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { nanoid } = require('nanoid');
const { readDB, writeDB, DB_PATH } = require('./db');

const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-this-in-production';

if (!fs.existsSync(DB_PATH)) {
  console.error('No database found. Run `npm run seed` first (see README.md).');
  process.exit(1);
}

const app = express();
app.use(cors());
app.use(express.json());

// ---------- uploads ----------
const UPLOAD_DIR = path.join(__dirname, 'data', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${nanoid()}${ext}`);
  }
});
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 }, // 8MB
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, WEBP or GIF images are allowed.'));
    }
    cb(null, true);
  }
});

app.use('/uploads', express.static(UPLOAD_DIR));

// ---------- auth helpers ----------
function signToken(user) {
  return jwt.sign({ sub: user.id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: '12h' });
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing auth token.' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }
}

// ================= AUTH =================
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'Username and password are required.' });

  const db = readDB();
  const user = db.users.find(u => u.username.toLowerCase() === String(username).toLowerCase());
  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }
  res.json({ token: signToken(user), user: { id: user.id, username: user.username, role: user.role } });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.post('/api/auth/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword || newPassword.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters, and current password is required.' });
  }
  const db = readDB();
  const user = db.users.find(u => u.id === req.user.sub);
  if (!user || !bcrypt.compareSync(currentPassword, user.passwordHash)) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }
  user.passwordHash = bcrypt.hashSync(newPassword, 10);
  writeDB(db);
  res.json({ ok: true });
});

// ================= IMAGE UPLOAD (admin) =================
app.post('/api/admin/upload', requireAuth, upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No image uploaded.' });
  res.json({ url: `/uploads/${req.file.filename}` });
}, (err, req, res, next) => {
  // multer error handler
  res.status(400).json({ error: err.message });
});

// ================= MENU =================
// Public: only active items, sorted
app.get('/api/menu', (req, res) => {
  const db = readDB();
  const items = db.menuItems
    .filter(i => i.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  res.json({ items });
});

// Admin: everything, including inactive
app.get('/api/admin/menu', requireAuth, (req, res) => {
  const db = readDB();
  const items = [...db.menuItems].sort((a, b) => a.sortOrder - b.sortOrder);
  res.json({ items });
});

app.post('/api/admin/menu', requireAuth, (req, res) => {
  const { name, tag, badge, description, price, image, active, sortOrder } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Name is required.' });
  const db = readDB();
  const item = {
    id: nanoid(),
    name,
    tag: tag || '',
    badge: badge || '',
    description: description || '',
    price: price !== undefined && price !== '' ? Number(price) : null,
    image: image || '',
    active: active === undefined ? true : Boolean(active),
    sortOrder: sortOrder !== undefined ? Number(sortOrder) : (db.menuItems.length + 1)
  };
  db.menuItems.push(item);
  writeDB(db);
  res.status(201).json({ item });
});

app.put('/api/admin/menu/:id', requireAuth, (req, res) => {
  const db = readDB();
  const item = db.menuItems.find(i => i.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Menu item not found.' });
  const { name, tag, badge, description, price, image, active, sortOrder } = req.body || {};
  if (name !== undefined) item.name = name;
  if (tag !== undefined) item.tag = tag;
  if (badge !== undefined) item.badge = badge;
  if (description !== undefined) item.description = description;
  if (price !== undefined) item.price = price === '' ? null : Number(price);
  if (image !== undefined) item.image = image;
  if (active !== undefined) item.active = Boolean(active);
  if (sortOrder !== undefined) item.sortOrder = Number(sortOrder);
  writeDB(db);
  res.json({ item });
});

app.delete('/api/admin/menu/:id', requireAuth, (req, res) => {
  const db = readDB();
  const before = db.menuItems.length;
  db.menuItems = db.menuItems.filter(i => i.id !== req.params.id);
  if (db.menuItems.length === before) return res.status(404).json({ error: 'Menu item not found.' });
  writeDB(db);
  res.json({ ok: true });
});

// ================= COUPONS =================
function couponIsValid(c) {
  if (!c.active) return false;
  if (c.expiresAt && new Date(c.expiresAt).getTime() < Date.now()) return false;
  if (c.usageLimit !== null && c.usageLimit !== undefined && c.timesUsed >= c.usageLimit) return false;
  return true;
}

// Public: validate a code at checkout
app.get('/api/coupons/validate/:code', (req, res) => {
  const db = readDB();
  const code = String(req.params.code).trim().toUpperCase();
  const c = db.coupons.find(c => c.code.toUpperCase() === code);
  if (!c || !couponIsValid(c)) return res.status(404).json({ valid: false, error: 'This coupon code is invalid or expired.' });
  res.json({ valid: true, code: c.code, type: c.type, value: c.value, description: c.description });
});

app.get('/api/admin/coupons', requireAuth, (req, res) => {
  const db = readDB();
  res.json({ coupons: db.coupons });
});

app.post('/api/admin/coupons', requireAuth, (req, res) => {
  const { code, description, type, value, active, expiresAt, usageLimit } = req.body || {};
  if (!code || !type || value === undefined) return res.status(400).json({ error: 'Code, type, and value are required.' });
  if (!['percent', 'fixed'].includes(type)) return res.status(400).json({ error: "Type must be 'percent' or 'fixed'." });
  const db = readDB();
  if (db.coupons.some(c => c.code.toUpperCase() === String(code).toUpperCase())) {
    return res.status(409).json({ error: 'A coupon with this code already exists.' });
  }
  const coupon = {
    id: nanoid(),
    code: String(code).toUpperCase(),
    description: description || '',
    type,
    value: Number(value),
    active: active === undefined ? true : Boolean(active),
    expiresAt: expiresAt || null,
    usageLimit: usageLimit === undefined || usageLimit === '' ? null : Number(usageLimit),
    timesUsed: 0
  };
  db.coupons.push(coupon);
  writeDB(db);
  res.status(201).json({ coupon });
});

app.put('/api/admin/coupons/:id', requireAuth, (req, res) => {
  const db = readDB();
  const c = db.coupons.find(c => c.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Coupon not found.' });
  const { code, description, type, value, active, expiresAt, usageLimit } = req.body || {};
  if (code !== undefined) c.code = String(code).toUpperCase();
  if (description !== undefined) c.description = description;
  if (type !== undefined) c.type = type;
  if (value !== undefined) c.value = Number(value);
  if (active !== undefined) c.active = Boolean(active);
  if (expiresAt !== undefined) c.expiresAt = expiresAt || null;
  if (usageLimit !== undefined) c.usageLimit = usageLimit === '' ? null : Number(usageLimit);
  writeDB(db);
  res.json({ coupon: c });
});

app.delete('/api/admin/coupons/:id', requireAuth, (req, res) => {
  const db = readDB();
  const before = db.coupons.length;
  db.coupons = db.coupons.filter(c => c.id !== req.params.id);
  if (db.coupons.length === before) return res.status(404).json({ error: 'Coupon not found.' });
  writeDB(db);
  res.json({ ok: true });
});

// ================= SITE SETTINGS =================
app.get('/api/settings', (req, res) => {
  const db = readDB();
  res.json({ settings: db.settings });
});

app.put('/api/admin/settings', requireAuth, (req, res) => {
  const db = readDB();
  db.settings = { ...db.settings, ...(req.body || {}) };
  writeDB(db);
  res.json({ settings: db.settings });
});

// ================= NEWSLETTER =================
app.post('/api/newsletter', (req, res) => {
  const { firstName, email, state } = req.body || {};
  if (!firstName || !email) return res.status(400).json({ error: 'First name and email are required.' });
  const db = readDB();
  db.newsletter.push({ id: nanoid(), firstName, email, state: state || '', createdAt: new Date().toISOString() });
  writeDB(db);
  res.status(201).json({ ok: true });
});

app.get('/api/admin/newsletter', requireAuth, (req, res) => {
  const db = readDB();
  res.json({ subscribers: [...db.newsletter].reverse() });
});

// ================= LEADS (careers / franchise / gift card / contact) =================
app.post('/api/leads', (req, res) => {
  const { type, name, email, phone, message } = req.body || {};
  if (!type || !name || !email) return res.status(400).json({ error: 'type, name, and email are required.' });
  const db = readDB();
  db.leads.push({ id: nanoid(), type, name, email, phone: phone || '', message: message || '', createdAt: new Date().toISOString(), status: 'new' });
  writeDB(db);
  res.status(201).json({ ok: true });
});

app.get('/api/admin/leads', requireAuth, (req, res) => {
  const db = readDB();
  res.json({ leads: [...db.leads].reverse() });
});

app.put('/api/admin/leads/:id', requireAuth, (req, res) => {
  const db = readDB();
  const lead = db.leads.find(l => l.id === req.params.id);
  if (!lead) return res.status(404).json({ error: 'Lead not found.' });
  if (req.body.status !== undefined) lead.status = req.body.status;
  writeDB(db);
  res.json({ lead });
});

app.delete('/api/admin/leads/:id', requireAuth, (req, res) => {
  const db = readDB();
  const before = db.leads.length;
  db.leads = db.leads.filter(l => l.id !== req.params.id);
  if (db.leads.length === before) return res.status(404).json({ error: 'Lead not found.' });
  writeDB(db);
  res.json({ ok: true });
});

// ================= static hosting =================
app.use('/admin', express.static(path.join(__dirname, 'admin')));
app.use('/', express.static(path.join(__dirname, 'public')));

app.get('/admin/*', (req, res) => {
  res.sendFile(path.join(__dirname, 'admin', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Pür & Simple server running: http://localhost:${PORT}`);
  console.log(`Admin portal:                http://localhost:${PORT}/admin`);
});
