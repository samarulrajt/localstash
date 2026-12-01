# Local Stash Privacy Policy

_Last updated: 1 December 2026_

**Short version: your files never leave your devices. We don't have servers that store your data, we don't have accounts, and we don't collect analytics.**

## What Local Stash stores, and where

| What | Where it lives |
|---|---|
| Files, links, notes, tags, thumbnails | In your browser's local storage (IndexedDB) on your computer |
| Optional folder copy | In a folder on your computer that **you** choose |
| Phone list cache | In your phone browser's local storage, so the list shows while offline |
| Settings and pairing key | In your browser on your computer, and in your phone browser after you scan the QR code |

None of this is sent to the developer or to any third party.

## Network connections the extension makes

Local Stash works fully offline. It only connects to the network in these cases, and only after you turn the feature on:

1. **Phone sync (off by default).**
   - **Handshake relay** (default `ntfy.sh`, which you can change to your own server). Your phone and computer exchange a short WebRTC handshake through it. Every message is **end-to-end encrypted (AES-256-GCM)** with a key that exists only in your QR code. The relay can't read it, and messages are sent with "do not store" flags. Like any server, the relay can see your IP address and when you connect.
   - **STUN server** (default `stun.l.google.com`, which you can turn off). It only tells each device its own public network address so the two can find each other. It sees your IP address, nothing else.
   - **The connection itself** is direct, device to device, encrypted by WebRTC (DTLS). Files, links and notes travel only over this connection.
   - **The phone app** is a static web page (for example on GitHub Pages). Loading it is a normal web request. Your stash is never sent to the page's host.
2. **Page previews (off by default).** If you choose "Allow page previews", the extension fetches pages you save to read their title and preview image. That request goes straight from your computer to that website, without cookies.
3. **Saving an image** from a web page downloads that image from the site it's on.

## What we never do

- No accounts, no sign-in
- No analytics, telemetry, tracking or ads
- No selling or sharing of data
- No remote code. Everything that runs is in the extension package.

## Permissions and why

| Permission | Why |
|---|---|
| `unlimitedStorage` | Keep your stash on your computer (in the browser's IndexedDB), including large files |
| `sidePanel` | Show the stash beside the page |
| `contextMenus` | Right-click → "Stash this page / link / image / text" |
| `tabs`, `activeTab` | Read the title and address of the tab you choose to save, and take its thumbnail |
| `offscreen` | Keep the direct phone connection open while the panel is closed (WebRTC can't run in a background worker) |
| `favicon` | Show site icons for saved links from Chrome's own cache, with no network request |
| Optional: access to sites | Only if you enable page previews or saving full images |

## Deleting your data

Delete single items, or use ⋯ → "Delete everything". Uninstalling the extension deletes the browser copy. Your folder copy (if any) is yours to delete. On your phone, use ⋯ → "Unpair this phone".

## Contact

Questions: open an issue on the project's GitHub page or email the address on the Chrome Web Store listing.
