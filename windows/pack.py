"""usage: windows/pack.py out.zip  - builds the Windows download from this repo."""
import os
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KIT = os.path.join(ROOT, "windows", "kit")
TOP = "Record Shop for Windows"

with zipfile.ZipFile(sys.argv[1], "w", zipfile.ZIP_DEFLATED) as z:
    def tree(src, to):
        for folder, dirs, files in os.walk(src):
            dirs[:] = sorted(d for d in dirs if d != "__pycache__")
            for f in sorted(files):
                path = os.path.join(folder, f)
                z.write(path, to + "/" + os.path.relpath(path, src).replace(os.sep, "/"))

    tree(KIT, TOP)
    z.write(os.path.join(ROOT, "version.txt"), TOP + "/files/version.txt")
    for f in ("server.py", "updates.py", "boot.py", "bins.json", "version.txt", "update.json"):
        z.write(os.path.join(ROOT, f), TOP + "/files/app/" + f)
    tree(os.path.join(ROOT, "static"), TOP + "/files/app/static")
    tree(os.path.join(ROOT, "lib"), TOP + "/files/lib")
