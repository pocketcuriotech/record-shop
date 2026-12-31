#!/usr/bin/env python3
"""Crate Digger helper: looks things up on YouTube Music and keeps your crates.

python server.py            run on this computer only (http://localhost:8733)
python server.py --lan      also reachable from other devices on your network
python server.py --demo     invented records, no internet needed
python server.py --check    test every live connection and report
"""
import argparse, base64, binascii, hashlib, io, ipaddress, json, os, random, re, shutil, ssl, struct, subprocess, sys, threading, time
import zipfile, zlib
import unicodedata
import urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = Path(os.environ.get("CRATE_DIGGER_DATA") or Path.home() / ".crate-digger")   # outside the app, so updates keep it
CRATES = DATA / "crates.json"
TAPES = DATA / "tapes.json"
PRIZES = DATA / "prizes.json"                               # what the curio machine has given you, and the tokens in the dish
MY_BINS = DATA / "bins.json"
MY_ZINES = DATA / "zines"                                 # the ones you make; the shop's own are in static/zines
STARTER = json.loads((ROOT / "bins.json").read_text("utf-8"))
FLOOR_ROOM = 14
# Artists who share their name with someone more famous: bins.json says which one is meant.
PINS = {a["name"].lower(): a["id"] for b in STARTER["bins"] for a in b["artists"] if a.get("id")}
LAN = False                                               # --lan: other devices on your network may connect
INSTALLED = os.environ.get("RECORD_SHOP_APP") == "1"      # set by boot.py for the Mac and Windows apps
IMG_HOSTS = ("googleusercontent.com", "ggpht.com", "ytimg.com", "sndcdn.com")
UA = {"User-Agent": "Mozilla/5.0 CrateDigger/1.0"}


# Python from python.org on a Mac has no certificates of its own, so use the bundled set.
try:
    import certifi
    TLS = ssl.create_default_context(cafile=certifi.where())
except ImportError:
    TLS = ssl.create_default_context()


class Problem(Exception):
    """An error whose message is meant for the person using the app."""


# ---------- shaping ----------
def cover(thumbs):
    if not thumbs:
        return ""
    url = max(thumbs, key=lambda t: t.get("width") or 0).get("url", "")
    return re.sub(r"=w\d+-h\d+", "=w544-h544", url)


def names(artists):
    if isinstance(artists, str):
        return artists
    return ", ".join(a["name"] for a in artists or [] if a.get("name"))


def seconds(t):
    if t.get("duration_seconds"):
        return t["duration_seconds"]
    total = 0
    for part in str(t.get("duration") or "").split(":"):
        if not part.isdigit():
            return 0
        total = total * 60 + int(part)
    return total


def shape_tracks(raw, artist=""):
    return [{"id": "yt:" + t["videoId"], "source": "youtube", "videoId": t["videoId"],
             "title": t.get("title") or "Untitled", "artist": names(t.get("artists")) or artist,
             "seconds": seconds(t)}
            for t in raw or [] if t.get("videoId") and t.get("isAvailable") is not False]


# ---------- what doesn't belong ----------
XMAS = re.compile(r"christmas(?!.{0,12}lawrence)|\bx-?mas\b|yuletide|\bsanta (claus|baby)\b|jingle bell|mistletoe|sleigh ride|winter wonderland|"
                  r"let it snow|silent night|rudolph the|frosty the snow|little drummer boy|\b(first|joyeux|petit papa|de|the) no[eë]l\b|navidad|navideñ|"
                  r"weihnacht|\bde natal\b|holiday (album|season|songs|classics|collection|special)|(for|happy) (the )?holidays|クリスマス|크리스마스|聖誕|圣诞", re.I)
TONGUES = (r"(?:spanish|espa[nñ]ol|castellano|latino|greek|ελληνικ\w*|german|deutsch|french|fran[cç]ais\w*|italian\w*|portugu[eê]se?s?|brazilian portuguese|"
           r"japanese|korean|chinese|mandarin|cantonese|russian|polish|polski|po polsku|turkish|t[uü]rk[cç]e|dutch|nederlands\w*|swedish|svenska|norwegian|"
           r"danish|finnish|hungarian|magyar|czech|romanian|hebrew|arabic|hindi|tamil|telugu|tagalog|filipino|indonesian|vietnamese|thai|ukrainian|bahasa \w+)")
VERSION = r"(?:version|versi[oó]n|vers[aã]o|versione|ver\.?|cover|covers|dub|dubbed|edition|remake|adaptation|adaptaci[oó]n|lyrics|(?:original )?soundtrack)"
TRANSLATED = re.compile(r"\b%s\s+(?:\w+\s+)?%s\b|\b%s\s+(?:(?:in|en|auf|em|in het)\s+)?%s\b|[\(\[\-–—|]\s*(?:sung\s+)?(?:in|en|auf|em)\s+%s\s*(?:[\)\]]|$)|[\(\[]\s*%s\s*[\)\]]"
                        % (TONGUES, VERSION, VERSION, TONGUES, TONGUES, TONGUES), re.I)
COPY = re.compile(r"\b(tribute|karaoke|covers?|made famous|originally performed|in the style of|8-?bit|lullab(y|ies)|nightcore|slowed|sped up|reverb|"
                  r"(rock|metal|orchestral|orchestra|piano|music box|instrumental|acoustic|epic) (version|cover|remix))\b", re.I)


def plain(s):
    """For comparing names: no accents, capitals, punctuation or leading "the"."""
    s = unicodedata.normalize("NFKD", s or "").lower().replace("&", "and")
    return re.sub(r"[^\w]|_", "", re.sub(r"^the\s+", "", "".join(c for c in s if not unicodedata.combining(c))))


# ---------- YouTube Music ----------
class YouTubeMusic:
    def __init__(self):
        try:
            from ytmusicapi import YTMusic
        except ImportError:
            raise SystemExit("ytmusicapi is missing. Start the app with: bash start.sh")
        self._make, self._yt = YTMusic, None
        self._cache, self._lock = {}, threading.Lock()

    @property
    def yt(self):
        with self._lock:
            if self._yt is None:
                self._yt = self._make()
            return self._yt

    def _cached(self, key, fn, ttl=6 * 3600):
        hit = self._cache.get(key)
        if hit and time.time() - hit[0] < ttl:
            return hit[1]
        value = fn()
        if value:
            self._cache[key] = (time.time(), value)
        return value

    def artist_page(self, artist_id):
        return self._cached(("artist", artist_id), lambda: self.yt.get_artist(artist_id))

    def artist_id(self, name):
        def find():
            hits = self.yt.search(name, filter="artists", limit=5)
            hits = [h for h in hits if h.get("browseId")]
            exact = [h for h in hits if (h.get("artist") or "").lower() == name.lower()]
            return (exact or hits)[0]["browseId"] if hits else None
        return self._cached(("id", name), find)

    def records_by(self, artist_id, xmas=False):
        page = self.artist_page(artist_id)
        who = page.get("name") or ""
        out = []
        for kind in ("albums", "singles"):
            for a in (page.get(kind) or {}).get("results") or []:
                if str(a.get("browseId", "")).startswith("MPRE") and (xmas or not XMAS.search(a["title"])):
                    out.append({"id": a["browseId"], "source": "youtube", "title": a["title"],
                                "artist": names(a.get("artists")) or who, "artistId": artist_id,
                                "year": str(a.get("year") or ""), "cover": cover(a.get("thumbnails")),
                                "format": "LP" if kind == "albums" else "45"})
            if len(out) >= 3:       # only reach for singles when albums are thin
                break
        return out

    def related(self, artist_id):
        rel = (self.artist_page(artist_id).get("related") or {}).get("results") or []
        return [r["browseId"] for r in rel if r.get("browseId")]

    def find_artists(self, q):
        return [{"name": h["artist"], "id": h["browseId"], "cover": cover(h.get("thumbnails"))}
                for h in self.yt.search(q, filter="artists", limit=8) if h.get("browseId") and h.get("artist")][:8]

    def suggest(self, q):
        """Artists for a genre, taken from the playlists people have made for it."""
        lists = [p["browseId"] for p in self.yt.search(q, filter="community_playlists", limit=10) if p.get("browseId")][:5]

        def artists_on(list_id):
            try:
                tracks = self.yt.get_playlist(list_id, limit=100).get("tracks") or []
                return [a for t in tracks for a in (t.get("artists") or [])[:1] if a.get("id") and a.get("name")], None
            except Exception as e:
                return [], e
        with ThreadPoolExecutor(5) as pool:
            results = list(pool.map(artists_on, lists))
        seen = {}
        for n, (found, _) in enumerate(results):
            for a in found:
                s = seen.setdefault(a["id"], {"name": a["name"], "id": a["id"], "lists": set(), "n": 0})
                s["lists"].add(n)
                s["n"] += 1
        errs = [e for _, e in results if e]
        if not seen and errs:
            raise errs[0]
        best = sorted(seen.values(), key=lambda s: (-len(s["lists"]), -s["n"]))
        return [{"name": s["name"], "id": s["id"]} for s in best if s["name"].lower() != "various artists"][:20]

    def neighbour(self, artist_id, home):
        """Someone similar who really belongs in the bin: known to at least two of its artists, or who lists one of them."""
        near = self.related(artist_id)
        random.shuffle(near)
        if len(home) < 5:
            return near[0] if near else artist_id
        ids, known = set(home.values()), {}
        for i in ids - {None, artist_id}:
            hit = self._cache.get(("artist", i))
            for r in ((hit[1].get("related") or {}).get("results") or []) if hit else []:
                known[r.get("browseId")] = known.get(r.get("browseId"), 0) + 1
        near.sort(key=lambda i: not (i in ids or known.get(i)))         # friends of the bin first
        for i in near[:3]:
            if i in ids or known.get(i):
                return i
            theirs = (self.artist_page(i).get("related") or {}).get("results") or []
            if any(r.get("browseId") in ids or plain(r.get("title")) in home for r in theirs):
                return i
        return artist_id

    def _handful(self, seed):
        """A few records from one artist, sometimes wandering to a neighbour."""
        name, artist_id, wander, home, xmas = seed
        try:
            artist_id = artist_id or self.artist_id(name)
            if not artist_id:
                return [], None
            if wander:
                artist_id = self.neighbour(artist_id, home)
            recs = self.records_by(artist_id, xmas)
            return random.sample(recs, min(len(recs), 4)), None
        except Exception as e:      # one bad artist must not empty the bin
            return [], e

    def _gather(self, seeds):
        with ThreadPoolExecutor(6) as pool:
            results = list(pool.map(self._handful, seeds))
        seen, out = set(), []
        for recs, _ in results:
            for r in recs:
                if r["id"] not in seen:
                    seen.add(r["id"])
                    out.append(r)
        if not out:
            errs = [e for _, e in results if e]
            if errs:
                raise errs[0]
        random.shuffle(out)
        return out

    def dig(self, bin_):
        picks = random.sample(bin_["artists"], min(7, len(bin_["artists"])))
        home = {plain(a["name"]): self.known_id(a) for a in bin_["artists"]}
        xmas = bool(XMAS.search(bin_.get("name", "")))              # unless that's what the bin is for
        return self._gather([(a["name"], self.known_id(a), random.random() < bin_.get("wander", .5), home, xmas) for a in picks])

    def known_id(self, a):
        hit = self._cache.get(("id", a["name"]))
        return a.get("id") or PINS.get(a["name"].lower()) or (hit[1] if hit else None)

    def similar(self, artist_id):
        near = self.related(artist_id)
        if not near:
            raise Problem("YouTube Music doesn't list any similar artists for this one.")
        return self._gather([(None, i, False, {}, False) for i in random.sample(near, min(7, len(near)))])

    def search(self, q):
        """Records for a search. Albums alone miss a lot (and favour covers), so the songs people actually play for
        these words vote on which records and which artist are meant."""
        def ask(kind, limit):
            try:
                return self.yt.search(q, filter=kind, limit=limit), None
            except Exception as e:
                return [], e
        with ThreadPoolExecutor(2) as pool:
            (albums, bad), (songs, bad2) = pool.map(ask, ("albums", "songs"), (30, 20))
        if bad and bad2:
            raise bad
        found, votes, singers = {}, {}, {}

        def add(rid, title, who, year, thumbs, kind):
            who = [x for x in who or [] if x.get("name")]
            found.setdefault(rid, {"id": rid, "source": "youtube", "title": title or "Untitled", "artist": names(who),
                                   "artistId": next((x["id"] for x in who if x.get("id")), ""), "year": str(year or ""),
                                   "cover": cover(thumbs), "format": kind})
        rank = {}
        for a in albums:
            rid = str(a.get("browseId", ""))
            if rid.startswith("MPRE"):
                rank.setdefault(rid, len(rank))
                add(rid, a.get("title"), a.get("artists"), a.get("year"), a.get("thumbnails"),
                    "LP" if (a.get("type") or "Album") == "Album" else "45")
        for n, t in enumerate(songs[:20]):
            first = next((x for x in t.get("artists") or [] if x.get("id")), None)
            if first:
                singers[first["id"]] = singers.get(first["id"], 0) + 1
            rid = str((t.get("album") or {}).get("id") or "")
            if rid.startswith("MPRE"):
                votes[rid] = votes.get(rid, 0) + (1.5 if n < 10 else .7)
                name = t["album"].get("name")
                add(rid, name, t.get("artists"), "", t.get("thumbnails"), "45" if plain(name) == plain(t.get("title")) else "LP")
        lead = max(singers, key=singers.get, default=None)
        if lead and singers[lead] < max(4, len(songs[:20]) * .35):
            lead = None
        words = [plain(w) for w in q.split()]
        words = [w for w in words if len(w) > 2 and w not in ("the", "and", "musical", "soundtrack", "album")] or words

        def fits(r):                                # theirs, and about what was asked for
            return any(w in plain(r["title"]) for w in words) or plain(q) in plain(r["artist"]) or plain(r["artist"]) in plain(q)
        if lead:                                    # one artist owns these words: bring out the rest of their shelf
            try:
                for r in filter(fits, self.records_by(lead, True)):
                    if r["id"] in found:
                        found[r["id"]].update(year=found[r["id"]]["year"] or r["year"], format=r["format"])
                    found.setdefault(r["id"], r)
            except Exception:
                pass
        want, foreign, copies, xmas = plain(q), TRANSLATED.search(q) or re.search(TONGUES, q, re.I), COPY.search(q), XMAS.search(q)

        def score(r):
            title = re.sub(r"\s*[\(\[].*", "", r["title"])
            s = min(6, votes.get(r["id"], 0)) + max(0, 3 - rank.get(r["id"], 99) * .3)
            s += 5 if plain(title) == want or plain(title + r["artist"]) == want or plain(r["artist"] + title) == want else 0
            s += 4 if lead and r["artistId"] == lead and fits(r) else 0
            if not copies and (COPY.search(r["title"]) or lead and r["artistId"] != lead and re.search(r"\bfrom\s+[\"'“‘]|" + re.escape(q), r["title"], re.I)):
                s -= 7
            return s
        out = sorted(found.values(), key=score, reverse=True)
        if not foreign:
            out = [r for r in out if not TRANSLATED.search(r["title"])] or out
        if not xmas:
            # Christmas versions of something go; a Christmas record that was clearly asked for waits at the end.
            every = [plain(w) for w in q.split()]
            festive = [r for r in out if XMAS.search(r["title"])]
            asked = [r for r in festive if all(w in plain(r["title"] + r["artist"]) for w in every) and not re.search(r"christmas (version|edition|mix|remix)", r["title"], re.I)]
            out = [r for r in out if r not in festive] + asked[:3] or out
        return out[:40]

    def album(self, album_id):
        def load():
            a = self.yt.get_album(album_id)
            who = names(a.get("artists"))
            return {"id": album_id, "source": "youtube", "title": a["title"], "artist": who,
                    "artistId": next((x["id"] for x in a.get("artists") or [] if x.get("id")), ""),
                    "year": str(a.get("year") or ""), "cover": cover(a.get("thumbnails")),
                    "playlistId": a.get("audioPlaylistId") or "", "tracks": shape_tracks(a.get("tracks"), who)}
        return self._cached(("album", album_id), load)

    def playlist(self, list_id):
        if list_id.startswith("OLAK5uy_"):
            album_id = self.yt.get_album_browse_id(list_id)
            if album_id:
                return self.album(album_id)
        p = self.yt.get_playlist(list_id, limit=200)
        author = p.get("author")
        who = author.get("name", "") if isinstance(author, dict) else names(author)
        return {"id": "pl:" + list_id, "source": "youtube", "title": p.get("title") or "Playlist",
                "artist": who or "YouTube playlist", "artistId": "", "year": str(p.get("year") or ""),
                "cover": cover(p.get("thumbnails")), "playlistId": list_id,
                "tracks": shape_tracks(p.get("tracks"))}


# ---------- invented stock for testing ----------
class Demo:
    A = ["Velvet Parade", "Tomas Quill", "The Low Tides", "Marguerite Sun", "Orbit Choir", "Delroy Finch"]
    T = ["Paper Lanterns", "Second Avenue", "Night Swimming Club", "Honey & Rust", "Tape Delay", "Mirror Garden",
         "Slow Comet", "Blue Vinyl Summer"]

    def _rec(self, i):
        i = int(i)
        return {"id": "MPREdemo%d" % i, "source": "youtube", "title": self.T[i % 8], "artist": self.A[i % 6],
                "artistId": "UCdemo%d" % (i % 6), "year": str(1965 + i % 30), "cover": "/demo-cover/%d" % i,
                "format": "LP"}

    def dig(self, bin_): return [self._rec(i) for i in random.sample(range(500), 18)]
    def similar(self, artist_id): return self.dig(None)
    def find_artists(self, q): return [{"name": q.title() + s, "id": "UCx" + s.strip(), "cover": ""} for s in ("", " Trio")]
    def suggest(self, q): return [] if q == "nothing" else [{"name": n, "id": "UCdemo%d" % i} for i, n in enumerate(self.A)]
    def search(self, q): return [] if q == "nothing" else self.dig(None)

    def album(self, album_id):
        r = self._rec(re.sub(r"\D", "", album_id) or 0)
        t = [{"videoId": "demo%s_%d" % (r["id"][8:], n), "title": "%s, part %d" % (r["title"], n + 1),
              "duration_seconds": 150 + n * 17} for n in range(6)]
        return dict(r, playlistId="OLAKdemo", tracks=shape_tracks(t, r["artist"]))

    def playlist(self, list_id): return self.album("MPREdemo7")


# ---------- pasted links ----------
def get_json(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=12, context=TLS) as r:
        return json.load(r)


def from_link(link):
    u = urllib.parse.urlparse(link if "://" in link else "https://" + link)
    host = (u.hostname or "").lower()
    if u.scheme not in ("http", "https"):
        raise Problem("Paste a normal web link, starting with https://")
    q = urllib.parse.parse_qs(u.query)

    def is_site(site): return host == site or host.endswith("." + site)
    quoted = urllib.parse.quote(urllib.parse.urlunparse(u), safe="")
    if is_site("soundcloud.com"):
        try:
            d = get_json("https://soundcloud.com/oembed?format=json&url=" + quoted)
        except urllib.error.HTTPError:
            raise Problem("SoundCloud didn't recognise that link, or it can't be played outside SoundCloud.")
        # The player address inside the embed code works for short links too.
        m = re.search(r'src="([^"]+)"', d.get("html", ""))
        inner = urllib.parse.parse_qs(urllib.parse.urlparse(m.group(1)).query).get("url") if m else None
        if not inner:
            raise Problem("SoundCloud didn't return a player for that link.")
        title, who = d.get("title") or "Untitled", d.get("author_name") or ""
        if who and title.endswith(" by " + who):
            title = title[:-len(" by " + who)]
        rid = "sc:" + inner[0]
        return {"id": rid, "source": "soundcloud", "title": title, "artist": who, "artistId": "", "year": "",
                "cover": d.get("thumbnail_url") or "", "link": link,
                "tracks": [{"id": rid, "source": "soundcloud", "scUrl": inner[0], "title": title,
                            "artist": who, "seconds": 0}]}
    if is_site("youtube.com") or is_site("youtu.be"):
        if u.path.startswith("/browse/MPRE"):
            return MUSIC.album(u.path.split("/")[2])
        vid = (q.get("v") or [""])[0]
        if is_site("youtu.be"):
            vid = u.path.strip("/")
        elif u.path.startswith("/shorts/"):
            vid = u.path.split("/")[2]
        if not vid and q.get("list"):
            return MUSIC.playlist(q["list"][0])
        if re.fullmatch(r"[\w-]{11}", vid):
            watch = urllib.parse.quote("https://www.youtube.com/watch?v=" + vid, safe="")
            try:
                d = get_json("https://www.youtube.com/oembed?format=json&url=" + watch)
            except urllib.error.HTTPError:
                raise Problem("YouTube says that video is private, removed or not allowed in other players.")
            who = re.sub(r" - Topic$", "", d.get("author_name") or "")
            t = {"videoId": vid, "title": d.get("title")}
            return {"id": "yt:" + vid, "source": "youtube", "title": d.get("title") or "Untitled", "artist": who,
                    "artistId": "", "year": "", "cover": "https://i.ytimg.com/vi/%s/hqdefault.jpg" % vid,
                    "tracks": shape_tracks([t], who)}
    raise Problem("Paste a link to a YouTube, YouTube Music or SoundCloud track, album or playlist.")


# ---------- your files ----------
SAVE = threading.Lock()


def write_json(path, obj):
    DATA.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=1), "utf-8")
    if path.exists():
        os.replace(path, path.with_suffix(".backup.json"))
    os.replace(tmp, path)


def bring_crates_along():
    """Earlier versions kept crates inside the app folder. Copy the newest set over, once."""
    if CRATES.exists():
        return
    try:
        old = [p for p in ROOT.parent.glob("crate-digger*/data/crates.json") if p.is_file()]
        if old:
            newest = max(old, key=lambda p: p.stat().st_mtime)
            DATA.mkdir(parents=True, exist_ok=True)
            shutil.copy2(newest, CRATES)
            print("Moved your crates over from %s" % newest.parent.parent)
    except OSError as e:
        print("Couldn't look for older crates: %s" % e, file=sys.stderr)


def load_bins():
    return json.loads(MY_BINS.read_text("utf-8")) if MY_BINS.exists() else STARTER


def save_bins(body):
    def text(v, n): return re.sub(r"\s+", " ", str(v or "")).strip()[:n]
    bins, ids = [], set()
    for b in (body.get("bins") or [])[:200]:
        name, bid = text(b.get("name"), 40), text(b.get("id"), 60)
        artists = [dict({"name": text(a.get("name"), 100)}, **({"id": text(a["id"], 60)} if a.get("id") else {}))
                   for a in (b.get("artists") or [])[:100] if text(a.get("name"), 100)]
        if not name or not bid or bid in ids or bid == "clerk":
            raise Problem("Every bin needs a name.")
        if not artists:
            raise Problem("%s needs at least one artist." % name)
        ids.add(bid)
        bins.append({"id": bid, "name": name, "wander": min(1, max(0, float(b.get("wander", .5)))), "artists": artists})
    if not bins:
        raise Problem("The shop needs at least one bin.")
    floor = [i for i in dict.fromkeys(body.get("floor") or []) if i in ids][:FLOOR_ROOM]
    with SAVE:
        write_json(MY_BINS, {"floor": floor, "bins": bins})
    return {"floor": floor, "bins": bins}


# ---------- crates ----------


def load_crates():
    if not CRATES.exists():
        return {"version": 0, "crates": [{"id": "c1", "name": "First crate", "records": []}]}
    return json.loads(CRATES.read_text("utf-8"))


def save_crates(body):
    crates = body.get("crates")
    if not isinstance(crates, list) or not all(
            isinstance(c, dict) and isinstance(c.get("records"), list) and c.get("id") for c in crates):
        raise Problem("That didn't look like a set of crates, so nothing was saved.")
    with SAVE:
        now = load_crates()
        if body.get("version") != now["version"]:
            return None, now
        new = {"version": now["version"] + 1, "crates": crates}
        write_json(CRATES, new)
        return new, new


# ---------- the curio machine ----------
DISH = 3                                            # the most tokens the dish can hold


def load_prizes():
    return json.loads(PRIZES.read_text("utf-8")) if PRIZES.exists() else {"version": 0, "prizes": {"found": [], "tokens": 0}}     # the first one is on the house: machine.js drops it in after the tour


def save_prizes(body):
    p = body.get("prizes")
    found, tokens = (p.get("found"), p.get("tokens")) if isinstance(p, dict) else (None, None)
    if not isinstance(found, list) or len(found) > 2000 or not all(isinstance(f, str) and re.fullmatch(r"[a-z0-9-]{1,40}", f) for f in found) or type(tokens) is not int:
        raise Problem("That didn't look like a set of prizes, so nothing was saved.")
    with SAVE:
        now = load_prizes()
        if body.get("version") != now["version"]:
            return None, now
        new = {"version": now["version"] + 1, "prizes": {"found": list(dict.fromkeys(found)), "tokens": max(0, min(DISH, tokens))}}
        write_json(PRIZES, new)
        return new, new


# ---------- mixtapes ----------
def load_tapes():
    return json.loads(TAPES.read_text("utf-8")) if TAPES.exists() else {"version": 0, "tapes": []}


def tidy(v, n):
    return re.sub(r"\s+", " ", re.sub(r"[\x00-\x1f\x7f]", " ", v)).strip()[:n].strip() if isinstance(v, str) else ""


def clean_song(s, sent=False):
    """Tapes hold links to songs, so only the parts a song needs are kept, and only from YouTube and SoundCloud."""
    sorry = Problem("One of those songs didn't look right, so nothing was saved.")
    if not isinstance(s, dict) or not tidy(s.get("id"), 300) or s.get("source") not in ("youtube", "soundcloud"):
        raise sorry
    out = {"id": tidy(s["id"], 300), "source": s["source"], "title": tidy(s.get("title"), 300) or "Untitled",
           "artist": tidy(s.get("artist"), 300), "album": tidy(s.get("album"), 300)}
    n = s.get("seconds")
    out["seconds"] = max(0, min(86400, int(n))) if isinstance(n, (int, float)) and abs(n) < 1e9 else 0
    for k in ("cover", "link"):
        v = tidy(s.get(k), 1000)
        out[k] = v if re.match(r"https?://", v) or k == "cover" and not sent and re.match(r"/(?!/)", v) else ""
    if s["source"] == "youtube":
        out["videoId"] = tidy(s.get("videoId"), 40)
        ok = re.fullmatch(r"[\w-]+", out["videoId"], re.A)
    else:
        out["scUrl"] = tidy(s.get("scUrl"), 500)
        ok = re.match(r"https://(api\.)?soundcloud\.com/", out["scUrl"])
    if not ok:
        raise sorry
    return out


def clean_tape(t, sent=False):
    if not isinstance(t, dict) or not all(isinstance(t.get(k), list) for k in "ab"):
        raise Problem("That didn't look like a set of tapes, so nothing was saved.")
    color, note = t.get("color"), t.get("note")
    note = re.sub(r"[^\S\n]+", " ", re.sub(r"[\x00-\x09\x0b-\x1f\x7f]", " ", note.replace("\r\n", "\n"))) if isinstance(note, str) else ""
    out = {"name": tidy(t.get("name"), 40) or "Mixtape", "color": color if isinstance(color, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", color) else "#ffe04a",
           "length": 60 if t.get("length") == 60 else 90, "to": tidy(t.get("to"), 40), "by": tidy(t.get("by"), 40),
           "note": re.sub(r"\n{3,}", "\n\n", note).strip()[:600], "a": [clean_song(s, sent) for s in t["a"][:400]], "b": [clean_song(s, sent) for s in t["b"][:400]]}
    if t.get("got") and not sent:
        out["got"] = True                           # one somebody sent you
    return out


def save_tapes(body):
    tapes, ids = [], set()
    if not isinstance(body.get("tapes"), list) or len(body["tapes"]) > 1000:
        raise Problem("That didn't look like a set of tapes, so nothing was saved.")
    for t in body["tapes"]:
        tid = tidy(t.get("id"), 60) if isinstance(t, dict) else ""
        if not tid or tid in ids:
            raise Problem("That didn't look like a set of tapes, so nothing was saved.")
        ids.add(tid)
        tapes.append(dict({"id": tid}, **clean_tape(t)))
    with SAVE:
        now = load_tapes()
        if body.get("version") != now["version"]:
            return None, now
        new = {"version": now["version"] + 1, "tapes": tapes}
        write_json(TAPES, new)
        return new, new


def songs_on(t):
    return [[s["id"] for s in t[k]] for k in "ab"]


def tape_in(data):
    """Adds a tape file somebody sent. It came from outside, so it's rebuilt from only the parts a tape has."""
    sorry = Problem("That isn't a tape file, or it was damaged on the way.")
    if not isinstance(data, str) or len(data) > 2_000_000:
        raise sorry
    try:
        raw = json.loads(data)
        if not isinstance(raw, dict) or raw.get("kind") != "mixtape":
            raise sorry
        t = clean_tape(raw, True)
    except (ValueError, RecursionError, Problem):
        raise sorry
    if not t["a"] and not t["b"]:
        raise Problem("There's nothing on that tape.")
    with SAVE:
        now = load_tapes()
        have = next((x for x in now["tapes"] if x["name"] == t["name"] and songs_on(x) == songs_on(t) and x.get("note", "") == t["note"]), None)
        if have:
            return {"id": have["id"], "again": True}
        t = dict({"id": "t" + os.urandom(8).hex()}, **t, got=True)
        write_json(TAPES, {"version": now["version"] + 1, "tapes": now["tapes"] + [t]})
        return {"id": t["id"]}


CARDS = {}                                          # the last few printed inserts, on their way out


def card_in(body):
    raw, kind = picture_bytes(body.get("data"))
    shape = picture_shape(raw)
    if kind != ".jpg" or not shape or len(raw) > PAGE_BYTES:
        raise Problem("That insert couldn't be printed.")
    CARDS[str(body.get("id"))[:60]] = (raw, shape[1], shape[2])
    while len(CARDS) > 4:
        CARDS.pop(next(iter(CARDS)))
    return {"ok": True}


def card_pdf(raw, w, h):
    """One picture filling a sheet of letter paper."""
    sheet = (792, 612) if w > h else (612, 792)
    draw = b"q %d 0 0 %d 0 0 cm /I Do Q" % sheet
    objs = [b"<< /Type /Catalog /Pages 2 0 R >>", b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %d %d] /Resources << /XObject << /I 4 0 R >> >> /Contents 5 0 R >>" % sheet,
            b"<< /Type /XObject /Subtype /Image /Width %d /Height %d /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length %d >>\nstream\n" % (w, h, len(raw)) + raw + b"\nendstream",
            b"<< /Length %d >>\nstream\n" % len(draw) + draw + b"\nendstream"]
    out, at = b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n", []
    for n, o in enumerate(objs, 1):
        at.append(len(out))
        out += b"%d 0 obj\n" % n + o + b"\nendobj\n"
    return out + b"xref\n0 6\n0000000000 65535 f \n" + b"".join(b"%010d 00000 n \n" % x for x in at) + b"trailer << /Size 6 /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF" % len(out)


def shared_tape(tid, kind):
    t = next((t for t in load_tapes()["tapes"] if t["id"] == tid), None)
    if not t:
        raise Problem("That tape isn't here any more.")
    name = file_name(t["name"], "mixtape")
    if kind == "card":
        if tid not in CARDS:
            raise Problem("Print the insert again from the tape.")
        return name + " insert.pdf", "application/pdf", card_pdf(*CARDS[tid])
    out = dict({"kind": "mixtape"}, **clean_tape(t, True))
    return name + ".tape", "application/octet-stream", json.dumps(out, ensure_ascii=False, indent=1).encode("utf-8")


# ---------- web ----------
def allowed_image(url):
    u = urllib.parse.urlparse(url)
    h = u.hostname or ""
    return u.scheme == "https" and any(h == d or h.endswith("." + d) for d in IMG_HOSTS)


class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req, fp, code, msg, headers, newurl) if allowed_image(newurl) else None


IMAGES = urllib.request.build_opener(SafeRedirect, urllib.request.HTTPSHandler(context=TLS))


def our_address(host):
    """Whether a request was really meant for this shop. A hostile website can point its own name at
    this computer to get past the browser's rules, but the request still carries that website's name."""
    try:
        name = (urllib.parse.urlsplit("//" + host).hostname or "").rstrip(".")
    except ValueError:
        return False
    if name in ("localhost", "127.0.0.1", "::1"):
        return True
    if not LAN:
        return False
    try:
        return ipaddress.ip_address(name).is_private
    except ValueError:
        return name.endswith(".local")


PICTURES = (".png", ".jpg", ".jpeg", ".gif", ".webp")


def in_order(name):
    return [(0, int(x), "") if x.isdigit() else (1, 0, x.lower()) for x in re.split(r"(\d+)", name)]


def zine_folders(home):
    try:
        return sorted((d for d in home.iterdir() if d.is_dir() and not d.name.startswith(".")), key=lambda d: in_order(d.name), reverse=True)
    except OSError:
        return []


def pages_in(folder):
    return sorted((f for f in folder.iterdir() if f.suffix.lower() in PICTURES and not f.name.startswith(".") and f.is_file()), key=lambda f: in_order(f.name))


def about_zine(folder):
    try:
        about = json.loads((folder / "zine.json").read_text("utf-8"))
    except (OSError, ValueError):
        about = {}
    return about if isinstance(about, dict) else {}


def zines():
    """The rack: the zines you made, then the shop's own from static/zines. Each folder is one zine: its pictures are the
    pages, in number order. An optional zine.json gives it a title and says who made it. The highest folder name comes first."""
    out = []
    for home, url, mark in ((MY_ZINES, "/my-zines", "mine/"), (ROOT / "static" / "zines", "zines", "")):
        for d in zine_folders(home):
            pages = pages_in(d)
            if not pages:
                continue
            about = about_zine(d)
            if about.get("off"):
                continue
            title = str(about.get("title") or re.sub(r"^\d+[-_ ]*", "", d.name).replace("-", " ").replace("_", " ").strip() or d.name)
            out.append({"id": mark + d.name, "title": title[:80], "by": str(about.get("by") or "")[:80],
                        "pages": ["%s/%s/%s?v=%d" % (url, urllib.parse.quote(d.name), urllib.parse.quote(f.name), f.stat().st_mtime_ns // 10**6)
                                  for f in pages[:120]]})
    return out


# ---------- the zine maker ----------
# Each zine is a folder in ~/.crate-digger/zines: draft.json is the layout, parts/ holds its pictures, and
# 1.jpg, 2.jpg... with zine.json are the finished pages, there only while it's on the rack.
def zine_dir(zid):
    d = MY_ZINES / str(zid)
    if not re.fullmatch(r"[\w-]{1,60}", str(zid)) or not (d / "draft.json").is_file():
        raise Problem("That zine isn't here any more.")
    return d


def read_draft(d):
    try:
        draft = json.loads((d / "draft.json").read_text("utf-8"))
        if isinstance(draft, dict) and isinstance(draft.get("pages"), list):
            return draft
    except (OSError, ValueError):
        pass
    raise Problem("That zine's file is damaged. The save before it is draft.backup.json, in the same folder.")


def my_zines():
    out = []
    for d in zine_folders(MY_ZINES):
        if not (d / "draft.json").is_file():
            pages, about = pages_in(d), about_zine(d)
            if pages:                               # one somebody sent, or a folder of pictures put here by hand
                out.append({"id": d.name, "title": str(about.get("title") or d.name)[:80], "by": str(about.get("by") or "")[:80], "count": len(pages),
                            "got": True, "racked": not about.get("off"), "face": "/my-zines/%s/%s" % (urllib.parse.quote(d.name), urllib.parse.quote(pages[0].name))})
            continue
        try:
            z = read_draft(d)
        except Problem:
            continue
        printed = about_zine(d).get("rev") if pages_in(d) else None
        out.append({"id": d.name, "title": z.get("title", ""), "by": z.get("by", ""), "count": len(z["pages"]), "cover": z["pages"][0],
                    "racked": printed is not None, "stale": printed is not None and printed != z.get("rev")})
    return out


def clean_draft(body):
    pages = body.get("pages")
    if not isinstance(pages, list) or not 1 <= len(pages) <= 60 or not all(isinstance(p, dict) and isinstance(p.get("els"), list) for p in pages):
        raise Problem("That didn't look like a zine, so nothing was saved.")
    return {"title": str(body.get("title") or "")[:80], "by": str(body.get("by") or "")[:80], "pages": pages}


def write_draft(d, draft):
    tmp = d / "draft.tmp"
    tmp.write_text(json.dumps(draft, ensure_ascii=False), "utf-8")
    if (d / "draft.json").exists():
        os.replace(d / "draft.json", d / "draft.backup.json")
    os.replace(tmp, d / "draft.json")


def new_folder(title):
    MY_ZINES.mkdir(parents=True, exist_ok=True)
    top = max([int(m.group()) for m in (re.match(r"\d{1,6}", p.name) for p in MY_ZINES.iterdir()) if m] or [0])
    word = re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode().lower()).strip("-")[:30].strip("-")
    d = MY_ZINES / ("%03d-%s" % (top + 1, word or "zine"))
    d.mkdir()
    return d


def picture_bytes(data):
    try:
        raw = base64.b64decode(str(data), validate=True)
    except (binascii.Error, ValueError):
        raw = b""
    kind = ".jpg" if raw[:3] == b"\xff\xd8\xff" else ".png" if raw[:8] == b"\x89PNG\r\n\x1a\n" else ""
    if not kind:
        raise Problem("That picture couldn't be read. Try a JPG or PNG.")
    return raw, kind


def zine_change(what, body):
    try:
        with SAVE:
            return zine_step(what, body)
    except OSError as e:
        print("Zine: %s: %s" % (type(e).__name__, e), file=sys.stderr)
        raise Problem("Couldn't save to the zine folder. Check that your disk isn't full.")


def zine_step(what, body):
    if what == "add":
        return take_in(body.get("data"))
    if what in ("off", "on", "bin") and not (MY_ZINES / str(body.get("id")) / "draft.json").exists():       # somebody else's
        d = next((d for d in zine_folders(MY_ZINES) if d.name == body.get("id")), None)
        if not d:
            raise Problem("That zine isn't here any more.")
        if what != "bin":
            write_json_at(d / "zine.json", dict(about_zine(d), off=what == "off"))
            return {}
        return throw_away(d)
    if what == "new":
        draft = dict(clean_draft(body), rev=1)
        d = new_folder(draft["title"])
        write_draft(d, draft)
        return {"id": d.name, "rev": 1}
    d = zine_dir(body.get("id"))
    if what == "save":
        now = read_draft(d).get("rev", 0)
        if body.get("rev") != now:
            raise Problem("This zine was changed in another window. Go to All my zines and open it again to see the newest version.")
        write_draft(d, dict(clean_draft(body), rev=now + 1))
        return {"rev": now + 1}
    if what == "part":
        raw, kind = picture_bytes(body.get("data"))
        name = hashlib.sha256(raw).hexdigest()[:20] + kind
        (d / "parts").mkdir(exist_ok=True)
        (d / "parts" / name).write_bytes(raw)
        return {"src": "parts/" + name}
    if what == "page":                              # finished pages pile up in the copier tray until they're all done
        raw, kind = picture_bytes(body.get("data"))
        n = body.get("n")
        if kind != ".jpg" or not isinstance(n, int) or not 1 <= n <= 60:
            raise Problem("That page didn't come out right.")
        tray = d / ".tray"
        if n == 1:
            shutil.rmtree(tray, ignore_errors=True)
        tray.mkdir(exist_ok=True)
        (tray / ("%d.jpg" % n)).write_bytes(raw)
        return {}
    if what == "rack":
        draft, tray = read_draft(d), d / ".tray"
        n = len(draft["pages"])
        if not all((tray / ("%d.jpg" % i)).is_file() for i in range(1, n + 1)):
            raise Problem("Some pages didn't make it out of the copier. Try again.")
        for f in pages_in(d):
            f.unlink()
        for i in range(1, n + 1):
            os.replace(tray / ("%d.jpg" % i), d / ("%d.jpg" % i))
        shutil.rmtree(tray, ignore_errors=True)
        write_json_at(d / "zine.json", {"title": draft["title"], "by": draft["by"], "rev": draft.get("rev")})
        return {"id": "mine/" + d.name}
    if what == "unrack":
        for f in pages_in(d):
            f.unlink()
        return {}
    if what == "copy":
        draft = read_draft(d)
        draft.update(title=(draft["title"][:72] + ", again").strip(", "), rev=1)
        to = new_folder(draft["title"])
        if (d / "parts").is_dir():
            shutil.copytree(d / "parts", to / "parts")
        write_draft(to, draft)
        return {"id": to.name}
    if what == "bin":                               # never really deleted: it moves next door, and can come back
        return throw_away(d)
    raise Problem("No such address.")


def throw_away(d):
    away = DATA / "zines-thrown-away"
    away.mkdir(exist_ok=True)
    name = "%s-%d" % (d.name, time.time() * 1000)
    d.rename(away / name)
    return {"undo": name}


def unbin(name):
    d = next((d for d in zine_folders(DATA / "zines-thrown-away") if d.name == name), None)
    if not d:
        raise Problem("That zine couldn't be found.")
    to = MY_ZINES / re.sub(r"-\d+$", "", d.name)
    d.rename(to if not to.exists() else MY_ZINES / d.name)
    return {}


def write_json_at(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=1), "utf-8")


def my_picture(path):
    """A page or a picture from one of your zines, and nothing else that might be in the folder."""
    bits = [urllib.parse.unquote(b) for b in path.split("/")[2:]]
    if len(bits) not in (2, 3) or (len(bits) == 3 and bits[1] != "parts") or any(not b or b[0] == "." or re.search(r'[/\\:\0]', b) for b in bits):
        return None
    f = MY_ZINES.joinpath(*bits)
    if f.suffix.lower() not in PICTURES or not f.is_file() or not f.resolve().is_relative_to(MY_ZINES.resolve()):
        return None
    return f


# ---------- sharing zines ----------
# A .zine file is a zip holding 1.jpg, 2.jpg... and zine.json with the title and the name. Nothing else goes in or comes out.
MOST_PAGES, PAGE_BYTES, FILE_BYTES = 120, 12_000_000, 60_000_000


def picture_shape(raw):
    """(kind, width, height) from a JPG or PNG's own header, or None if it isn't one."""
    if raw[:8] == b"\x89PNG\r\n\x1a\n" and raw[12:16] == b"IHDR" and len(raw) > 33:
        return (".png",) + struct.unpack(">II", raw[16:24])
    for mark, start, end in jpg_parts(raw):
        if 0xC0 <= mark <= 0xCF and mark not in (0xC4, 0xC8, 0xCC) and end - start >= 10:
            h, w = struct.unpack(">HH", raw[start + 5:start + 9])
            return ".jpg", w, h
    return None


def jpg_parts(raw):
    """The labelled blocks at the front of a JPG: (label, start, end)."""
    i = 2 if raw[:2] == b"\xff\xd8" else len(raw)
    while i + 4 <= len(raw) and raw[i] == 0xFF and raw[i + 1] != 0xDA:
        end = i + 2 + struct.unpack(">H", raw[i + 2:i + 4])[0]
        yield raw[i + 1], i, end
        i = end


def without_notes(raw):
    """A photo can carry where and when it was taken. That stays home."""
    if raw[:2] != b"\xff\xd8":
        return raw
    out, at = b"\xff\xd8", 2
    for mark, start, end in jpg_parts(raw):
        if mark not in (0xE1, 0xED, 0xFE):
            out += raw[start:end]
        at = end
    return out + raw[at:]


def find_zine(rid):
    """A zine on the rack, by the name the rack uses for it: its folder, title, name and pages."""
    rid = str(rid)
    home, name = (MY_ZINES, rid[5:]) if rid.startswith("mine/") else (ROOT / "static" / "zines", rid)
    d = next((d for d in zine_folders(home) if d.name == name), None)
    files = pages_in(d)[:MOST_PAGES] if d else []
    if not files:
        raise Problem("That zine isn't on the rack any more.")
    about, pages = about_zine(d), []
    for f in files:
        raw = without_notes(f.read_bytes())
        shape = picture_shape(raw)
        if not shape:
            raise Problem("Only zines with JPG or PNG pages can be shared.")
        pages.append((raw,) + shape)
    title = str(about.get("title") or re.sub(r"^\d+[-_ ]*", "", d.name) or d.name)[:80]
    return title, str(about.get("by") or "")[:80], pages


def zine_file(title, by, pages):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_STORED) as z:
        def put(name, data):                        # with one fixed date, so the same zine always makes the same file
            z.writestr(zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0)), data)
        put("zine.json", json.dumps({"zine": 1, "title": title, "by": by, "pages": len(pages)}, ensure_ascii=False))
        for n, (raw, kind, _, _) in enumerate(pages, 1):
            put("%d%s" % (n, kind), raw)
    return out.getvalue()


def take_in(data):
    """Puts a zine file somebody sent on the rack. It came from outside, so every piece is checked first."""
    sorry = Problem("That isn't a zine file, or it was damaged on the way.")
    try:
        raw = base64.b64decode(str(data), validate=True)
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            infos = {i.filename: i for i in z.infolist()}

            def read(name, limit):
                with z.open(infos[name]) as f:
                    got = f.read(limit + 1)
                if len(got) > limit:
                    raise sorry
                return got
            about = json.loads(read("zine.json", 20_000).decode("utf-8"))
            if not isinstance(about, dict) or len(infos) > MOST_PAGES + 1:
                raise sorry
            pages, total = [], 0
            for n in range(1, MOST_PAGES + 1):
                name = next((x for x in ("%d.jpg" % n, "%d.png" % n) if x in infos), None)
                if not name:
                    break
                page = read(name, PAGE_BYTES)
                shape, total = picture_shape(page), total + len(page)
                if not shape or shape[0] != name[-4:] or not all(1 <= side <= 6000 for side in shape[1:]) or total > FILE_BYTES:
                    raise sorry
                pages.append((name, page))
            if not pages or len(pages) != len(infos) - 1:
                raise sorry
    except (binascii.Error, ValueError, KeyError, zipfile.BadZipFile, zlib.error, struct.error, NotImplementedError, RuntimeError, EOFError):
        raise sorry
    mark = hashlib.sha256(b"".join(p for _, p in pages)).hexdigest()

    def line(key):
        return re.sub(r"[\x00-\x1f\x7f]+", " ", str(about.get(key) or "")).strip()[:80]
    for d in zine_folders(MY_ZINES):
        have = about_zine(d)
        if have.get("mark") == mark:                # already here: just make sure it's out on the rack
            write_json_at(d / "zine.json", dict(have, off=False))
            return {"id": "mine/" + d.name, "again": True}
    d = new_folder(line("title"))
    for name, page in pages:
        (d / name).write_bytes(page)
    write_json_at(d / "zine.json", {"title": line("title") or "No name", "by": line("by"), "mark": mark})
    return {"id": "mine/" + d.name}


def pdf(title, pages, fold):
    """The zine as a PDF: one page at a time to read, or two to a side of letter paper, in the order that comes out right when folded."""
    objs = [b"", b"", b""]                          # 1 catalog, 2 page list, 3 title

    def add(head, body=None):
        objs.append(head if body is None else head[:-2] + b" /Length %d >>\nstream\n" % len(body) + body + b"\nendstream")
        return len(objs)

    def image(raw, kind, w, h):
        base = b"<< /Type /XObject /Subtype /Image /Width %d /Height %d " % (w, h)
        if kind == ".jpg":
            sof = next(raw[s:e] for m, s, e in jpg_parts(raw) if 0xC0 <= m <= 0xCF and m not in (0xC4, 0xC8, 0xCC))
            color = {1: b"/DeviceGray", 3: b"/DeviceRGB"}.get(sof[9])
            if not color:
                raise Problem("One of the pages is saved in print colors, which a PDF made here can't show. Save it as an ordinary JPG.")
            return add(base + b"/ColorSpace " + color + b" /BitsPerComponent 8 /Filter /DCTDecode >>", raw)
        depth, color, _, _, laced = raw[24:29]
        plte, data, i = b"", b"", 8
        while i + 8 <= len(raw):
            size, what = struct.unpack(">I", raw[i:i + 4])[0], raw[i + 4:i + 8]
            if what == b"PLTE":
                plte = raw[i + 8:i + 8 + size]
            elif what == b"IDAT":
                data += raw[i + 8:i + 8 + size]
            i += size + 12
        if laced or color not in (0, 2, 3):
            raise Problem("One of the PNG pages can't go in a PDF. Save it as a JPG.")
        space = b"/DeviceGray" if color == 0 else b"/DeviceRGB" if color == 2 else b"[/Indexed /DeviceRGB %d <%s>]" % (len(plte) // 3 - 1, plte.hex().encode())
        return add(base + b"/ColorSpace " + space + b" /BitsPerComponent %d /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors %d /BitsPerComponent %d /Columns %d >> >>"
                   % (depth, 3 if color == 2 else 1, depth, w), data)
    art = [(image(*p), p[2], p[3]) for p in pages]
    if fold:
        while len(art) % 4:                         # a folded sheet has four sides; spare ones go inside the back cover
            art.insert(max(1, len(art) - 1), None)
        n = len(art)
        sides = [s for i in range(n // 4) for s in ([art[n - 1 - 2 * i], art[2 * i]], [art[2 * i + 1], art[n - 2 - 2 * i]])]
        sheets = [(792, 612, [(a, k * 396, 396, 612) for k, a in enumerate(s) if a]) for s in sides]
    else:
        sheets = [(612 * w / h, 612, [((i, w, h), 0, 612 * w / h, 612)]) for i, w, h in art]
    kids = []
    for W, H, spots in sheets:
        draw = b""
        for (i, w, h), x, bw, bh in spots:
            k = min(bw / w, bh / h)
            draw += b"q %.3f 0 0 %.3f %.3f %.3f cm /P%d Do Q\n" % (w * k, h * k, x + (bw - w * k) / 2, (bh - h * k) / 2, i)
        paint = add(b"<<  >>", draw)
        kids.append(add(b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.3f %.3f] /Resources << /XObject << %s >> >> /Contents %d 0 R >>"
                        % (W, H, b" ".join(b"/P%d %d 0 R" % (s[0][0], s[0][0]) for s in spots), paint)))
    objs[0] = b"<< /Type /Catalog /Pages 2 0 R%s >>" % (b" /ViewerPreferences << /Duplex /DuplexFlipShortEdge >>" if fold else b"")
    objs[1] = b"<< /Type /Pages /Count %d /Kids [%s] >>" % (len(kids), b" ".join(b"%d 0 R" % k for k in kids))
    objs[2] = b"<< /Title <FEFF%s> >>" % title.encode("utf-16-be").hex().encode()
    out, where = bytearray(b"%PDF-1.7\n%\xe2\xe3\xcf\xd3\n"), []
    for n, o in enumerate(objs, 1):
        where.append(len(out))
        out += b"%d 0 obj\n" % n + o + b"\nendobj\n"
    start = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1) + b"".join(b"%010d 00000 n \n" % w for w in where)
    return bytes(out + b"trailer\n<< /Size %d /Root 1 0 R /Info 3 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, start))


def file_name(title, what):
    name = re.sub(r"\s+", " ", re.sub(r"[^\w .-]", " ", title)).strip(" .")[:60].strip(" .") or what
    return what + " " + name if re.fullmatch(r"(?i)(con|prn|aux|nul|com\d|lpt\d)(\..*)?", name) else name       # names Windows keeps for itself


def shared(rid, kind):
    """(file name, type, contents) for one way of sharing a zine or a tape."""
    if kind in ("tape", "card"):
        return shared_tape(rid, kind)
    title, by, pages = find_zine(rid)
    name = file_name(title, "zine")
    if kind == "file":
        return name + ".zine", "application/octet-stream", zine_file(title, by, pages)
    if kind in ("pdf", "print"):
        return name + (" to print" if kind == "print" else "") + ".pdf", "application/pdf", pdf(title, pages, kind == "print")
    raise Problem("No such address.")


def hand_over(rid, kind):
    """For the installed apps, whose window can't download: save the file, then show it in Finder or Explorer."""
    name, _, data = shared(rid, kind)
    try:
        home = DATA / ("tapes-to-share" if kind in ("tape", "card") else "zines-to-share")
        home.mkdir(parents=True, exist_ok=True)
        (home / name).write_bytes(data)
    except OSError:
        raise Problem("Couldn't save the file. Check that your disk isn't full.")
    try:
        if sys.platform == "darwin":
            subprocess.Popen(["open", "-R", str(home / name)])
        elif os.name == "nt":
            subprocess.Popen('explorer /select,"%s"' % (home / name))
    except OSError:
        pass
    return {"name": name, "shown": True}


class Handler(SimpleHTTPRequestHandler):
    # Windows takes file types from the registry, where .js is often wrong and the shop won't load.
    extensions_map = dict(SimpleHTTPRequestHandler.extensions_map, **{
        ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
        ".gif": "image/gif", ".webp": "image/webp", ".woff2": "font/woff2"})

    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT / "static"), **k)

    def log_message(self, *a): pass

    def end_headers(self):
        # YouTube's player refuses to run (error 153) unless it is told which site embeds it.
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        if not self.path.startswith("/img"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def reply(self, obj, code=200):
        self.send(json.dumps(obj, ensure_ascii=False).encode(), "application/json; charset=utf-8", code)

    def send(self, body, kind, code=200, cache=None, name=None):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        if cache:
            self.send_header("Cache-Control", cache)
        if name:
            self.send_header("Content-Disposition", "attachment; filename*=UTF-8''" + urllib.parse.quote(name))
        self.end_headers()
        self.wfile.write(body)

    def guarded(self, fn):
        try:
            if not our_address(self.headers.get("Host") or ""):
                return self.reply({"error": "This address isn't the shop's."}, 403)
            fn()
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Problem as e:
            self.reply({"error": str(e)}, 400)
        except Exception as e:
            print("Lookup failed: %s: %s" % (type(e).__name__, e), file=sys.stderr)
            offline = isinstance(e, OSError)
            self.reply({"error": "Couldn't reach the music service. Check your internet connection and try again."
                        if offline else "YouTube Music sent back something unexpected. Try again; if it keeps "
                        "happening, run: bash start.sh --check"}, 502)

    def do_GET(self): self.guarded(self.route)

    def do_HEAD(self): self.guarded(super().do_HEAD)

    def route(self):
        u = urllib.parse.urlparse(self.path)
        q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
        p = u.path
        if p == "/api/bins":
            self.reply(load_bins())
        elif p == "/api/starter":
            self.reply(STARTER)
        elif p == "/api/artists":
            self.reply(MUSIC.find_artists(q.get("q", "").strip()[:100]) if q.get("q", "").strip() else [])
        elif p == "/api/suggest":
            self.reply(MUSIC.suggest(q.get("q", "").strip()[:100]) if q.get("q", "").strip() else [])
        elif p == "/api/dig":
            b = next((b for b in load_bins()["bins"] if b["id"] == q.get("bin")), None)
            if not b:
                raise Problem("That bin doesn't exist.")
            self.reply(MUSIC.dig(b))
        elif p == "/api/search":
            self.reply(MUSIC.search(q.get("q", "").strip()[:200]) if q.get("q", "").strip() else [])
        elif p == "/api/similar":
            self.reply(MUSIC.similar(q.get("artist", "")))
        elif p == "/api/album":
            self.reply(MUSIC.album(q.get("id", "")))
        elif p == "/api/link":
            self.reply(from_link(q.get("url", "").strip()))
        elif p == "/api/update":
            import updates
            mine = updates.version_of(ROOT)
            self.reply({"version": mine, "available": updates.available() if INSTALLED else ""})
        elif p == "/api/app":
            self.reply({"installed": INSTALLED})
        elif p == "/api/zines":
            self.reply(zines())
        elif p == "/api/zine":
            self.reply(read_draft(zine_dir(q.get("id", ""))) if q.get("id") else my_zines())
        elif p == "/api/share":
            name, kind, data = shared(q.get("id", ""), q.get("kind", ""))
            self.send(data, kind, name=name)
        elif p.startswith("/my-zines/"):
            f = my_picture(p)
            if not f:
                return self.reply({"error": "No such page."}, 404)
            self.send(f.read_bytes(), self.extensions_map[f.suffix.lower()])
        elif p == "/api/prizes":
            self.reply(load_prizes())
        elif p == "/api/tapes":
            self.reply(load_tapes())
        elif p == "/api/crates":
            self.reply(load_crates())
        elif p == "/img":
            if not allowed_image(q.get("u", "")):
                raise Problem("That image address isn't allowed.")
            with IMAGES.open(urllib.request.Request(q["u"], headers=UA), timeout=12) as r:
                kind = r.headers.get("Content-Type", "")
                if not kind.startswith("image/") or "svg" in kind:
                    raise Problem("That wasn't a picture.")
                self.send(r.read(8_000_000), kind, cache="max-age=604800")
        elif p.startswith("/demo-cover/"):
            h = int(re.sub(r"\D", "", p) or 0) * 47 % 360
            self.send(('<svg xmlns="http://www.w3.org/2000/svg" width="544" height="544"><rect width="544" height="544" '
                       'fill="hsl(%d 60%% 40%%)"/><circle cx="272" cy="272" r="170" fill="hsl(%d 80%% 65%%)"/></svg>'
                       % (h, h + 140)).encode(), "image/svg+xml")
        elif p.startswith("/api/"):
            self.reply({"error": "No such address."}, 404)
        else:
            super().do_GET()

    def update(self):
        import updates
        if not INSTALLED:
            raise Problem("This copy runs straight from its folder, so it doesn't update itself.")
        with SAVE:                                  # never in the middle of saving a crate
            try:
                version = updates.install(DATA)
            except (OSError, ValueError, SyntaxError) as e:
                print("Update failed: %s" % e, file=sys.stderr)
                raise Problem(str(e) if type(e) is ValueError else "The update couldn't be downloaded. Check your connection and try again.")
        self.reply({"version": version})
        threading.Timer(.5, lambda: os._exit(42)).start()       # boot.py starts the new version

    def do_PUT(self): self.guarded(self.put)

    def put(self):
        origin = self.headers.get("Origin")
        if origin and urllib.parse.urlparse(origin).netloc != self.headers.get("Host"):
            return self.reply({"error": "This can only be changed from the app itself."}, 403)
        zine = re.fullmatch(r"/api/zine/([a-z]+)", self.path)
        if not zine and self.path not in ("/api/crates", "/api/tapes", "/api/prizes", "/api/tape/add", "/api/tape/card", "/api/bins", "/api/update", "/api/share") or "application/json" not in self.headers.get("Content-Type", ""):
            return self.reply({"error": "No such address."}, 404)
        if self.path == "/api/update":
            return self.update()
        size = int(self.headers.get("Content-Length") or 0)
        if size > (FILE_BYTES * 4 // 3 + 1_000_000 if self.path == "/api/zine/add" else 20_000_000):
            raise Problem("That's too much to save at once.")
        body = json.loads(self.rfile.read(size))
        if not isinstance(body, dict):
            raise Problem("That couldn't be read, so nothing was saved.")
        if self.path == "/api/share":
            mine = ipaddress.ip_address(self.client_address[0]).is_loopback       # never put files on this computer for somebody else's
            return self.reply(hand_over(body.get("id"), body.get("kind")) if mine and INSTALLED else {"download": True})
        if zine:
            return self.reply(unbin(body.get("name")) if zine.group(1) == "unbin" else zine_change(zine.group(1), body))
        if self.path == "/api/tape/add":
            return self.reply(tape_in(body.get("data")))
        if self.path == "/api/tape/card":
            return self.reply(card_in(body))
        if self.path == "/api/bins":
            return self.reply(save_bins(body))
        saved, current = {"/api/tapes": save_tapes, "/api/prizes": save_prizes}.get(self.path, save_crates)(body)
        self.reply(saved or current, 200 if saved else 409)


# ---------- live self-test ----------
def check():
    bad = 0

    def step(label, fn):
        nonlocal bad
        try:
            value, note = fn()
            print("  ok    %-34s %s" % (label, note))
            return value
        except Exception as e:
            bad += 1
            print("  FAIL  %-34s %s: %s" % (label, type(e).__name__, str(e)[:160]))

    def need(v, note):
        if not v:
            raise RuntimeError("came back empty")
        return v, note(v)

    print("\nChecking the live connections\n")
    aid = step("Find an artist", lambda: need(MUSIC.artist_id("Curtis Mayfield"), str))
    recs = step("List their records", lambda: need(MUSIC.records_by(aid), lambda v: "%d, e.g. %s" % (len(v), v[0]["title"])))
    step("Find similar artists", lambda: need(MUSIC.related(aid), lambda v: "%d found" % len(v)))
    if recs:
        alb = step("Open a tracklist", lambda: need(MUSIC.album(recs[0]["id"]), lambda v: "%d tracks" % len(v["tracks"])))
        if alb and not alb["tracks"]:
            bad += 1
            print("  FAIL  Playable tracks                    none on that record")
        step("Load a cover", lambda: need(IMAGES.open(recs[0]["cover"], timeout=12).read(), lambda v: "%d KB" % (len(v) // 1024)))
    step("Search for a record", lambda: need(MUSIC.search("Maggot Brain"), lambda v: "%d results" % len(v)))
    step("Look up an artist to add", lambda: need(MUSIC.find_artists("Anri"), lambda v: v[0]["name"]))
    step("Find artists for a genre", lambda: need(MUSIC.suggest("acid jazz"), lambda v: ", ".join(a["name"] for a in v[:4])))
    for b in load_bins()["bins"]:
        step("Fill the %s bin" % b["name"], lambda: need(MUSIC.dig(b), lambda v: "%d records" % len(v)))
    step("Read a YouTube link", lambda: need(from_link("https://youtu.be/dQw4w9WgXcQ"), lambda v: v["title"]))
    step("Read a SoundCloud link", lambda: need(from_link("https://soundcloud.com/forss/flickermood"), lambda v: v["title"]))
    print("\n%s\n" % ("Everything works." if not bad else "%d thing(s) failed. Paste this output back to Claude." % bad))
    return 1 if bad else 0


def main(argv=None, started=None):
    global MUSIC, CRATES, TAPES, PRIZES, MY_BINS, MY_ZINES, LAN
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--port", type=int, default=8733)
    for flag in ("--lan", "--demo", "--check"):
        ap.add_argument(flag, action="store_true")
    args = ap.parse_args(argv)
    LAN = args.lan
    for stream in (sys.stdout, sys.stderr):        # Windows consoles can't print every artist's name
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="replace")
    MUSIC = Demo() if args.demo else YouTubeMusic()
    if args.demo:
        CRATES, TAPES, PRIZES, MY_BINS, MY_ZINES = DATA / "demo-crates.json", DATA / "demo-tapes.json", DATA / "demo-prizes.json", DATA / "demo-bins.json", DATA / "demo-zines"
    else:
        bring_crates_along()
    if args.check:
        sys.exit(check())
    try:
        httpd = ThreadingHTTPServer(("0.0.0.0" if args.lan else "127.0.0.1", args.port), Handler)
    except OSError:
        print("Port %d is busy. The app may already be running; if not, add --port 8734." % args.port, file=sys.stderr)
        sys.exit(43)                                # boot.py knows this isn't the app's fault
    print("Crate Digger is open at http://localhost:%d  (Ctrl+C to close)" % args.port, flush=True)
    if started:
        started(httpd)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nClosed.")


if __name__ == "__main__":
    main()
