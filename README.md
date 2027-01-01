# Record Shop

**Version 1.3, "The Flip Side."**

A 90s basement record store you can dig through. Flip through crates, pull a record, put it on the turntable, and keep the good ones. The music comes from YouTube and SoundCloud through their own players.

## Install

- **Windows 10 or 11:** download [record-shop-windows.zip](downloads/record-shop-windows.zip), extract it, and run "Install Record Shop".
- **Mac (macOS 12 or newer):** download [record-shop-mac.zip](downloads/record-shop-mac.zip), unzip it, and run "Install Record Shop". Apple hasn't checked this app, so your Mac will block it the first time; "Read me.txt" inside shows how to allow it.
- **From this folder:** `bash start.sh`, then open http://localhost:8733. Add `--check` to test the live connections.

New to this? The [Windows install guide with pictures](docs/How_to_install_Record_Shop.pdf) walks you through it.

Installed apps check `version.txt` here and offer new versions inside the shop.

## The flip side

Press "Turn around" and there's another half of the shop.

- **The couch.** Click it to sit down and look out at the shop. The zine on the coffee table opens the zines from there.
- **The curio machine.** It takes tokens, and what comes out is a surprise: colors for the shop, curios and tarot decks. You never get the same prize twice. The first token is free. After that you get one for every 30 minutes of music you listen to, and a bonus for hearing a whole album or mixtape. The dish holds three.
- **The back room.** Step through the beads to find your curios on the old library shelves. Click one to see what it does, or its label to read about it. The tarot table is in the nook.
- **Shop colors.** The paint bucket changes the color of the record player, TV, tape player, curio machine, carpet and couch.

Tokens and prizes are saved in `~/.crate-digger`, and updates leave them alone.

## Mixtapes

The blue tape player beside the turntable makes mixtapes: pick songs from any records, put them in order on two sides, and name the tape. Tapes run 60 or 90 minutes. A tape is a list of songs that play through YouTube and SoundCloud, not a recording.

"Liner notes" turns the page over so you can write who it's for and why you picked the songs. "Share it" makes a `.tape` file for somebody who has the shop, a picture with a YouTube link for everybody else, or a paper insert to print, cut out and fold into a real cassette case. To add a tape you were sent, drop the file anywhere in the shop. A `.tape` file holds only the song list, the names and the note, and the shop checks each piece before keeping it.

## Zines

There's a rack by the ladder. Click "Make a zine" there to lay one out with words, pictures, stickers, marker drawing and records from your crates, then put it on the rack. Zines you make are saved in `~/.crate-digger/zines`, and updates leave them alone.

"Share" on any zine makes a `.zine` file for somebody who has the shop (with the latest update), a PDF to read, or a PDF to print and fold. To put one you were sent on your rack, drop the file anywhere in the shop. A `.zine` file is a zip that holds only the finished pages, the title and the maker's name, and the shop checks each piece before keeping it.

The zines that come with the shop are in `static/zines`; `How to add a zine.txt` in there has the details.

## Good to know

- Crates, tapes and bins are saved in `~/.crate-digger` on your own computer, and there are no accounts or tracking. What you search for and play goes to YouTube and SoundCloud, and installed apps ask GitHub for the latest version number.
- The shop only answers this computer, unless you start it with `--lan`. That lets anyone on your network open it and change your crates, so use it only at home.
- "Change the bins" in the shop adds, edits, reorders or puts away genres. `bins.json` is only the starter set.
- Lookups use the unofficial [ytmusicapi](https://github.com/sigma67/ytmusicapi) library, so a change at YouTube can break them until it is updated.
- Keys: up/down or W/S flip, left/right jump between artists, Enter pulls a record, P plays it, E adds it to your stack, minus and plus change the music volume, Esc goes back.

## Layout

`server.py` looks up music and saves crates. `static/` is the shop itself: `shop.js` is the 3D room, `app.js` the buttons, `tour.js` the first-visit tour, `player.js` the music, `share.js` the picture you can send, `maker.js` the zine maker, `press.js` the page drawing it uses, `swap.js` zine and tape sharing, `tapes.js` the mixtapes, `insert.js` the printed insert, `street.js` what goes on outside the window, `cat.js` the shop cat, `machine.js` the curio machine and its tokens, `paint.js` the shop colors, `back/` the back room, `sound.js` the shop noises. `boot.py` and `updates.py` run and update the installed apps. `mac/` and `windows/` build them: run `pack.py` in either one. `lib/` and `static/vendor/` are other people's open source work, with their licences.
