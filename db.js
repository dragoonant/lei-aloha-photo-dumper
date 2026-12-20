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

// Columns added after the first release; added in place on older databases.
const MIGRATIONS = {
  events: {
    round_minutes: 'INTEGER NOT NULL DEFAULT 15',
    round_count: 'INTEGER NOT NULL DEFAULT 4',
    max_entries: 'INTEGER NOT NULL DEFAULT 5',
    contest_started_at: 'INTEGER',
    tv_code: 'TEXT', // private pairing code for the TV app
    round_starts: 'TEXT', // JSON array of round start times (ms)
    auto_advance: 'INTEGER NOT NULL DEFAULT 0', // start the next round automatically
    auto_since: 'INTEGER', // when automatic mode was switched on
    short_url: 'TEXT', // e.g. bit.ly link shown on the TV
  },
  guests: { is_host: 'INTEGER NOT NULL DEFAULT 0' },
  photos: {
    round: 'INTEGER',
    hidden: 'INTEGER NOT NULL DEFAULT 0',
    disqualified: 'INTEGER NOT NULL DEFAULT 0',
  },
};

function migrate() {
  for (const [table, cols] of Object.entries(MIGRATIONS)) {
    const have = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name));
    for (const [col, def] of Object.entries(cols)) {
      if (!have.has(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    }
  }
}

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

    -- One row per prize drawing. A redraw voids the previous row for that round.
    CREATE TABLE IF NOT EXISTS draws (
      id         TEXT PRIMARY KEY,
      event_id   TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      round      INTEGER NOT NULL,
      guest_id   TEXT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
      photo_id   TEXT REFERENCES photos(id) ON DELETE SET NULL,
      entries    INTEGER NOT NULL,
      chance     REAL NOT NULL,           -- the winner's probability at draw time
      voided     INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS draws_event ON draws(event_id, round);
  `);
  migrate();
  db.exec('CREATE INDEX IF NOT EXISTS photos_round ON photos(event_id, round)');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS events_tv_code ON events(tv_code) WHERE tv_code IS NOT NULL');

  Object.assign(q, {
    getEvent: db.prepare('SELECT * FROM events WHERE id = ?'),
    listEvents: db.prepare('SELECT id, name, host_token, created_at FROM events ORDER BY created_at DESC'),
    insertEvent: db.prepare(`
      INSERT INTO events (id, name, host_token, reveal_at, shots_per_guest, allow_library, film_look,
                          round_minutes, round_count, max_entries, tv_code, auto_advance, auto_since, created_at)
      VALUES (:id, :name, :host_token, :reveal_at, :shots_per_guest, :allow_library, :film_look,
              :round_minutes, :round_count, :max_entries, :tv_code, :auto_advance, :auto_since, :created_at)`),
    getEventByTvCode: db.prepare('SELECT * FROM events WHERE tv_code = ?'),
    deleteEvent: db.prepare('DELETE FROM events WHERE id = ?'),
    countGuests: db.prepare('SELECT COUNT(*) AS n FROM guests WHERE event_id = ?'),
    getGuestByToken: db.prepare('SELECT * FROM guests WHERE event_id = ? AND token = ?'),
    insertGuest: db.prepare(`
      INSERT INTO guests (id, event_id, name, token, is_host, created_at)
      VALUES (:id, :event_id, :name, :token, :is_host, :created_at)`),
    renameGuest: db.prepare('UPDATE guests SET name = ? WHERE id = ?'),
    countPhotos: db.prepare('SELECT COUNT(*) AS n FROM photos WHERE event_id = ? AND hidden = 0'),
    countPhotosByGuest: db.prepare('SELECT COUNT(*) AS n FROM photos WHERE guest_id = ?'),
    getPhoto: db.prepare('SELECT * FROM photos WHERE id = ?'),
    listPhotos: db.prepare(`
      SELECT p.*, g.name AS guest_name FROM photos p
      JOIN guests g ON g.id = p.guest_id
      WHERE p.event_id = ? ORDER BY p.taken_at ASC, p.created_at ASC`),
    insertPhoto: db.prepare(`
      INSERT INTO photos (id, event_id, guest_id, width, height, taken_at, source, round, created_at)
      VALUES (:id, :event_id, :guest_id, :width, :height, :taken_at, :source, :round, :created_at)`),
    deletePhoto: db.prepare('DELETE FROM photos WHERE id = ?'),
    setPhotoFlags: db.prepare('UPDATE photos SET hidden = :hidden, disqualified = :disqualified WHERE id = :id'),

    // Valid entries: photos in the round that weren't hidden or disqualified. Hosts can't win.
    roundEntrants: db.prepare(`
      SELECT g.id AS guest_id, g.name, COUNT(*) AS photos FROM photos p
      JOIN guests g ON g.id = p.guest_id
      WHERE p.event_id = ? AND p.round = ? AND p.hidden = 0 AND p.disqualified = 0 AND g.is_host = 0
      GROUP BY g.id ORDER BY g.name`),
    guestRoundPhotos: db.prepare(`
      SELECT id FROM photos WHERE guest_id = ? AND round = ? AND hidden = 0 AND disqualified = 0`),
    listDraws: db.prepare(`
      SELECT d.*, g.name AS guest_name FROM draws d JOIN guests g ON g.id = d.guest_id
      WHERE d.event_id = ? ORDER BY d.created_at ASC`),
    insertDraw: db.prepare(`
      INSERT INTO draws (id, event_id, round, guest_id, photo_id, entries, chance, created_at)
      VALUES (:id, :event_id, :round, :guest_id, :photo_id, :entries, :chance, :created_at)`),
    voidRoundDraws: db.prepare('UPDATE draws SET voided = 1 WHERE event_id = ? AND round = ? AND voided = 0'),
    clearDraws: db.prepare('DELETE FROM draws WHERE event_id = ?'),
    clearPhotoRounds: db.prepare('UPDATE photos SET round = NULL WHERE event_id = ?'),
  });
}

const EVENT_FIELDS = [
  'name',
  'reveal_at',
  'shots_per_guest',
  'allow_library',
  'film_look',
  'round_minutes',
  'round_count',
  'max_entries',
  'contest_started_at',
  'tv_code',
  'round_starts',
  'auto_advance',
  'auto_since',
  'short_url',
];

function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

module.exports = {
  init,
  tx,

  getEvent: (id) => q.getEvent.get(id),
  listEvents: () => q.listEvents.all(),
  getEventByTvCode: (code) => q.getEventByTvCode.get(code),
  createEvent(e) {
    q.insertEvent.run({
      round_minutes: 15,
      round_count: 4,
      max_entries: 5,
      tv_code: null,
      auto_advance: 0,
      auto_since: null,
      ...e,
      created_at: Date.now(),
    });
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
  countEvents: () => db.prepare('SELECT COUNT(*) AS n FROM events').get().n,
  close: () => db?.close(),

  countGuests: (eventId) => q.countGuests.get(eventId).n,
  getGuestByToken: (eventId, token) => q.getGuestByToken.get(eventId, token),
  createGuest(g) {
    q.insertGuest.run({ is_host: 0, ...g, created_at: Date.now() });
    return g;
  },
  renameGuest: (id, name) => q.renameGuest.run(name, id),

  countPhotos: (eventId) => q.countPhotos.get(eventId).n,
  countPhotosByGuest: (guestId) => q.countPhotosByGuest.get(guestId).n,
  getPhoto: (id) => q.getPhoto.get(id),
  listPhotos: (eventId) => q.listPhotos.all(eventId),
  deletePhoto: (id) => q.deletePhoto.run(id),
  setPhotoFlags: (id, { hidden, disqualified }) =>
    q.setPhotoFlags.run({ id, hidden: hidden ? 1 : 0, disqualified: disqualified ? 1 : 0 }),

  roundEntrants: (eventId, round) => q.roundEntrants.all(eventId, round),
  guestRoundPhotos: (guestId, round) => q.guestRoundPhotos.all(guestId, round).map((r) => r.id),
  listDraws: (eventId) => q.listDraws.all(eventId),
  insertDraw: (d) => q.insertDraw.run({ ...d, created_at: Date.now() }),
  voidRoundDraws: (eventId, round) => q.voidRoundDraws.run(eventId, round),
  resetContest(eventId) {
    tx(() => {
      q.clearDraws.run(eventId);
      q.clearPhotoRounds.run(eventId);
      db.prepare('UPDATE events SET contest_started_at = NULL, round_starts = NULL WHERE id = ?').run(eventId);
    });
  },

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
      const row = { round: null, created_at: Date.now(), ...photo };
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
