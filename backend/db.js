// db.js — tiny synchronous JSON-file database.
// No native dependencies, so it installs anywhere `npm install` works.
// Good for a single-restaurant admin site. If you outgrow it, swap this
// module for a real database (Postgres/MySQL) — every route in server.js
// only talks to the functions exported here, so that's the only file
// you'd need to rewrite.

const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'data', 'db.json');

function readDB() {
  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  return JSON.parse(raw);
}

function writeDB(data) {
  // write to a temp file then rename, so a crash mid-write can't corrupt db.json
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, DB_PATH);
}

module.exports = { readDB, writeDB, DB_PATH };
