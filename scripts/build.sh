#!/usr/bin/env bash
# Copies shared code into the phone app and builds the extension zip for the Chrome Web Store.
set -euo pipefail
cd "$(dirname "$0")/.."
cp extension/lib/p2p.js site/app/p2p.js
cp extension/icons.js site/app/icons.js
cp extension/fonts/*.woff extension/fonts/*.txt site/fonts/
mkdir -p dist
rm -f dist/local-stash-extension.zip
(cd extension && zip -rq ../dist/local-stash-extension.zip . -x '.*')
node scripts/docs.cjs >/dev/null 2>&1 || echo "(skipped docs pages: npm i markdown-it to rebuild them)"
echo "Built dist/local-stash-extension.zip and synced site/app/p2p.js"
