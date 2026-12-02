'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'photodump-test-'));
process.env.DATA_DIR = tmp;

const db = require('../db');
const { app } = require('../server');

let server;
let base;

before(async () => {
  db.init(':memory:');
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

// Smallest valid-looking JPEG payload for the magic-byte check.
const fakeJpeg = () => new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9])], { type: 'image/jpeg' });

async function call(method, url, { body, headers = {}, form } = {}) {
  const init = { method, headers: { ...headers } };
  if (form) init.body = form;
  else if (body) {
    init.headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const res = await fetch(base + url, init);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, json, text, headers: res.headers };
}

function uploadForm(extra = {}) {
  const form = new FormData();
  form.append('width', '300');
  form.append('height', '400');
  form.append('takenAt', String(Date.now()));
  form.append('source', extra.source || 'camera');
  form.append('photo', fakeJpeg(), 'p.jpg');
  form.append('thumb', fakeJpeg(), 't.jpg');
  return form;
}

async function setup({ revealAt = Date.now() + 3600e3, shotsPerGuest = 2, allowLibrary = false } = {}) {
  const ev = await call('POST', '/api/events', { body: { name: 'Luau', revealAt, shotsPerGuest, allowLibrary } });
  assert.equal(ev.status, 201);
  const host = { 'x-host-token': ev.json.hostToken };
  const hostGuest = await call('POST', `/api/events/${ev.json.id}/guests`, { body: { name: 'Host' } });
  const guest = await call('POST', `/api/events/${ev.json.id}/guests`, { body: { name: 'Kai' } });
  return {
    id: ev.json.id,
    host: { ...host, 'x-guest-token': hostGuest.json.token },
    guest: { 'x-guest-token': guest.json.token },
    guestId: guest.json.id,
  };
}

test('creates an event and requires a name', async () => {
  const bad = await call('POST', '/api/events', { body: { name: '  ' } });
  assert.equal(bad.status, 400);
  const ok = await call('POST', '/api/events', { body: { name: 'Aloha', shotsPerGuest: 24 } });
  assert.equal(ok.status, 201);
  assert.match(ok.json.id, /^[a-z0-9]{6}$/);
  assert.ok(ok.json.hostToken);
  assert.equal(ok.json.revealed, true);
  const pub = await call('GET', `/api/events/${ok.json.id}`);
  assert.equal(pub.json.isHost, false);
  assert.equal(pub.json.hostToken, undefined);
});

test('guests must join before uploading', async () => {
  const { id } = await setup();
  const res = await call('POST', `/api/events/${id}/photos`, { form: uploadForm() });
  assert.equal(res.status, 401);
});

test('enforces the shot limit for guests but not the host', async () => {
  const { id, host, guest } = await setup({ shotsPerGuest: 2 });
  for (let i = 1; i <= 2; i++) {
    const r = await call('POST', `/api/events/${id}/photos`, { headers: guest, form: uploadForm() });
    assert.equal(r.status, 201);
    assert.equal(r.json.shotsUsed, i);
  }
  const over = await call('POST', `/api/events/${id}/photos`, { headers: guest, form: uploadForm() });
  assert.equal(over.status, 409);
  for (let i = 0; i < 3; i++) {
    const r = await call('POST', `/api/events/${id}/photos`, { headers: host, form: uploadForm() });
    assert.equal(r.status, 201);
  }
  const me = await call('GET', `/api/events/${id}`, { headers: guest });
  assert.equal(me.json.me.shotsUsed, 2);
  assert.equal(me.json.photoCount, 5);
});

test('hides photos from guests until the reveal, but not from the host', async () => {
  const { id, host, guest } = await setup();
  const up = await call('POST', `/api/events/${id}/photos`, { headers: guest, form: uploadForm() });
  const photoId = up.json.photo.id;

  const guestView = await call('GET', `/api/events/${id}/photos`, { headers: guest });
  assert.equal(guestView.json.revealed, false);
  assert.equal(guestView.json.photos.length, 0);
  assert.equal(guestView.json.photoCount, 1);
  assert.equal((await call('GET', `/api/photos/${photoId}/full`)).status, 403);
  assert.equal((await call('GET', `/api/events/${id}/download.zip`)).status, 403);

  const hostView = await call('GET', `/api/events/${id}/photos`, { headers: host });
  assert.equal(hostView.json.photos.length, 1);
  assert.equal(hostView.json.photos[0].guestName, 'Kai');
  const img = await call('GET', `/api/photos/${photoId}/thumb?h=${host['x-host-token']}`);
  assert.equal(img.status, 200);

  // Host reveals now.
  const patched = await call('PATCH', `/api/events/${id}`, { headers: host, body: { revealAt: null } });
  assert.equal(patched.json.revealed, true);
  assert.equal((await call('GET', `/api/photos/${photoId}/full`)).status, 200);
  const zip = await call('GET', `/api/events/${id}/download.zip`);
  assert.equal(zip.status, 200);
  assert.equal(zip.headers.get('content-type'), 'application/zip');
});

test('only the host can change settings', async () => {
  const { id, guest } = await setup();
  const r = await call('PATCH', `/api/events/${id}`, { headers: guest, body: { revealAt: null } });
  assert.equal(r.status, 403);
});

test('library uploads respect the event setting', async () => {
  const { id, guest, host } = await setup({ allowLibrary: false });
  const denied = await call('POST', `/api/events/${id}/photos`, { headers: guest, form: uploadForm({ source: 'library' }) });
  assert.equal(denied.status, 403);
  await call('PATCH', `/api/events/${id}`, { headers: host, body: { allowLibrary: true } });
  const ok = await call('POST', `/api/events/${id}/photos`, { headers: guest, form: uploadForm({ source: 'library' }) });
  assert.equal(ok.status, 201);
});

test('rejects non-JPEG uploads', async () => {
  const { id, guest } = await setup();
  const form = new FormData();
  form.append('photo', new Blob(['<svg/>'], { type: 'image/jpeg' }), 'p.jpg');
  form.append('thumb', new Blob(['<svg/>'], { type: 'image/jpeg' }), 't.jpg');
  const r = await call('POST', `/api/events/${id}/photos`, { headers: guest, form });
  assert.equal(r.status, 415);
});

test('photographers and hosts can delete; other guests cannot', async () => {
  const { id, host, guest } = await setup({ revealAt: null });
  const other = await call('POST', `/api/events/${id}/guests`, { body: { name: 'Noa' } });
  const otherH = { 'x-guest-token': other.json.token };
  const a = await call('POST', `/api/events/${id}/photos`, { headers: guest, form: uploadForm() });
  const b = await call('POST', `/api/events/${id}/photos`, { headers: guest, form: uploadForm() });
  assert.equal((await call('DELETE', `/api/events/${id}/photos/${a.json.photo.id}`, { headers: otherH })).status, 403);
  assert.equal((await call('DELETE', `/api/events/${id}/photos/${a.json.photo.id}`, { headers: guest })).status, 204);
  assert.equal((await call('DELETE', `/api/events/${id}/photos/${b.json.photo.id}`, { headers: host })).status, 204);
  // Deleting frees the shot back up.
  const me = await call('GET', `/api/events/${id}`, { headers: guest });
  assert.equal(me.json.me.shotsUsed, 0);
  assert.ok(!fs.existsSync(path.join(tmp, 'photos', `${a.json.photo.id}.jpg`)));
});

test('deleting an event removes everything', async () => {
  const { id, host, guest } = await setup();
  await call('POST', `/api/events/${id}/photos`, { headers: guest, form: uploadForm() });
  assert.equal((await call('DELETE', `/api/events/${id}`, { headers: guest })).status, 403);
  assert.equal((await call('DELETE', `/api/events/${id}`, { headers: host })).status, 204);
  assert.equal((await call('GET', `/api/events/${id}`)).status, 404);
});

test('serves the QR code and the SPA routes', async () => {
  const { id } = await setup();
  const qr = await call('GET', `/api/events/${id}/qr.svg`);
  assert.equal(qr.status, 200);
  assert.match(qr.text, /<svg/);
  for (const p of ['/', '/new', `/e/${id}`]) {
    const r = await call('GET', p);
    assert.equal(r.status, 200);
    assert.match(r.text, /<div id="app">/);
  }
});
