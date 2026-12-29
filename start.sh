#!/bin/bash
# Starts Crate Digger. Add --check to test the live connections, --lan to share on your network.
set -e
cd "$(dirname "$0")"
if [ ! -x .venv/bin/python ] || ! .venv/bin/python -c "import ytmusicapi" 2>/dev/null; then
  PY=""
  for p in python3.14 python3.13 python3.12 python3.11 python3.10 python3 /opt/homebrew/bin/python3 /usr/local/bin/python3; do
    if command -v "$p" >/dev/null 2>&1 && "$p" -c 'import sys; sys.exit(sys.version_info < (3,10))' 2>/dev/null; then PY="$p"; break; fi
  done
  if [ -z "$PY" ]; then
    echo "Crate Digger needs Python 3.10 or newer."
    echo "Install it from https://www.python.org/downloads/ and run this again."
    exit 1
  fi
  echo "First run: setting up (about a minute)..."
  "$PY" -m venv --clear .venv
  .venv/bin/python -m pip install --quiet --disable-pip-version-check -r requirements.txt
fi
case " $* " in
  *" --check "*|*" --lan "*) ;;
  *) if command -v open >/dev/null; then (sleep 1.5; open "http://localhost:8733") & fi ;;
esac
exec .venv/bin/python server.py "$@"
