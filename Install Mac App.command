#!/bin/bash
# Double-click to put Record Shop in your Applications folder and open it.
cd "$(dirname "$0")" || exit 1
SRC="Record Shop.app"; DEST="/Applications/Record Shop.app"; DATA="$HOME/.crate-digger"
printf '\033]0;Install Record Shop\007'
fail() {
  echo; echo "It didn't work: $1"
  echo "Copy everything in this window and send it to Claude."; echo
  read -r -p "Press Return to close."
  exit 1
}
[ -x "$SRC/Contents/MacOS/RecordShop" ] || fail "Record Shop.app isn't next to this installer."
echo "macOS $(sw_vers -productVersion), $(uname -m)"
[ "$(uname -m)" = arm64 ] || fail "this version is only for Macs with an Apple chip."
if [ ! -w /Applications ]; then mkdir -p "$HOME/Applications"; DEST="$HOME/Applications/Record Shop.app"; fi
pkill -x RecordShop 2>/dev/null && sleep 2

echo "Installing to $DEST"
if [ -e "$DEST" ]; then
  mv "$DEST" "$HOME/.Trash/Record Shop $(date +%Y%m%d-%H%M%S).app" || fail "the old copy couldn't be moved to the Trash."
fi
ditto "$SRC" "$DEST" || fail "the app couldn't be copied."
xattr -cr "$DEST"
codesign --force --sign - "$DEST" 2>&1 || fail "the app couldn't be signed."
codesign --verify --strict "$DEST" 2>&1 || fail "the signature didn't check out."

echo "Opening it..."
open "$DEST" 2>&1 || fail "macOS refused to open it."
for _ in $(seq 1 25); do
  sleep 1
  if pgrep -x RecordShop >/dev/null && curl -s -m 2 http://localhost:8733/api/bins | grep -q '"floor"'; then
    echo; echo "Record Shop is installed and open. You can close this window."
    exit 0
  fi
done

echo
if pgrep -x RecordShop >/dev/null; then echo "The window is running, but the shop inside isn't answering."; else echo "The app closed right after opening."; fi
for f in app-log.txt log.txt; do
  if [ -s "$DATA/$f" ]; then echo "--- $f"; tail -20 "$DATA/$f"; fi
done
REPORT=$(ls -t "$HOME/Library/Logs/DiagnosticReports"/RecordShop* 2>/dev/null | head -1)
if [ -n "$REPORT" ]; then echo "--- crash report"; grep -E '"(type|signal|symbol|indicator|message)"' "$REPORT" | head -30; fi
fail "the app didn't start."
