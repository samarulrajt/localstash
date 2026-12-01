# Local Stash v2.1.0: start here

This is the **final version**. Delete any older Local Stash zips or folders you have.

```
local-stash/
├── extension/   ← the Chrome extension (load THIS folder in Chrome)
├── site/        ← the phone app + website (upload THIS folder to Vercel)
├── dist/        ← local-stash-extension.zip, ready for the Chrome Web Store
├── publish-kit/ ← everything for the Chrome Web Store (start with CHECKLIST.md)
├── docs/        ← self-hosting.md, launch-kit.md (Product Hunt, Reddit posts)
├── tests/       ← automated end-to-end tests
├── README.md    ← full details
└── PRIVACY.md   ← privacy policy
```

## Step 1: Install the extension (1 minute)

1. If Local Stash is already in Chrome, open `chrome://extensions` and click **Remove** on the old one.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the **`extension`** folder (the one with `manifest.json` inside).
4. Pin the icon. Click it, or press **Alt+Shift+L**, to open the panel.

## Step 2: Put the phone app online with Vercel (2 minutes)

```
cd local-stash/site
npx vercel --prod
```
Answer: log in → `Y` → your account → **link to your existing `localstash` project** → `./` → `N`.
(Redeploy whenever `site/` changes: this version has a new design and a self-hosting page.)
It prints an address like `https://local-stash.vercel.app`.

Check it: open `https://local-stash.vercel.app/app/` on your phone. You should see **"Scan to connect"**.

## Step 3: Connect your phone

1. In the panel, tap **📱 → Turn on phone sync**.
2. Open **Settings**, paste `https://YOUR-ADDRESS.vercel.app/app/` into **Phone app address**, and click **Save settings**.
3. With the phone and computer on the **same Wi-Fi**, scan the QR code with your phone camera.
4. Test it: download a file on the phone, then send a photo from the phone to the computer.

## Step 4: default address (already done)

`extension/config.js` is already set to `https://localstash.vercel.app/app/`, so new users get a working QR code with no setup.
If you change the code, run `./scripts/build.sh` to rebuild `dist/local-stash-extension.zip`, and upload that zip to the Chrome Web Store.
Privacy policy URL for the store: `https://localstash.vercel.app/privacy.html`.

Problems? See "If it doesn't connect" in README.md.

## Step 5: Publish

Open `publish-kit/CHECKLIST.md` and follow it. `publish-kit/STORE-SUBMISSION.md` has every store field ready to copy and paste.
