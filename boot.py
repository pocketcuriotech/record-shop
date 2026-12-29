"""Runs the shop's server for the installed Mac and Windows apps, always on the newest good version.

Mac app:  python boot.py            (stops when the app that started it goes away)
Windows:  launcher.py imports Shop from here."""
import os, subprocess, sys, threading, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
HOME = Path(os.environ.get("CRATE_DIGGER_DATA") or Path.home() / ".crate-digger")
RESTART = 42                                        # the server exits with this after installing an update
BUSY = 43                                           # and with this when something else has the port


def version(folder):
    try:
        return tuple(int(n) for n in (folder / "version.txt").read_text("utf-8").strip().split("."))
    except (OSError, ValueError):
        return ()


class Shop:
    def __init__(self, bundled=HERE, port=8733):
        self.bundled, self.port, self.child, self.closing = Path(bundled), port, None, False

    def folder(self):
        updated = HOME / "app"
        return updated if (updated / "server.py").is_file() and version(updated) > version(self.bundled) else self.bundled

    def start(self):
        app = self.folder()
        libs = next((p for p in (app / "lib", self.bundled / "lib", self.bundled.parent / "lib") if p.is_dir()), app)
        code = "import sys; sys.path[:0] = %r; import server; server.main(['--port', '%d'])" % ([str(app), str(libs)], self.port)
        HOME.mkdir(parents=True, exist_ok=True)
        with open(HOME / "log.txt", "w", encoding="utf-8") as log:
            self.child = subprocess.Popen([sys.executable, "-B", "-c", code], cwd=str(HOME), stdin=subprocess.DEVNULL, stdout=log, stderr=log,
                                          env=dict(os.environ, RECORD_SHOP_APP="1", PYTHONUTF8="1"), creationflags=0x08000000 if os.name == "nt" else 0)
        return app

    def run(self):
        """Keep the server going until it closes for good. Returns its exit code."""
        while True:
            began, app = time.time(), self.start()
            code = self.child.wait()
            if self.closing:
                return 0
            if code == RESTART:
                continue
            if code == BUSY:
                return code
            if code and app != self.bundled and time.time() - began < 15:       # a bad update: set it aside
                app.rename(HOME / ("app-broken-%d" % time.time()))
                continue
            return code

    def stop(self):
        self.closing = True
        if self.child and self.child.poll() is None:
            self.child.terminate()


if __name__ == "__main__":
    shop, parent = Shop(), os.getppid()

    def watch():
        while os.getppid() == parent:
            time.sleep(1)
        shop.stop()
    threading.Thread(target=watch, daemon=True).start()
    import signal
    signal.signal(signal.SIGTERM, lambda *a: shop.stop())
    sys.exit(shop.run())
