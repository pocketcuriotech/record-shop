#!/bin/bash
# Double-click to open the record shop. Closing this window closes the shop.
cd "$(dirname "$0")" || exit 1
URL="http://localhost:8733"
printf '\033]0;Record shop\007'
if curl -s -m 2 "$URL/api/bins" >/dev/null 2>&1; then
  echo "The shop is already open. Taking you there..."
  open "$URL"
  exit 0
fi
echo "Opening the shop. Keep this window open while you listen (you can minimize it)."
bash start.sh
echo
read -r -p "The shop is closed. Press Return to finish."
