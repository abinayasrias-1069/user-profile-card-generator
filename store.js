// store.js: a tiny "database" kept in one JSON file. Good for learning and small demos.
// Every change rewrites the whole file, so it is not built for many people writing at once.
// When you outgrow it, the guide shows where a real database (SQLite, PostgreSQL, MongoDB) fits in.

const fs = require('node:fs');
const path = require('node:path');

function createStore(file, seed = []) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, JSON.stringify(seed, null, 2));   // first run: start from the seed data
  }
  return {
    // Every record, read fresh from the file.
    all() {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    },
    // Replace the whole list. Writing to a temporary file first means a crash never leaves half a file.
    save(items) {
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(items, null, 2));
      fs.renameSync(tmp, file);
    },
  };
}

module.exports = { createStore };
