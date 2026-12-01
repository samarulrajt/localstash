// Defaults. Users can change both in the side panel → 📱 Phone → Settings.

// Where the phone web app (the `site/app/` folder) is hosted. Deploy `site/` to GitHub Pages
// and put its address here before publishing — see README.
export const DEFAULT_APP_URL = 'https://localstash.vercel.app/app/';

// Handshake relay (ntfy-compatible). Only end-to-end encrypted handshake messages pass through it;
// files go directly between devices. Self-hosters can point this at their own ntfy server.
export const DEFAULT_RELAY = 'https://ntfy.sh';

// STUN only tells each device its own public address so they can find each other. Can be turned off.
export const DEFAULT_STUN = 'stun:stun.l.google.com:19302';

export const isPlaceholderAppUrl = url => !url || url.includes('YOUR-GITHUB-USERNAME');
