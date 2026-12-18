// API client + local identity storage + background upload queue.

const LS = {
  get(key, fallback = null) {
    try {
      const v = localStorage.getItem(key);
      return v == null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  },
  del(key) {
    try {
      localStorage.removeItem(key);
    } catch {}
  },
};

export const identity = {
  host: (eventId) => LS.get(`pd:host:${eventId}`),
  setHost: (eventId, token) => LS.set(`pd:host:${eventId}`, token),
  guest: (eventId) => LS.get(`pd:guest:${eventId}`),
  setGuest: (eventId, guest) => LS.set(`pd:guest:${eventId}`, guest),
  forget(eventId) {
    LS.del(`pd:host:${eventId}`);
    LS.del(`pd:guest:${eventId}`);
    LS.set('pd:events', identity.events().filter((e) => e.id !== eventId));
  },
  events: () => LS.get('pd:events', []),
  remember(event) {
    const list = identity.events().filter((e) => e.id !== event.id);
    list.unshift({ id: event.id, name: event.name, at: Date.now() });
    LS.set('pd:events', list.slice(0, 20));
  },
};

function headers(eventId, extra = {}) {
  const h = { ...extra };
  const host = identity.host(eventId);
  const guest = identity.guest(eventId);
  if (host) h['X-Host-Token'] = host;
  if (guest) h['X-Guest-Token'] = guest.token;
  return h;
}

async function request(method, url, { eventId, body, form } = {}) {
  const init = { method, headers: headers(eventId) };
  if (form) init.body = form;
  else if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const res = await fetch(url, init);
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  createEvent: (body) => request('POST', '/api/events', { body }),
  getEvent: (id) => request('GET', `/api/events/${id}`, { eventId: id }),
  updateEvent: (id, body) => request('PATCH', `/api/events/${id}`, { eventId: id, body }),
  deleteEvent: (id) => request('DELETE', `/api/events/${id}`, { eventId: id }),
  join: (id, name) => request('POST', `/api/events/${id}/guests`, { eventId: id, body: { name } }),
  rename: (id, name) => request('PATCH', `/api/events/${id}/guests/me`, { eventId: id, body: { name } }),
  photos: (id) => request('GET', `/api/events/${id}/photos`, { eventId: id }),
  deletePhoto: (id, photoId) => request('DELETE', `/api/events/${id}/photos/${photoId}`, { eventId: id }),
  moderatePhoto: (id, photoId, flags) =>
    request('PATCH', `/api/events/${id}/photos/${photoId}`, { eventId: id, body: flags }),
  startContest: (id) => request('POST', `/api/events/${id}/contest/start`, { eventId: id, body: {} }),
  newTvCode: (id) => request('POST', `/api/events/${id}/tv-code`, { eventId: id, body: {} }),
  resetContest: (id) => request('POST', `/api/events/${id}/contest/reset`, { eventId: id, body: {} }),
  draw: (id, round, redraw = false) =>
    request('POST', `/api/events/${id}/rounds/${round}/draw`, { eventId: id, body: { redraw } }),
  uploadPhoto(id, { photo, thumb, width, height, takenAt, source }) {
    const form = new FormData();
    form.append('width', width);
    form.append('height', height);
    form.append('takenAt', takenAt);
    form.append('source', source);
    form.append('photo', photo, 'photo.jpg');
    form.append('thumb', thumb, 'thumb.jpg');
    return request('POST', `/api/events/${id}/photos`, { eventId: id, form });
  },
};

/** Image URL helper: hosts can see photos before the reveal via ?h=token. */
export function photoUrl(eventId, url, { download = false } = {}) {
  const params = new URLSearchParams();
  const host = identity.host(eventId);
  if (host) params.set('h', host);
  if (download) params.set('download', '1');
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

/**
 * Sequential upload queue with retry/backoff so a flaky party Wi-Fi doesn't eat shots.
 * Emits 'change' events with {pending, failed}.
 */
export class UploadQueue extends EventTarget {
  constructor(eventId) {
    super();
    this.eventId = eventId;
    this.items = [];
    this.running = false;
  }
  get pending() {
    return this.items.length;
  }
  add(item) {
    this.items.push({ ...item, attempts: 0 });
    this.emit();
    this.run();
  }
  emit(detail = {}) {
    this.dispatchEvent(new CustomEvent('change', { detail: { pending: this.pending, ...detail } }));
  }
  async run() {
    if (this.running) return;
    this.running = true;
    while (this.items.length) {
      const item = this.items[0];
      try {
        const res = await api.uploadPhoto(this.eventId, item);
        this.items.shift();
        this.emit({ uploaded: res });
      } catch (err) {
        // 4xx (except timeout/rate limits) won't succeed on retry: drop and report.
        if (err.status && err.status < 500 && err.status !== 408 && err.status !== 429) {
          this.items.shift();
          this.emit({ error: err });
          continue;
        }
        item.attempts++;
        this.emit({ retrying: true });
        await new Promise((r) => setTimeout(r, Math.min(30000, 1000 * 2 ** item.attempts)));
      }
    }
    this.running = false;
  }
}
