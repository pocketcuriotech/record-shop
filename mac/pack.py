"""usage: mac/pack.py out.zip  - builds the Mac download from this repo (needs ziglang and pillow)."""
import subprocess, sys, tempfile, time, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOP = "Record Shop for Mac"
with tempfile.TemporaryDirectory() as tmp, zipfile.ZipFile(sys.argv[1], "w", zipfile.ZIP_DEFLATED) as z:
    subprocess.run([sys.executable, str(ROOT / "mac" / "build.py"), str(ROOT), tmp], check=True)

    def put(path, name, run=False):         # keep the "may be run" mark, which plain zips lose
        info = zipfile.ZipInfo(TOP + "/" + name, time.localtime()[:6])
        info.create_system, info.compress_type = 3, zipfile.ZIP_DEFLATED
        info.external_attr = (0o100755 if run else 0o100644) << 16
        z.writestr(info, Path(path).read_bytes())
    put(ROOT / "Install Mac App.command", "Install Record Shop.command", True)
    put(ROOT / "mac" / "Read me.txt", "Read me.txt")
    for f in sorted(Path(tmp).rglob("*")):
        if f.is_file():
            put(f, "files/" + f.relative_to(tmp).as_posix(), f.name == "RecordShop")
