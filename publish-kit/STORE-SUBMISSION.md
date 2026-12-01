# Chrome Web Store submission: copy and paste

Everything below follows the order of the Chrome Web Store developer dashboard.
Files referred to are in this `publish-kit` folder.

---

## 0. Before you start (one time)

1. Go to **https://chrome.google.com/webstore/devconsole** and sign in with the Google account you want to publish under.
2. Pay the **one-time $5 registration fee**.
3. **Account tab:**
   - **Contact email:** add it and verify it. You can't publish until it's verified.
   - **Publisher name:** `Local Stash` (or your own name).
   - **Trader / non-trader:** choose **Non-trader** while the extension is free and you aren't selling anything. If you add a paid Pro version later, switch to Trader.

---

## 1. Package

Click **New item** and upload: **`dist/local-stash-extension.zip`**

(Name, summary and icon are read from the zip automatically.)

---

## 2. Store listing tab

**Description** (paste everything between the lines):

---
**Your files and links, on your devices. Not the cloud.**

Local Stash is a side panel where you drop anything you want to keep handy: files, screenshots, links, text snippets and notes. Pick them up whenever you need them, on your computer or your phone.

🔒 YOUR FILES NEVER LEAVE YOUR DEVICES
No account. No servers storing your stuff. No analytics or tracking. Open source.

📎 STASH ANYTHING
• Drag & drop files, or paste screenshots with Ctrl+V
• Save the current tab with Alt+Shift+S
• Right-click any page, link, image or selected text → Stash
• Quick notes, tags and pins

📱 PHONE SYNC OVER YOUR WI-FI
• Scan a QR code and your stash appears on your phone (Android & iPhone, no app store needed)
• Download files to your phone, and send photos and links back to your computer
• Devices connect directly, with end-to-end encryption
• Android: install the phone app and "Local Stash" appears in your Share menu

📁 REAL FILES IN A REAL FOLDER
• Optionally mirror everything into a folder you choose: files with their real names, notes as Markdown, links as a bookmarks file
• Reinstall or switch computers and restore everything

⚡ FAST TO FIND
• Instant search and #tags
• Thumbnails, plus previews for images, PDFs, video, audio and text
• Keyboard first: / to search, ↑↓ Enter to open, Space to preview
• Open the stash in a full tab with one click

💾 YOURS TO TAKE ANYWHERE
• Export and import everything as one backup file

🖥 RUN IT ON YOUR OWN SERVERS (OPTIONAL)
• Point phone sync at your own relay, STUN and TURN servers
• Guide: https://localstash.vercel.app/self-hosting.html

HOW PHONE SYNC STAYS PRIVATE
Your computer creates a random 256-bit key that exists only in the QR code. The two devices exchange a short encrypted handshake through a relay that can't read it, then connect directly. Your files never pass through any server.

Privacy policy: https://localstash.vercel.app/privacy.html
Website: https://localstash.vercel.app
---

| Field | Value |
|---|---|
| **Category** | Productivity → **Tools** |
| **Language** | English |
| **Store icon** (128×128) | `store-icon-128.png` |
| **Global promo video** | Leave empty for now (optional; add a YouTube link of your 10-second demo later) |
| **Screenshots** (upload in this order) | `screenshots/screenshot-1-stash.png` → `-2-phone-sync` → `-3-folder` → `-4-preview` → `-5-privacy` |
| **Small promo tile** (440×280) | `promo/promo-small-440x280.png` |
| **Marquee promo tile** (1400×560) | `promo/promo-marquee-1400x560.png` |
| **Official URL** | Leave as "None" (needs domain verification in Google Search Console; optional) |
| **Homepage URL** | `https://localstash.vercel.app` |
| **Support URL** | Your public GitHub repo's issues page, e.g. `https://github.com/YOUR-USERNAME/local-stash/issues`, or a `mailto:` address |
| **Mature content** | **No** |

All images are 24-bit PNG with no transparency, at the exact sizes the store requires.

---

## 3. Privacy tab

**Single purpose description:**
```
Local Stash lets users save files, links and notes on their own computer and retrieve them later, in the browser or on their own phone over a direct connection.
```

**Permission justifications** (one box per permission):

| Permission | Paste this |
|---|---|
| `unlimitedStorage` | The extension stores the user's stashed files, links, notes and settings in IndexedDB on the user's computer. Users stash their own photos, PDFs, videos and archives, which can exceed the default IndexedDB quota, and without this permission Chrome may evict the data when disk space is low. Nothing is sent to the developer. |
| `sidePanel` | The extension's main interface is a side panel showing the user's stash next to the page they are viewing. |
| `contextMenus` | Adds right-click actions: "Stash this page", "Stash this link", "Stash this image" and "Stash selected text as a note". |
| `tabs` | Reads the title and address of the tab the user chooses to save, so saved links have a readable title. |
| `activeTab` | Captures a small thumbnail of the current tab when the user saves it with the shortcut or right-click menu. |
| `offscreen` | Hosts the WebRTC connection between the user's computer and their own phone. WebRTC is not available in service workers, so an offscreen document keeps the connection open while the side panel is closed. |
| `favicon` | Shows website icons next to saved links, read from Chrome's local favicon cache with no network request. |
| **Host permission** (optional `<all_urls>`) | Requested only if the user turns on "page previews" in settings. It is then used to fetch the title and preview image of pages the user saves, and to download the full image when the user stashes an image. Never requested at install. |

**Are you using remote code?** → **No, I am not using remote code.**

**Data usage: what user data do you plan to collect?** → Tick **nothing**. The extension does not collect or transmit user data to the developer or any third party.

**Certify all three statements** (tick all):
- ☑ I do not sell or transfer user data to third parties, outside of the approved use cases
- ☑ I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- ☑ I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:**
```
https://localstash.vercel.app/privacy.html
```

---

## 4. Distribution tab

| Field | Value |
|---|---|
| **Payments** | Free of charge |
| **Visibility** | **Public** (or "Unlisted" if you want to test with friends via the link first) |
| **Regions** | All regions |

---

## 5. Submit

Click **Submit for review**.
- Review usually takes a few days. The first submission, and extensions with broad permissions, can take longer.
- If it's rejected, the email says which rule. Most first-time rejections are about a permission justification. Send me the email and I'll fix it.
- **Tip:** in the submit dialog, untick "Publish automatically after review" if you want to choose your launch day yourself.

---

## 6. After approval

1. Copy your store link (`https://chromewebstore.google.com/detail/...`).
2. Put it in `site/index.html`: find `href="#"` on the **"Add to Chrome"** button and replace `#`.
3. Run `cd site && npx vercel --prod`.
4. Launch: Reddit (r/privacy and r/selfhosted first), then Product Hunt. The copy is in `docs/launch-kit.md`.

## Updating later

Change the code → raise `"version"` in `extension/manifest.json` (e.g. 2.0.3 → 2.0.4) → `./scripts/build.sh` → in the dashboard, go to **Package → Upload new package** → submit.
