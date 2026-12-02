# Photo Dump — a shared disposable camera for your party

A mobile web app in the spirit of the iPhone app *Photo Dump: Shared Camera*. A host creates an event and shares a QR code. Guests open it in their phone's browser and type their name, with no app or account. Then they shoot with a limited "roll." Every photo lands in one shared album, which stays hidden ("developing") until the reveal time.

## Features

- **Create an event** with a name, a reveal time (or "right away"), shots per guest (10 / 24 / 36 / unlimited), an optional film look, and optional camera-roll uploads.
- **Invite** guests with a QR code, a short code (e.g. `k7m2qx`), a copyable link, the native share sheet, or a printable table card.
- **In-browser camera**: live 3:4 viewfinder, front/back switch, torch where the phone supports it, a film-style shots-left counter, and shutter flash.
- **Film look** (optional): warm tones, grain, a vignette and an orange date stamp, baked into the photo.
- **Developing**: before the reveal, guests see only a countdown and counts. The server refuses to serve photo files to them. The host can preview everything.
- **Album**: filter by photographer, full-screen viewer with swipe, save single photos, and download everything as a `.zip`.
- **Host tools**: rename the event, change the reveal time or reveal now, change limits, delete photos, delete the event. A private host link lets you manage from another device.
- **Unreliable Wi-Fi**: uploads queue in the background and retry with backoff, and the app warns before you close the tab with shots still pending.

## Running it

Requires Node.js 22.13 or newer (it uses Node's built-in SQLite).

```bash
npm install
npm start          # http://localhost:3000
npm test           # API tests
```

| Env var      | Default  | Purpose |
|--------------|----------|---------|
| `PORT`       | `3000`   | HTTP port |
| `DATA_DIR`   | `./data` | Where the SQLite DB and photos are stored. Put this on a persistent disk. |
| `PUBLIC_URL` | (auto)   | Base URL used in QR codes, e.g. `https://photos.example.com`. Set it when running behind a proxy. |

### Testing on your phone

Browsers only allow the live camera on **HTTPS** (or `localhost`). Over plain `http://192.168.x.x:3000` the app falls back to the phone's native camera through a file picker. That works, but you lose the in-app viewfinder. To test properly, put it behind HTTPS, for example with `npx cloudflared tunnel --url http://localhost:3000` or by deploying it.

### Deploying

Any host that runs a Node server with a persistent disk will work, such as Fly.io, Render, Railway or a small VPS. A `Dockerfile` is included. Mount a volume at `/data`.

```bash
docker build -t photo-dump .
docker run -p 3000:3000 -v photodump-data:/data photo-dump
```

## How it works

```
public/            static, no build step
  index.html
  styles.css
  js/app.js        routing + all screens
  js/camera.js     getUserMedia viewfinder
  js/imaging.js    crop/resize, film look, JPEG + thumbnail encoding
  js/api.js        API client, local identity, upload queue
server.js          Express API + SPA
db.js              SQLite schema + queries
test/              node:test API tests
```

- **No accounts.** Creating an event returns a secret host token. Joining as a guest returns a guest token. Both are kept in the browser's `localStorage`. The host link (`/e/<code>#host=<token>`) carries the token in the URL fragment, so it never reaches server logs.
- **Images are processed on the phone.** Each shot is cropped, resized to at most 2048 px, run through the optional film look, and encoded as a JPEG plus a 480 px thumbnail before upload. The server only stores files, so it needs no native image libraries.
- **The reveal is enforced on the server.** Photo lists and image files are only served after `reveal_at`, or to the host.
- **Shot limits are enforced on the server** inside a transaction. Deleting a photo frees that shot.

## Not built yet / ideas

- Real-time updates over WebSockets (it currently polls every 15 seconds)
- Push or email notification at reveal time
- Video clips, reactions and comments on photos
- Cloud object storage (S3/R2) instead of local disk, for large events
- Guest moderation (removing a guest) and an event password
