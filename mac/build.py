"""Builds Record Shop.app from the shop folder. usage: build.py <shop folder> <output folder>"""
import os, plistlib, shutil, struct, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image
src, out = Path(sys.argv[1]), Path(sys.argv[2]) / "Record Shop.app"
here = Path(__file__).parent; res = out / "Contents/Resources"; (out / "Contents/MacOS").mkdir(parents=True); (res / "app").mkdir(parents=True)
# One program for both kinds of Mac: build each, then join them in a "universal" file.
parts = []
with tempfile.TemporaryDirectory() as tmp:
    for arch, cpu, sub in (("x86_64", 0x01000007, 3), ("aarch64", 0x0100000C, 0)):
        exe = Path(tmp) / arch
        subprocess.run([sys.executable, "-m", "ziglang", "cc", "-target", arch + "-macos.12.0", "-O2", "-s", "-o", str(exe), str(here / "app.c")], check=True)
        parts.append((cpu, sub, exe.read_bytes()))
head, body, at = struct.pack(">II", 0xCAFEBABE, len(parts)), b"", 1 << 14
for cpu, sub, data in parts:
    head += struct.pack(">IIIII", cpu, sub, at, len(data), 14); pad = -len(data) % (1 << 14); body += data + bytes(pad); at += len(data) + pad
(out / "Contents/MacOS/RecordShop").write_bytes((head.ljust(1 << 14, b"\0") + body)[:at - pad])
os.chmod(out / "Contents/MacOS/RecordShop", 0o755)
for f in ("server.py", "updates.py", "boot.py", "bins.json", "version.txt", "update.json"): shutil.copy(src / f, res / "app" / f)
for d in ("static", "lib"): shutil.copytree(src / d, res / "app" / d, ignore=shutil.ignore_patterns("__pycache__", ".DS_Store"))
v = (src / "version.txt").read_text().strip()
plistlib.dump({"CFBundleName": "Record Shop", "CFBundleDisplayName": "Record Shop", "CFBundleIdentifier": "local.recordshop.app", "CFBundleExecutable": "RecordShop", "CFBundleIconFile": "icon", "CFBundlePackageType": "APPL",
  "CFBundleShortVersionString": ".".join(v.split(".")[:3]), "CFBundleVersion": v, "LSMinimumSystemVersion": "12.0", "LSApplicationCategoryType": "public.app-category.music", "NSHighResolutionCapable": True, "NSPrincipalClass": "NSApplication",
  "NSAppTransportSecurity": {"NSAllowsLocalNetworking": True}}, open(out / "Contents/Info.plist", "wb"))
(out / "Contents/PkgInfo").write_text("APPL????")
art = Image.open(here / "icon1024.png").convert("RGBA"); tile = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
from PIL import ImageDraw
mask = Image.new("L", (1024, 1024), 0); ImageDraw.Draw(mask).rounded_rectangle([100, 100, 924, 924], 185, fill=255); tile.paste(Image.new("RGBA", (1024, 1024), "#f3e3b8"), (0, 0), mask); a = art.resize((660, 660), Image.LANCZOS); tile.alpha_composite(a, (182, 182)); tile.save(res / "icon.icns")
