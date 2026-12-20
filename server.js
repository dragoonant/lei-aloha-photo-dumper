'use strict';

const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const express = require('express');
const multer = require('multer');
const archiver = require('archiver');
const QRCode = require('qrcode');
const db = require('./db');
const contest = require('./contest');

const PORT = Number(process.env.PORT) || 3000;
// Railway sets RAILWAY_VOLUME_MOUNT_PATH when a volume is attached, so prefer it.
const DATA_DIR = path.resolve(
  process.env.RAILWAY_VOLUME_MOUNT_PATH || process.env.DATA_DIR || path.join(__dirname, 'data'),
);
// Where data lives, for the startup log and /api/health.
const STORAGE = process.env.RAILWAY_VOLUME_MOUNT_PATH
  ? 'Railway volume'
  : process.env.RAILWAY_ENVIRONMENT
    ? 'TEMPORARY container disk — attach a Railway volume or data is lost on every deploy!'
    : 'local disk';

const PHOTO_DIR = path.join(DATA_DIR, 'photos');
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');
const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

fs.mkdirSync(PHOTO_DIR, { recursive: true });

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(express.json({ limit: '32kb' }));

// ---------- helpers ----------

const id = (bytes = 9) => crypto.randomBytes(bytes).toString('base64url');
// Short, readable event codes (no ambiguous chars).
const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';
function eventCode() {
  let s = '';
  const bytes = crypto.randomBytes(6);
  for (const b of bytes) s += CODE_CHARS[b % CODE_CHARS.length];
  return s;
}

// TV pairing codes: 8 chars, uppercase, no look-alikes (shown as ABCD-EFGH).
const TV_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function newTvCode() {
  let s;
  do {
    s = '';
    for (const b of crypto.randomBytes(8)) s += TV_CHARS[b % TV_CHARS.length];
  } while (db.getEventByTvCode(s));
  return s;
}
const normalizeTvCode = (raw) => String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Older events predate TV codes; give them one on first use. */
function ensureTvCode(event) {
  if (event.tv_code) return event;
  return db.updateEvent(event.id, { tv_code: newTvCode() });
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

const clampInt = (v, min, max, fallback) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
};

function isRevealed(event) {
  return !event.reveal_at || Date.now() >= event.reveal_at;
}

function baseUrl(req) {
  return PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
}

function publicEvent(event, extra = {}) {
  const now = Date.now();
  return {
    id: event.id,
    name: event.name,
    revealAt: event.reveal_at,
    revealed: isRevealed(event),
    shotsPerGuest: event.shots_per_guest,
    allowLibrary: !!event.allow_library,
    filmLook: !!event.film_look,
    shortUrl: event.short_url || null,
    createdAt: event.created_at,
    photoCount: db.countPhotos(event.id),
    guestCount: db.countGuests(event.id),
    contest: contest.contestState(event, now, db.listDraws(event.id)),
    now,
    ...extra,
  };
}

function publicPhoto(p, { host = false } = {}) {
  const out = {
    id: p.id,
    guestId: p.guest_id,
    guestName: p.guest_name,
    width: p.width,
    height: p.height,
    takenAt: p.taken_at,
    createdAt: p.created_at,
    round: p.round,
    source: p.source,
    thumbUrl: `/api/photos/${p.id}/thumb`,
    fullUrl: `/api/photos/${p.id}/full`,
  };
  if (host) {
    out.hidden = !!p.hidden;
    out.disqualified = !!p.disqualified;
  } else if (p.disqualified) {
    out.disqualified = true;
  }
  return out;
}

const bad = (res, status, error) => res.status(status).json({ error });

function cleanName(s, max) {
  if (typeof s !== 'string') return '';
  return s.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
}

const safeFileName = (s, fallback) => s.replace(/[^\w\- ]+/g, '').trim() || fallback;

// Attach event + caller identity (host and/or guest) to the request.
function loadEvent(req, res, next) {
  const event = db.getEvent(req.params.eventId);
  if (!event) return bad(res, 404, 'Event not found');
  req.event = event;
  req.isHost = safeEqual(req.get('x-host-token') || String(req.query.h || ''), event.host_token);
  const guestToken = req.get('x-guest-token');
  req.guest = guestToken ? db.getGuestByToken(event.id, guestToken) : null;
  next();
}

const requireHost = (req, res, next) => (req.isHost ? next() : bad(res, 403, 'Host only'));
const requireGuest = (req, res, next) => (req.guest ? next() : bad(res, 401, 'Join the event first'));

/** Entry counts for every started round: {round: [{guestId, name, entries}]}. */
function entrantsByRound(event, state) {
  const out = {};
  for (const r of state.rounds) {
    if (r.status === 'upcoming' || r.status === 'waiting') continue;
    out[r.round] = db.roundEntrants(event.id, r.round).map((e) => ({
      guestId: e.guest_id,
      name: e.name,
      entries: Math.min(e.photos, event.max_entries),
    }));
  }
  return out;
}

// ---------- events ----------

app.post('/api/events', (req, res) => {
  const name = cleanName(req.body.name, 80);
  if (!name) return bad(res, 400, 'Event name is required');
  const revealAt = req.body.revealAt == null ? null : Number(req.body.revealAt);
  if (revealAt !== null && !Number.isFinite(revealAt)) return bad(res, 400, 'Invalid reveal time');

  let code;
  do code = eventCode();
  while (db.getEvent(code));

  const event = db.createEvent({
    id: code,
    name,
    host_token: id(18),
    reveal_at: revealAt,
    shots_per_guest: clampInt(req.body.shotsPerGuest, 0, 500, 0),
    allow_library: req.body.allowLibrary ? 1 : 0,
    film_look: req.body.filmLook === false ? 0 : 1,
    round_minutes: clampInt(req.body.roundMinutes, 1, 240, 15),
    round_count: clampInt(req.body.roundCount, 1, 50, 4),
    max_entries: clampInt(req.body.maxEntries, 1, 100, 5),
    tv_code: newTvCode(),
    auto_advance: req.body.autoAdvance ? 1 : 0,
    auto_since: req.body.autoAdvance ? Date.now() : null,
  });
  res.status(201).json({ ...publicEvent(event), hostToken: event.host_token, tvCode: event.tv_code });
});

app.get('/api/events/:eventId', loadEvent, (req, res) => {
  const event = req.event;
  const extra = { isHost: req.isHost, me: null };
  const state = contest.contestState(event, Date.now(), db.listDraws(event.id));
  if (req.guest) {
    const g = req.guest;
    const round = state.currentRound;
    extra.me = {
      id: g.id,
      name: g.name,
      isHost: !!g.is_host,
      shotsUsed: db.countPhotosByGuest(g.id),
      roundEntries: round ? Math.min(db.guestRoundPhotos(g.id, round).length, event.max_entries) : 0,
      wins: state.rounds.filter((r) => r.winner?.guestId === g.id).map((r) => r.round),
    };
  }
  if (req.isHost) {
    extra.entrants = entrantsByRound(event, state);
    extra.tvCode = ensureTvCode(event).tv_code;
  }
  res.json(publicEvent(event, extra));
});

app.patch('/api/events/:eventId', loadEvent, requireHost, (req, res) => {
  const event = req.event;
  const b = req.body;
  const patch = {};
  if ('name' in b) {
    const name = cleanName(b.name, 80);
    if (!name) return bad(res, 400, 'Event name is required');
    patch.name = name;
  }
  if ('revealAt' in b) {
    const r = b.revealAt == null ? null : Number(b.revealAt);
    if (r !== null && !Number.isFinite(r)) return bad(res, 400, 'Invalid reveal time');
    patch.reveal_at = r;
  }
  if ('shotsPerGuest' in b) patch.shots_per_guest = clampInt(b.shotsPerGuest, 0, 500, 0);
  if ('allowLibrary' in b) patch.allow_library = b.allowLibrary ? 1 : 0;
  if ('filmLook' in b) patch.film_look = b.filmLook ? 1 : 0;
  if ('maxEntries' in b) patch.max_entries = clampInt(b.maxEntries, 1, 100, event.max_entries);
  if ('shortUrl' in b) {
    const u = cleanName(String(b.shortUrl ?? ''), 200);
    if (u && /\s/.test(u)) return bad(res, 400, 'The short link can’t contain spaces');
    patch.short_url = u || null;
  }
  const now = Date.now();
  const started = contest.startedSoFar(event, now);
  if ('roundMinutes' in b) {
    const mins = clampInt(b.roundMinutes, 1, 240, event.round_minutes);
    // Photos are tagged with their round at upload, so round length is fixed once started.
    if (started.length && mins !== event.round_minutes) {
      return bad(res, 409, 'Round length can’t change after the rounds start (reset them first)');
    }
    patch.round_minutes = mins;
  }
  if ('roundCount' in b) {
    // Can't remove a round that has already started.
    const n = Math.max(clampInt(b.roundCount, 1, 50, event.round_count), started.length, 1);
    if (n !== event.round_count && started.length) {
      // Pin down what has started, so automatic mode only carries on from a round that's still running.
      patch.round_starts = JSON.stringify(started);
      if (contest.isAuto(event)) {
        patch.auto_advance = 1;
        patch.auto_since = now;
      }
    }
    patch.round_count = n;
  }
  if ('autoAdvance' in b && !!b.autoAdvance !== contest.isAuto(event)) {
    if (started.length) patch.round_starts = JSON.stringify(started);
    patch.auto_advance = b.autoAdvance ? 1 : 0;
    patch.auto_since = b.autoAdvance ? now : null;
  }
  const updated = db.updateEvent(event.id, patch);
  res.json(publicEvent(updated, { isHost: true }));
});

app.delete('/api/events/:eventId', loadEvent, requireHost, (req, res) => {
  for (const p of db.listPhotos(req.event.id)) removePhotoFiles(p);
  db.deleteEvent(req.event.id);
  res.status(204).end();
});

app.get('/api/events/:eventId/qr.svg', loadEvent, async (req, res) => {
  const url = `${baseUrl(req)}/e/${req.event.id}`;
  const dark = /^[0-9a-f]{6}$/i.test(req.query.dark || '') ? `#${req.query.dark}` : '#000000';
  const svg = await QRCode.toString(url, {
    type: 'svg',
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark, light: '#ffffff' },
  });
  res.type('image/svg+xml').set('Cache-Control', 'public, max-age=86400').send(svg);
});

// ---------- prize rounds ----------

// Starts the next round (round 1 the first time). In automatic mode later rounds follow on their own.
app.post('/api/events/:eventId/contest/start', loadEvent, requireHost, (req, res) => {
  const event = req.event;
  const now = Date.now();
  if (contest.roundAt(event, now)) return bad(res, 409, 'A round is already running');
  const started = contest.startedSoFar(event, now);
  if (started.length >= event.round_count) return bad(res, 409, 'All rounds are done — add a round first');
  const starts = [...started, now];
  const patch = { round_starts: JSON.stringify(starts), contest_started_at: starts[0] };
  if (contest.isAuto(event)) {
    patch.auto_advance = 1;
    patch.auto_since = now;
  }
  const updated = db.updateEvent(event.id, patch);
  res.json(publicEvent(updated, { isHost: true, startedRound: starts.length }));
});

app.post('/api/events/:eventId/contest/reset', loadEvent, requireHost, (req, res) => {
  db.resetContest(req.event.id);
  res.json(publicEvent(db.getEvent(req.event.id), { isHost: true }));
});

app.post('/api/events/:eventId/rounds/:round/draw', loadEvent, requireHost, (req, res) => {
  const event = req.event;
  const round = Number(req.params.round);
  if (!Number.isInteger(round) || round < 1 || round > event.round_count) return bad(res, 404, 'No such round');
  const bounds = contest.roundBounds(event, round);
  if (!bounds) return bad(res, 409, `Round ${round} hasn’t started`);
  if (Date.now() < bounds.endsAt) return bad(res, 409, `Round ${round} is still open`);

  const draws = db.listDraws(event.id);
  const existing = draws.find((d) => !d.voided && d.round === round);
  if (existing && !req.body.redraw) return bad(res, 409, `Round ${round} already has a winner`);

  // Anyone already drawn for this round (e.g. absent winner) is skipped on a redraw.
  const exclude = new Set(draws.filter((d) => d.round === round).map((d) => d.guest_id));
  const wins = contest.winsByGuest(draws.filter((d) => d.round !== round));
  const list = contest.candidates(db.roundEntrants(event.id, round), event.max_entries, wins, exclude);
  const winner = contest.pickWeighted(list);
  if (!winner) return bad(res, 409, existing ? 'Nobody else is eligible for this round' : 'No eligible entries this round');

  const photos = db.guestRoundPhotos(winner.guest_id, round);
  const draw = {
    id: id(9),
    event_id: event.id,
    round,
    guest_id: winner.guest_id,
    photo_id: photos.length ? photos[crypto.randomInt(photos.length)] : null,
    entries: winner.entries,
    chance: winner.chance,
  };
  db.tx(() => {
    if (existing) db.voidRoundDraws(event.id, round);
    db.insertDraw(draw);
  });
  res.status(201).json({
    winner: { name: winner.name, guestId: winner.guest_id, entries: winner.entries, chance: winner.chance, photoId: draw.photo_id },
    candidates: list.map((c) => ({ name: c.name, entries: c.entries, wins: c.wins, chance: c.chance })),
    event: publicEvent(db.getEvent(event.id), { isHost: true }),
  });
});

// ---------- TV app ----------
// The TV is paired with a private code the host sees on their phone. It grants
// read-only access to the slideshow feed (no host powers), and guests never see it.

app.get('/api/tv/:code', (req, res) => {
  const code = normalizeTvCode(req.params.code);
  const event = code.length === 8 ? db.getEventByTvCode(code) : null;
  if (!event) return bad(res, 404, 'That TV code doesn’t match an event');
  const state = contest.contestState(event, Date.now(), db.listDraws(event.id));
  const withCode = (url) => `${url}?tv=${code}`;
  const photos = db
    .listPhotos(event.id)
    .filter((p) => !p.hidden)
    .sort((a, b) => a.created_at - b.created_at)
    .map((p) => {
      const out = publicPhoto(p);
      return { ...out, thumbUrl: withCode(out.thumbUrl), fullUrl: withCode(out.fullUrl) };
    });
  res.set('Cache-Control', 'no-store');
  res.json({ ...publicEvent(event), contest: state, photos, entrants: entrantsByRound(event, state) });
});

// Host can issue a new TV code (e.g. if it was shared by mistake); the old one stops working.
app.post('/api/events/:eventId/tv-code', loadEvent, requireHost, (req, res) => {
  const event = db.updateEvent(req.event.id, { tv_code: newTvCode() });
  res.json({ tvCode: event.tv_code });
});

// ---------- guests ----------

app.post('/api/events/:eventId/guests', loadEvent, (req, res) => {
  const name = cleanName(req.body.name, 40);
  if (!name) return bad(res, 400, 'Name is required');
  const guest = db.createGuest({
    id: id(9),
    event_id: req.event.id,
    name,
    token: id(18),
    is_host: req.isHost ? 1 : 0,
  });
  res.status(201).json({ id: guest.id, name: guest.name, token: guest.token });
});

app.patch('/api/events/:eventId/guests/me', loadEvent, requireGuest, (req, res) => {
  const name = cleanName(req.body.name, 40);
  if (!name) return bad(res, 400, 'Name is required');
  db.renameGuest(req.guest.id, name);
  res.json({ id: req.guest.id, name });
});

// ---------- photos ----------

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_BYTES, files: 2 },
});

const JPEG = Buffer.from([0xff, 0xd8, 0xff]);
const isJpeg = (buf) => buf && buf.length > 3 && buf.subarray(0, 3).equals(JPEG);

app.post(
  '/api/events/:eventId/photos',
  loadEvent,
  requireGuest,
  upload.fields([
    { name: 'photo', maxCount: 1 },
    { name: 'thumb', maxCount: 1 },
  ]),
  (req, res) => {
    const event = req.event;
    const photo = req.files?.photo?.[0];
    const thumb = req.files?.thumb?.[0];
    if (!photo || !thumb) return bad(res, 400, 'Photo and thumbnail are required');
    if (!isJpeg(photo.buffer) || !isJpeg(thumb.buffer)) return bad(res, 415, 'Photos must be JPEG');

    const source = req.body.source === 'library' ? 'library' : 'camera';
    if (source === 'library' && !event.allow_library && !req.isHost) {
      return bad(res, 403, 'Uploading from your library is turned off for this event');
    }

    // The round is decided by when the server receives the photo.
    const now = Date.now();
    const result = db.insertPhotoWithinLimit(
      {
        id: id(12),
        event_id: event.id,
        guest_id: req.guest.id,
        width: Math.floor(Number(req.body.width)) || null,
        height: Math.floor(Number(req.body.height)) || null,
        taken_at: Number(req.body.takenAt) || now,
        source,
        round: contest.roundAt(event, now),
        created_at: now,
      },
      req.isHost ? 0 : event.shots_per_guest,
      (p) => {
        fs.writeFileSync(path.join(PHOTO_DIR, `${p.id}.jpg`), photo.buffer);
        fs.writeFileSync(path.join(PHOTO_DIR, `${p.id}_t.jpg`), thumb.buffer);
      },
    );
    if (!result) return bad(res, 409, 'You are out of shots');
    const round = result.round;
    res.status(201).json({
      photo: publicPhoto({ ...result, guest_name: req.guest.name }),
      shotsUsed: db.countPhotosByGuest(req.guest.id),
      round,
      roundEntries: round ? Math.min(db.guestRoundPhotos(req.guest.id, round).length, event.max_entries) : 0,
    });
  },
);

app.get('/api/events/:eventId/photos', loadEvent, (req, res) => {
  const revealed = isRevealed(req.event);
  if (!revealed && !req.isHost) {
    // Still "developing": guests only learn counts, not contents.
    return res.json({ revealed: false, photoCount: db.countPhotos(req.event.id), photos: [] });
  }
  const all = db.listPhotos(req.event.id);
  res.json({
    revealed,
    photoCount: db.countPhotos(req.event.id),
    photos: (req.isHost ? all : all.filter((p) => !p.hidden)).map((p) => publicPhoto(p, { host: req.isHost })),
  });
});

// Host moderation: hidden = off the TV/album and out of the draw; disqualified = no entry only.
app.patch('/api/events/:eventId/photos/:photoId', loadEvent, requireHost, (req, res) => {
  const photo = db.getPhoto(req.params.photoId);
  if (!photo || photo.event_id !== req.event.id) return bad(res, 404, 'Not found');
  const flags = {
    hidden: 'hidden' in req.body ? !!req.body.hidden : !!photo.hidden,
    disqualified: 'disqualified' in req.body ? !!req.body.disqualified : !!photo.disqualified,
  };
  db.setPhotoFlags(photo.id, flags);
  const guestName = db.listPhotos(req.event.id).find((p) => p.id === photo.id)?.guest_name;
  res.json(publicPhoto({ ...photo, ...flags, guest_name: guestName }, { host: true }));
});

function canViewPhoto(req, photo, event) {
  const host = safeEqual(req.get('x-host-token') || String(req.query.h || ''), event.host_token);
  if (host) return true;
  const tv = event.tv_code && safeEqual(normalizeTvCode(req.query.tv), event.tv_code);
  if (tv) return !photo.hidden;
  return isRevealed(event) && !photo.hidden;
}

function sendPhoto(variant) {
  return (req, res) => {
    const photo = db.getPhoto(req.params.photoId);
    if (!photo) return bad(res, 404, 'Not found');
    const event = db.getEvent(photo.event_id);
    if (!canViewPhoto(req, photo, event)) return bad(res, 403, 'Not available');
    const file = path.join(PHOTO_DIR, variant === 'thumb' ? `${photo.id}_t.jpg` : `${photo.id}.jpg`);
    if (req.query.download) res.attachment(`${safeFileName(event.name, 'photo')}-${photo.id}.jpg`);
    res.set('Cache-Control', 'private, max-age=31536000, immutable');
    res.sendFile(file, (err) => err && !res.headersSent && bad(res, 404, 'Not found'));
  };
}

app.get('/api/photos/:photoId/thumb', sendPhoto('thumb'));
app.get('/api/photos/:photoId/full', sendPhoto('full'));

function removePhotoFiles(p) {
  fs.rmSync(path.join(PHOTO_DIR, `${p.id}.jpg`), { force: true });
  fs.rmSync(path.join(PHOTO_DIR, `${p.id}_t.jpg`), { force: true });
}

app.delete('/api/events/:eventId/photos/:photoId', loadEvent, (req, res) => {
  const photo = db.getPhoto(req.params.photoId);
  if (!photo || photo.event_id !== req.event.id) return bad(res, 404, 'Not found');
  const owner = req.guest && req.guest.id === photo.guest_id;
  if (!req.isHost && !owner) return bad(res, 403, 'Only the host or the photographer can delete this');
  db.deletePhoto(photo.id);
  removePhotoFiles(photo);
  res.status(204).end();
});

app.get('/api/events/:eventId/download.zip', loadEvent, (req, res) => {
  const event = req.event;
  if (!isRevealed(event) && !req.isHost) return bad(res, 403, 'Still developing');
  const photos = db.listPhotos(event.id).filter((p) => req.isHost || !p.hidden);
  const folder = safeFileName(event.name, 'photo-dump');
  res.attachment(`${folder}.zip`);
  const zip = archiver('zip', { store: true }); // JPEGs don't compress further
  zip.on('error', (err) => res.destroy(err));
  zip.pipe(res);
  photos.forEach((p, i) => {
    const who = safeFileName(p.guest_name || 'guest', 'guest');
    const n = String(i + 1).padStart(4, '0');
    zip.file(path.join(PHOTO_DIR, `${p.id}.jpg`), { name: `${folder}/${n}-${who}.jpg`, date: new Date(p.taken_at) });
  });
  zip.finalize();
});

// Quick check that storage survives deploys: open /api/health in a browser.
app.get('/api/health', (req, res) => {
  res.set('Cache-Control', 'no-store').json({
    ok: true,
    storage: STORAGE,
    persistent: !process.env.RAILWAY_ENVIRONMENT || !!process.env.RAILWAY_VOLUME_MOUNT_PATH,
    events: db.countEvents(),
    upSince: new Date(Date.now() - process.uptime() * 1000).toISOString(),
  });
});

// ---------- host recovery ----------
// Lost the host link? Open /admin and enter the admin key to get a host link for any event.
// The key is either ADMIN_KEY (12+ characters) in the server's environment, or the built-in
// recovery key, of which only a SHA-256 fingerprint is stored here (ADMIN_KEY_SHA256 overrides it;
// set ADMIN_KEY_SHA256=off to disable it).
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const ADMIN_KEY_SHA256 = (process.env.ADMIN_KEY_SHA256 ?? 'f73d05f0afc4e870e5c796fce31e1adce20ec1a43bf328d645b973df3819ec26').toLowerCase();
const adminEnabled = () => ADMIN_KEY.length >= 12 || /^[0-9a-f]{64}$/.test(ADMIN_KEY_SHA256);
function adminKeyOk(key) {
  const k = String(key || '').trim().toUpperCase();
  if (ADMIN_KEY.length >= 12 && safeEqual(String(key || '').trim(), ADMIN_KEY)) return true;
  if (!/^[0-9a-f]{64}$/.test(ADMIN_KEY_SHA256) || k.length < 12) return false;
  return safeEqual(crypto.createHash('sha256').update(k).digest('hex'), ADMIN_KEY_SHA256);
}
const escHtml = (v) => String(v).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
function adminPage(body) {
  return `<!doctype html><html><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex" /><title>Host recovery · Lei Aloha Photo Game</title>
  <style>
    body { font: 16px/1.5 system-ui, sans-serif; background: #fbf7f0; color: #2b1d14; margin: 0; padding: 24px 16px; }
    main { max-width: 520px; margin: 0 auto; }
    h1 { font-family: Georgia, serif; }
    input { font: inherit; width: 100%; padding: 12px; border: 1px solid #d8c8b6; border-radius: 10px; box-sizing: border-box; }
    button, .btn { font: inherit; font-weight: 700; display: inline-block; margin-top: 12px; padding: 10px 18px; border: 0; border-radius: 999px; background: #c8302c; color: #fff; text-decoration: none; cursor: pointer; }
    li { margin: 14px 0; padding: 12px 14px; background: #fff; border-radius: 12px; list-style: none; }
    ul { padding: 0; } small { color: #7a6656; } .err { color: #b3321f; }
  </style></head><body><main><h1>Host recovery</h1>${body}</main></body></html>`;
}
const adminForm = (msg = '') => adminPage(`${msg}<p>Enter your admin key.</p>
  <form method="post" action="/admin"><input type="text" name="key" autocomplete="off" autocapitalize="characters" spellcheck="false" required autofocus placeholder="XXXXX-XXXXX-XXXXX-XXXXX" />
  <button type="submit">Show my events</button></form>`);
app.get('/admin', (req, res) => {
  if (!adminEnabled()) return res.status(404).send(adminPage('<p>Host recovery is turned off.</p>'));
  res.set('Cache-Control', 'no-store').send(adminForm());
});
app.post('/admin', express.urlencoded({ extended: false, limit: '2kb' }), async (req, res) => {
  if (!adminEnabled()) return res.status(404).send(adminPage('<p>Host recovery is turned off.</p>'));
  res.set('Cache-Control', 'no-store');
  if (!adminKeyOk(req.body.key)) {
    await new Promise((r) => setTimeout(r, 1500)); // slow down guessing
    return res.status(403).send(adminForm('<p class="err">That key isn’t right.</p>'));
  }
  const events = db.listEvents();
  const list = events
    .map(
      (e) => `<li><b>${escHtml(e.name)}</b> <small>· code ${escHtml(e.id)} · created ${escHtml(new Date(e.created_at).toLocaleString('en-US', { timeZone: 'Pacific/Honolulu' }))} HST</small><br />
      <a class="btn" href="/e/${escHtml(e.id)}#host=${escHtml(e.host_token)}">Open as host</a></li>`,
    )
    .join('');
  res.send(adminPage(events.length ? `<p>Tap <b>Open as host</b> on this phone to get the host controls (settings, Prizes tab, TV code). Don’t share this page.</p><ul>${list}</ul>` : '<p>No events yet.</p>'));
});

// ---------- static + SPA ----------

app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h', index: false }));
app.get(['/tv', '/tv/:code'], (req, res) => res.sendFile(path.join(__dirname, 'public', 'tv.html')));

// Short join links: example.com/k7m2qx → /e/k7m2qx (easier to type from the TV).
app.get('/:code', (req, res, next) => {
  const code = req.params.code.toLowerCase();
  if (!/^[a-z0-9]{6}$/.test(code) || !db.getEvent(code)) return next();
  res.redirect(302, `/e/${code}`);
});
app.get(['/', '/new', '/e/:eventId', '/e/:eventId/*'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return bad(res, 413, err.code === 'LIMIT_FILE_SIZE' ? 'Photo is too large' : err.message);
  }
  console.error(err);
  bad(res, 500, 'Something went wrong');
});

if (require.main === module) {
  db.init(path.join(DATA_DIR, 'photodump.db'));
  const server = app.listen(PORT, () => {
    console.log(`Lei Aloha Photo Game running on http://localhost:${PORT}`);
    console.log(`Data: ${DATA_DIR} (${STORAGE}) · ${db.countEvents()} events stored`);
  });
  // Close the database cleanly when the platform stops us (e.g. on redeploy).
  const shutdown = () => {
    server.close();
    db.close();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

module.exports = { app };
