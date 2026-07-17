// seed.js — creates data/db.json with starter content (pre-loaded with your
// current menu) and one admin login. Run once with `npm run seed`.
// Running it again will NOT overwrite an existing database.

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { nanoid } = require('nanoid');
const { DB_PATH } = require('./db');

if (fs.existsSync(DB_PATH)) {
  console.log('data/db.json already exists — skipping seed so nothing is overwritten.');
  console.log('Delete backend/data/db.json first if you really want to reseed.');
  process.exit(0);
}

const ADMIN_USER = process.env.SEED_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.SEED_ADMIN_PASS || 'changeme123';

const now = new Date().toISOString();

const db = {
  users: [
    {
      id: nanoid(),
      username: ADMIN_USER,
      passwordHash: bcrypt.hashSync(ADMIN_PASS, 10),
      role: 'admin',
      createdAt: now
    }
  ],
  menuItems: [
    { id: nanoid(), name: 'Golden Hour Stack', tag: 'Griddle', badge: 'Bestseller', description: 'Buttermilk pancakes, brown-butter maple, toasted pecans.', price: 12.5, image: 'https://images.unsplash.com/photo-1671522636384-abaa828ec275?auto=format&fit=crop&crop=entropy&w=900&q=82', active: true, sortOrder: 1 },
    { id: nanoid(), name: 'Western Skillet', tag: 'Skillet', badge: '', description: 'Crisped potatoes, peppers, cheddar, two eggs any style.', price: 13, image: 'https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&crop=entropy&w=900&q=82', active: true, sortOrder: 2 },
    { id: nanoid(), name: 'Windy City Benny', tag: 'Bennys', badge: '', description: 'Griddled English muffin, smoked ham, deep-dish hollandaise.', price: 13.5, image: 'https://images.unsplash.com/photo-1490474418585-ba9bad8fd0ea?auto=format&fit=crop&crop=entropy&w=900&q=82', active: true, sortOrder: 3 },
    { id: nanoid(), name: 'Coconut Crunch Bowl', tag: 'Bowls', badge: '', description: 'Toasted coconut, seasonal fruit, house granola, honey drizzle.', price: 11, image: 'https://images.unsplash.com/photo-1495214783159-3503fd1b572d?auto=format&fit=crop&crop=entropy&w=900&q=82', active: true, sortOrder: 4 },
    { id: nanoid(), name: 'The All-American', tag: 'Classics', badge: '', description: 'Two eggs, applewood bacon, hash browns, toast — the one that started it all.', price: 12, image: 'https://images.unsplash.com/photo-1484723091739-30a097e8f929?auto=format&fit=crop&crop=entropy&w=900&q=82', active: true, sortOrder: 5 },
    { id: nanoid(), name: 'Sunrise Smoothie Flight', tag: 'Sips', badge: '', description: 'Three small-batch blends — berry, mango-turmeric, green apple.', price: 9, image: 'https://images.unsplash.com/photo-1502741338009-cac2772e18bc?auto=format&fit=crop&crop=entropy&w=900&q=82', active: true, sortOrder: 6 }
  ],
  coupons: [
    { id: nanoid(), code: 'SUNRISE10', description: '10% off your order', type: 'percent', value: 10, active: true, expiresAt: null, usageLimit: null, timesUsed: 0 }
  ],
  settings: {
    heroEyebrow: 'Breakfast & Brunch, Every Day',
    heroTitle: 'Rise, shine, repeat.',
    heroSubtitle: "We take the comfort food you grew up loving and give it a wide-awake twist — served in a room that feels like sunshine, whatever the weather's doing outside.",
    heroImage: 'https://images.unsplash.com/photo-1533089860892-a7c6f0a88666?auto=format&fit=crop&w=1200&q=85&fit=crop&crop=entropy',
    menuEyebrow: 'The Menu',
    menuTitle: 'Comfort food, reconsidered.',
    menuSubtitle: 'Six plates that show off what we do best — familiar favorites, built from scratch, with one good idea added in.',
    locationsCount: '30+',
    orderUrl: '#'
  },
  leads: [],
  newsletter: []
};

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));

console.log('Seeded backend/data/db.json');
console.log('Admin login created:');
console.log('  username:', ADMIN_USER);
console.log('  password:', ADMIN_PASS);
console.log('Change this password after your first login (or set SEED_ADMIN_USER / SEED_ADMIN_PASS env vars before seeding).');
