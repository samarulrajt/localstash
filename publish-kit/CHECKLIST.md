# Publish checklist

Tick these off in order.

## Before submitting
- [ ] Tested phone sync with my real phone (connect, download a file, send a photo back)
- [ ] Put my name in `LICENSE` (replace `[YOUR NAME]`)
- [ ] Pushed the code to a **public** GitHub repo (backs up the "open source" promise; gives a Support URL)
- [ ] `https://localstash.vercel.app/privacy.html` opens
- [ ] Ran `./scripts/build.sh` → `dist/local-stash-extension.zip` is fresh

## Chrome Web Store (follow STORE-SUBMISSION.md)
- [ ] Developer account created, $5 paid, contact email verified
- [ ] Uploaded `dist/local-stash-extension.zip`
- [ ] Store listing: description, category, 5 screenshots, 2 promo tiles, homepage and support URLs
- [ ] Privacy tab: single purpose, 8 permission justifications + host permission, remote code "No", no data collected, 3 certifications, privacy policy URL
- [ ] Distribution: free, public, all regions
- [ ] Submitted for review

## While waiting for review
- [ ] Recorded a 10-second demo (drop file → scan QR → it's on the phone)
- [ ] Drafted the Reddit and Product Hunt posts from `docs/launch-kit.md`

## After approval
- [ ] Store link added to the "Add to Chrome" button in `site/index.html`, then `npx vercel --prod`
- [ ] Posted on r/privacy and r/selfhosted
- [ ] Launched on Product Hunt
- [ ] Replied to every comment; saved feature requests to a list
