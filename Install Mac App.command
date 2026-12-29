#!/bin/bash
# Puts Record Shop in your Applications folder and opens it. No administrator password needed.
cd "$(dirname "$0")" || exit 1
SRC="files/Record Shop.app"; [ -d "$SRC" ] || SRC="Record Shop.app"
DEST="/Applications/Record Shop.app"; DATA="$HOME/.crate-digger"
printf '\033]0;Install Record Shop\007'
fail() {
  echo; echo "It didn't work: $1"
  echo "Copy everything in this window and send it to whoever gave you Record Shop."; echo
  read -r -p "Press Return to close."
  exit 1
}

# Python runs the shop behind the scenes. If this Mac has none, fetch a private copy from the
# python-build-standalone project and check it against the fingerprint written here.
PY_FROM="https://github.com/astral-sh/python-build-standalone/releases/download/20261215/cpython-3.13.18%2B20261215"
PY_ARM="d48c41b0e03bb060c3a87e18b00e4b1947671fb0286fa6c9066e1637f40c82c8"
PY_INTEL="f42a1c210e73a27dcbecb5bafc0ef6733b5d9f2606c73fc714ecef3e3428cfc0"
have_python() {
  for p in "$DATA/python/bin/python3.13" /Library/Frameworks/Python.framework/Versions/3.1[0-4]/bin/python3.1[0-4] /opt/homebrew/bin/python3.1[0-4] /usr/local/bin/python3.1[0-4]; do
    [ -x "$p" ] && "$p" -c 'import ssl' 2>/dev/null && return 0
  done
  return 1
}
get_python() {
  local chip sum tmp
  if [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ]; then chip=aarch64; sum=$PY_ARM; else chip=x86_64; sum=$PY_INTEL; fi
  tmp=$(mktemp -d) || return 1
  echo "Downloading Python (about 23 MB)..."
  curl -fL --retry 2 --progress-bar -o "$tmp/python.tgz" "$PY_FROM-$chip-apple-darwin-install_only_stripped.tar.gz" || { echo "The download didn't finish. Check your internet connection."; return 1; }
  [ "$(shasum -a 256 "$tmp/python.tgz" | cut -d' ' -f1)" = "$sum" ] || { echo "The download was damaged or not genuine, so it wasn't used."; return 1; }
  tar -xzf "$tmp/python.tgz" -C "$tmp" || return 1
  mkdir -p "$DATA" || return 1
  if [ -e "$DATA/python" ]; then mv "$DATA/python" "$tmp/old" || return 1; fi
  mv "$tmp/python" "$DATA/python" && have_python
}

[ -x "$SRC/Contents/MacOS/RecordShop" ] || fail "some files are missing. Unzip the whole folder and keep everything in it together."
echo "macOS $(sw_vers -productVersion), $(uname -m)"
[ "$(sw_vers -productVersion | cut -d. -f1)" -ge 12 ] || fail "this needs macOS 12 or newer."
have_python || get_python || fail "Python couldn't be set up."
if [ ! -w /Applications ]; then mkdir -p "$HOME/Applications"; DEST="$HOME/Applications/Record Shop.app"; fi
pkill -x RecordShop 2>/dev/null && sleep 2

echo "Installing to $DEST"
if [ -e "$DEST" ]; then
  mv "$DEST" "$HOME/.Trash/Record Shop $(date +%Y%m%d-%H%M%S).app" || fail "the old copy couldn't be moved to the Trash."
fi
ditto "$SRC" "$DEST" || fail "the app couldn't be copied."
xattr -cr "$DEST"
# The program inside already carries a basic signature, so carry on if this Mac can't sign the whole app.
codesign --force --sign - "$DEST" >/dev/null 2>&1 || { echo "(Using the app's own signature.)"; ditto "$SRC/Contents/MacOS/RecordShop" "$DEST/Contents/MacOS/RecordShop"; xattr -cr "$DEST"; }

echo "Opening it..."
open "$DEST" 2>&1 || fail "macOS refused to open it."
for _ in $(seq 1 25); do
  sleep 1
  if pgrep -x RecordShop >/dev/null && curl -s -m 2 http://localhost:8733/api/bins | grep -q '"floor"'; then
    echo; echo "Record Shop is installed and open. You can close this window and delete the download."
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
