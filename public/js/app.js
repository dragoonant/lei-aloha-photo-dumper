import { api, identity, photoUrl, UploadQueue } from './api.js';
import { Camera } from './camera.js';
import { applyFilmLook, drawSource, encode, loadImageFile } from './imaging.js';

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
};
const icon = (name, cls = '') =>
  `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name]}</svg>`;

const HIBISCUS = `<svg class="hibiscus" viewBox="0 0 64 64" aria-hidden="true">
  <g transform="translate(32 32)">${[0, 72, 144, 216, 288]
    .map((a) => `<path transform="rotate(${a})" d="M0 0C-9-6-14-20-6-27C-2-30 2-30 6-27C14-20 9-6 0 0Z" fill="var(--hibiscus)"/>`)
    .join('')}<circle r="5" fill="var(--sun)"/><path d="M0 0L14 -14" stroke="var(--sun)" stroke-width="2" stroke-linecap="round"/><circle cx="14" cy="-14" r="2.2" fill="var(--sun)"/></g></svg>`;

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

function toLocalInput(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function presetTime(kind) {
  const d = new Date();
  if (kind === 'tonight') {
    d.setHours(23, 0, 0, 0);
    if (d <= Date.now()) d.setDate(d.getDate() + 1);
  } else if (kind === 'morning') {
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
  } else if (kind === '6h') {
    d.setTime(Date.now() + 6 * 3600e3);
    d.setSeconds(0, 0);
  }
  return d.getTime();
}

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
  document.title = 'Photo Dump — a shared camera for your party';
  const mine = identity.events();
  app.innerHTML = `
  <main class="page home">
    <header class="brand">${HIBISCUS}<span>Photo Dump</span></header>
    <section class="hero">
      <h1>One shared camera<br>for the whole party.</h1>
      <p class="lede">Guests scan a QR code and start shooting — no app, no account.
      Every shot lands in one album, and it all stays hidden until the reveal, like a roll of film.</p>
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
      <div><span class="step">1</span><h3>Create</h3><p>Name your event, pick how many shots each guest gets and when photos develop.</p></div>
      <div><span class="step">2</span><h3>Share</h3><p>Put the QR code on the tables or text the link. Guests just type their name.</p></div>
      <div><span class="step">3</span><h3>Reveal</h3><p>When the time comes, everyone sees the whole album at once and can download it.</p></div>
    </section>
  </main>`;

  $('.join-code').addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = e.target.code.value.trim();
    const code = (raw.match(/\/e\/([a-z0-9]+)/i)?.[1] || raw).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (code) navigate(`/e/${code}`);
  });
}

// ---------- create ----------

function renderCreate() {
  document.title = 'New event · Photo Dump';
  app.innerHTML = `
  <main class="page create">
    <header class="topbar plain"><a href="/" data-link class="icon-btn" aria-label="Back">${icon('left')}</a><h1>New event</h1><span></span></header>
    <form id="create-form" class="card form" autocomplete="off">
      <label class="field"><span>Event name</span>
        <input name="name" required maxlength="80" placeholder="Leilani's Aloha Party" /></label>
      <label class="field"><span>Your name</span>
        <input name="host" required maxlength="40" placeholder="So guests know who took what" /></label>

      <fieldset class="field">
        <legend>When do photos develop?</legend>
        <div class="seg" role="radiogroup">
          <label><input type="radio" name="reveal" value="later" checked /><span>At a set time</span></label>
          <label><input type="radio" name="reveal" value="now" /><span>Right away</span></label>
        </div>
        <div class="reveal-time">
          <input type="datetime-local" name="revealAt" />
          <div class="chips">
            <button type="button" class="chip" data-preset="6h">In 6 hours</button>
            <button type="button" class="chip" data-preset="tonight">Tonight 11pm</button>
            <button type="button" class="chip" data-preset="morning">Tomorrow 9am</button>
          </div>
          <p class="hint">Until then, nobody but you (the host) can see the photos.</p>
        </div>
      </fieldset>

      <fieldset class="field">
        <legend>Shots per guest</legend>
        <div class="seg" role="radiogroup">
          ${[10, 24, 36, 0]
            .map(
              (n) =>
                `<label><input type="radio" name="shots" value="${n}" ${n === 24 ? 'checked' : ''}/><span>${n || '∞'}</span></label>`,
            )
            .join('')}
        </div>
        <p class="hint">A limited roll makes people think before they shoot.</p>
      </fieldset>

      <label class="toggle"><input type="checkbox" name="filmLook" checked />
        <span><b>Film look</b><small>Warm tones, grain and a date stamp on every shot.</small></span></label>
      <label class="toggle"><input type="checkbox" name="allowLibrary" />
        <span><b>Allow camera-roll uploads</b><small>Let guests add photos they already took.</small></span></label>

      <button class="btn primary big" type="submit">Create event</button>
    </form>
  </main>`;

  const form = $('#create-form');
  const timeBox = $('.reveal-time', form);
  form.revealAt.value = toLocalInput(presetTime('morning'));
  form.addEventListener('change', () => {
    timeBox.hidden = form.reveal.value !== 'later';
  });
  $$('[data-preset]', form).forEach((b) =>
    b.addEventListener('click', () => (form.revealAt.value = toLocalInput(presetTime(b.dataset.preset)))),
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', form);
    let revealAt = null;
    if (form.reveal.value === 'later') {
      revealAt = new Date(form.revealAt.value).getTime();
      if (!Number.isFinite(revealAt)) return toast('Pick a reveal time', 'error');
      if (revealAt <= Date.now()) return toast('The reveal time is in the past', 'error');
    }
    btn.disabled = true;
    try {
      const event = await api.createEvent({
        name: form.name.value,
        revealAt,
        shotsPerGuest: Number(form.shots.value),
        filmLook: form.filmLook.checked,
        allowLibrary: form.allowLibrary.checked,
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
  document.title = `${event.name} · Photo Dump`;

  if (!event.me) return renderJoin(event);
  renderEventMain(event);
}

function revealLine(event) {
  if (event.revealed) return 'Photos are developed';
  return `Photos develop ${fmtWhen(event.revealAt)}`;
}

function renderJoin(event) {
  app.innerHTML = `
  <main class="page join">
    <header class="brand small">${HIBISCUS}<span>Photo Dump</span></header>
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
      <p class="hint">${
        event.shotsPerGuest ? `You get <b>${event.shotsPerGuest}</b> shots. ` : ''
      }No app or account needed.</p>
    </section>
  </main>`;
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

  app.innerHTML = `
  <div class="event-shell">
    <header class="topbar">
      <a href="/" data-link class="icon-btn" aria-label="Home">${icon('left')}</a>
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
    </nav>
    <div class="upload-pill" hidden></div>
  </div>`;

  const body = $('.tab-body', app);
  const sub = $('.topbar .sub', app);
  const pill = $('.upload-pill', app);
  const badge = $('.tabs .badge', app);

  function updateHeader() {
    const e = state.event;
    sub.textContent = isRevealed()
      ? `${e.photoCount} photos · ${e.guestCount} guests`
      : `Develops in ${timeUntil(e.revealAt - now())}`;
    badge.hidden = !e.photoCount;
    badge.textContent = e.photoCount > 999 ? '999+' : e.photoCount;
    $('.title h1', app).textContent = e.name;
  }

  function setTab(tab) {
    state.tab = tab;
    $$('.tabs [data-tab]', app).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    const url = new URL(location.href);
    url.searchParams.delete('share');
    if (tab === 'album') url.searchParams.set('tab', 'album');
    else url.searchParams.delete('tab');
    history.replaceState(null, '', url.pathname + url.search);
    document.querySelector('.event-shell').dataset.tab = tab;
    if (tab === 'camera') renderCamera();
    else {
      stopCamera();
      renderAlbum();
      loadPhotos();
    }
  }

  $$('.tabs [data-tab]', app).forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
  $('[data-act=share]', app).addEventListener('click', () => openShare(state.event));
  $('[data-act=settings]', app)?.addEventListener('click', () =>
    openSettings(state.event, (updated) => {
      if (updated === null) return navigate('/', { replace: true });
      state.event = { ...state.event, ...updated };
      updateHeader();
      if (state.tab === 'album') renderAlbum();
      else updateCameraChrome();
      loadPhotos();
    }),
  );

  // ----- uploads -----
  state.queue.addEventListener('change', (e) => {
    const { pending, uploaded, error, retrying } = e.detail;
    if (uploaded) {
      state.shotsUsed = uploaded.shotsUsed;
      state.event.photoCount++;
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
      <div class="vf-wrap"><div class="viewfinder">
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
        <div class="counter" aria-live="polite"></div>
      </div></div>
      <div class="cam-controls">
        <button class="last-shot" data-act="album" aria-label="Open album"></button>
        <button class="shutter" data-act="shoot" aria-label="Take photo"><span></span></button>
        <div class="side">
          <button class="icon-btn dark" data-act="torch" aria-label="Flash" hidden>${icon('bolt')}</button>
          <button class="icon-btn dark" data-act="flip" aria-label="Switch camera">${icon('flip')}</button>
        </div>
      </div>
      <div class="cam-extra">
        <button class="link-btn" data-act="library" hidden>${icon('image')} Add from camera roll</button>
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
    counter.innerHTML =
      left === Infinity ? '<b>∞</b><span>shots</span>' : `<b>${left}</b><span>${left === 1 ? 'shot left' : 'shots left'}</span>`;
    counter.classList.toggle('low', left !== Infinity && left <= 3);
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
                  `<button class="tile" data-i="${i}" aria-label="Photo by ${esc(p.guestName)}"><img src="${esc(
                    photoUrl(e.id, p.thumbUrl),
                  )}" loading="lazy" alt="" /></button>`,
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
      const key = res.photos.map((p) => p.id).join(',');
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
            $('figcaption', m).textContent = `${p.guestName} · ${fmtTime(p.takenAt)}`;
            $('[data-dl]', m).href = photoUrl(eventId, p.fullUrl, { download: true });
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

  // ----- polling, timers, lifecycle -----
  const refreshEvent = async () => {
    try {
      const wasRevealed = isRevealed();
      const e = await api.getEvent(eventId);
      state.event = { ...state.event, ...e };
      if (e.me) state.shotsUsed = e.me.shotsUsed;
      updateHeader();
      if (state.tab === 'album') {
        if (!canSee()) renderAlbum();
        loadPhotos();
      } else updateCameraChrome();
      if (!wasRevealed && isRevealed()) toast('🌺 The photos are developed!');
    } catch {}
  };
  const poll = setInterval(refreshEvent, 15000);
  let wasVisible = canSee();
  const tick = setInterval(() => {
    updateHeader();
    const cd = $('.countdown', body);
    if (cd) cd.textContent = timeUntil(state.event.revealAt - now());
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
    `${justCreated ? '<p class="eyebrow">Your event is ready 🌺</p>' : ''}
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
  w.document.write(`<!doctype html><html><head><title>${esc(event.name)} — table card</title>
  <style>
    @page { margin: 0.5in; }
    body { font-family: Georgia, 'Times New Roman', serif; color: #2b1d14; text-align: center; margin: 0; }
    .card { border: 2px dashed #e0573f; border-radius: 24px; padding: 40px 32px; max-width: 480px; margin: 24px auto; }
    h1 { font-size: 34px; margin: 0 0 6px; }
    p { font-family: system-ui, sans-serif; font-size: 16px; margin: 6px 0; }
    img { width: 260px; height: 260px; margin: 20px auto; display: block; }
    .big { font-size: 22px; font-weight: 700; color: #e0573f; font-family: system-ui, sans-serif; }
    .small { color: #7a6656; font-size: 13px; }
  </style></head><body><div class="card">
    <p class="big">📸 Be our photographer!</p>
    <h1>${esc(event.name)}</h1>
    <p>Scan to open the shared camera — no app needed.</p>
    <img src="${location.origin}/api/events/${esc(event.id)}/qr.svg" onload="setTimeout(()=>print(),200)" />
    ${event.shotsPerGuest ? `<p>You get <b>${event.shotsPerGuest} shots</b>. Make them count!</p>` : ''}
    ${event.revealAt ? `<p>Photos develop ${esc(fmtWhen(event.revealAt))}.</p>` : ''}
    <p class="small">${esc(link)}</p>
  </div></body></html>`);
  w.document.close();
}

function openSettings(event, onSaved) {
  const later = !!event.revealAt;
  openModal(
    `<h2>Event settings</h2>
     <form class="form" autocomplete="off">
      <label class="field"><span>Event name</span><input name="name" required maxlength="80" value="${esc(event.name)}" /></label>
      <fieldset class="field"><legend>Photos develop</legend>
        <div class="seg">
          <label><input type="radio" name="reveal" value="later" ${later ? 'checked' : ''}/><span>At a set time</span></label>
          <label><input type="radio" name="reveal" value="now" ${later ? '' : 'checked'}/><span>Right away</span></label>
        </div>
        <div class="reveal-time" ${later ? '' : 'hidden'}>
          <input type="datetime-local" name="revealAt" value="${toLocalInput(event.revealAt || presetTime('morning'))}" />
        </div>
      </fieldset>
      <fieldset class="field"><legend>Shots per guest</legend>
        <input type="number" name="shots" min="0" max="500" value="${event.shotsPerGuest}" />
        <p class="hint">0 means unlimited. Hosts are never limited.</p>
      </fieldset>
      <label class="toggle"><input type="checkbox" name="filmLook" ${event.filmLook ? 'checked' : ''}/>
        <span><b>Film look</b><small>Applies to new shots.</small></span></label>
      <label class="toggle"><input type="checkbox" name="allowLibrary" ${event.allowLibrary ? 'checked' : ''}/>
        <span><b>Allow camera-roll uploads</b></span></label>
      <div class="row end"><button class="btn primary" type="submit">Save</button></div>
     </form>
     <div class="danger-zone">
       <button class="btn ghost danger-text" data-delete>${icon('trash')} Delete event and all photos</button>
     </div>`,
    {
      onOpen(m, close) {
        const form = $('form', m);
        form.addEventListener('change', () => ($('.reveal-time', form).hidden = form.reveal.value !== 'later'));
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const revealAt = form.reveal.value === 'later' ? new Date(form.revealAt.value).getTime() : null;
          if (form.reveal.value === 'later' && !Number.isFinite(revealAt)) return toast('Pick a reveal time', 'error');
          try {
            const updated = await api.updateEvent(event.id, {
              name: form.name.value,
              revealAt,
              shotsPerGuest: Number(form.shots.value) || 0,
              filmLook: form.filmLook.checked,
              allowLibrary: form.allowLibrary.checked,
            });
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

route();
