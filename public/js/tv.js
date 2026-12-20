// TV screen: live slideshow of uploads, round countdown, join QR and winner reveals.
import * as xmas from './xmas.js';
import * as sfx from './sfx.js';

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// The TV is paired with a private code from the host's phone (/tv/ABCDEFGH or typed in).
const STORE_KEY = 'pd:tv-code';
const store = {
  get: () => {
    try {
      return localStorage.getItem(STORE_KEY);
    } catch {
      return null;
    }
  },
  set: (v) => {
    try {
      v ? localStorage.setItem(STORE_KEY, v) : localStorage.removeItem(STORE_KEY);
    } catch {}
  },
};
const cleanCode = (raw) => String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
let tvCode = cleanCode(location.pathname.match(/^\/tv\/([\w-]+)/)?.[1]) || store.get();
let pollTimer = null;
const POLL_MS = 2500;
const DWELL_NEW_MS = 6000; // a fresh upload stays up this long
const DWELL_FAST_MS = 3500; // ...or this long when a burst of uploads is queued
const DWELL_RANDOM_MS = 7000; // replaying older photos
const DRAW_HOLD_MS = 22000;

const state = {
  event: null,
  photos: [], // chronological
  byId: new Map(),
  queue: [], // new photo ids waiting for their moment
  seenPhotos: new Set(),
  seenDraws: new Set(),
  recent: [], // recently shown ids (avoid repeats)
  current: null,
  layer: 'a',
  skew: 0,
  drawing: false,
  first: true,
  slideTimer: null,
};
const now = () => Date.now() + state.skew;

// ---------- formatting ----------

function mmss(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

// ---------- decoration ----------

xmas.installStarTransition();
xmas.hangLights($('.lights'));
xmas.plantTrees($('.corner-tree.left'), 2, { minH: 70, maxH: 100 });
xmas.plantTrees($('.corner-tree.right'), 2, { minH: 70, maxH: 100 });
xmas.plantTrees($('.forest'), 7, { minH: 45, maxH: 100 });
xmas.startSnow($('.snow'));

// A Christmas effect plays over each photo change, unless the previous one is still going.
let fxBusyUntil = 0;
function playEffect() {
  if (Date.now() < fxBusyUntil || state.drawing) return null;
  const name = xmas.nextEffect();
  fxBusyUntil = Date.now() + xmas.EFFECTS[name]($('.stage .fx'));
  return name;
}
const EFFECT_NAMES = {
  sleigh: "Santa's sleigh",
  reindeer: 'Reindeer peek',
  presents: 'Falling presents',
  forest: 'Christmas tree forest',
  surfSanta: 'Surfing Santa',
  train: 'Toy train',
  snowman: 'Snowman',
  gingerbread: 'Gingerbread parade',
  penguins: 'Sliding penguins',
  ornaments: 'Swinging ornaments',
  elves: 'Peeking elves',
  snowballs: 'Snowball fight',
  banner: 'Mele Kalikimaka banner',
  fireworks: 'Star fireworks',
};

// ---------- data ----------

async function poll() {
  if (!tvCode) return;
  try {
    const res = await fetch(`/api/tv/${tvCode}`, { cache: 'no-store' });
    if (res.status === 404) return showPairing('That TV code didn’t work — it may have been changed. Enter the current one.');
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    state.skew = data.now - Date.now();
    ingest(data);
    $('.offline').hidden = true;
  } catch {
    $('.offline').hidden = false;
  }
}

function ingest(data) {
  const firstLoad = state.first;
  state.first = false;
  state.event = data;
  document.title = `${data.name} · TV`;

  const ids = new Set(data.photos.map((p) => p.id));
  state.photos = data.photos;
  state.byId = new Map(data.photos.map((p) => [p.id, p]));
  // Drop queued/current photos the host hid or deleted.
  state.queue = state.queue.filter((id) => ids.has(id));
  if (state.current && !ids.has(state.current)) nextSlide(true);

  for (const p of data.photos) {
    if (state.seenPhotos.has(p.id)) continue;
    state.seenPhotos.add(p.id);
    // On first load, start with the most recent few instead of the whole backlog.
    if (!firstLoad) state.queue.push(p.id);
  }
  if (firstLoad) state.queue = data.photos.slice(-3).map((p) => p.id);

  renderSide();
  renderStrip();

  // New winners → reveal. On first load just remember the existing ones.
  for (const r of data.contest.rounds || []) {
    if (!r.winner) continue;
    if (state.seenDraws.has(r.winner.drawId)) continue;
    state.seenDraws.add(r.winner.drawId);
    const fresh = now() - r.winner.at < 3 * 60_000;
    if (!firstLoad && fresh) playDraw(r);
  }

  $('.empty').hidden = data.photos.length > 0;
  if (!state.current && !state.slideTimer) nextSlide();
}

// ---------- slideshow ----------

function pickNext() {
  while (state.queue.length) {
    const id = state.queue.shift();
    if (state.byId.has(id)) return { id, isNew: true };
  }
  const pool = state.photos.filter((p) => !state.recent.includes(p.id));
  const from = pool.length ? pool : state.photos;
  if (!from.length) return null;
  // Lean towards recent uploads when replaying.
  const idx = Math.floor(from.length * (1 - Math.random() ** 1.6));
  return { id: from[Math.min(idx, from.length - 1)].id, isNew: false };
}

async function nextSlide(immediate = false) {
  clearTimeout(state.slideTimer);
  state.slideTimer = null;
  const pick = pickNext();
  if (!pick) {
    state.current = null;
    clearTimeout(state.hideTimer);
    $('.caption').hidden = true;
    for (const el of document.querySelectorAll('.slide')) el.classList.remove('show');
    state.slideTimer = setTimeout(nextSlide, 1500);
    return;
  }
  const photo = state.byId.get(pick.id);
  const nextLayer = state.layer === 'a' ? 'b' : 'a';
  const el = $(`.slide[data-layer="${nextLayer}"]`);
  clearTimeout(state.hideTimer);
  const img = $('img', el);
  img.src = photo.fullUrl;
  try {
    await img.decode();
  } catch {
    // Broken image: skip it.
    state.slideTimer = setTimeout(nextSlide, immediate ? 0 : 300);
    return;
  }
  $('.bg', el).style.backgroundImage = `url("${photo.thumbUrl}")`;
  // New photo comes in on top with a festive reveal; the old one stays underneath until it's covered.
  const prev = $(`.slide[data-layer="${state.layer}"]`);
  const hadPhoto = prev.classList.contains('show');
  el.classList.remove('show', ...xmas.TRANSITIONS.map((t) => `t-${t}`));
  void el.offsetWidth;
  el.style.zIndex = 2;
  prev.style.zIndex = 1;
  el.classList.add('show', `t-${hadPhoto ? xmas.nextTransition() : 'fade'}`);
  el.classList.toggle('kenburns', !pick.isNew);
  state.hideTimer = setTimeout(() => prev.classList.remove('show'), 1300);
  if (hadPhoto) playEffect();
  state.layer = nextLayer;
  state.current = photo.id;
  state.recent = [photo.id, ...state.recent].slice(0, Math.min(12, Math.floor(state.photos.length / 2)));

  const cap = $('.caption');
  cap.hidden = false;
  cap.classList.toggle('is-new', pick.isNew);
  $('.who', cap).textContent = `📸 ${photo.guestName}`;
  cap.classList.remove('pop');
  void cap.offsetWidth;
  cap.classList.add('pop');

  const dwell = pick.isNew ? (state.queue.length > 3 ? DWELL_FAST_MS : DWELL_NEW_MS) : DWELL_RANDOM_MS;
  state.slideTimer = setTimeout(nextSlide, dwell);
  renderStrip();
}

// ---------- sidebar ----------

function renderSide() {
  const e = state.event;
  const c = e.contest;
  $('.event-name').textContent = e.name;
  // The address guests type: the host's short link if they set one, else host/CODE.
  const addr = e.shortUrl ? e.shortUrl.replace(/^https?:\/\//i, '').replace(/\/$/, '') : `${location.host}/${e.id}`;
  document.querySelectorAll('.addr').forEach((el) => (el.textContent = addr));
  const qr = `/api/events/${e.id}/qr.svg`;
  if (!$('.qr').src.endsWith(qr)) {
    $('.qr').src = qr;
    $('.empty-qr').src = qr;
  }
  renderStatus();

  // Rounds that closed but haven't been drawn yet.
  const entrants = e.entrants || {};
  const waiting = (c.rounds || []).filter(
    (r) => r.endsAt != null && now() >= r.endsAt && !r.winner && (entrants[r.round] || []).length,
  );
  const pending = $('.pending');
  pending.hidden = !waiting.length;
  pending.innerHTML = waiting
    .map((r) => `<p>🥁 Round ${r.round} winner coming up…</p>`)
    .join('');

  const winners = (c.rounds || []).filter((r) => r.winner);
  $('.winners').hidden = !winners.length;
  $('.winners ol').innerHTML = winners
    .map((r) => `<li><span class="wr">Round ${r.round}</span><b>${esc(r.winner.name)}</b></li>`)
    .join('');
}

function liveRound(c) {
  if (!c.startedAt) return null;
  const t = now();
  return (c.rounds || []).find((r) => r.startsAt != null && t >= r.startsAt && t < r.endsAt) || null;
}

/** The next round that hasn't opened yet, or null when every round has run. */
function nextRound(c) {
  const t = now();
  return (c.rounds || []).find((r) => r.startsAt == null || t < r.startsAt) || null;
}

function renderStatus() {
  const e = state.event;
  if (!e) return;
  const c = e.contest;
  const r = liveRound(c);
  const el = $('.status');
  let html;
  if (r) {
    const list = (e.entrants || {})[r.round] || [];
    const entries = list.reduce((s, x) => s + x.entries, 0);
    const left = r.endsAt - now();
    html = `<p class="kicker"><span class="dot"></span>Round ${r.round} of ${c.roundCount}</p>
      <p class="clock ${left < 60_000 ? 'hurry' : ''}">${mmss(left)}</p>
      <p class="sub"><b>${entries}</b> ${entries === 1 ? 'entry' : 'entries'} from <b>${list.length}</b> ${
        list.length === 1 ? 'guest' : 'guests'
      }</p>
      <p class="rule">Every photo = a chance to win · max ${c.maxEntries} per person</p>`;
  } else if (!c.startedAt) {
    html = `<p class="kicker">Prize rounds</p>
      <p class="big">Starting soon</p>
      <p class="rule">${c.roundCount} rounds · every photo = a chance to win (max ${c.maxEntries} per person per round)</p>`;
  } else if (nextRound(c)) {
    const n = nextRound(c);
    html = `<p class="kicker">Prize rounds</p>
      <p class="big">Round ${n.round} starts soon</p>
      <p class="rule">Keep shooting — every photo in round ${n.round} is a chance to win (max ${c.maxEntries} per person)</p>`;
  } else {
    html = `<p class="kicker">Prize rounds</p>
      <p class="big">That’s a wrap!</p>
      <p class="rule">Keep the photos coming — they’ll keep showing up here.</p>`;
  }
  if (el.innerHTML !== html) el.innerHTML = html;
  el.classList.toggle('live', !!r);
}

// ---------- filmstrip ----------

function renderStrip() {
  const latest = state.photos.slice(-11).reverse();
  const html = latest
    .map(
      (p) =>
        `<div class="thumb ${p.id === state.current ? 'on' : ''}" style="background-image:url('${esc(p.thumbUrl)}')"></div>`,
    )
    .join('');
  const strip = $('.strip .thumbs');
  if (strip.innerHTML !== html) strip.innerHTML = html;
}

// ---------- winner reveal ----------

const drawQueue = [];

function playDraw(round) {
  drawQueue.push(round);
  if (!state.drawing) runNextDraw();
}

/** Everyone who has played (had an entry in any round), plus this round's entrants. */
function drawNames(round) {
  const entrants = state.event.entrants || {};
  const seen = new Set();
  const out = [];
  const add = (n) => {
    const key = (n || '').trim().toLowerCase();
    if (key && !seen.has(key)) {
      seen.add(key);
      out.push(n);
    }
  };
  (entrants[round.round] || []).forEach((x) => add(x.name));
  Object.values(entrants).forEach((list) => list.forEach((x) => add(x.name)));
  return out;
}

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * The reel of names the slot shows, and how long each stays up.
 * The whole spin (and the drumroll) lasts SPIN_MS. As many players as fit flash by
 * in random order, then the last few slow down and the winner lands last.
 */
const SPIN_MS = 3000;
const SPIN_TAIL = [70, 100, 140, 190, 260]; // the slowdown; the last one is the winner
const SPIN_FASTEST = 17; // one screen refresh; anything quicker is never drawn
const SPIN_READABLE = 40; // small parties cycle round again at this pace

function spinPlan(players, winner) {
  const others = players.filter((n) => n.toLowerCase() !== winner.toLowerCase());
  const pool = others.length ? others : ['…'];
  const tailSlots = SPIN_TAIL.length - 1;
  const fastMs = SPIN_MS - SPIN_TAIL.reduce((a, b) => a + b, 0);
  const most = Math.floor(fastMs / SPIN_FASTEST) + tailSlots;
  const want = Math.min(most, Math.max(pool.length, Math.round(fastMs / SPIN_READABLE) + tailSlots));
  let names = shuffle(pool);
  while (names.length < want) {
    const more = shuffle(pool);
    if (more.length > 1 && more[0] === names[names.length - 1]) more.push(more.shift());
    names = names.concat(more);
  }
  names = names.slice(0, want);
  names.push(winner);
  const fast = names.length - SPIN_TAIL.length;
  const each = fast > 0 ? fastMs / fast : 0;
  const tail = SPIN_TAIL.slice(-names.length);
  const delays = names.map((_, k) => (k < names.length - tail.length ? each : tail[k - (names.length - tail.length)]));
  return { names, delays };
}

async function runNextDraw() {
  const round = drawQueue.shift();
  if (!round) {
    state.drawing = false;
    return;
  }
  state.drawing = true;
  clearTimeout(state.slideTimer); // pause the slideshow underneath

  const w = round.winner;
  const overlay = $('.draw');
  const { names: reel, delays } = spinPlan(drawNames(round), w.name);
  const spinMs = delays.reduce((a, b) => a + b, 0);

  $('.draw-kicker').textContent = `🎁 Round ${round.round} prize drawing 🎁`;
  $('.draw-result').hidden = true;
  $('.slot').classList.remove('landed');
  overlay.classList.remove('done');
  overlay.hidden = false;
  requestAnimationFrame(() => overlay.classList.add('show'));

  // Slot-machine spin through every player, slowing down onto the winner.
  const slot = $('.slot-name');
  sfx.drumroll(spinMs);
  // Ticks are timed from the start (not chained), so the reel stays in step with the drumroll.
  await new Promise((resolve) => {
    const start = performance.now();
    let k = 0;
    let due = 0;
    const step = () => {
      if (k >= reel.length) return resolve();
      slot.textContent = reel[k];
      slot.classList.remove('tick');
      void slot.offsetWidth;
      slot.classList.add('tick');
      due += delays[k++];
      setTimeout(step, Math.max(0, start + due - performance.now()));
    };
    step();
  });
  slot.textContent = w.name;
  $('.slot').classList.add('landed');
  overlay.classList.add('done');

  const photo = w.photoId && state.byId.get(w.photoId);
  const img = $('.draw-photo');
  img.hidden = !photo;
  if (photo) img.src = photo.fullUrl;
  $('.draw-meta').textContent = `with ${w.entries} ${w.entries === 1 ? 'entry' : 'entries'} in round ${round.round}`;
  $('.draw-result').hidden = false;
  sfx.crash();
  sfx.tada();
  sfx.jingle();
  confetti();
  const drawFx = $('.draw-fx');
  xmas.presents(drawFx, 22);
  setTimeout(() => xmas.sleigh(drawFx, 6500), 700);

  await new Promise((r) => setTimeout(r, DRAW_HOLD_MS));
  overlay.classList.remove('show');
  await new Promise((r) => setTimeout(r, 600));
  overlay.hidden = true;
  $('.confetti').innerHTML = '';
  $('.draw-fx').innerHTML = '';
  nextSlide();
  runNextDraw();
}

function confetti() {
  const box = $('.confetti');
  const colors = ['#e23b3b', '#2fa36b', '#f4c542', '#ffffff', '#c9d2dc', '#ff6b6b'];
  let html = '';
  for (let i = 0; i < 160; i++) {
    const left = Math.random() * 100;
    const delay = Math.random() * 1.2;
    const dur = 3 + Math.random() * 3;
    const size = 8 + Math.random() * 10;
    const rot = Math.random() * 360;
    html += `<i style="left:${left}%;width:${size}px;height:${size * 0.45}px;background:${
      colors[i % colors.length]
    };animation-delay:${delay}s;animation-duration:${dur}s;transform:rotate(${rot}deg)"></i>`;
  }
  box.innerHTML = html;
}

// ---------- full screen, wake lock, cursor ----------

let wakeLock = null;
async function keepAwake() {
  try {
    wakeLock = await navigator.wakeLock?.request('screen');
  } catch {}
}
// The browser drops the wake lock when the tab is hidden; take it again on return.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && (!wakeLock || wakeLock.released)) keepAwake();
});

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

// ---------- sound ----------

// Browsers only allow audio after the page is clicked or a key is pressed.
function enableSound() {
  sfx.unlock();
  setTimeout(updateSoundHint, 100);
}
function updateSoundHint() {
  $('.sound-hint').hidden = sfx.ready() || sfx.isMuted() || !tvCode || !$('.start').hidden;
}
document.addEventListener('pointerdown', enableSound);
document.addEventListener('keydown', enableSound);
setInterval(updateSoundHint, 2000);

let noticeTimer;
function notice(msg) {
  const el = $('.notice');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (el.hidden = true), 2200);
}

const startBtn = $('.start');
startBtn.addEventListener('click', () => {
  toggleFullscreen();
  keepAwake();
  startBtn.hidden = true;
});
document.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.key === 'f' || e.key === 'F') {
    toggleFullscreen();
    startBtn.hidden = true;
  }
  if (e.key === 'm' || e.key === 'M') notice(sfx.toggleMute() ? '🔇 Sound off (M to turn on)' : '🔊 Sound on');
  if (e.key === 'ArrowRight') nextSlide(true);
  // Preview the winner sounds and effects without a real draw.
  if (e.key === 't' || e.key === 'T') testReveal();
  // Preview the Christmas effects one by one.
  if (e.key === 'e' || e.key === 'E') {
    fxBusyUntil = 0;
    const name = playEffect();
    if (name) notice(`🎄 Effect: ${EFFECT_NAMES[name] || name}`);
  }
});

function testReveal() {
  sfx.drumroll(SPIN_MS);
  setTimeout(() => {
    sfx.crash();
    sfx.tada();
    sfx.jingle();
    playEffect();
  }, 2500);
  notice('🥁 Sound test');
}

let cursorTimer;
document.addEventListener('mousemove', () => {
  document.body.classList.remove('no-cursor');
  clearTimeout(cursorTimer);
  cursorTimer = setTimeout(() => document.body.classList.add('no-cursor'), 2500);
});

// ---------- pairing ----------

const pairForm = $('.pair');

function showPairing(error = '') {
  clearInterval(pollTimer);
  pollTimer = null;
  tvCode = null;
  store.set(null);
  history.replaceState(null, '', '/tv');
  $('.start').hidden = true;
  $('.pair-error').textContent = error;
  pairForm.hidden = false;
  document.body.classList.add('pairing');
  pairForm.code.value = '';
  pairForm.code.focus();
}

async function connect(code) {
  const res = await fetch(`/api/tv/${code}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(res.status === 404 ? 'That code didn’t match an event. Check it and try again.' : 'Couldn’t reach the server.');
  tvCode = code;
  store.set(code);
  // Keep the code out of the address bar.
  history.replaceState(null, '', '/tv');
  pairForm.hidden = true;
  document.body.classList.remove('pairing');
  state.first = true;
  ingest(await res.json());
  $('.start').hidden = !!document.fullscreenElement;
  clearInterval(pollTimer);
  pollTimer = setInterval(poll, POLL_MS);
  keepAwake();
}

pairForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = cleanCode(pairForm.code.value);
  if (code.length !== 8) {
    $('.pair-error').textContent = 'TV codes are 8 characters, like ABCD-EFGH.';
    return;
  }
  const btn = $('button', pairForm);
  btn.disabled = true;
  try {
    await connect(code);
  } catch (err) {
    $('.pair-error').textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

// Auto-format as ABCD-EFGH while typing.
pairForm.code.addEventListener('input', () => {
  $('.pair-error').textContent = '';
  const c = cleanCode(pairForm.code.value).slice(0, 8);
  pairForm.code.value = c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
});

document.addEventListener('keydown', (e) => {
  if (e.shiftKey && (e.key === 'D' || e.key === 'd') && !pairForm.contains(e.target)) showPairing();
});

// ---------- go ----------

setInterval(renderStatus, 250);
if (tvCode) connect(tvCode).catch((err) => showPairing(err.message));
else showPairing();
