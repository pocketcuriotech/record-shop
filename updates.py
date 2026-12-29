"""Checks GitHub for a newer version of the shop and installs it.

The new version goes into ~/.crate-digger/app. The installed app itself is never changed,
so if an update turns out to be broken, boot.py goes back to the version that came with it."""
import io, json, re, shutil, ssl, time, urllib.error, urllib.request, zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
KEEP = re.compile(r"(server\.py|updates\.py|boot\.py|bins\.json|version\.txt|update\.json|(static|lib)/.+)")
try:
    import certifi
    TLS = ssl.create_default_context(cafile=certifi.where())
except ImportError:
    TLS = ssl.create_default_context()


def number(text):
    text = (text or "").strip()
    return tuple(int(n) for n in text.split(".")) if re.fullmatch(r"\d+(\.\d+){1,5}", text) else ()


def version_of(folder):
    try:
        return (Path(folder) / "version.txt").read_text("utf-8").strip()
    except OSError:
        return ""


def source():
    s = json.loads((HERE / "update.json").read_text("utf-8"))
    if not re.fullmatch(r"[\w.-]+/[\w.-]+", s["repo"]) or not re.fullmatch(r"[\w.-]+", s["branch"]):
        raise ValueError("update.json doesn't name a GitHub repo")
    return s["repo"], s["branch"]


def get(url, limit):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "RecordShop"}), timeout=20, context=TLS) as r:
        data = r.read(limit + 1)
    if len(data) > limit:
        raise ValueError("The download was larger than expected, so nothing was changed.")
    return data


_seen = {"at": 0, "version": ""}


def latest():
    """Newest version on GitHub, or "" when there's nothing to compare with. Asks at most every ten minutes."""
    if time.time() - _seen["at"] > 600:
        _seen["at"] = time.time()
        try:
            _seen["version"] = get("https://raw.githubusercontent.com/%s/%s/version.txt" % source(), 200).decode().strip()
        except (OSError, ValueError, KeyError):
            pass
    return _seen["version"] if number(_seen["version"]) else ""


def available():
    new = latest()
    return new if new and number(new) > number(version_of(HERE)) else ""


def install(home):
    data = get("https://codeload.github.com/%s/zip/refs/heads/%s" % source(), 60_000_000)
    home = Path(home)
    fresh, now, old = home / "app-new", home / "app", home / "app-previous"
    shutil.rmtree(fresh, ignore_errors=True)
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        if z.testzip():
            raise ValueError("The download was damaged. Try again.")
        for info in z.infolist():
            name = info.filename.split("/", 1)[-1]          # GitHub puts everything in one top folder
            if info.is_dir() or not KEEP.fullmatch(name):
                continue
            if any(p in ("", ".", "..") or "\\" in p or ":" in p for p in name.split("/")) or info.file_size > 20_000_000:
                raise ValueError("The download didn't look right, so nothing was changed.")
            to = fresh / name
            to.parent.mkdir(parents=True, exist_ok=True)
            to.write_bytes(z.read(info))
    for part in ("server.py", "updates.py", "boot.py"):
        compile((fresh / part).read_text("utf-8"), part, "exec")
    if number(version_of(fresh)) <= number(version_of(HERE)) or not (fresh / "static" / "index.html").is_file() or not (fresh / "lib" / "ytmusicapi").is_dir():
        raise ValueError("The new version is incomplete, so nothing was changed.")
    shutil.rmtree(old, ignore_errors=True)
    if now.exists():
        now.rename(old)
    fresh.rename(now)
    return version_of(now)
