# Local Stash

**Your files and links, on your devices. Not the cloud.**

[**Add to Chrome**](https://chromewebstore.google.com/detail/local-stash-files-links-n/mgffhhfjepoeblcmdhdjooibelaolakn) · [Website](https://localstash.vercel.app)

![Drop a file into Local Stash, scan the QR code, and it's on your phone](publish-kit/promo/demo.gif)

A Chrome extension (side panel) for stashing files, links and notes. It also includes a phone web app that connects directly over Wi-Fi, and an optional mirror to a real folder. No account, no server storing your data, no analytics.

```
extension/   the Chrome extension (load this folder unpacked, or zip it for the store)
site/        static website for GitHub Pages
  index.html   landing page
  privacy.html privacy policy
  app/         the phone web app (PWA) that the QR code opens
docs/        self-hosting.md: run your own relay, STUN/TURN and phone app
             launch-kit.md: store listing, Product Hunt, Reddit, HN copy
publish-kit/ STORE-SUBMISSION.md (every store form field), CHECKLIST.md, screenshots, promo tiles, store icon
scripts/     build.sh: syncs shared code into the phone app and zips the extension
PRIVACY.md   privacy policy (source of site/privacy.html)
```

## 1. Try it locally (2 minutes)

1. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and pick the `extension` folder.
2. Pin the icon, or press **Alt+Shift+L** to open the panel.

Everything except phone sync works right away.

## 2. Turn on phone sync: host the phone app (free, ~5 minutes)

**Vercel (quickest):** `cd site && npx vercel --prod`, then use `https://<project>.vercel.app/app/` as the phone app address. Cloudflare Pages and Netlify work the same way: upload the `site` folder. GitHub Pages also works, but on a free account the repo has to be public:


The QR code opens a small web page on your phone, so that page needs an HTTPS address. GitHub Pages is free:

1. Create a GitHub repo called `local-stash` and push this whole folder to it.
2. In the repo, go to **Settings → Pages** and set Source to **GitHub Actions**. The included workflow (`.github/workflows/pages.yml`) publishes `site/` on every push.
3. Your phone app is now at `https://<your-username>.github.io/local-stash/app/`.
4. Put that address in `extension/config.js` → `DEFAULT_APP_URL`, so every user gets it by default.
   For yourself you can also paste it in the panel: More → Your own server (advanced).
5. In the panel: 📱 → **Turn on phone sync**, then scan the QR code with your phone camera.
   - Android: tap ⋮ → **Install app**. "Local Stash" then also appears in the **Share** menu of other apps.
   - iPhone: Share → **Add to Home Screen**.

Both devices need to be on the same Wi-Fi (other networks often work too, but not always). Chrome must be running on the computer; the side panel can be closed.

## 3. Publish to the Chrome Web Store

**Everything is ready in `publish-kit/`. Follow `publish-kit/STORE-SUBMISSION.md` field by field.**

1. Run `./scripts/build.sh`. This creates `dist/local-stash-extension.zip`.
2. Register at the [Chrome Web Store developer dashboard](https://chrome.google.com/webstore/devconsole) (one-time $5).
3. Upload the zip, and copy the listing text, permission justifications and privacy answers from `docs/launch-kit.md`.
4. Privacy policy URL: `https://<your-username>.github.io/local-stash/privacy.html`.
5. Make screenshots at 1280×800. The panel opened in a tab (the ⤢ button) looks best.

## Releases

Push a version tag that matches `extension/manifest.json`, and `.github/workflows/release.yml` creates a GitHub release with notes from your commits and the store-ready zip attached:

```
git tag v2.2.0 && git push origin v2.2.0
```

## Website pages

`docs/pages/*.md` are search-friendly guide pages. Run `node scripts/docs.cjs` (also run by `build.sh`) to render them into `site/` with `sitemap.xml` and `robots.txt`, then redeploy.

## Features

- **Stash:** save tab (Alt+Shift+S), drag & drop, paste (screenshots too), right-click page / link / image / text, notes
- **Find:** instant search (`/` or Ctrl+K), `#tag` search, filters (files / images / links / notes / pinned), keyboard navigation
- **Preview:** images, video, audio, PDF, text/code, editable notes. ← → to flip through items.
- **Auto titles and thumbnails:** tab screenshots, image thumbnails, video first frames, site icons; with "page previews" allowed, also page titles and og:images
- **Drag out:** drag a file from the list to your desktop, or a link into a tab
- **Real folder:** `Files/`, `Notes/*.md`, `Links.html` (bookmarks format), plus an index to restore everything after a reinstall
- **Phone sync:** browse, preview and download your stash on your phone; send files, photos, links and notes to the computer; Android share-sheet target
- **Backup file:** export/import a single `.json`

## How phone sync works

```
Computer (extension)                                   Phone (PWA)
  room id + 256-bit key ── shown in QR code ─────────►  scanned by camera
  offscreen document  ◄── AES-GCM-encrypted handshake ─► via ntfy relay (sees only ciphertext, cache=no)
          │
          └────────── direct WebRTC data channel (DTLS) ──────────┘   files, lists, uploads
```

- `extension/lib/p2p.js` is shared by both sides (`build.sh` copies it to `site/app/`). It contains the crypto, the relay client, chunked blob transfer with backpressure, and the offer/answer logic.
- `extension/offscreen.js` hosts the connection whenever sync is on, so the phone can connect while the panel is closed.
- **Self-hosting:** see `docs/self-hosting.md` (also published at `/self-hosting.html`). Settings live in the panel under More → Your own server (advanced): phone app address, relay, STUN and an optional TURN server. Reset to defaults is one click.

## Known limits

- Phone sync needs Chrome running on the computer, and works best on the same Wi-Fi. Some strict networks (office or guest Wi-Fi) block direct connections; adding a TURN server in the settings fixes that (see `docs/self-hosting.md`).
- Very large files (GBs) work but are held in memory during phone transfer.
- The folder mirror updates while the panel (or a Local Stash tab) is open. Items saved with the panel closed are copied the next time it opens.
- After Chrome restarts, Chrome may ask once to re-allow folder access. The panel shows a **Reconnect** button.

## Tests

`tests/e2e.mjs` (run with `npm i -D playwright && npx playwright install chromium && node tests/e2e.mjs`) drives real Chrome with the extension and a second browser acting as the phone, with a local ntfy-compatible relay. It covers saving, search, keyboard, previews, folder mirror, delete and restore, the wipe guard, QR pairing, P2P download, a 3 MB upload checked byte for byte, live list updates, the share target, and confirms the relay only ever saw encrypted messages.

## Licenses

Local Stash code: MIT (see `LICENSE`).
QR generator in `extension/lib/qr.js`: QRCode for JavaScript © 2009 Kazuhiko Arase (MIT), via qrcode-terminal (Apache-2.0).

## If it doesn't connect

| What you see | What to try |
|---|---|
| Phone stuck on "Waiting for…" | Make sure Chrome is open on the computer and phone sync is on. Scan the *latest* QR code, because saving settings makes a new one. |
| "Could not connect directly" | Put both devices on the same Wi-Fi (not mobile data or a guest network). Keep STUN ticked in Settings. |
| Phone shows a Vercel login page | Use the production address, or turn off Vercel Authentication under the project's Settings → Deployment Protection. |
| "Can't reach the network" | ntfy.sh may be blocked on that network; try another Wi-Fi. |
| Office / guest Wi-Fi never connects | Add a TURN server: More → Your own server (advanced). See `docs/self-hosting.md`. |
| Anything else | `chrome://extensions` → Local Stash → **Inspect views: offscreen.html** → Console. On an Android phone connected by USB, open `chrome://inspect` on the computer. |

## Design

The look is called **the pocket**: one loud element, the stitched lemon pocket where you drop things, with everything else kept quiet.

| Token | Value | Used for |
|---|---|---|
| Ink | `#1B1440` | text, the main button inside the pocket |
| Grape | `#5A3BF0` | actions, links, file accents |
| Lemon | `#FFE45C` | the pocket, the QR tag, pins, selection |
| Mint | `#19C39A` | connected |
| Coral | `#E5484D` | delete |
| Paper | `#F5F3FF` | background (dark theme: `#14102A`) |

Type: **Archivo Black** for the wordmark and headings, **DM Sans** for everything else. Both are bundled (`extension/fonts`, `site/fonts`) under the SIL Open Font License.
