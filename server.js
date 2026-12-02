'use strict';

const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const express = require('express');
const multer = require('multer');
const archiver = require('archiver');
const QRCode = require('qrcode');
const db = require('./db');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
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

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

function isRevealed(event) {
  return !event.reveal_at || Date.now() >= event.reveal_at;
}

function baseUrl(req) {
  return PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
}

function publicEvent(event, extra = {}) {
  return {
    id: event.id,
    name: event.name,
    revealAt: event.reveal_at,
    revealed: isRevealed(event),
    shotsPerGuest: event.shots_per_guest,
    allowLibrary: !!event.allow_library,
    filmLook: !!event.film_look,
    createdAt: event.created_at,
    photoCount: db.countPhotos(event.id),
    guestCount: db.countGuests(event.id),
    ...extra,
  };
}

function publicPhoto(p) {
  return {
    id: p.id,
    guestId: p.guest_id,
    guestName: p.guest_name,
    width: p.width,
    height: p.height,
    takenAt: p.taken_at,
    thumbUrl: `/api/photos/${p.id}/thumb`,
    fullUrl: `/api/photos/${p.id}/full`,
  };
}

const bad = (res, status, error) => res.status(status).json({ error });

function cleanName(s, max) {
  if (typeof s !== 'string') return '';
  return s.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
}

// Attach event + caller identity (host and/or guest) to the request.
function loadEvent(req, res, next) {
  const event = db.getEvent(req.params.eventId);
  if (!event) return bad(res, 404, 'Event not found');
  req.event = event;
  req.isHost = safeEqual(req.get('x-host-token') || '', event.host_token);
  const guestToken = req.get('x-guest-token');
  req.guest = guestToken ? db.getGuestByToken(event.id, guestToken) : null;
  next();
}

const requireHost = (req, res, next) => (req.isHost ? next() : bad(res, 403, 'Host only'));
const requireGuest = (req, res, next) => (req.guest ? next() : bad(res, 401, 'Join the event first'));

// ---------- events ----------

app.post('/api/events', (req, res) => {
  const name = cleanName(req.body.name, 80);
  if (!name) return bad(res, 400, 'Event name is required');
  const revealAt = req.body.revealAt == null ? null : Number(req.body.revealAt);
  if (revealAt !== null && !Number.isFinite(revealAt)) return bad(res, 400, 'Invalid reveal time');
  const shots = Math.max(0, Math.min(500, Math.floor(Number(req.body.shotsPerGuest) || 0)));

  let code;
  do code = eventCode(); while (db.getEvent(code));

  const event = db.createEvent({
    id: code,
    name,
    host_token: id(18),
    reveal_at: revealAt,
    shots_per_guest: shots,
    allow_library: req.body.allowLibrary ? 1 : 0,
    film_look: req.body.filmLook === false ? 0 : 1,
  });
  res.status(201).json({ ...publicEvent(event), hostToken: event.host_token });
});

app.get('/api/events/:eventId', loadEvent, (req, res) => {
  const me = req.guest
    ? { id: req.guest.id, name: req.guest.name, shotsUsed: db.countPhotosByGuest(req.guest.id) }
    : null;
  res.json(publicEvent(req.event, { isHost: req.isHost, me, now: Date.now() }));
});

app.patch('/api/events/:eventId', loadEvent, requireHost, (req, res) => {
  const patch = {};
  if ('name' in req.body) {
    const name = cleanName(req.body.name, 80);
    if (!name) return bad(res, 400, 'Event name is required');
    patch.name = name;
  }
  if ('revealAt' in req.body) {
    const r = req.body.revealAt == null ? null : Number(req.body.revealAt);
    if (r !== null && !Number.isFinite(r)) return bad(res, 400, 'Invalid reveal time');
    patch.reveal_at = r;
  }
  if ('shotsPerGuest' in req.body) {
    patch.shots_per_guest = Math.max(0, Math.min(500, Math.floor(Number(req.body.shotsPerGuest) || 0)));
  }
  if ('allowLibrary' in req.body) patch.allow_library = req.body.allowLibrary ? 1 : 0;
  if ('filmLook' in req.body) patch.film_look = req.body.filmLook ? 1 : 0;
  const event = db.updateEvent(req.event.id, patch);
  res.json(publicEvent(event, { isHost: true }));
});

app.delete('/api/events/:eventId', loadEvent, requireHost, (req, res) => {
  for (const p of db.listPhotos(req.event.id)) removePhotoFiles(p);
  db.deleteEvent(req.event.id);
  res.status(204).end();
});

app.get('/api/events/:eventId/qr.svg', loadEvent, async (req, res) => {
  const url = `${baseUrl(req)}/e/${req.event.id}`;
  const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  res.type('image/svg+xml').set('Cache-Control', 'public, max-age=86400').send(svg);
});

// ---------- guests ----------

app.post('/api/events/:eventId/guests', loadEvent, (req, res) => {
  const name = cleanName(req.body.name, 40);
  if (!name) return bad(res, 400, 'Name is required');
  const guest = db.createGuest({ id: id(9), event_id: req.event.id, name, token: id(18) });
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
  upload.fields([{ name: 'photo', maxCount: 1 }, { name: 'thumb', maxCount: 1 }]),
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

    const result = db.insertPhotoWithinLimit(
      {
        id: id(12),
        event_id: event.id,
        guest_id: req.guest.id,
        width: Math.floor(Number(req.body.width)) || null,
        height: Math.floor(Number(req.body.height)) || null,
        taken_at: Number(req.body.takenAt) || Date.now(),
        source,
      },
      req.isHost ? 0 : event.shots_per_guest,
      (p) => {
        fs.writeFileSync(path.join(PHOTO_DIR, `${p.id}.jpg`), photo.buffer);
        fs.writeFileSync(path.join(PHOTO_DIR, `${p.id}_t.jpg`), thumb.buffer);
      },
    );
    if (!result) return bad(res, 409, 'You are out of shots');
    res.status(201).json({
      photo: publicPhoto({ ...result, guest_name: req.guest.name }),
      shotsUsed: db.countPhotosByGuest(req.guest.id),
    });
  },
);

app.get('/api/events/:eventId/photos', loadEvent, (req, res) => {
  const revealed = isRevealed(req.event);
  if (!revealed && !req.isHost) {
    // Still "developing": guests only learn counts, not contents.
    return res.json({
      revealed: false,
      photoCount: db.countPhotos(req.event.id),
      photos: [],
    });
  }
  res.json({
    revealed,
    photoCount: db.countPhotos(req.event.id),
    photos: db.listPhotos(req.event.id).map(publicPhoto),
  });
});

function canViewPhoto(req, photo, event) {
  if (isRevealed(event)) return true;
  return safeEqual(req.get('x-host-token') || req.query.h || '', event.host_token);
}

function sendPhoto(variant) {
  return (req, res) => {
    const photo = db.getPhoto(req.params.photoId);
    if (!photo) return bad(res, 404, 'Not found');
    const event = db.getEvent(photo.event_id);
    if (!canViewPhoto(req, photo, event)) return bad(res, 403, 'Still developing');
    const file = path.join(PHOTO_DIR, variant === 'thumb' ? `${photo.id}_t.jpg` : `${photo.id}.jpg`);
    if (req.query.download) {
      res.attachment(`${event.name.replace(/[^\w\- ]+/g, '').trim() || 'photo'}-${photo.id}.jpg`);
    }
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
  const isHost = req.isHost || safeEqual(String(req.query.h || ''), event.host_token);
  if (!isRevealed(event) && !isHost) return bad(res, 403, 'Still developing');
  const photos = db.listPhotos(event.id);
  const folder = event.name.replace(/[^\w\- ]+/g, '').trim() || 'photo-dump';
  res.attachment(`${folder}.zip`);
  const zip = archiver('zip', { store: true }); // JPEGs don't compress further
  zip.on('error', (err) => res.destroy(err));
  zip.pipe(res);
  photos.forEach((p, i) => {
    const who = (p.guest_name || 'guest').replace(/[^\w\- ]+/g, '').trim() || 'guest';
    const n = String(i + 1).padStart(4, '0');
    zip.file(path.join(PHOTO_DIR, `${p.id}.jpg`), {
      name: `${folder}/${n}-${who}.jpg`,
      date: new Date(p.taken_at),
    });
  });
  zip.finalize();
});

// ---------- static + SPA ----------

app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h', index: false }));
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
  app.listen(PORT, () => console.log(`Photo dump running on http://localhost:${PORT}`));
}

module.exports = { app };
