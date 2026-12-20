'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'photodump-test-'));
process.env.DATA_DIR = tmp;
process.env.ADMIN_KEY = 'test-admin-key-0123456789';
process.env.ADMIN_KEY_SHA256 = require('node:crypto').createHash('sha256').update('TEST-RECOVERY-KEY').digest('hex');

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
  for (const p of ['/tv', '/tv/ABCDEFGH']) {
    const r = await call('GET', p);
    assert.equal(r.status, 200);
    assert.match(r.text, /<div id="tv">/);
  }
});

// ---------- prize rounds ----------

async function contestSetup() {
  const ev = await call('POST', '/api/events', { body: { name: 'Ice breaker', roundMinutes: 15, roundCount: 4, maxEntries: 5 } });
  const id = ev.json.id;
  const hostToken = { 'x-host-token': ev.json.hostToken };
  const hostGuest = await call('POST', `/api/events/${id}/guests`, { headers: hostToken, body: { name: 'Host' } });
  const kai = await call('POST', `/api/events/${id}/guests`, { body: { name: 'Kai' } });
  const noa = await call('POST', `/api/events/${id}/guests`, { body: { name: 'Noa' } });
  return {
    id,
    tvCode: ev.json.tvCode,
    host: { ...hostToken, 'x-guest-token': hostGuest.json.token },
    kai: { 'x-guest-token': kai.json.token },
    noa: { 'x-guest-token': noa.json.token },
  };
}

// Pretend the started rounds began `ms` earlier (e.g. so round 1 has closed).
function rewind(id, ms) {
  const e = db.getEvent(id);
  const starts = JSON.parse(e.round_starts || '[]').map((t) => t - ms);
  db.updateEvent(id, {
    round_starts: JSON.stringify(starts),
    contest_started_at: starts[0] ?? null,
    auto_since: e.auto_since == null ? null : e.auto_since - ms,
  });
}

const upload = (id, headers, extra) => call('POST', `/api/events/${id}/photos`, { headers, form: uploadForm(extra) });

test('prize rounds: entries, caps, draws, redraws and host exclusion', async () => {
  const { id, host, kai, noa } = await contestSetup();

  const early = await upload(id, kai);
  assert.equal(early.json.round, null, 'photos before the start are not entries');
  assert.equal((await call('POST', `/api/events/${id}/rounds/1/draw`, { headers: host })).status, 409);

  assert.equal((await call('POST', `/api/events/${id}/contest/start`, { headers: kai })).status, 403);
  const started = await call('POST', `/api/events/${id}/contest/start`, { headers: host });
  assert.equal(started.json.contest.status, 'running');
  assert.equal(started.json.contest.currentRound, 1);
  assert.equal((await call('POST', `/api/events/${id}/contest/start`, { headers: host })).status, 409);

  for (let i = 0; i < 7; i++) await upload(id, kai);
  const n = await upload(id, noa, { source: 'library' }).catch(() => null);
  assert.equal(n.status, 403, 'library off by default in this event');
  await call('PATCH', `/api/events/${id}`, { headers: host, body: { allowLibrary: true } });
  const noaUp = await upload(id, noa, { source: 'library' });
  assert.equal(noaUp.json.round, 1);
  assert.equal(noaUp.json.roundEntries, 1);
  await upload(id, host);
  await upload(id, host);

  const me = await call('GET', `/api/events/${id}`, { headers: kai });
  assert.equal(me.json.me.roundEntries, 5, 'capped at max entries');
  const hostView = await call('GET', `/api/events/${id}`, { headers: host });
  assert.deepEqual(
    hostView.json.entrants[1].map((e) => [e.name, e.entries]),
    [
      ['Kai', 5],
      ['Noa', 1],
    ],
    'host is not an entrant',
  );

  assert.equal((await call('POST', `/api/events/${id}/rounds/1/draw`, { headers: host })).status, 409, 'round still open');
  assert.equal(
    (await call('PATCH', `/api/events/${id}`, { headers: host, body: { roundMinutes: 10 } })).status,
    409,
    'round length locked after start',
  );

  // Jump ahead: round 1 closed. Rounds are manual by default, so we wait between rounds.
  rewind(id, 16 * 60_000);
  const between = await call('GET', `/api/events/${id}`, { headers: kai });
  assert.equal(between.json.contest.status, 'between');
  assert.equal(between.json.contest.currentRound, null);
  assert.equal(between.json.contest.nextRound, 2);
  assert.equal((await upload(id, kai)).json.round, null, 'no entries between rounds');
  assert.equal((await call('POST', `/api/events/${id}/rounds/1/draw`, { headers: kai })).status, 403);
  const d1 = await call('POST', `/api/events/${id}/rounds/1/draw`, { headers: host });
  assert.equal(d1.status, 201);
  assert.ok(['Kai', 'Noa'].includes(d1.json.winner.name));
  const chances = Object.fromEntries(d1.json.candidates.map((x) => [x.name, x.chance]));
  assert.ok(Math.abs(chances.Kai - 5 / 6) < 1e-9 && Math.abs(chances.Noa - 1 / 6) < 1e-9);
  assert.ok(d1.json.winner.photoId, 'a winning photo is picked');

  assert.equal((await call('POST', `/api/events/${id}/rounds/1/draw`, { headers: host })).status, 409, 'already drawn');
  const d2 = await call('POST', `/api/events/${id}/rounds/1/draw`, { headers: host, body: { redraw: true } });
  assert.equal(d2.status, 201);
  assert.notEqual(d2.json.winner.name, d1.json.winner.name, 'redraw skips the previous winner');
  const d3 = await call('POST', `/api/events/${id}/rounds/1/draw`, { headers: host, body: { redraw: true } });
  assert.equal(d3.status, 409, 'nobody left');

  const state = await call('GET', `/api/events/${id}`, { headers: d2.json.winner.name === 'Kai' ? kai : noa });
  assert.equal(state.json.contest.rounds[0].winner.name, d2.json.winner.name);
  assert.deepEqual(state.json.me.wins, [1]);
  assert.equal(state.json.contest.currentRound, null);

  const s2 = await call('POST', `/api/events/${id}/contest/start`, { headers: host });
  assert.equal(s2.json.startedRound, 2);
  assert.equal(s2.json.contest.currentRound, 2);

  // Round 2 entries go to round 2.
  const r2 = await upload(id, kai);
  assert.equal(r2.json.round, 2);
  assert.equal(r2.json.roundEntries, 1);
});

test('prize rounds: hide and disqualify', async () => {
  const { id, tvCode, host, kai, noa } = await contestSetup();
  await call('POST', `/api/events/${id}/contest/start`, { headers: host });
  const k = await upload(id, kai);
  const n1 = await upload(id, noa);

  const pid = n1.json.photo.id;
  assert.equal((await call('PATCH', `/api/events/${id}/photos/${pid}`, { headers: kai, body: { hidden: true } })).status, 403);

  // Disqualified: still on TV, no longer an entry.
  const dq = await call('PATCH', `/api/events/${id}/photos/${pid}`, { headers: host, body: { disqualified: true } });
  assert.equal(dq.json.disqualified, true);
  let tv = await call('GET', `/api/tv/${tvCode}`);
  assert.ok(tv.json.photos.some((p) => p.id === pid));
  assert.deepEqual(tv.json.entrants[1].map((e) => e.name), ['Kai']);

  // Hidden: off the TV, out of guest album, image blocked for guests.
  const kid = k.json.photo.id;
  await call('PATCH', `/api/events/${id}/photos/${kid}`, { headers: host, body: { hidden: true } });
  tv = await call('GET', `/api/tv/${tvCode}`);
  assert.ok(!tv.json.photos.some((p) => p.id === kid));
  assert.deepEqual(tv.json.entrants[1], []);
  const guestList = await call('GET', `/api/events/${id}/photos`, { headers: noa });
  assert.ok(!guestList.json.photos.some((p) => p.id === kid));
  assert.equal((await call('GET', `/api/photos/${kid}/full`)).status, 403);
  assert.equal((await call('GET', `/api/photos/${kid}/full?h=${host['x-host-token']}`)).status, 200);
  const hostList = await call('GET', `/api/events/${id}/photos`, { headers: host });
  assert.equal(hostList.json.photos.find((p) => p.id === kid).hidden, true);

  // Nobody eligible → can't draw.
  rewind(id, 16 * 60_000);
  assert.equal((await call('POST', `/api/events/${id}/rounds/1/draw`, { headers: host })).status, 409);
});

test('prize rounds: reset clears winners and entries; round count can grow', async () => {
  const { id, tvCode, host, kai } = await contestSetup();
  await call('POST', `/api/events/${id}/contest/start`, { headers: host });
  await upload(id, kai);
  rewind(id, 16 * 60_000);
  assert.equal((await call('POST', `/api/events/${id}/rounds/1/draw`, { headers: host })).status, 201);

  const more = await call('PATCH', `/api/events/${id}`, { headers: host, body: { roundCount: 6 } });
  assert.equal(more.json.contest.roundCount, 6);
  const fewer = await call('PATCH', `/api/events/${id}`, { headers: host, body: { roundCount: 1 } });
  assert.equal(fewer.json.contest.roundCount, 1, "can't drop below the rounds already played");

  const reset = await call('POST', `/api/events/${id}/contest/reset`, { headers: host });
  assert.equal(reset.json.contest.status, 'not_started');
  const tv = await call('GET', `/api/tv/${tvCode}`);
  assert.ok(tv.json.photos.every((p) => p.round === null));
});

test('TV app: private pairing code, host-only, revocable', async () => {
  const { id, tvCode, host, kai } = await contestSetup();
  assert.match(tvCode, /^[A-Z0-9]{8}$/);

  // Guests never learn the code; the host does.
  assert.equal((await call('GET', `/api/events/${id}`, { headers: kai })).json.tvCode, undefined);
  assert.equal((await call('GET', `/api/events/${id}`, { headers: host })).json.tvCode, tvCode);

  // The old event-code TV feed is gone; a wrong code gets nothing.
  assert.equal((await call('GET', `/api/events/${id}/tv`)).status, 404);
  assert.equal((await call('GET', `/api/tv/ABCDEFGH`)).status, 404);

  // Codes are forgiving about case and dashes (ABCD-EFGH).
  const pretty = `${tvCode.slice(0, 4).toLowerCase()}-${tvCode.slice(4)}`;
  const tv = await call('GET', `/api/tv/${pretty}`);
  assert.equal(tv.status, 200);
  assert.equal(tv.json.id, id);
  assert.equal(tv.json.hostToken, undefined);

  // TV image URLs work even when photos are hidden from guests until a reveal.
  await call('PATCH', `/api/events/${id}`, { headers: host, body: { revealAt: Date.now() + 3600e3 } });
  const up = await upload(id, kai);
  const feed = await call('GET', `/api/tv/${tvCode}`);
  const photo = feed.json.photos.find((p) => p.id === up.json.photo.id);
  assert.equal((await call('GET', photo.fullUrl)).status, 200);
  assert.equal((await call('GET', `/api/photos/${photo.id}/full`)).status, 403);

  // The TV code can't do host things.
  assert.equal((await call('POST', `/api/events/${id}/contest/start?tv=${tvCode}`)).status, 403);

  // Regenerating revokes the old code.
  assert.equal((await call('POST', `/api/events/${id}/tv-code`, { headers: kai })).status, 403);
  const fresh = await call('POST', `/api/events/${id}/tv-code`, { headers: host });
  assert.notEqual(fresh.json.tvCode, tvCode);
  assert.equal((await call('GET', `/api/tv/${tvCode}`)).status, 404);
  assert.equal((await call('GET', `/api/tv/${fresh.json.tvCode}`)).status, 200);
});

test('rounds: manual by default, automatic when switched on', async () => {
  const { id, host, kai } = await contestSetup();
  const ev = await call('GET', `/api/events/${id}`, { headers: host });
  assert.equal(ev.json.contest.autoAdvance, false);

  await call('POST', `/api/events/${id}/contest/start`, { headers: host });
  rewind(id, 16 * 60_000);
  assert.equal((await call('GET', `/api/events/${id}`, { headers: kai })).json.contest.status, 'between');

  // Switch automatic on: the next round starts by itself when the current one ends.
  await call('POST', `/api/events/${id}/contest/start`, { headers: host }); // round 2, now
  const on = await call('PATCH', `/api/events/${id}`, { headers: host, body: { autoAdvance: true } });
  assert.equal(on.json.contest.autoAdvance, true);
  rewind(id, 16 * 60_000); // round 2 ended a minute ago → round 3 should be running
  const auto = await call('GET', `/api/events/${id}`, { headers: kai });
  assert.equal(auto.json.contest.currentRound, 3);
  assert.equal((await upload(id, kai)).json.round, 3);

  // Switching it off pins what's started; round 4 waits for the host.
  await call('PATCH', `/api/events/${id}`, { headers: host, body: { autoAdvance: false } });
  rewind(id, 16 * 60_000);
  const off = await call('GET', `/api/events/${id}`, { headers: kai });
  assert.equal(off.json.contest.status, 'between');
  assert.equal(off.json.contest.nextRound, 4);
  await call('POST', `/api/events/${id}/contest/start`, { headers: host });
  assert.equal((await call('POST', `/api/events/${id}/contest/start`, { headers: host })).status, 409, 'round running');
  rewind(id, 16 * 60_000);
  const done = await call('GET', `/api/events/${id}`, { headers: kai });
  assert.equal(done.json.contest.status, 'finished');
  assert.equal((await call('POST', `/api/events/${id}/contest/start`, { headers: host })).status, 409, 'all rounds played');

  // Created with automatic on: rounds run back-to-back.
  const ev2 = await call('POST', '/api/events', { body: { name: 'Auto', roundMinutes: 15, roundCount: 4, autoAdvance: true } });
  const h2 = { 'x-host-token': ev2.json.hostToken };
  await call('POST', `/api/events/${ev2.json.id}/contest/start`, { headers: h2 });
  rewind(ev2.json.id, 31 * 60_000);
  assert.equal((await call('GET', `/api/events/${ev2.json.id}`, { headers: h2 })).json.contest.currentRound, 3);
});

test('short link: /CODE redirects and host can set a custom link', async () => {
  const { id, host, kai } = await contestSetup();
  const r = await fetch(`${base}/${id.toUpperCase()}`, { redirect: 'manual' });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), `/e/${id}`);
  assert.notEqual((await fetch(`${base}/zzzzzz`, { redirect: 'manual' })).status, 302, 'unknown codes are not redirected');

  assert.equal((await call('PATCH', `/api/events/${id}`, { headers: kai, body: { shortUrl: 'bit.ly/x' } })).status, 403);
  assert.equal((await call('PATCH', `/api/events/${id}`, { headers: host, body: { shortUrl: 'bit.ly/x y' } })).status, 400);
  const set = await call('PATCH', `/api/events/${id}`, { headers: host, body: { shortUrl: ' https://bit.ly/LeiAloha ' } });
  assert.equal(set.json.shortUrl, 'https://bit.ly/LeiAloha');
  const cleared = await call('PATCH', `/api/events/${id}`, { headers: host, body: { shortUrl: '' } });
  assert.equal(cleared.json.shortUrl, null);
});

test('host recovery: /admin needs ADMIN_KEY and gives host links', async () => {
  const { id } = await contestSetup();
  assert.equal((await fetch(`${base}/admin`)).status, 200);
  const bad = await fetch(`${base}/admin`, { method: 'POST', body: new URLSearchParams({ key: 'wrong-key-123456' }) });
  assert.equal(bad.status, 403);
  const ok = await fetch(`${base}/admin`, { method: 'POST', body: new URLSearchParams({ key: process.env.ADMIN_KEY }) });
  assert.equal(ok.status, 200);
  const html = await ok.text();
  // The built-in recovery key works too (its hash is set for the test run), case-insensitively.
  const viaHash = await fetch(`${base}/admin`, { method: 'POST', body: new URLSearchParams({ key: 'test-recovery-key' }) });
  assert.equal(viaHash.status, 200);
  const token = db.getEvent(id).host_token;
  assert.ok(html.includes(`/e/${id}#host=${token}`));
});
