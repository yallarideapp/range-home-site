#!/bin/sh
# macOS: double-click to open the demo in the default browser.
cd "$(dirname "$0")" || exit 1
if [ -f "Demo/Open-demo.html" ]; then open "Demo/Open-demo.html"; else echo "The demo is not built yet. Run UPDATE-PACKAGE.command first."; printf "Press Return to close. "; read -r _; fi
