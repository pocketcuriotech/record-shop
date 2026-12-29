"""Opens the record shop in its own window on Windows. Closing the window closes the shop."""
import os, subprocess, sys, threading, time, traceback, urllib.request, webbrowser
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE / "app")]                 # Windows' portable Python only looks where it is told
HOME = Path(os.environ.get("CRATE_DIGGER_DATA") or Path.home() / ".crate-digger")
PORT = 8733
URL = "http://localhost:%d" % PORT


def tell(text, kind=0x40):
    if os.name == "nt":
        import ctypes
        ctypes.windll.user32.MessageBoxW(None, text, "Record Shop", kind)
    else:
        print("[message]", text)


def running():
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open("http://127.0.0.1:%d/api/bins" % PORT, timeout=2) as r:
            return b'"floor"' in r.read()
    except OSError:
        return False


def find_browser():
    """Edge comes with Windows; Chrome works the same way."""
    if os.environ.get("RECORD_SHOP_BROWSER"):
        return os.environ["RECORD_SHOP_BROWSER"]
    for exe in (r"Microsoft\Edge\Application\msedge.exe", r"Google\Chrome\Application\chrome.exe"):
        for base in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"):
            path = Path(os.environ.get(base) or "Z:/none") / exe
            if path.is_file():
                return str(path)
    return None


def window(browser):
    return subprocess.Popen([browser, "--app=" + URL, "--user-data-dir=" + str(HOME / "window"), "--window-size=1400,900",
                             "--no-first-run", "--no-default-browser-check", "--disable-background-mode",
                             "--autoplay-policy=no-user-gesture-required"])


def main():
    HOME.mkdir(parents=True, exist_ok=True)
    browser = find_browser()
    if running():                                   # already open: bring up another view of it
        return window(browser) if browser else webbrowser.open(URL)
    import boot                                     # runs the server, on the newest good version
    shop, result = boot.Shop(HERE / "app", PORT), {}
    keeper = threading.Thread(target=lambda: result.update(code=shop.run()), daemon=True)
    keeper.start()
    for _ in range(120):
        if running() or not keeper.is_alive():
            break
        time.sleep(.25)
    if not running():
        shop.stop()
        return tell("The shop couldn't open.\n\nDetails are in %s" % (HOME / "log.txt"), 0x10)
    try:
        if browser:
            began = time.time()
            window(browser).wait()
            if time.time() - began > 8:
                return
        else:
            webbrowser.open(URL)
        # No window of our own to watch, so ask instead.
        tell("The shop is open in your browser.\n\nPress OK when you want to close it.")
    finally:
        shop.stop()


if __name__ == "__main__":
    HOME.mkdir(parents=True, exist_ok=True)
    if sys.stdout is None or os.name == "nt":       # started without a console
        sys.stdout = sys.stderr = open(HOME / "app-log.txt", "w", encoding="utf-8", errors="replace", buffering=1)
    try:
        main()
    except Exception as e:
        traceback.print_exc()
        tell("The shop ran into a problem.\n\n%s\n\nDetails are in %s" % (e, HOME / "app-log.txt"), 0x10)
