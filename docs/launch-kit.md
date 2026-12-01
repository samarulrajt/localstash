# Launch kit

Copy ready for the Chrome Web Store, Product Hunt, Reddit and Hacker News. Replace `links` before posting.

---

## Chrome Web Store listing

**Name:** Local Stash: files & links, no cloud

**Summary (max 132 characters):**
> Stash files, links & notes on your own computer and phone. No cloud, no account. Your files never leave your devices.

**Category:** Productivity → Tools

**Description:**

> **Your files and links, on your devices. Not the cloud.**
>
> Local Stash is a side panel where you drop anything you want to keep handy: files, screenshots, links, text snippets. Pick them up whenever you need them.
>
> 🔒 **Your files never leave your devices.** No account, no servers storing your stuff, no analytics.
>
> **STASH ANYTHING**
> • Drag & drop files, or paste screenshots with Ctrl+V
> • Save the current tab with Alt+Shift+S
> • Right-click any page, link, image or selected text → Stash
>
> **📱 PHONE SYNC OVER YOUR WI-FI**
> • Scan a QR code and your stash appears on your phone (Android & iPhone, no app store)
> • Download files to your phone, and send photos and links back to your computer
> • Direct device-to-device connection with end-to-end encryption
>
> **📁 REAL FILES IN A REAL FOLDER**
> • Optionally mirror everything into a folder you choose: files, notes as Markdown, links as a bookmarks file
> • Reinstall or switch computers and restore everything
>
> **⚡ FAST**
> • Instant search and #tags · thumbnails · previews for images, PDF, video, audio and text
> • Keyboard first: / to search, ↑↓ Enter, Space to preview
>
> **Open source.** Read every line: `https://github.com/YOUR-USERNAME/local-stash`
> Privacy policy: `https://localstash.vercel.app/privacy.html`

**Single purpose (store form):** Save files, links and notes locally and retrieve them later, on the computer or on the user's own phone.

**Permission justifications (store form):**
- *storage / unlimitedStorage*: stores the user's stashed files, links and notes locally, including large files.
- *sidePanel*: the main interface is a side panel.
- *contextMenus*: "Stash this page/link/image/text" right-click actions.
- *tabs / activeTab*: reads the title and URL of the tab the user chooses to save, and captures a thumbnail of it.
- *offscreen*: hosts the WebRTC peer-to-peer connection to the user's phone (not possible in a service worker).
- *favicon*: shows site icons for saved links from Chrome's local favicon cache.
- *optional host permissions*: requested only if the user enables page previews (title/image of saved links) or full-image saving.

**Data usage disclosure:** Does not collect any user data. (Tick none of the data types.) Remote code: No.

**Screenshots to make (1280×800):** 1) panel with mixed items + thumbnails, 2) phone sync QR + phone screenshot side by side, 3) folder in File Explorer/Finder, 4) image preview, 5) the privacy promise sheet.

---

## Product Hunt

**Tagline (max 60):** Your files & links, stashed on your devices, not the cloud

**Description:**
> Local Stash is a Chrome side panel for files, links and notes, with no account and no cloud. Scan a QR code to see your stash on your phone over your own Wi-Fi, and mirror everything to a real folder so nothing is ever lost.

**Topics:** Productivity, Privacy, Chrome Extensions, Open Source

**Maker's first comment:**
> Hey Product Hunt 👋
>
> I kept emailing files and links to myself just to move them between my laptop and phone. Every tool that solves this wants an account and uploads everything to its servers.
>
> So I built **Local Stash**:
> • A side panel where you drop files, save tabs and clip text
> • 📱 Scan a QR code and your phone connects **directly** over Wi-Fi (WebRTC, end-to-end encrypted). Send photos back the same way.
> • 📁 Optionally mirrors everything into a normal folder, so it survives reinstalls
> • No account, no analytics. It's open source.
>
> The one honest caveat: phones and computers need a tiny encrypted "handshake" to find each other. It goes through an ntfy relay, which can't read it, and self-hosters can use their own.
>
> I'd love feedback, especially what you'd want next (multiple computers? Firefox?).

---

## Reddit

Read each sub's self-promotion rules first. Post as a maker, reply to every comment, and don't cross-post the same day.

### r/privacy (discussion angle, no hard sell)
**Title:** I built a "send to self" tool where files never touch a server. Looking for feedback on the design.
> Moving a file from laptop to phone usually means Gmail/Drive/Telegram, so a copy ends up on someone's server.
>
> I made a browser extension + phone web app that does it directly: the computer shows a QR code with a random 256-bit key, both devices exchange an AES-GCM-encrypted WebRTC handshake via an ntfy relay (relay only sees ciphertext, messages not cached), then files go over a direct DTLS connection on your LAN. No accounts, no analytics, open source.
>
> Where I'd love critique: the relay still sees IPs and timing, and STUN (Google's by default, can be turned off) sees your IP. Is that an acceptable trade-off, and what would you change? `https://github.com/YOUR-USERNAME/local-stash`

### r/selfhosted
**Title:** Local Stash: browser stash + phone sync that runs on your own ntfy, STUN and TURN
> Files, links and notes in a Chrome side panel, stored locally and optionally mirrored to a real folder (which you can Syncthing wherever). Phone sync is P2P WebRTC; signaling goes through any ntfy-compatible server, so point it at yours, add your own coturn for STUN/TURN, and host the static phone app anywhere. Guide: https://localstash.vercel.app/self-hosting.html `https://github.com/YOUR-USERNAME/local-stash`

### r/chrome_extensions / r/SideProject
**Title:** I made a Chrome extension that stashes files & links locally and syncs to your phone over Wi-Fi (no cloud)
> (Short version of the Product Hunt comment + a GIF of drag-in → scan QR → download on phone.)

---

## Show HN

**Title:** Show HN: Local Stash: files and links in your browser, synced to your phone P2P

> Chrome extension + PWA. Stash lives in IndexedDB (optionally mirrored to a folder via the File System Access API). Phone pairing is a QR code carrying a room id and a 256-bit key; the WebRTC offer/answer/ICE is AES-GCM-encrypted and relayed through ntfy (configurable); data flows over an RTCDataChannel with chunking and backpressure. The host runs in an offscreen document so the phone can connect while the panel is closed. No build step, about 1.5k lines of vanilla JS. `https://github.com/YOUR-USERNAME/local-stash`

---

## Pricing idea (later)

Keep everything above free until people actually use it. If they do, consider a one-time **Pro** (~₹399 / $7 on Gumroad) for things like: multiple computers in one pairing, automatic scheduled backups, sync history, and custom themes. People who care about privacy usually prefer paying once to a subscription.
