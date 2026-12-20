import { api, identity, photoUrl, UploadQueue } from './api.js';
import { Camera } from './camera.js';
import { applyFilmLook, drawSource, encode, loadImageFile } from './imaging.js';
import { hangLights, startSnow } from './xmas.js';

// ---------- tiny utilities ----------

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const app = $('#app');

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const ICON_PATHS = {
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.5" r="3.8"/>',
  album: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.2"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.2"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.2"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.2"/>',
  share: '<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M5 12v7.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V12"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  flip: '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 3.5V8h4.5"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20.5V16h-4.5"/>',
  bolt: '<path d="M13 2.5 4.5 13.5H12l-1 8 8.5-11H12l1-8Z"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="m20.5 16-5-5-9 8.5"/>',
  download: '<path d="M12 3.5V15M7.5 10.5 12 15l4.5-4.5"/><path d="M4.5 19.5h15"/>',
  trash: '<path d="M4 6.5h16M9.5 6.5V4.5h5v2M6.5 6.5l1 13h9l1-13"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5v-3a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4Z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20.5h7M9.5 17h5"/>',
  tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 20.5h8"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M10.6 5.6A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.6 3.4M6.6 6.6C3.9 8.3 2.5 12 2.5 12S6 18.5 12 18.5a8.7 8.7 0 0 0 5.4-1.9M9.9 9.9a3 3 0 0 0 4.2 4.2M3.5 3.5l17 17"/>',
  ban: '<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>',
  ticket: '<path d="M3.5 8.5V6.5a1 1 0 0 1 1-1h15a1 1 0 0 1 1 1v2a2.5 2.5 0 0 0 0 5v2a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-2a2.5 2.5 0 0 0 0-5Z"/><path d="M14 6v2M14 11v2M14 16v2"/>',
};
const icon = (name, cls = '') =>
  `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name]}</svg>`;

const LOGO = '<img class="brand-logo" src="/img/oes-logo.png" alt="Order of the Eastern Star, Hawaii" width="206" height="115" />';
const LEI = '<img class="lei-logo" src="/img/lei-aloha.svg" alt="Lei Aloha Photo Game" width="240" height="240" />';
const LIGHTS = '<div class="lights-wrap" aria-hidden="true"><svg class="lights" viewBox="0 0 1000 60" preserveAspectRatio="none"></svg></div>';

/** Big logo lockup: the Lei Aloha wreath, the name, and the OES logo. */
const brandHero = (small = false) => `
  <header class="brand-hero ${small ? 'small' : ''}">
    ${LEI}
    <p class="wordmark"><span class="script">Lei Aloha</span><span>Photo Game</span></p>
    <div class="presented"><span>presented by</span>${LOGO}</div>
  </header>`;

// Christmas trimmings for the non-camera pages: falling snow and a string of lights.
const darkMode = matchMedia('(prefers-color-scheme: dark)');
const snowCanvas = document.createElement('canvas');
snowCanvas.className = 'phone-snow';
snowCanvas.setAttribute('aria-hidden', 'true');
document.body.prepend(snowCanvas);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const snow = reduceMotion
  ? null
  : startSnow(snowCanvas, { density: 9000, size: 0.9, color: () => (darkMode.matches ? '#ffffff' : '#9fb9cc') });
function festive(on) {
  if (on) snow?.start();
  else snow?.stop();
  const svg = $('.lights-wrap .lights');
  if (on && svg) hangLights(svg, { segs: Math.max(3, Math.round(svg.clientWidth / 110)) });
}

let toastTimer;
function toast(msg, kind = '') {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = msg;
  el.className = `show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = ''), 3200);
}

function openModal(html, { onOpen, onClose, className = '' } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `<div class="modal ${className}" role="dialog" aria-modal="true">
    <button class="icon-btn modal-close" aria-label="Close">${icon('x')}</button>${html}</div>`;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    wrap.classList.add('closing');
    document.removeEventListener('keydown', onKey);
    onClose?.();
    setTimeout(() => wrap.remove(), 160);
  };
  // Only the topmost modal reacts to Escape.
  const onKey = (e) => e.key === 'Escape' && wrap === $$('.modal-backdrop:not(.closing)').pop() && close();
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap || e.target.closest('.modal-close')) close();
  });
  document.body.append(wrap);
  onOpen?.(wrap.firstElementChild, close);
  return close;
}

function confirmDialog(message, { confirmLabel = 'Delete', danger = true } = {}) {
  return new Promise((resolve) => {
    let answer = false;
    openModal(
      `<p class="confirm-msg">${esc(message)}</p>
       <div class="row end"><button class="btn ghost" data-no>Cancel</button>
       <button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${esc(confirmLabel)}</button></div>`,
      {
        className: 'small',
        onClose: () => resolve(answer),
        onOpen(m, close) {
          m.querySelector('[data-no]').onclick = close;
          m.querySelector('[data-yes]').onclick = () => {
            answer = true;
            close();
          };
        },
      },
    );
  });
}

function timeUntil(ms) {
  let s = Math.max(0, Math.round(ms / 1000));
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s -= m * 60;
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

const fmtWhen = (ms) =>
  new Date(ms).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const fmtTime = (ms) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

// ---------- router ----------

let cleanup = null;

function navigate(path, { replace = false } = {}) {
  if (replace) history.replaceState(null, '', path);
  else history.pushState(null, '', path);
  route();
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-link]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  navigate(a.getAttribute('href'));
});
window.addEventListener('popstate', route);

function route() {
  cleanup?.();
  cleanup = null;
  window.scrollTo(0, 0);
  const path = location.pathname;
  const m = path.match(/^\/e\/([a-z0-9]+)\/?$/i);
  if (m) return renderEvent(m[1].toLowerCase());
  if (path === '/new') return renderCreate();
  return renderHome();
}

// ---------- home ----------

function renderHome() {
  document.title = 'Lei Aloha Photo Game';
  const mine = identity.events();
  app.innerHTML = `
  <main class="page home">
    ${LIGHTS}
    ${brandHero()}
    <hr class="candy" />
    <section class="hero">
      <p class="eyebrow">🎄 Mele Kalikimaka! 🎁</p>
      <h1>One shared camera<br>for the whole party.</h1>
      <p class="lede">Guests scan a QR code and start shooting — no app, no account.
      Every photo pops up on the big screen and is a chance to win a prize.</p>
      <div class="hero-actions">
        <a class="btn primary big" href="/new" data-link>${icon('plus')} Create an event</a>
      </div>
      <form class="join-code" autocomplete="off">
        <label for="code" class="sr-only">Event code</label>
        <input id="code" name="code" placeholder="Got a code? e.g. k7m2qx" maxlength="64" />
        <button class="btn ghost" type="submit">Join</button>
      </form>
    </section>
    ${
      mine.length
        ? `<section class="card my-events"><h2>Your events</h2><ul>${mine
            .map(
              (e) => `<li><a href="/e/${esc(e.id)}" data-link><span>${esc(e.name)}</span>
              ${identity.host(e.id) ? '<span class="tag">Host</span>' : ''}${icon('right')}</a></li>`,
            )
            .join('')}</ul></section>`
        : ''
    }
    <section class="how">
      <div><span class="step">1</span><h3>Create</h3><p>Name your event and set up prize rounds — say four 15-minute rounds, up to 5 entries per person each.</p></div>
      <div><span class="step">2</span><h3>Share</h3><p>Put the QR code on the TV and the tables. Guests just type their name and start shooting.</p></div>
      <div><span class="step">3</span><h3>Draw</h3><p>Photos stream to the TV live. When a round closes, tap Draw and the winner is revealed on screen.</p></div>
    </section>
  </main>`;
  festive(true);

  $('.join-code').addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = e.target.code.value.trim();
    const code = (raw.match(/\/e\/([a-z0-9]+)/i)?.[1] || raw).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (code) navigate(`/e/${code}`);
  });
}

// ---------- create ----------

function renderCreate() {
  document.title = 'New event · Lei Aloha Photo Game';
  app.innerHTML = `
  <main class="page create">
    <header class="topbar plain"><a href="/" data-link class="icon-btn" aria-label="Back">${icon('left')}</a><h1>New event</h1><span></span></header>
    <form id="create-form" class="card form" autocomplete="off">
      <label class="field"><span>Event name</span>
        <input name="name" required maxlength="80" placeholder="OES Christmas Party" /></label>
      <label class="field"><span>Your name</span>
        <input name="host" required maxlength="40" placeholder="So guests know who took what" /></label>

      <fieldset class="field">
        <legend>Prize rounds</legend>
        <div class="num-row">
          <label><input type="number" name="roundCount" min="1" max="50" value="4" inputmode="numeric" /><span>rounds</span></label>
          <label><input type="number" name="roundMinutes" min="1" max="240" value="15" inputmode="numeric" /><span>min each</span></label>
          <label><input type="number" name="maxEntries" min="1" max="100" value="5" inputmode="numeric" /><span>max entries</span></label>
        </div>
        <p class="hint">Every photo uploaded during a round is an entry (up to the max per person). You start each round and draw each winner from your phone; each prize won halves that person’s odds next time. You can change all of this later.</p>
      </fieldset>
      <label class="toggle"><input type="checkbox" name="autoAdvance" />
        <span><b>Start rounds automatically</b><small>Off: you tap Start for each round. On: each round starts the moment the last one ends.</small></span></label>

      <label class="toggle"><input type="checkbox" name="allowLibrary" checked />
        <span><b>Allow camera-roll uploads</b><small>Photos from a guest’s camera roll count as entries too.</small></span></label>
      <label class="toggle"><input type="checkbox" name="filmLook" checked />
        <span><b>Film look</b><small>Warm tones, grain and a date stamp on in-app shots.</small></span></label>

      <button class="btn primary big" type="submit">Create event</button>
    </form>
  </main>`;
  festive(true);

  const form = $('#create-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', form);
    btn.disabled = true;
    try {
      const event = await api.createEvent({
        name: form.name.value,
        revealAt: null,
        shotsPerGuest: 0,
        roundCount: Number(form.roundCount.value) || 4,
        roundMinutes: Number(form.roundMinutes.value) || 15,
        maxEntries: Number(form.maxEntries.value) || 5,
        filmLook: form.filmLook.checked,
        allowLibrary: form.allowLibrary.checked,
        autoAdvance: form.autoAdvance.checked,
      });
      identity.setHost(event.id, event.hostToken);
      const guest = await api.join(event.id, form.host.value);
      identity.setGuest(event.id, guest);
      identity.remember(event);
      navigate(`/e/${event.id}?share=1`, { replace: true });
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  });
}

// ---------- event ----------

async function renderEvent(eventId) {
  // Host links look like /e/abc123#host=TOKEN — stash the token and clean the URL.
  const hostMatch = location.hash.match(/host=([\w-]+)/);
  if (hostMatch) {
    identity.setHost(eventId, hostMatch[1]);
    history.replaceState(null, '', location.pathname + location.search);
  }

  app.innerHTML = `<main class="page center"><div class="spinner" aria-label="Loading"></div></main>`;
  let event;
  try {
    event = await api.getEvent(eventId);
  } catch (err) {
    if (err.status === 404) identity.forget(eventId);
    app.innerHTML = `<main class="page center"><div class="card empty">
      <h2>${err.status === 404 ? 'Event not found' : 'Couldn’t load this event'}</h2>
      <p>${err.status === 404 ? 'Double-check the code or link.' : esc(err.message)}</p>
      <a class="btn primary" href="/" data-link>Go home</a></div></main>`;
    return;
  }

  if (identity.host(eventId) && !event.isHost) identity.setHost(eventId, null);
  if (identity.guest(eventId) && !event.me) identity.setGuest(eventId, null);
  identity.remember(event);
  document.title = `${event.name} · Lei Aloha Photo Game`;

  if (!event.me) return renderJoin(event);
  renderEventMain(event);
}

function revealLine(event) {
  if (!event.revealed) return `Photos develop ${fmtWhen(event.revealAt)}`;
  const c = event.contest;
  if (c.status === 'running') return `Prize round ${c.currentRound} of ${c.roundCount} is on`;
  if (c.status === 'not_started') return 'Prize rounds start soon';
  if (c.status === 'between') return `Prize round ${c.nextRound} starts soon`;
  return 'Prize rounds are over';
}

/** "Round 2 of 4 · 9:42 left" style status for the current contest state. */
function contestLine(c, nowMs) {
  if (c.status === 'running') return `Round ${c.currentRound} of ${c.roundCount} · ${clock(c.roundEndsAt - nowMs)} left`;
  if (c.status === 'not_started') return 'Prize rounds haven’t started yet';
  if (c.status === 'between') return `Round ${c.nextRound} of ${c.roundCount} starts soon`;
  return 'Prize rounds are over';
}

/** Countdown clock: 12:34, or 1:02:03 for long rounds. */
function clock(ms) {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const ss = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const pct = (x) => (x >= 0.995 ? '100%' : x < 0.01 ? '<1%' : `${Math.round(x * 100)}%`);

function renderJoin(event) {
  app.innerHTML = `
  <main class="page join">
    ${LIGHTS}
    ${brandHero(true)}
    <section class="card join-card">
      <p class="eyebrow">You’re invited to shoot</p>
      <h1>${esc(event.name)}</h1>
      <p class="meta">${event.guestCount} ${event.guestCount === 1 ? 'guest' : 'guests'} · ${event.photoCount} ${
        event.photoCount === 1 ? 'photo' : 'photos'
      } · ${esc(revealLine(event))}</p>
      <form class="form" autocomplete="off">
        <label class="field"><span>Your name</span>
          <input name="name" required maxlength="40" placeholder="First name is fine" autofocus /></label>
        <button class="btn primary big" type="submit">${icon('camera')} Start shooting</button>
      </form>
      <p class="hint">Every photo you upload during a prize round is a chance to win
        (up to <b>${event.contest.maxEntries}</b> per round). ${
          event.shotsPerGuest ? `You get <b>${event.shotsPerGuest}</b> shots. ` : ''
        }No app or account needed.</p>
    </section>
  </main>`;
  festive(true);
  $('form', app).addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button', e.target);
    btn.disabled = true;
    try {
      const guest = await api.join(event.id, e.target.name.value);
      identity.setGuest(event.id, guest);
      renderEvent(event.id);
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  });
}

function renderEventMain(initialEvent) {
  const eventId = initialEvent.id;
  const params = new URLSearchParams(location.search);
  const state = {
    event: initialEvent,
    tab: params.get('tab') === 'album' ? 'album' : 'camera',
    photos: [],
    photoKey: '',
    filter: 'all',
    shotsUsed: initialEvent.me.shotsUsed,
    me: initialEvent.me,
    seenWins: new Set(initialEvent.me.wins),
    maxedRound: null,
    queue: new UploadQueue(eventId),
    camera: null,
    cameraError: null,
    lastThumb: null,
    busy: false,
    clockSkew: initialEvent.now ? initialEvent.now - Date.now() : 0,
  };
  const now = () => Date.now() + state.clockSkew;
  const isRevealed = () => !state.event.revealAt || now() >= state.event.revealAt;
  const canSee = () => isRevealed() || state.event.isHost;
  const limit = () => (state.event.isHost ? 0 : state.event.shotsPerGuest);
  const shotsLeft = () => (limit() ? Math.max(0, limit() - state.shotsUsed - state.queue.pending) : Infinity);
  const TABS = ['camera', 'album', ...(initialEvent.isHost ? ['prizes'] : [])];

  // Contest state is computed server-side; re-derive the live round locally so countdowns tick.
  function contestNow() {
    const c = state.event.contest;
    if (!c.startedAt) return c;
    const t = now();
    const rounds = c.rounds.map((r) => ({
      ...r,
      status: r.startsAt == null ? 'waiting' : t < r.startsAt ? 'upcoming' : t < r.endsAt ? 'open' : 'closed',
    }));
    const cur = rounds.find((r) => r.status === 'open');
    const next = cur ? null : rounds.find((r) => r.status === 'waiting' || r.status === 'upcoming');
    return {
      ...c,
      status: cur ? 'running' : next ? 'between' : 'finished',
      currentRound: cur ? cur.round : null,
      roundEndsAt: cur ? cur.endsAt : null,
      nextRound: next ? next.round : null,
      rounds,
    };
  }
  let lastRound = contestNow().currentRound;

  app.innerHTML = `
  <div class="event-shell">
    <header class="topbar">
      <a href="/" data-link class="icon-btn" aria-label="Home">${icon('left')}</a>
      ${LEI}
      <div class="title"><h1>${esc(state.event.name)}</h1><p class="sub"></p></div>
      <div class="actions">
        <button class="icon-btn" data-act="share" aria-label="Invite guests">${icon('share')}</button>
        ${state.event.isHost ? `<button class="icon-btn" data-act="settings" aria-label="Event settings">${icon('gear')}</button>` : ''}
      </div>
    </header>
    <div class="tab-body"></div>
    <nav class="tabs" role="tablist">
      <button role="tab" data-tab="camera">${icon('camera')}<span>Camera</span></button>
      <button role="tab" data-tab="album">${icon('album')}<span>Album</span><em class="badge" hidden></em></button>
      ${state.event.isHost ? `<button role="tab" data-tab="prizes">${icon('trophy')}<span>Prizes</span></button>` : ''}
    </nav>
    <div class="upload-pill" hidden></div>
  </div>`;
  festive(false);

  const body = $('.tab-body', app);
  const sub = $('.topbar .sub', app);
  const pill = $('.upload-pill', app);
  const badge = $('.tabs .badge', app);

  function updateHeader() {
    const e = state.event;
    const c = contestNow();
    sub.textContent = !isRevealed()
      ? `Develops in ${timeUntil(e.revealAt - now())}`
      : c.status === 'running'
        ? contestLine(c, now())
        : `${plural(e.photoCount, 'photo')} · ${plural(e.guestCount, 'guest')}`;
    badge.hidden = !e.photoCount;
    badge.textContent = e.photoCount > 999 ? '999+' : e.photoCount;
    $('.title h1', app).textContent = e.name;
  }

  function setTab(tab) {
    if (!TABS.includes(tab)) tab = 'camera';
    state.tab = tab;
    $$('.tabs [data-tab]', app).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    const url = new URL(location.href);
    url.searchParams.delete('share');
    if (tab !== 'camera') url.searchParams.set('tab', tab);
    else url.searchParams.delete('tab');
    history.replaceState(null, '', url.pathname + url.search);
    document.querySelector('.event-shell').dataset.tab = tab;
    if (tab === 'camera') return renderCamera();
    stopCamera();
    if (tab === 'prizes') return renderPrizes();
    renderAlbum();
    loadPhotos();
  }

  function rerenderTab() {
    if (state.tab === 'album') renderAlbum();
    else if (state.tab === 'prizes') renderPrizes();
    else updateCameraChrome();
  }

  $$('.tabs [data-tab]', app).forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
  $('[data-act=share]', app).addEventListener('click', () => openShare(state.event));
  $('[data-act=settings]', app)?.addEventListener('click', () =>
    openSettings(state.event, (updated) => {
      if (updated === null) return navigate('/', { replace: true });
      state.event = { ...state.event, ...updated };
      updateHeader();
      rerenderTab();
      loadPhotos();
    }),
  );

  // ----- uploads -----
  state.queue.addEventListener('change', (e) => {
    const { pending, uploaded, error, retrying } = e.detail;
    if (uploaded) {
      state.shotsUsed = uploaded.shotsUsed;
      state.event.photoCount++;
      const max = state.event.contest.maxEntries;
      if (uploaded.round && !state.me.isHost) {
        if (uploaded.round === contestNow().currentRound) state.me.roundEntries = uploaded.roundEntries;
        const n = uploaded.roundEntries;
        if (state.maxedRound !== uploaded.round) {
          if (n >= max) {
            state.maxedRound = uploaded.round;
            toast(`🎟️ ${max} of ${max} entries for round ${uploaded.round} — you’re maxed out! Keep shooting for the TV.`);
          } else toast(`🎟️ Entry ${n} of ${max} for round ${uploaded.round}`);
        }
      }
      updateHeader();
      if (state.tab === 'album') loadPhotos();
    }
    if (error) toast(error.message, 'error');
    pill.hidden = !pending;
    pill.textContent = retrying ? `Waiting for signal… ${pending} to upload` : `Uploading ${pending}…`;
    pill.classList.toggle('warn', !!retrying);
    updateCameraChrome();
  });
  const beforeUnload = (e) => {
    if (state.queue.pending) {
      e.preventDefault();
      e.returnValue = '';
    }
  };
  window.addEventListener('beforeunload', beforeUnload);

  // ----- camera tab -----
  function renderCamera() {
    const fallback = !Camera.supported || state.cameraError;
    body.innerHTML = `
    <section class="cam">
      <div class="viewfinder">
        <video playsinline muted autoplay></video>
        <div class="vf-frame"></div>
        <div class="flash"></div>
        ${
          fallback
            ? `<div class="cam-msg"><p>${esc(
                state.cameraError || 'Live camera needs a secure (https) connection.',
              )}</p><button class="btn primary" data-act="native">${icon('camera')} Open camera</button></div>`
            : ''
        }
        <div class="vf-top">
          <div class="contest-bar" aria-live="polite"></div>
          <div class="counter" aria-live="polite"></div>
        </div>
      </div>
      <div class="cam-bottom">
        <div class="cam-extra"></div>
        <div class="cam-controls">
          <div class="side left">
            <button class="last-shot" data-act="album" aria-label="Open album"></button>
            <button class="icon-btn dark" data-act="library" aria-label="Add from camera roll" title="Add from camera roll" hidden>${icon('image')}</button>
          </div>
          <button class="shutter" data-act="shoot" aria-label="Take photo"><span></span></button>
          <div class="side">
            <button class="icon-btn dark" data-act="torch" aria-label="Flash" hidden>${icon('bolt')}</button>
            <button class="icon-btn dark" data-act="flip" aria-label="Switch camera">${icon('flip')}</button>
          </div>
        </div>
      </div>
      <input type="file" accept="image/*" capture="environment" data-input="native" hidden />
      <input type="file" accept="image/*" multiple data-input="library" hidden />
    </section>`;

    const video = $('video', body);
    $('[data-act=shoot]', body).addEventListener('click', shoot);
    $('[data-act=flip]', body).addEventListener('click', async () => {
      try {
        await state.camera?.flip();
        updateCameraChrome();
      } catch {
        toast('Couldn’t switch cameras', 'error');
      }
    });
    $('[data-act=torch]', body).addEventListener('click', async (e) => {
      const on = await state.camera?.setTorch(!state.camera.torch);
      e.currentTarget.classList.toggle('on', !!state.camera?.torch);
      if (on === false) toast('Flash isn’t available on this camera');
    });
    $('[data-act=album]', body).addEventListener('click', () => setTab('album'));
    $('[data-act=native]', body)?.addEventListener('click', () => $('[data-input=native]', body).click());
    $('[data-act=library]', body).addEventListener('click', () => $('[data-input=library]', body).click());
    $('[data-input=native]', body).addEventListener('change', (e) => addFiles(e.target, 'camera'));
    $('[data-input=library]', body).addEventListener('change', (e) => addFiles(e.target, 'library'));

    updateCameraChrome();
    if (!fallback) startCamera(video);
  }

  async function startCamera(video) {
    if (document.hidden) return;
    state.camera = new Camera(video);
    try {
      await state.camera.start();
      state.cameraError = null;
      updateCameraChrome();
    } catch (err) {
      state.camera = null;
      state.cameraError =
        err.name === 'NotAllowedError'
          ? 'Camera access was blocked. Allow it in your browser settings, or use your phone’s camera instead.'
          : 'Couldn’t start the camera. You can still use your phone’s camera.';
      if (state.tab === 'camera') renderCamera();
    }
  }

  function stopCamera() {
    state.camera?.stop();
    state.camera = null;
  }

  function updateCameraChrome() {
    if (state.tab !== 'camera') return;
    const counter = $('.counter', body);
    const shutter = $('[data-act=shoot]', body);
    if (!counter) return;
    const left = shotsLeft();
    counter.hidden = left === Infinity;
    counter.innerHTML = `<b>${left}</b><span>${left === 1 ? 'shot left' : 'shots left'}</span>`;
    counter.classList.toggle('low', left <= 3);
    updateContestBar();
    const out = left <= 0;
    shutter.disabled = out || !state.camera;
    shutter.classList.toggle('out', out);
    $('[data-act=native]', body)?.toggleAttribute('disabled', out);
    $('[data-act=flip]', body).hidden = !state.camera;
    $('[data-act=torch]', body).hidden = !state.camera?.canTorch;
    $('[data-act=library]', body).hidden = !(state.event.allowLibrary || state.event.isHost) || out;
    const last = $('.last-shot', body);
    last.style.backgroundImage = state.lastThumb ? `url(${state.lastThumb})` : '';
    last.classList.toggle('developing', !canSee());
    if (out && !$('.out-msg', body)) {
      $('.cam-extra', body).insertAdjacentHTML(
        'afterbegin',
        `<p class="out-msg">That’s the whole roll! ${isRevealed() ? 'See everyone’s shots in the album.' : `Photos develop ${esc(fmtWhen(state.event.revealAt))}.`}</p>`,
      );
    }
  }

  function updateContestBar() {
    const bar = $('.contest-bar', body);
    if (!bar) return;
    const c = contestNow();
    const max = c.maxEntries;
    let html;
    if (c.status === 'running' && !state.me.isHost) {
      const n = Math.min(state.me.roundEntries || 0, max);
      const tickets = Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
      html = `<div class="cb-main"><b>Round ${c.currentRound}</b> of ${c.roundCount}
                <span class="cb-time">${esc(clock(c.roundEndsAt - now()))}</span></div>
              <div class="cb-entries" title="${n} of ${max} entries"><span class="tickets">${tickets}</span>
                <span>${n >= max ? 'Maxed out!' : `${n}/${max} entries`}</span></div>`;
    } else if (c.status === 'running') {
      html = `<div class="cb-main"><b>Round ${c.currentRound}</b> of ${c.roundCount}
                <span class="cb-time">${esc(clock(c.roundEndsAt - now()))}</span></div>
              <div class="cb-entries"><span>Host — not in the draw</span></div>`;
    } else if (c.status === 'not_started') {
      html = `<div class="cb-main">🎄 Prize rounds start soon — warm up!</div>`;
    } else if (c.status === 'between') {
      html = `<div class="cb-main">🎁 Round ${c.nextRound} of ${c.roundCount} starts soon — keep shooting for the TV!</div>`;
    } else {
      html = `<div class="cb-main">Prize rounds are over — keep shooting for the TV!</div>`;
    }
    const wins = state.me.wins || [];
    if (wins.length) html += `<div class="cb-won">🏆 You won round ${wins.join(', ')}</div>`;
    if (bar.innerHTML !== html) bar.innerHTML = html;
    bar.classList.toggle('live', c.status === 'running');
  }

  async function processAndQueue(canvas, { source, takenAt, film }) {
    if (film) applyFilmLook(canvas, new Date(takenAt));
    const encoded = await encode(canvas);
    if (state.lastThumb) URL.revokeObjectURL(state.lastThumb);
    state.lastThumb = URL.createObjectURL(encoded.thumb);
    state.queue.add({ ...encoded, takenAt, source });
  }

  async function shoot() {
    if (state.busy || !state.camera || shotsLeft() <= 0) return;
    state.busy = true;
    const flash = $('.flash', body);
    flash.classList.remove('go');
    void flash.offsetWidth;
    flash.classList.add('go');
    navigator.vibrate?.(25);
    try {
      const canvas = state.camera.capture();
      await processAndQueue(canvas, { source: 'camera', takenAt: Date.now(), film: state.event.filmLook });
    } catch (err) {
      toast(err.message || 'Couldn’t take that photo', 'error');
    } finally {
      state.busy = false;
      updateCameraChrome();
    }
  }

  async function addFiles(input, source) {
    let files = [...input.files];
    input.value = '';
    const left = shotsLeft();
    if (files.length > left) {
      toast(`Only ${left} ${left === 1 ? 'shot' : 'shots'} left — added the first ${left}.`);
      files = files.slice(0, left);
    }
    for (const file of files) {
      try {
        const { img, release } = await loadImageFile(file);
        const canvas = drawSource(img, { sx: 0, sy: 0, sw: img.naturalWidth, sh: img.naturalHeight });
        release();
        const takenAt = source === 'camera' ? Date.now() : file.lastModified || Date.now();
        await processAndQueue(canvas, { source, takenAt, film: source === 'camera' && state.event.filmLook });
      } catch (err) {
        toast(err.message, 'error');
      }
    }
    updateCameraChrome();
  }

  // ----- album tab -----
  function renderAlbum() {
    const e = state.event;
    if (!canSee()) {
      const mine = state.shotsUsed + state.queue.pending;
      const tiles = Math.min(e.photoCount, 12);
      body.innerHTML = `
      <section class="album developing-view">
        <div class="card develop-card">
          <div class="film-roll" aria-hidden="true">${'<i></i>'.repeat(7)}</div>
          <p class="eyebrow">Developing</p>
          <h2 class="countdown">${esc(timeUntil(e.revealAt - now()))}</h2>
          <p>Photos appear for everyone on <b>${esc(fmtWhen(e.revealAt))}</b>.</p>
          <dl class="stats">
            <div><dt>Shots so far</dt><dd>${e.photoCount}</dd></div>
            <div><dt>Guests</dt><dd>${e.guestCount}</dd></div>
            <div><dt>Yours</dt><dd>${mine}${limit() ? ` / ${limit()}` : ''}</dd></div>
          </dl>
        </div>
        <div class="ghost-grid" aria-hidden="true">${'<span></span>'.repeat(tiles)}</div>
      </section>`;
      return;
    }

    const people = [...new Map(state.photos.map((p) => [p.guestId, p.guestName])).entries()];
    const shown = state.filter === 'all' ? state.photos : state.photos.filter((p) => p.guestId === state.filter);
    body.innerHTML = `
    <section class="album">
      ${
        !isRevealed()
          ? `<div class="banner">Only you can see these until <b>${esc(fmtWhen(e.revealAt))}</b>. Guests see a countdown.</div>`
          : ''
      }
      <div class="album-bar">
        <div class="chips scroll">
          <button class="chip ${state.filter === 'all' ? 'on' : ''}" data-filter="all">Everyone</button>
          ${people
            .map(
              ([id, name]) =>
                `<button class="chip ${state.filter === id ? 'on' : ''}" data-filter="${esc(id)}">${esc(name)}${
                  id === e.me.id ? ' (you)' : ''
                }</button>`,
            )
            .join('')}
        </div>
        ${
          state.photos.length
            ? `<a class="btn ghost small" href="${esc(photoUrl(e.id, `/api/events/${e.id}/download.zip`))}" download>${icon('download')} All</a>`
            : ''
        }
      </div>
      ${
        shown.length
          ? `<div class="grid">${shown
              .map(
                (p, i) =>
                  `<button class="tile ${p.hidden ? 'is-hidden' : ''}" data-i="${i}" aria-label="Photo by ${esc(p.guestName)}"><img src="${esc(
                    photoUrl(e.id, p.thumbUrl),
                  )}" loading="lazy" alt="" />${
                    p.hidden ? '<em class="flag">Hidden</em>' : p.disqualified ? '<em class="flag dq">No entry</em>' : ''
                  }</button>`,
              )
              .join('')}</div>`
          : `<div class="card empty"><h2>No photos yet</h2><p>Be the first — head to the camera.</p>
             <button class="btn primary" data-act="to-camera">${icon('camera')} Open camera</button></div>`
      }
    </section>`;
    $$('[data-filter]', body).forEach((b) =>
      b.addEventListener('click', () => {
        state.filter = b.dataset.filter;
        renderAlbum();
      }),
    );
    $('[data-act=to-camera]', body)?.addEventListener('click', () => setTab('camera'));
    $$('.tile', body).forEach((t) => t.addEventListener('click', () => openLightbox(shown, Number(t.dataset.i))));
  }

  async function loadPhotos() {
    try {
      const res = await api.photos(eventId);
      const key = res.photos.map((p) => `${p.id}${p.hidden ? 'h' : ''}${p.disqualified ? 'd' : ''}`).join(',');
      state.event.photoCount = res.photoCount;
      updateHeader();
      if (key !== state.photoKey) {
        state.photos = res.photos;
        state.photoKey = key;
        if (state.filter !== 'all' && !state.photos.some((p) => p.guestId === state.filter)) state.filter = 'all';
        if (state.tab === 'album') renderAlbum();
      }
    } catch {}
  }

  function openLightbox(list, index) {
    let i = index;
    let offKey = null;
    openModal(
      `<figure class="lb-figure"><img alt="" /><figcaption></figcaption></figure>
       <button class="icon-btn lb-nav prev" aria-label="Previous">${icon('left')}</button>
       <button class="icon-btn lb-nav next" aria-label="Next">${icon('right')}</button>
       <div class="lb-actions">
         <a class="btn ghost small" data-dl download>${icon('download')} Save</a>
         ${
           state.event.isHost
             ? `<button class="btn ghost small" data-mod="hidden"></button>
                <button class="btn ghost small" data-mod="disqualified"></button>`
             : ''
         }
         <button class="btn ghost small danger-text" data-del>${icon('trash')} Delete</button>
       </div>`,
      {
        className: 'lightbox',
        onClose: () => offKey?.(),
        onOpen(m, close) {
          const img = $('img', m);
          const show = () => {
            const p = list[i];
            img.src = photoUrl(eventId, p.fullUrl);
            const bits = [p.guestName, fmtTime(p.createdAt || p.takenAt)];
            if (p.round) bits.push(`Round ${p.round} entry`);
            if (p.source === 'library') bits.push('from camera roll');
            if (p.hidden) bits.push('HIDDEN from TV & draw');
            else if (p.disqualified) bits.push('not an entry');
            $('figcaption', m).textContent = bits.join(' · ');
            $('[data-dl]', m).href = photoUrl(eventId, p.fullUrl, { download: true });
            const hideBtn = $('[data-mod=hidden]', m);
            if (hideBtn) {
              hideBtn.innerHTML = p.hidden ? `${icon('eye')} Unhide` : `${icon('eyeoff')} Hide`;
              $('[data-mod=disqualified]', m).innerHTML = p.disqualified
                ? `${icon('ticket')} Restore entry`
                : `${icon('ban')} Disqualify`;
              $('[data-mod=disqualified]', m).hidden = !!p.hidden;
            }
            $('[data-del]', m).hidden = !(state.event.isHost || p.guestId === state.event.me.id);
            $('.prev', m).hidden = i === 0;
            $('.next', m).hidden = i === list.length - 1;
          };
          const go = (d) => {
            const n = i + d;
            if (n >= 0 && n < list.length) {
              i = n;
              show();
            }
          };
          $('.prev', m).onclick = () => go(-1);
          $('.next', m).onclick = () => go(1);
          const onKey = (e) => {
            if (e.key === 'ArrowLeft') go(-1);
            if (e.key === 'ArrowRight') go(1);
          };
          document.addEventListener('keydown', onKey);
          offKey = () => document.removeEventListener('keydown', onKey);
          let x0 = null;
          m.addEventListener('touchstart', (e) => (x0 = e.touches[0].clientX), { passive: true });
          m.addEventListener('touchend', (e) => {
            if (x0 == null) return;
            const dx = e.changedTouches[0].clientX - x0;
            if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
            x0 = null;
          });
          $$('[data-mod]', m).forEach((b) => {
            b.onclick = async () => {
              const p = list[i];
              const field = b.dataset.mod;
              try {
                const updated = await api.moderatePhoto(eventId, p.id, { [field]: !p[field] });
                Object.assign(p, { hidden: updated.hidden, disqualified: updated.disqualified });
                toast(
                  field === 'hidden'
                    ? p.hidden
                      ? 'Hidden from the TV and the draw'
                      : 'Back on the TV'
                    : p.disqualified
                      ? 'Disqualified — no longer an entry'
                      : 'Entry restored',
                );
                state.photoKey = '';
                loadPhotos();
                show();
              } catch (err) {
                toast(err.message, 'error');
              }
            };
          });
          $('[data-del]', m).onclick = async () => {
            if (!(await confirmDialog('Delete this photo for everyone?'))) return;
            try {
              const p = list[i];
              await api.deletePhoto(eventId, p.id);
              if (p.guestId === state.event.me.id) state.shotsUsed = Math.max(0, state.shotsUsed - 1);
              state.photos = state.photos.filter((x) => x.id !== p.id);
              state.photoKey = '';
              list.splice(i, 1);
              toast('Photo deleted');
              loadPhotos();
              if (!list.length) return close();
              i = Math.min(i, list.length - 1);
              show();
            } catch (err) {
              toast(err.message, 'error');
            }
          };
          show();
        },
      },
    );
  }

  // ----- prizes tab (host) -----
  const sumEntries = (list) => list.reduce((s, x) => s + x.entries, 0);
  const tickets = (n, max) =>
    `<span class="tickets">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;

  function renderPrizes() {
    if (state.tab !== 'prizes') return;
    const c = contestNow();
    const e = state.event;
    const entrants = e.entrants || {};
    const autoLine = `<label class="toggle compact"><input type="checkbox" data-act="auto" ${c.autoAdvance ? 'checked' : ''}/>
        <span><b>Start rounds automatically</b><small>${
          c.autoAdvance ? 'Each round starts the moment the last one ends.' : 'Off — you tap Start for each round.'
        }</small></span></label>`;
    let hero;
    if (c.status === 'not_started') {
      hero = `<div class="card prize-hero">
        <p class="eyebrow">Prize rounds</p>
        <h2>${c.roundCount} ${c.roundCount === 1 ? 'round' : 'rounds'} × ${c.roundMinutes} min</h2>
        <p class="muted">Every photo uploaded during a round is an entry, up to <b>${c.maxEntries}</b> per person.
          You draw each winner after the round closes. Each prize someone wins halves their odds in later draws. Hosts aren’t in the draw.</p>
        <button class="btn primary big" data-act="start">${icon('trophy')} Start round 1</button>
        ${autoLine}
        <button class="link-btn" data-act="edit">Change rounds or entries</button>
      </div>`;
    } else if (c.status === 'between') {
      const prev = c.rounds[c.nextRound - 2];
      const needsDraw = prev && prev.status === 'closed' && !prev.winner && sumEntries(entrants[prev.round] || []);
      hero = `<div class="card prize-hero">
        <p class="eyebrow">Between rounds</p>
        <h2>Round ${c.nextRound} of ${c.roundCount} is next</h2>
        <p class="muted">${
          needsDraw ? `Round ${prev.round} is closed — draw its winner below, then start the next round when you’re ready.` : 'Start the next round when the room is ready.'
        } Photos still go to the TV in the meantime, but don’t count as entries.</p>
        <button class="btn primary big" data-act="start">${icon('trophy')} Start round ${c.nextRound}</button>
        ${autoLine}
      </div>`;
    } else if (c.status === 'running') {
      const list = [...(entrants[c.currentRound] || [])].sort((a, b) => b.entries - a.entries || a.name.localeCompare(b.name));
      hero = `<div class="card prize-hero live">
        <p class="eyebrow"><span class="dot"></span> Round ${c.currentRound} of ${c.roundCount} is open</p>
        <h2 class="countdown">${esc(clock(c.roundEndsAt - now()))}</h2>
        <p class="muted">${sumEntries(list)} entries from ${list.length} ${list.length === 1 ? 'guest' : 'guests'} so far</p>
        ${c.currentRound < c.roundCount ? autoLine : ''}
        ${
          list.length
            ? `<ul class="entrants">${list
                .map((x) => `<li><span>${esc(x.name)}</span>${tickets(x.entries, c.maxEntries)}</li>`)
                .join('')}</ul>`
            : ''
        }
      </div>`;
    } else {
      hero = `<div class="card prize-hero">
        <p class="eyebrow">Prize rounds</p>
        <h2>All ${c.roundCount} rounds are done</h2>
        <p class="muted">Photos still go to the TV. Want to keep going?</p>
        <button class="btn ghost" data-act="add-round">${icon('plus')} Add another round</button>
      </div>`;
    }

    const rounds = c.rounds
      .map((r) => {
        const list = entrants[r.round] || [];
        const total = sumEntries(list);
        let right;
        if (r.status === 'waiting') right = `<span class="muted small">${r.round === c.nextRound ? 'Up next' : 'Not started'}</span>`;
        else if (r.status === 'upcoming') right = `<span class="muted small">starts ${esc(fmtTime(r.startsAt))}</span>`;
        else if (r.status === 'open') right = `<span class="pill live">Open</span>`;
        else if (r.winner) {
          right = `<div class="winner"><b>🏆 ${esc(r.winner.name)}</b>
              <small>${r.winner.entries} ${r.winner.entries === 1 ? 'entry' : 'entries'} · ${pct(r.winner.chance)} chance</small></div>
            <button class="btn ghost small" data-redraw="${r.round}" data-name="${esc(r.winner.name)}">Redraw</button>`;
        } else if (total) right = `<button class="btn primary small" data-draw="${r.round}">${icon('trophy')} Draw winner</button>`;
        else right = `<span class="muted small">No entries</span>`;
        return `<li class="round-row ${r.status}">
          <div class="rr-left"><b>Round ${r.round}</b>
            <small>${
              r.status === 'waiting'
                ? `${c.roundMinutes} min`
                : `${esc(fmtTime(r.startsAt))}–${esc(fmtTime(r.endsAt))}${
                    r.status === 'upcoming' ? '' : ` · ${total} ${total === 1 ? 'entry' : 'entries'} · ${list.length} ${list.length === 1 ? 'guest' : 'guests'}`
                  }`
            }</small></div>
          <div class="rr-right">${right}</div></li>`;
      })
      .join('');

    body.innerHTML = `
    <section class="prizes">
      ${hero}
      ${rounds ? `<ul class="card rounds">${rounds}</ul>` : ''}
      ${
        e.tvCode
          ? `<div class="card tv-card">
        <div class="tv-head">${icon('tv')}<b>TV screen</b><span class="tag">Host only</span></div>
        <p class="muted">On the laptop plugged into the TV, go to <b class="mono">${esc(location.host)}/tv</b> and enter this code:</p>
        <p class="tv-code">${esc(e.tvCode.slice(0, 4))}-${esc(e.tvCode.slice(4))}</p>
        <div class="row">
          <button class="btn ghost small" data-act="copy-tv">${icon('copy')} Copy TV link</button>
          <a class="btn ghost small" href="/tv/${esc(e.tvCode)}" target="_blank" rel="noopener">Open here</a>
          <button class="btn ghost small" data-act="new-tv">New code</button>
        </div>
        <p class="hint">Guests never see this. The code only shows the slideshow — it can’t start rounds or draw winners.</p>
      </div>`
          : ''
      }
      ${
        c.status !== 'not_started'
          ? `<div class="row prize-tools">
              ${c.status === 'running' || c.status === 'between' ? `<button class="btn ghost small" data-act="add-round">${icon('plus')} Add a round</button>` : ''}
              <button class="btn ghost small" data-act="edit">Entry settings</button>
              <button class="btn ghost small danger-text" data-act="reset">Reset rounds</button>
            </div>`
          : ''
      }
    </section>`;

    const act = (sel, fn) => $(sel, body)?.addEventListener('click', fn);
    act('[data-act=copy-tv]', async () => {
      const link = `${location.origin}/tv/${e.tvCode}`;
      try {
        await navigator.clipboard.writeText(link);
        toast('TV link copied — send it to the laptop');
      } catch {
        toast(link);
      }
    });
    act('[data-act=new-tv]', async () => {
      if (!(await confirmDialog('Make a new TV code? Any screen using the current code disconnects and needs the new one.', { confirmLabel: 'New code' }))) return;
      try {
        const { tvCode } = await api.newTvCode(eventId);
        state.event.tvCode = tvCode;
        toast('New TV code ready');
        renderPrizes();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    act('[data-act=auto]', async (ev) => {
      const on = ev.target.checked;
      try {
        state.event = { ...state.event, ...(await api.updateEvent(eventId, { autoAdvance: on })) };
        toast(on ? 'Rounds will start automatically' : 'You’ll start each round yourself');
        renderPrizes();
      } catch (err) {
        ev.target.checked = !on;
        toast(err.message, 'error');
      }
    });
    act('[data-act=start]', async (ev) => {
      const btn = ev.currentTarget; // currentTarget is gone after the await below
      const n = c.nextRound || 1;
      const rest = c.roundCount - n + 1;
      const how = c.autoAdvance && rest > 1 ? ` The other ${rest - 1} will follow back-to-back.` : '';
      if (!(await confirmDialog(`Start round ${n} now? It runs for ${c.roundMinutes} minutes.${how}`, { confirmLabel: 'Start', danger: false }))) return;
      btn.disabled = true;
      try {
        state.event = { ...state.event, ...(await api.startContest(eventId)) };
        toast(`🎄 Round ${n} is on!`);
        await refreshEvent();
      } catch (err) {
        toast(err.message, 'error');
        renderPrizes();
      }
    });
    $$('[data-act=add-round]', body).forEach((b) =>
      b.addEventListener('click', async () => {
        try {
          state.event = { ...state.event, ...(await api.updateEvent(eventId, { roundCount: c.roundCount + 1 })) };
          toast(`Added round ${c.roundCount + 1}`);
          await refreshEvent();
        } catch (err) {
          toast(err.message, 'error');
        }
      }),
    );
    $$('[data-act=edit]', body).forEach((b) => b.addEventListener('click', () => $('[data-act=settings]', app).click()));
    act('[data-act=reset]', async () => {
      if (!(await confirmDialog('Reset all prize rounds? Winners are cleared and existing photos stop counting as entries. Use this after a practice run.', { confirmLabel: 'Reset' }))) return;
      try {
        state.event = { ...state.event, ...(await api.resetContest(eventId)) };
        toast('Rounds reset');
        await refreshEvent();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    const draw = async (round, redraw, btn) => {
      btn.disabled = true;
      try {
        const res = await api.draw(eventId, round, redraw);
        state.event = { ...state.event, ...res.event };
        toast(`🏆 ${res.winner.name} wins round ${round}! It’s on the TV now.`);
        await refreshEvent();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    };
    $$('[data-draw]', body).forEach((b) => b.addEventListener('click', () => draw(Number(b.dataset.draw), false, b)));
    $$('[data-redraw]', body).forEach((b) =>
      b.addEventListener('click', async () => {
        if (!(await confirmDialog(`Redraw round ${b.dataset.redraw}? ${b.dataset.name} will be skipped for this round.`, { confirmLabel: 'Redraw' }))) return;
        draw(Number(b.dataset.redraw), true, b);
      }),
    );
  }

  function celebrate(round) {
    navigator.vibrate?.([80, 60, 80, 60, 200]);
    openModal(
      `<div class="win-modal">${LEI}<div class="burst">🎁</div>
        <p class="eyebrow">Round ${round} winner</p>
        <h2>You won!</h2>
        <p class="script-line">Mele Kalikimaka!</p>
        <p>Find the host to claim your prize. 🎄</p></div>`,
      { className: 'small' },
    );
  }

  // ----- polling, timers, lifecycle -----
  const refreshEvent = async () => {
    try {
      const wasRevealed = isRevealed();
      const e = await api.getEvent(eventId);
      state.event = { ...state.event, ...e };
      if (e.me) {
        state.me = e.me;
        state.shotsUsed = e.me.shotsUsed;
        for (const r of e.me.wins) {
          if (!state.seenWins.has(r)) {
            state.seenWins.add(r);
            celebrate(r);
          }
        }
      }
      updateHeader();
      if (state.tab === 'album') {
        if (!canSee()) renderAlbum();
        loadPhotos();
      } else rerenderTab();
      if (!wasRevealed && isRevealed()) toast('🌺 The photos are developed!');
    } catch {}
  };
  const poll = setInterval(refreshEvent, 6000);
  let wasVisible = canSee();
  const tick = setInterval(() => {
    updateHeader();
    const c = contestNow();
    if (c.currentRound !== lastRound) {
      // A round just opened or closed.
      lastRound = c.currentRound;
      state.me.roundEntries = 0;
      state.maxedRound = null;
      if (c.currentRound && !state.me.isHost) toast(`🎟️ Round ${c.currentRound} is open — every photo is a chance to win!`);
      refreshEvent();
    }
    const cd = $('.countdown', body);
    if (cd && state.tab === 'prizes' && c.roundEndsAt) cd.textContent = clock(c.roundEndsAt - now());
    else if (cd && state.event.revealAt) cd.textContent = timeUntil(state.event.revealAt - now());
    if (state.tab === 'camera') updateContestBar();
    if (!wasVisible && canSee()) {
      wasVisible = true;
      refreshEvent();
    }
  }, 1000);
  const onVisibility = () => {
    if (document.hidden) stopCamera();
    else {
      refreshEvent();
      if (state.tab === 'camera') renderCamera();
    }
  };
  document.addEventListener('visibilitychange', onVisibility);

  cleanup = () => {
    clearInterval(poll);
    clearInterval(tick);
    stopCamera();
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('beforeunload', beforeUnload);
    $$('.modal-backdrop').forEach((m) => m.remove());
  };

  updateHeader();
  setTab(state.tab);
  if (params.get('share')) openShare(state.event, { justCreated: true });
}

// ---------- share + settings ----------

function openShare(event, { justCreated = false } = {}) {
  const link = `${location.origin}/e/${event.id}`;
  const hostToken = identity.host(event.id);
  const hostLink = hostToken ? `${link}#host=${hostToken}` : null;
  openModal(
    `${justCreated ? '<p class="eyebrow">Your event is ready 🎄</p>' : ''}
     <h2>Invite guests</h2>
     <p class="muted">Guests scan this or open the link — no app needed.</p>
     <div class="qr"><img src="/api/events/${esc(event.id)}/qr.svg" alt="QR code for ${esc(event.name)}" width="220" height="220" /></div>
     <p class="code">Code: <b>${esc(event.id)}</b></p>
     <div class="copy-row"><input readonly value="${esc(link)}" aria-label="Guest link" />
       <button class="btn ghost small" data-copy="${esc(link)}">${icon('copy')} Copy</button></div>
     <div class="row">
       ${navigator.share ? `<button class="btn primary" data-native>${icon('share')} Share link</button>` : ''}
       <button class="btn ghost" data-print>Print table card</button>
     </div>
     ${
       hostLink
         ? `<details class="host-link"><summary>Manage from another device</summary>
             <p class="muted">This link makes anyone who opens it a host — they can see photos early, change settings and delete things. Keep it private.</p>
             <div class="copy-row"><input readonly value="${esc(hostLink)}" aria-label="Host link" />
             <button class="btn ghost small" data-copy="${esc(hostLink)}">${icon('copy')} Copy</button></div></details>`
         : ''
     }`,
    {
      className: 'share',
      onOpen(m) {
        $$('[data-copy]', m).forEach((b) =>
          b.addEventListener('click', async () => {
            try {
              await navigator.clipboard.writeText(b.dataset.copy);
              toast('Link copied');
            } catch {
              b.previousElementSibling.select();
              toast('Press Ctrl/Cmd+C to copy');
            }
          }),
        );
        $('[data-native]', m)?.addEventListener('click', () =>
          navigator.share({ title: event.name, text: `Take photos at ${event.name}!`, url: link }).catch(() => {}),
        );
        $('[data-print]', m).addEventListener('click', () => printCard(event, link));
      },
    },
  );
}

function printCard(event, link) {
  const w = window.open('', '_blank');
  if (!w) return toast('Allow pop-ups to print the card', 'error');
  const c = event.contest;
  const addr = event.shortUrl ? event.shortUrl.replace(/^https?:\/\//i, '').replace(/\/$/, '') : `${location.host}/${event.id}`;
  const rounds = `${c.roundCount} ${c.roundCount === 1 ? 'round' : 'rounds'} of ${c.roundMinutes} minutes`;
  w.document.write(`<!doctype html><html><head><title>${esc(event.name)} — table card</title>
  <style>
    @page { margin: 0.5in; }
    body { font-family: Georgia, 'Times New Roman', serif; color: #2b1d14; text-align: center; margin: 0; }
    .card { border: 3px dashed #c8302c; outline: 3px dashed #1f7a46; outline-offset: 6px; border-radius: 24px; padding: 40px 32px; max-width: 480px; margin: 24px auto; }
    h1 { font-size: 34px; margin: 0 0 6px; }
    p { font-family: system-ui, sans-serif; font-size: 16px; margin: 6px 0; }
    img { width: 260px; height: 260px; margin: 20px auto; display: block; }
    img.logo { width: 150px; height: auto; margin: 4px auto 0; }
    img.lei { width: 130px; height: 130px; margin: 0 auto 8px; }
    .big { font-size: 22px; font-weight: 700; color: #c8302c; font-family: system-ui, sans-serif; }
    .small { color: #7a6656; font-size: 13px; }
    .addr { font-size: 20px; font-weight: 700; font-family: system-ui, sans-serif; margin-top: 2px; }

    .guide { break-before: page; page-break-before: always; text-align: left; max-width: 7in; margin: 0 auto; font-family: system-ui, sans-serif; }
    .guide header { display: flex; align-items: center; gap: 14px; border-bottom: 3px dashed #c8302c; padding-bottom: 10px; margin-bottom: 14px; }
    .guide header img { width: 64px; height: 64px; margin: 0; }
    .guide header h2 { font-family: Georgia, serif; font-size: 26px; margin: 0; }
    .guide header p { margin: 0; color: #7a6656; font-size: 14px; }
    .cols { columns: 2; column-gap: 28px; }
    section { break-inside: avoid; margin: 0 0 14px; }
    h3 { font-family: Georgia, serif; font-size: 18px; color: #1f7a46; margin: 0 0 4px; }
    ol, ul { margin: 0; padding-left: 20px; font-size: 13.5px; line-height: 1.45; }
    li { margin: 2px 0; }
    .guide .foot { text-align: center; color: #7a6656; font-size: 12px; margin-top: 8px; border-top: 1px solid #e3d6c8; padding-top: 8px; }
  </style></head><body><div class="card">
    <img class="lei" src="${location.origin}/img/lei-aloha.svg" alt="Lei Aloha Photo Game" />
    <p class="big">🎄 Lei Aloha Photo Game 📸</p>
    <h1>${esc(event.name)}</h1>
    <p>Scan to play — every photo is a chance to win a prize! No app needed.</p>
    <img src="${location.origin}/api/events/${esc(event.id)}/qr.svg" onload="setTimeout(()=>print(),200)" />
    ${event.shotsPerGuest ? `<p>You get <b>${event.shotsPerGuest} shots</b>. Make them count!</p>` : ''}
    ${event.revealAt ? `<p>Photos develop ${esc(fmtWhen(event.revealAt))}.</p>` : ''}
    <p class="small">or type</p>
    <p class="addr">${esc(addr)}</p>
    <p class="small">How to play is on the back 🎁</p>
    <p class="small">presented by</p>
    <img class="logo" src="${location.origin}/img/oes-logo.png" alt="Order of the Eastern Star, Hawaii" />
  </div>

  <div class="guide">
    <header>
      <img src="${location.origin}/img/lei-aloha.svg" alt="" />
      <div><h2>How to play</h2><p>${esc(event.name)} · Lei Aloha Photo Game</p></div>
    </header>
    <div class="cols">
      <section>
        <h3>🎟️ The game</h3>
        <ul>
          <li>There are <b>${esc(rounds)}</b>. The host announces when each round starts, and the timer shows on the TV and on your phone.</li>
          <li>Every photo you upload during a round is <b>one entry</b> to win that round’s prize, up to <b>${c.maxEntries} entries per person per round</b>. Keep shooting after that — your photos still go up on the TV.</li>
          ${event.allowLibrary ? '<li>Photos added from your camera roll count too — but new photos from the party only, please!</li>' : ''}
          <li>Photos taken between rounds show on the TV but aren’t entries.</li>
          <li>After each round, the winner is drawn live on the TV. If you win, your phone pops up “You won!” — come and claim your prize.</li>
          <li>You can win more than once, but each prize you win halves your chances in later rounds.</li>
        </ul>
      </section>
      <section>
        <h3>📸 Join and use the camera</h3>
        <ol>
          <li>Point your phone camera at the QR code and tap the link, or type <b>${esc(addr)}</b> in your browser. No app to install.</li>
          <li>Type your name and tap <b>Start shooting</b>. Use the same name all night.</li>
          <li>Allow camera access when your phone asks.</li>
          <li>Tap the big <b>red button</b> to take a photo. It uploads by itself and appears on the TV.</li>
          <li>The bar at the top shows the round, the time left and your entries (e.g. 3/5).</li>
          <li><b>🔄</b> switches between front and back camera${event.allowLibrary ? '; <b>🖼️</b> adds photos from your camera roll' : ''}.</li>
          <li>Tap the small square photo in the corner to open the album.</li>
        </ol>
      </section>
      <section>
        <h3>💾 Save photos from the album</h3>
        <ol>
          <li>Tap <b>Album</b> at the bottom of the screen.</li>
          <li>Tap a name at the top to see just that person’s photos, or <b>Everyone</b> for all of them.</li>
          <li>Tap a photo to view it big, then tap <b>Save</b>. On iPhone, if it opens in a new tab, press and hold the photo and choose <b>Save to Photos</b>.</li>
          <li>Tap <b>All</b> to download every photo as one zip file (easiest on a computer). The album stays up for a little while after the party, so save your favorites soon.</li>
        </ol>
      </section>
      <section>
        <h3>🛠️ Having trouble?</h3>
        <ul>
          <li><b>Camera is black or won’t start:</b> allow camera access for this site in your browser settings (iPhone: Settings → Safari → Camera → Allow), then reload the page. Closing other camera apps helps too.</li>
          <li><b>“Open camera” button instead of the live view:</b> it still works — it uses your phone’s own camera, and each photo still counts.</li>
          <li><b>Photo didn’t show up yet:</b> keep the page open. Uploads wait and retry on bad Wi-Fi — the “uploading” pill disappears when they’re done.</li>
          <li><b>Page looks stuck or odd:</b> reload the page. You stay signed in.</li>
          <li><b>Closed the page or the phone locked:</b> scan the QR code again — you’ll be right back where you were.</li>
          <li><b>Using a different phone?</b> Join with the same name — your photos stay, but entries count per phone.</li>
          <li>Still stuck? Find the host — we’re happy to help!</li>
        </ul>
      </section>
    </div>
    <p class="foot">🌺 Mele Kalikimaka from the Order of the Eastern Star, Hawaii · Lei Aloha Photo Game 🎄</p>
  </div>
  </body></html>`);
  w.document.close();
}

function openSettings(event, onSaved) {
  const c = event.contest;
  const started = !!c.startedAt;
  openModal(
    `<h2>Event settings</h2>
     <form class="form" autocomplete="off">
      <label class="field"><span>Event name</span><input name="name" required maxlength="80" value="${esc(event.name)}" /></label>
      <fieldset class="field"><legend>Prize rounds</legend>
        <div class="num-row">
          <label><input type="number" name="roundCount" min="1" max="50" value="${c.roundCount}" inputmode="numeric" /><span>rounds</span></label>
          <label><input type="number" name="roundMinutes" min="1" max="240" value="${c.roundMinutes}" inputmode="numeric" ${started ? 'disabled' : ''} /><span>min each</span></label>
          <label><input type="number" name="maxEntries" min="1" max="100" value="${c.maxEntries}" inputmode="numeric" /><span>max entries</span></label>
        </div>
        <p class="hint">${
          started
            ? 'Round length is locked once rounds start (reset the rounds to change it). A new entry limit applies to every draw from now on.'
            : 'Max entries is per person, per round.'
        }</p>
      </fieldset>
      <label class="toggle"><input type="checkbox" name="autoAdvance" ${c.autoAdvance ? 'checked' : ''}/>
        <span><b>Start rounds automatically</b><small>Off: you tap Start for each round. On: the next round starts the moment the current one ends.</small></span></label>
      <label class="toggle"><input type="checkbox" name="allowLibrary" ${event.allowLibrary ? 'checked' : ''}/>
        <span><b>Allow camera-roll uploads</b><small>They count as entries too.</small></span></label>
      <label class="field"><span>Short link for the TV <small class="muted">(optional)</small></span>
        <input name="shortUrl" maxlength="200" value="${esc(event.shortUrl || '')}" placeholder="e.g. bit.ly/LeiAlohaXmas" autocapitalize="off" spellcheck="false" inputmode="url" />
        <small class="hint">Shown big on the TV so guests can type it. Point it at <b class="mono">${esc(location.origin)}/${esc(event.id)}</b>. Leave empty to show that address instead.</small></label>
      <label class="toggle"><input type="checkbox" name="filmLook" ${event.filmLook ? 'checked' : ''}/>
        <span><b>Film look</b><small>Applies to new in-app shots.</small></span></label>
      ${
        event.revealAt && !event.revealed
          ? `<label class="toggle"><input type="checkbox" name="revealNow" />
              <span><b>Show photos now</b><small>They’re currently hidden until ${esc(fmtWhen(event.revealAt))}, so the TV can’t show them.</small></span></label>`
          : ''
      }
      <div class="row end"><button class="btn primary" type="submit">Save</button></div>
     </form>
     <div class="danger-zone">
       <button class="btn ghost danger-text" data-delete>${icon('trash')} Delete event and all photos</button>
     </div>`,
    {
      onOpen(m, close) {
        const form = $('form', m);
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const body = {
            name: form.name.value,
            roundCount: Number(form.roundCount.value) || c.roundCount,
            maxEntries: Number(form.maxEntries.value) || c.maxEntries,
            filmLook: form.filmLook.checked,
            allowLibrary: form.allowLibrary.checked,
            autoAdvance: form.autoAdvance.checked,
            shortUrl: form.shortUrl.value.trim(),
          };
          if (!started) body.roundMinutes = Number(form.roundMinutes.value) || c.roundMinutes;
          if (form.revealNow?.checked) body.revealAt = null;
          try {
            const updated = await api.updateEvent(event.id, body);
            identity.remember(updated);
            toast('Saved');
            close();
            onSaved(updated);
          } catch (err) {
            toast(err.message, 'error');
          }
        });
        $('[data-delete]', m).addEventListener('click', async () => {
          if (!(await confirmDialog(`Delete “${event.name}” and every photo in it? This can’t be undone.`))) return;
          try {
            await api.deleteEvent(event.id);
            identity.forget(event.id);
            close();
            toast('Event deleted');
            onSaved(null);
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      },
    },
  );
}

// Keep the page at its normal size: no pinch zoom (iOS ignores user-scalable=no).
// Double-tap zoom is off via `touch-action: manipulation` in the CSS, so fast shutter taps still count.
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });

route();
