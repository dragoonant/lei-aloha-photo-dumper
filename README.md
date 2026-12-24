# Lei Aloha Photo Game — party ice breaker with a shared camera and prize rounds

Guests scan a QR code, type their name, and shoot photos from their phone's browser, with no app or account. Every photo streams live to a **TV screen**, and every photo uploaded during a **prize round** is a chance to win.

## How the game works

- The host taps **Start round 1** on their phone. The default is **4 rounds of 15 minutes**.
- **Rounds are manual by default:** after each round closes, the host draws the winner and taps **Start round 2** when the room is ready. Turn on **Start rounds automatically** (when creating the event, in settings, or on the Prizes tab) to have each round start the moment the last one ends.
- Each photo a guest uploads during a round is one entry, up to **5 per person per round**. Camera-roll photos count too. Entries don't carry over between rounds.
- When a round closes, the host taps **Draw winner** on their phone. The TV plays a 3-second slot-machine reveal with a drumroll that flashes through the names of **everyone who has played** (up to about 135 names), then lands on the winner and shows their winning photo.
- Odds are proportional to entries, and **each prize already won halves a person's odds**: weight = entries × 0.5^(prizes won).
- If the winner isn't around, **Redraw** skips them for that round.
- The host isn't in the draw.
- The host can add rounds mid-party, change the entry cap, or **Reset** the rounds after a practice run.

## The three screens

| Screen | Who | What it does |
|---|---|---|
| **Phone app** `/e/<code>` | Guests | Camera with a live round bar ("Round 2 of 4 · 9:42 · ■■■□□ 3/5 entries"), album, and a "You won!" alert |
| **Prizes tab** | Host | Start rounds, live entrant list, Draw / Redraw, add rounds, reset, link to the TV |
| **TV app** `/tv` | Laptop on HDMI, paired with a private TV code | Full-screen slideshow (new uploads first), round countdown and entry count, join QR, "winner coming up" banner, winner reveal with confetti, winners list |

**Moderation:** in the album viewer the host can **Hide** a photo, which takes it off the TV and out of the draw, or **Disqualify** it, which keeps it on the TV but removes the entry (for old camera-roll photos, say).

### Running the TV

The TV is its own app at **`/tv`**, and guests never see a link to it. On the laptop connected to the TV:

1. Go to `https://<your-site>/tv`.
2. Enter the **TV code** from the host's **Prizes** tab, e.g. `R4A5-SHBZ`. The host can also tap **Copy TV link** and send `/tv/<code>` to the laptop.
3. Click once to go full screen.

The TV shows a QR code and an address guests can type. By default that's `<your-site>/<event code>`, a short link that jumps straight to the event. For something even easier to type, create a link (e.g. with bit.ly) pointing at that address and enter it under **Settings → Short link for the TV**; the TV then shows it instead. Renaming the Railway domain (Settings → Networking) to something like `leialoha.up.railway.app` shortens every link too.

The laptop remembers the pairing across reloads.

**Keys:** **F** toggles full screen, **→** skips to the next photo, **M** mutes or unmutes the sound, **T** plays a quick drumroll test, **E** plays the next Christmas effect, and **Shift+D** disconnects the screen. The screen stays awake, the cursor hides itself, and the app reconnects on its own if the Wi-Fi drops.

**Logos:** the Lei Aloha Photo Game logo (`public/img/lei-aloha.svg`, a flower lei wreath around a camera in a Santa hat) appears on every screen and is the app icon. The Order of the Eastern Star, Hawaii logo appears as "presented by" on the home and join pages, the TV, and the printed table card.

**Christmas theme:** snow falls over the whole screen, lights hang along the top and trees stand in the corners. Each photo change uses one of 8 reveals (star, circle, gift-wrap, curtain, zoom, fade, candy-cane stripes or diamond) together with one of 14 effects, shuffled so each comes round regularly:

- Santa's sleigh flying across
- reindeer popping up
- presents falling
- a forest of trees springing up
- Santa surfing a wave in an aloha shirt and lei
- a toy train full of presents
- a snowman who waves and tips his hat
- a gingerbread parade
- penguins in Santa hats belly-sliding
- ornaments swinging down on strings
- elves peeking in and winking
- a snowball fight
- a plane towing a "Mele Kalikimaka!" banner
- star fireworks

**Sound:** the winner reveal plays a drumroll during the spin, then a cymbal crash, a "ta-da" and sleigh bells. The sounds are generated in the browser, so there are no audio files. Browsers only allow sound after a click on the page, so click **Start TV mode** (or anywhere) once. If sound isn't on yet, the TV shows a small reminder in the corner.

**What the TV code can do:** it only reads the slideshow feed, with no host powers. If it leaks, the host taps **New code**, and any screen using the old code drops back to the pairing screen.

## Lost the host link?

The host controls live in the browser that created the event. To get them on another phone (or after clearing the browser):

- **From the host's phone:** Share → **Host link** → Copy, and open that link on the other device.
- **If no device has it:** in Railway, add a variable `ADMIN_KEY` set to a long secret (12+ characters), click **Deploy**, then open `https://<your-site>/admin`, enter the key, and tap **Open as host** next to your event. Without `ADMIN_KEY`, `/admin` is turned off.

## Other features

- **In-browser camera:** a 3:4 viewfinder as wide as the phone, with the round bar and shutter floating over it on short screens. Held sideways, it switches to a 4:3 landscape frame that fills the screen height, with the tabs as a rail on the left and the shutter on the right, and saves landscape photos; front/back switch, torch on supported phones. Pinch and double-tap zoom are turned off so the page stays put. An optional film look adds warm tones, grain and a date stamp.
- **Unreliable Wi-Fi:** uploads queue and retry. Note that a photo counts toward the round in which the server *receives* it.
- **Invites:** QR code, short code, share sheet, or a printable table card (Share → Print table card). The card prints two pages: the QR code and address on the front, and a "How to play" guide on the back (game rules, using the camera, saving photos from the album, troubleshooting).
- **Album:** filter by person, full-screen viewer, and download everything as a `.zip`.
- **Legacy features** still in the API: shot limits and "develop later" reveal times. The prize-round setup turns them off by default because the TV needs photos visible immediately.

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
| `DATA_DIR`   | `./data` | Where the SQLite DB and photos are stored. Put this on a persistent disk. On Railway the attached volume's path (`RAILWAY_VOLUME_MOUNT_PATH`) is used automatically. |
| `PUBLIC_URL` | (auto)   | Base URL for QR codes, e.g. `https://photos.example.com`. Normally unnecessary: the QR uses whatever address the page was opened on. |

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
public/tv.html     TV app at /tv (+ tv.css, js/tv.js)
  js/xmas.js       Christmas decorations, snow and transition effects (inline SVG)
  js/sfx.js        synthesized drumroll, crash, ta-da and sleigh bells (Web Audio)
  img/             Lei Aloha logo (SVG), OES logo and app icons
server.js          Express API + SPA
contest.js         prize-round rules: round timing, entry caps, weighted draw
db.js              SQLite schema + queries
test/              node:test API tests
```

- **No accounts.** Creating an event returns a secret host token. Joining as a guest returns a guest token. Both are kept in the browser's `localStorage`. The host link (`/e/<code>#host=<token>`) carries the token in the URL fragment, so it never reaches server logs.
- **Images are processed on the phone.** Each shot is cropped, resized to at most 2048 px, run through the optional film look, and encoded as a JPEG plus a 480 px thumbnail before upload. The server only stores files, so it needs no native image libraries.
- **The reveal is enforced on the server.** Photo lists and image files are only served after `reveal_at`, or to the host.
- **The draw runs on the server** with a cryptographic RNG, and the result is stored. The TV and phones learn about it by polling (every 2.5 s on the TV, 6 s on phones). Each draw records the winner's entries and their chance at that moment.
- **Rounds are time windows** that start when the host taps Start (or, in automatic mode, when the previous round ends). The server stores each round's start time. Each photo is tagged with its round when it arrives, so round length is locked once the rounds start, and photos taken between rounds aren't entries.

## Not built yet / ideas

- Real-time updates over WebSockets (it currently polls)
- Sound effects (drumroll) for the TV reveal
- Video clips, reactions and comments on photos
- Cloud object storage (S3/R2) instead of local disk, for large events
- Guest moderation (removing a guest) and an event password
