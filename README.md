# Record Shop

**Version 1.1, the second pressing.**

A 90s basement record store you can dig through. Flip through crates, pull a record, put it on the turntable, and keep the good ones. The music comes from YouTube and SoundCloud through their own players.

## Install

- **Windows 10 or 11:** download [record-shop-windows.zip](downloads/record-shop-windows.zip), extract it, and run "Install Record Shop".
- **Mac (macOS 12 or newer):** download [record-shop-mac.zip](downloads/record-shop-mac.zip), unzip it, and run "Install Record Shop". Apple hasn't checked this app, so your Mac will block it the first time; "Read me.txt" inside shows how to allow it.
- **From this folder:** `bash start.sh`, then open http://localhost:8733. Add `--check` to test the live connections.

New to this? The [Windows install guide with pictures](docs/How_to_install_Record_Shop.pdf) walks you through it.

Installed apps check `version.txt` here and offer new versions inside the shop.

## Zines

There's a rack by the ladder. Each folder in `static/zines` is one zine, and its pictures (PNG, JPG, GIF or WebP) are the pages, in number order. `static/zines/How to add a zine.txt` has the details. An update replaces this folder in the installed apps, so keep your own copy of anything you add.

## Good to know

- Crates and bins are saved in `~/.crate-digger` on your own computer, and there are no accounts or tracking. What you search for and play goes to YouTube and SoundCloud, and installed apps ask GitHub for the latest version number.
- The shop only answers this computer, unless you start it with `--lan`. That lets anyone on your network open it and change your crates, so use it only at home.
- "Change the bins" in the shop adds, edits, reorders or puts away genres. `bins.json` is only the starter set.
- Lookups use the unofficial [ytmusicapi](https://github.com/sigma67/ytmusicapi) library, so a change at YouTube can break them until it is updated.
- Keys: up/down flip, left/right jump between artists, Enter pulls a record, P plays it, S adds it to your stack, minus and plus change the music volume, Esc goes back.

## Layout

`server.py` looks up music and saves crates. `static/` is the shop itself: `shop.js` is the 3D room, `app.js` the buttons, `tour.js` the first-visit tour, `player.js` the music, `share.js` the picture you can send, `street.js` what goes on outside the window, `cat.js` the shop cat, `sound.js` the shop noises. `boot.py` and `updates.py` run and update the installed apps. `mac/` and `windows/` build them: run `pack.py` in either one. `lib/` and `static/vendor/` are other people's open source work, with their licences.
