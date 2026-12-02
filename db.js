'use strict';

// Thin data layer over Node's built-in SQLite (node:sqlite, Node >= 22.13).
const fs = require('node:fs');
const path = require('node:path');

// Silence the one-time "SQLite is experimental" warning; everything else passes through.
const emitWarning = process.emitWarning;
process.emitWarning = function (warning, ...args) {
  const type = typeof args[0] === 'string' ? args[0] : args[0]?.type;
  if (type === 'ExperimentalWarning' && String(warning).includes('SQLite')) return;
  return emitWarning.call(process, warning, ...args);
};
const { DatabaseSync } = require('node:sqlite');

let db;
const q = {};

function init(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS events (
      id              TEXT PRIMARY KEY,
      name            TEXT NOT NULL,
      host_token      TEXT NOT NULL,
      reveal_at       INTEGER,            -- ms epoch; NULL = photos visible immediately
      shots_per_guest INTEGER NOT NULL DEFAULT 0,  -- 0 = unlimited
      allow_library   INTEGER NOT NULL DEFAULT 0,
      film_look       INTEGER NOT NULL DEFAULT 1,
      created_at      INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS guests (
      id         TEXT PRIMARY KEY,
      event_id   TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      name       TEXT NOT NULL,
      token      TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS guests_event ON guests(event_id);

    CREATE TABLE IF NOT EXISTS photos (
      id         TEXT PRIMARY KEY,
      event_id   TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      guest_id   TEXT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
      width      INTEGER,
      height     INTEGER,
      taken_at   INTEGER NOT NULL,
      source     TEXT NOT NULL DEFAULT 'camera',
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS photos_event ON photos(event_id, taken_at);
    CREATE INDEX IF NOT EXISTS photos_guest ON photos(guest_id);
  `);

  Object.assign(q, {
    getEvent: db.prepare('SELECT * FROM events WHERE id = ?'),
    insertEvent: db.prepare(`
      INSERT INTO events (id, name, host_token, reveal_at, shots_per_guest, allow_library, film_look, created_at)
      VALUES (:id, :name, :host_token, :reveal_at, :shots_per_guest, :allow_library, :film_look, :created_at)`),
    deleteEvent: db.prepare('DELETE FROM events WHERE id = ?'),
    countGuests: db.prepare('SELECT COUNT(*) AS n FROM guests WHERE event_id = ?'),
    getGuestByToken: db.prepare('SELECT * FROM guests WHERE event_id = ? AND token = ?'),
    insertGuest: db.prepare(`
      INSERT INTO guests (id, event_id, name, token, created_at)
      VALUES (:id, :event_id, :name, :token, :created_at)`),
    renameGuest: db.prepare('UPDATE guests SET name = ? WHERE id = ?'),
    countPhotos: db.prepare('SELECT COUNT(*) AS n FROM photos WHERE event_id = ?'),
    countPhotosByGuest: db.prepare('SELECT COUNT(*) AS n FROM photos WHERE guest_id = ?'),
    getPhoto: db.prepare('SELECT * FROM photos WHERE id = ?'),
    listPhotos: db.prepare(`
      SELECT p.*, g.name AS guest_name FROM photos p
      JOIN guests g ON g.id = p.guest_id
      WHERE p.event_id = ? ORDER BY p.taken_at ASC, p.created_at ASC`),
    insertPhoto: db.prepare(`
      INSERT INTO photos (id, event_id, guest_id, width, height, taken_at, source, created_at)
      VALUES (:id, :event_id, :guest_id, :width, :height, :taken_at, :source, :created_at)`),
    deletePhoto: db.prepare('DELETE FROM photos WHERE id = ?'),
  });
}

const EVENT_FIELDS = ['name', 'reveal_at', 'shots_per_guest', 'allow_library', 'film_look'];

module.exports = {
  init,

  getEvent: (id) => q.getEvent.get(id),
  createEvent(e) {
    q.insertEvent.run({ ...e, created_at: Date.now() });
    return q.getEvent.get(e.id);
  },
  updateEvent(id, patch) {
    const keys = Object.keys(patch).filter((k) => EVENT_FIELDS.includes(k));
    if (keys.length) {
      const sql = `UPDATE events SET ${keys.map((k) => `${k} = :${k}`).join(', ')} WHERE id = :id`;
      db.prepare(sql).run({ ...Object.fromEntries(keys.map((k) => [k, patch[k]])), id });
    }
    return q.getEvent.get(id);
  },
  deleteEvent: (id) => q.deleteEvent.run(id),

  countGuests: (eventId) => q.countGuests.get(eventId).n,
  getGuestByToken: (eventId, token) => q.getGuestByToken.get(eventId, token),
  createGuest(g) {
    q.insertGuest.run({ ...g, created_at: Date.now() });
    return g;
  },
  renameGuest: (id, name) => q.renameGuest.run(name, id),

  countPhotos: (eventId) => q.countPhotos.get(eventId).n,
  countPhotosByGuest: (guestId) => q.countPhotosByGuest.get(guestId).n,
  getPhoto: (id) => q.getPhoto.get(id),
  listPhotos: (eventId) => q.listPhotos.all(eventId),
  deletePhoto: (id) => q.deletePhoto.run(id),

  /**
   * Insert a photo unless the guest has used up their shots (limit 0 = unlimited).
   * `writeFiles` runs inside the transaction so a failed write rolls the row back.
   * Returns the inserted row, or null when the guest is out of shots.
   */
  insertPhotoWithinLimit(photo, limit, writeFiles) {
    db.exec('BEGIN IMMEDIATE');
    try {
      if (limit > 0 && q.countPhotosByGuest.get(photo.guest_id).n >= limit) {
        db.exec('ROLLBACK');
        return null;
      }
      const row = { ...photo, created_at: Date.now() };
      q.insertPhoto.run(row);
      writeFiles(row);
      db.exec('COMMIT');
      return row;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },
};
