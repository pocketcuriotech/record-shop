#!/usr/bin/env python3
"""Crate Digger helper: looks things up on YouTube Music and keeps your crates.

python server.py            run on this computer only (http://localhost:8733)
python server.py --lan      also reachable from other devices on your network
python server.py --demo     invented records, no internet needed
python server.py --check    test every live connection and report
"""
import argparse, ipaddress, json, os, random, re, shutil, ssl, sys, threading, time
import unicodedata
import urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = Path(os.environ.get("CRATE_DIGGER_DATA") or Path.home() / ".crate-digger")   # outside the app, so updates keep it
CRATES = DATA / "crates.json"
MY_BINS = DATA / "bins.json"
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


def zines():
    """The rack. Every folder in static/zines is one zine: its pictures are the pages, in number order. An optional
    zine.json gives it a title and says who made it. The highest folder name goes at the top of the rack."""
    out, count = [], lambda s: [int(x) if x.isdigit() else x.lower() for x in re.split(r"(\d+)", s)]
    home = ROOT / "static" / "zines"
    for d in sorted((d for d in home.iterdir() if d.is_dir() and not d.name.startswith(".")) if home.is_dir() else [],
                    key=lambda d: count(d.name), reverse=True):
        pages = sorted((f.name for f in d.iterdir() if f.suffix.lower() in (".png", ".jpg", ".jpeg", ".gif", ".webp")
                        and not f.name.startswith(".")), key=count)
        if not pages:
            continue
        try:
            about = json.loads((d / "zine.json").read_text("utf-8"))
        except (OSError, ValueError):
            about = {}
        about = about if isinstance(about, dict) else {}
        title = str(about.get("title") or re.sub(r"^\d+[-_ ]*", "", d.name).replace("-", " ").replace("_", " ").strip() or d.name)
        out.append({"id": d.name, "title": title[:80], "by": str(about.get("by") or "")[:80],
                    "pages": ["zines/%s/%s" % (urllib.parse.quote(d.name), urllib.parse.quote(f)) for f in pages[:120]]})
    return out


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

    def send(self, body, kind, code=200, cache=None):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        if cache:
            self.send_header("Cache-Control", cache)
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
        elif p == "/api/zines":
            self.reply(zines())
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
        if self.path not in ("/api/crates", "/api/bins", "/api/update") or "application/json" not in self.headers.get("Content-Type", ""):
            return self.reply({"error": "No such address."}, 404)
        if self.path == "/api/update":
            return self.update()
        size = int(self.headers.get("Content-Length") or 0)
        if size > 20_000_000:
            raise Problem("That's too much to save at once.")
        body = json.loads(self.rfile.read(size))
        if self.path == "/api/bins":
            return self.reply(save_bins(body))
        saved, current = save_crates(body)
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
    global MUSIC, CRATES, MY_BINS, LAN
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
        CRATES, MY_BINS = DATA / "demo-crates.json", DATA / "demo-bins.json"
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
