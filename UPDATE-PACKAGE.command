#!/bin/sh
# macOS: double-click to rebuild the demo, the archives and the delivery folder.
cd "$(dirname "$0")/Source" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 18 or newer is needed: https://nodejs.org"
  printf "Press Return to close. "; read -r _
  exit 1
fi
if [ ! -d node_modules ]; then npm install || { printf "Press Return to close. "; read -r _; exit 1; }; fi
node tools/package-store.mjs
status=$?
printf "\nPress Return to close. "; read -r _
exit $status
