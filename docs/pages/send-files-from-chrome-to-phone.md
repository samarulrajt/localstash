---
title: Send files from Chrome to your phone without the cloud
description: Move files, photos and links from Chrome on your computer to your phone over your own Wi-Fi. No email, no upload, no account.
---
# Send files from Chrome to your phone without the cloud

The usual ways to get a file from your computer to your phone all go through someone else's server: emailing it to yourself, a chat app, or a cloud drive. Each one leaves a copy of your file somewhere you don't control, and most need an account.

Local Stash sends it directly. Your computer and phone connect to each other over your Wi-Fi, and the file goes straight from one to the other.

## How to do it

1. Install [Local Stash from the Chrome Web Store](STORE). It's free.
2. Drop the file into the yellow pocket in the side panel, or press Ctrl+V to paste a screenshot.
3. Tap the phone icon in the panel. A QR code appears.
4. Scan the code with your phone's camera. Your stash opens in the phone's browser.
5. Tap the file to download it to your phone.

The next time, the phone remembers the pairing: open the page again and your stash is there. To send something the other way, tap **Choose photos or files** on the phone, and it lands in the panel on your computer.

## Why it's private

- The QR code holds a random 256-bit key that exists only on your two devices.
- The devices find each other with a short handshake through a relay, encrypted with that key. The relay can't read it and doesn't store it.
- The file itself travels over a direct, encrypted connection between the devices. It never passes through any server.

Read the full [privacy policy](privacy.html), or run every part on your own servers with the [self-hosting guide](self-hosting.html).

## Good to know

- Both devices work best on the same Wi-Fi network. Office and guest networks sometimes block direct connections; a TURN server fixes that.
- Chrome needs to be open on the computer. The side panel can be closed.
- It works with Android and iPhone, in the phone's normal browser. No app store needed.
