// Record Shop for Mac: one native window around the shop, which runs quietly in the background.
// Written against the Objective-C runtime directly so it can be built without Xcode.
#include <arpa/inet.h>
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <pthread.h>
#include <signal.h>
#include <spawn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <unistd.h>

typedef void *id; typedef void *SEL; typedef void *Class; typedef signed char BOOL;
typedef struct { double x, y, w, h; } Rect;
extern char **environ;
static void *send_; static Class (*cls)(const char *); static SEL (*sel)(const char *);
static Class (*allocPair)(Class, const char *, size_t); static void (*regPair)(Class); static BOOL (*addMethod)(Class, SEL, void *, const char *);
#define M(ret, ...) ((ret (*)(id, SEL, ##__VA_ARGS__))send_)
#define C(name) ((id)cls(name))
#define S(name) sel(name)
static id msg(id o, const char *s) { return M(id)(o, S(s)); }
static id msg1(id o, const char *s, id a) { return M(id, id)(o, S(s), a); }
static void set(id o, const char *s, long v) { M(void, long)(o, S(s), v); }
static id str(const char *s) { return M(id, const char *)(C("NSString"), S("stringWithUTF8String:"), s); }
static id url(const char *s) { return msg1(C("NSURL"), "URLWithString:", str(s)); }
static BOOL can(id o, const char *s) { return M(BOOL, SEL)(o, S("respondsToSelector:"), S(s)); }

static id app, window, web, delegate; static pid_t child = 0; static volatile int quitting = 0;
#define SHOP "http://localhost:8733/"

// 1 = the shop answers, 0 = nothing there, -1 = something else is using the port
static int probe(void) {
  int fd = socket(AF_INET, SOCK_STREAM, 0); if (fd < 0) return 0;
  struct timeval tv = {2, 0}; setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv); setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof tv);
  int one = 1; setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &one, sizeof one);
  struct sockaddr_in a; memset(&a, 0, sizeof a); a.sin_family = AF_INET; a.sin_port = htons(8733); a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
  if (connect(fd, (struct sockaddr *)&a, sizeof a)) { close(fd); return 0; }
  const char *q = "GET /api/bins HTTP/1.0\r\nHost: localhost:8733\r\n\r\n"; char b[4096]; size_t n = 0; ssize_t r;
  if (write(fd, q, strlen(q)) > 0) while (n < sizeof b - 1 && (r = read(fd, b + n, sizeof b - 1 - n)) > 0) n += (size_t)r;
  b[n] = 0; close(fd); return strstr(b, "\"floor\"") ? 1 : -1;
}

static int findPython(char *out, size_t cap) {
  struct stat st;
  snprintf(out, cap, "%s/.crate-digger/python/bin/python3.13", getenv("HOME") ? getenv("HOME") : "");      // the copy our installer fetched
  if (!stat(out, &st) && access(out, X_OK) == 0) return 1;
  for (int h = 0; h < 3; h++) for (int v = 14; v >= 10; v--) {
    if (h == 0) snprintf(out, cap, "/Library/Frameworks/Python.framework/Versions/3.%d/bin/python3.%d", v, v); else snprintf(out, cap, "%s/python3.%d", h == 1 ? "/opt/homebrew/bin" : "/usr/local/bin", v);
    if (!stat(out, &st) && access(out, X_OK) == 0) return 1;
  }
  return 0;
}

static long ask(const char *title, const char *text, const char *yes, const char *no) {
  id a = msg(msg(C("NSAlert"), "alloc"), "init"); msg1(a, "setMessageText:", str(title)); msg1(a, "setInformativeText:", str(text)); msg1(a, "addButtonWithTitle:", str(yes)); if (no) msg1(a, "addButtonWithTitle:", str(no));
  return M(long)(a, S("runModal")) == 1000;
}

static void onMain(const char *s) { M(void, SEL, id, BOOL)(delegate, S("performSelectorOnMainThread:withObject:waitUntilDone:"), S(s), NULL, 0); }
static void *waitForShop(void *x) {
  (void)x; for (int i = 0; i < 150 && !quitting; i++) { if (probe() == 1) { onMain("shopReady"); return NULL; } usleep(200000); if (child && waitpid(child, NULL, WNOHANG) == child) { child = 0; break; } }
  if (!quitting) onMain("shopFailed"); return NULL;
}

static void startShop(void) {
  int p = probe();
  if (p == -1) { ask("Something else is using the shop's spot", "Another program on this Mac is using port 8733. Close it, then open Record Shop again.", "Quit", NULL); msg1(app, "terminate:", NULL); return; }
  if (p == 0) {
    char py[512], boot[2048], log[1024], home[1024]; const char *res = M(const char *)(msg(msg(C("NSBundle"), "mainBundle"), "resourcePath"), S("UTF8String")); snprintf(boot, sizeof boot, "%s/app/boot.py", res);
    if (!findPython(py, sizeof py)) { if (ask("Record Shop needs Python", "Run Install Record Shop again to set it up, or install Python 3.10 or newer from python.org.", "Open python.org", "Quit")) msg1(msg(C("NSWorkspace"), "sharedWorkspace"), "openURL:", url("https://www.python.org/downloads/macos/")); msg1(app, "terminate:", NULL); return; }
    snprintf(home, sizeof home, "%s/.crate-digger", getenv("HOME") ? getenv("HOME") : "/tmp"); mkdir(home, 0700); snprintf(log, sizeof log, "%s/app-log.txt", home);
    char *argv[] = {py, "-I", "-B", boot, NULL}; posix_spawn_file_actions_t f; posix_spawnattr_t at; posix_spawn_file_actions_init(&f); posix_spawnattr_init(&at);
    posix_spawn_file_actions_addopen(&f, 0, "/dev/null", O_RDONLY, 0); posix_spawn_file_actions_addopen(&f, 1, log, O_WRONLY | O_CREAT | O_TRUNC, 0600); posix_spawn_file_actions_adddup2(&f, 1, 2);
    posix_spawnattr_setflags(&at, POSIX_SPAWN_SETPGROUP); posix_spawnattr_setpgroup(&at, 0); if (posix_spawn(&child, py, &f, &at, argv, environ)) child = 0;
  }
  pthread_t t; pthread_create(&t, NULL, waitForShop, NULL); pthread_detach(t);
}

/* ---------- things macOS tells us ---------- */
static void shopReady(id self, SEL c) { (void)self; (void)c; msg1(web, "loadRequest:", msg1(C("NSURLRequest"), "requestWithURL:", url(SHOP))); }
static void shopFailed(id self, SEL c) { (void)self; (void)c; if (ask("The shop couldn't open", "Details are in the hidden folder .crate-digger in your home folder, in app-log.txt and log.txt.", "Quit", NULL)) msg1(app, "terminate:", NULL); }
static void launched(id self, SEL c, id n) { (void)self; (void)c; (void)n; M(void, BOOL)(app, S("activateIgnoringOtherApps:"), 1); startShop(); }
static BOOL lastClosed(id self, SEL c, id a) { (void)self; (void)c; (void)a; return 1; }
static void willQuit(id self, SEL c, id n) { (void)self; (void)c; (void)n; quitting = 1; if (child > 0) { kill(-child, SIGTERM); for (int i = 0; i < 20 && waitpid(child, NULL, WNOHANG) == 0; i++) usleep(50000); } }
static void reload(id self, SEL c, id s) { (void)self; (void)c; msg1(web, "reload:", s); }
static id newWindow(id self, SEL c, id w, id conf, id action, id feat) {   // links that open a new tab go to the normal browser
  (void)self; (void)c; (void)w; (void)conf; (void)feat; id u = msg(msg(action, "request"), "URL"); if (u) { const char *s = M(const char *)(msg(u, "absoluteString"), S("UTF8String")); if (s && (!strncmp(s, "https://", 8) || !strncmp(s, "http://", 7))) msg1(msg(C("NSWorkspace"), "sharedWorkspace"), "openURL:", u); } return NULL;
}
static void crashed(id self, SEL c, id w) { (void)self; (void)c; msg1(w, "reload:", NULL); }

static id item(id menu, const char *title, const char *action, const char *key) { return M(id, id, SEL, id)(menu, S("addItemWithTitle:action:keyEquivalent:"), str(title), S(action), str(key)); }
static id submenu(id bar, const char *title) { id i = msg(msg(C("NSMenuItem"), "alloc"), "init"); id m = msg1(msg(C("NSMenu"), "alloc"), "initWithTitle:", str(title)); msg1(i, "setSubmenu:", m); msg1(bar, "addItem:", i); return m; }
static void menus(void) {
  id bar = msg(msg(C("NSMenu"), "alloc"), "init"), m = submenu(bar, "Record Shop");
  item(m, "About Record Shop", "orderFrontStandardAboutPanel:", ""); msg1(m, "addItem:", msg(C("NSMenuItem"), "separatorItem")); item(m, "Hide Record Shop", "hide:", "h"); id o = item(m, "Hide Others", "hideOtherApplications:", "h"); M(void, unsigned long)(o, S("setKeyEquivalentModifierMask:"), 1UL << 20 | 1UL << 19); item(m, "Show All", "unhideAllApplications:", ""); msg1(m, "addItem:", msg(C("NSMenuItem"), "separatorItem")); item(m, "Quit Record Shop", "terminate:", "q");
  m = submenu(bar, "Edit"); item(m, "Undo", "undo:", "z"); item(m, "Redo", "redo:", "Z"); msg1(m, "addItem:", msg(C("NSMenuItem"), "separatorItem")); item(m, "Cut", "cut:", "x"); item(m, "Copy", "copy:", "c"); item(m, "Paste", "paste:", "v"); item(m, "Select All", "selectAll:", "a");
  m = submenu(bar, "View"); msg1(item(m, "Reload the Shop", "reloadShop:", "r"), "setTarget:", delegate); o = item(m, "Enter Full Screen", "toggleFullScreen:", "f"); M(void, unsigned long)(o, S("setKeyEquivalentModifierMask:"), 1UL << 20 | 1UL << 18);
  m = submenu(bar, "Window"); item(m, "Minimize", "performMiniaturize:", "m"); item(m, "Zoom", "performZoom:", ""); item(m, "Close", "performClose:", "w"); msg1(app, "setWindowsMenu:", m); msg1(app, "setMainMenu:", bar);
}

int main(void) {
  signal(SIGPIPE, SIG_IGN); void *rt = dlopen("/usr/lib/libobjc.A.dylib", RTLD_NOW | RTLD_GLOBAL);
  if (!rt || !dlopen("/System/Library/Frameworks/AppKit.framework/AppKit", RTLD_NOW | RTLD_GLOBAL) || !dlopen("/System/Library/Frameworks/WebKit.framework/WebKit", RTLD_NOW | RTLD_GLOBAL)) { fprintf(stderr, "macOS frameworks are missing\n"); return 1; }
  send_ = dlsym(rt, "objc_msgSend"); *(void **)&cls = dlsym(rt, "objc_getClass"); *(void **)&sel = dlsym(rt, "sel_registerName"); *(void **)&allocPair = dlsym(rt, "objc_allocateClassPair"); *(void **)&regPair = dlsym(rt, "objc_registerClassPair"); *(void **)&addMethod = dlsym(rt, "class_addMethod");
  id pool = msg(msg(C("NSAutoreleasePool"), "alloc"), "init"); (void)pool;
  Class k = allocPair(cls("NSObject"), "ShopDelegate", 0);
  addMethod(k, S("shopReady"), (void *)shopReady, "v@:"); addMethod(k, S("shopFailed"), (void *)shopFailed, "v@:"); addMethod(k, S("reloadShop:"), (void *)reload, "v@:@"); addMethod(k, S("applicationDidFinishLaunching:"), (void *)launched, "v@:@"); addMethod(k, S("applicationWillTerminate:"), (void *)willQuit, "v@:@"); addMethod(k, S("applicationShouldTerminateAfterLastWindowClosed:"), (void *)lastClosed, "c@:@");
  addMethod(k, S("webView:createWebViewWithConfiguration:forNavigationAction:windowFeatures:"), (void *)newWindow, "@@:@@@@"); addMethod(k, S("webViewWebContentProcessDidTerminate:"), (void *)crashed, "v@:@"); regPair(k);
  app = msg(C("NSApplication"), "sharedApplication"); set(app, "setActivationPolicy:", 0); delegate = msg(msg((id)k, "alloc"), "init"); msg1(app, "setDelegate:", delegate); menus();

  Rect r = {0, 0, 1400, 880}; id conf = msg(msg(C("WKWebViewConfiguration"), "alloc"), "init"); M(void, unsigned long)(conf, S("setMediaTypesRequiringUserActionForPlayback:"), 0);
  msg1(conf, "setApplicationNameForUserAgent:", str("Version/18.0 Safari/605.1.15")); id prefs = msg(conf, "preferences"); if (can(prefs, "setElementFullscreenEnabled:")) M(void, BOOL)(prefs, S("setElementFullscreenEnabled:"), 1);
  web = M(id, Rect, id)(msg(C("WKWebView"), "alloc"), S("initWithFrame:configuration:"), r, conf); msg1(web, "setUIDelegate:", delegate); msg1(web, "setNavigationDelegate:", delegate); if (can(web, "setUnderPageBackgroundColor:")) msg1(web, "setUnderPageBackgroundColor:", msg(C("NSColor"), "blackColor"));
  window = M(id, Rect, unsigned long, unsigned long, BOOL)(msg(C("NSWindow"), "alloc"), S("initWithContentRect:styleMask:backing:defer:"), r, 15, 2, 0); M(void, BOOL)(window, S("setReleasedWhenClosed:"), 0);
  msg1(window, "setTitle:", str("Record Shop")); msg1(window, "setBackgroundColor:", msg(C("NSColor"), "blackColor")); msg1(window, "setContentView:", web); M(void, unsigned long)(window, S("setCollectionBehavior:"), 1UL << 7);
  M(id, id, id)(web, S("loadHTMLString:baseURL:"), str("<body style='margin:0;height:100vh;display:grid;place-items:center;background:#050403;color:#f6efdc;font:600 22px -apple-system'>Unlocking the shop...</body>"), NULL);
  msg(window, "center"); M(BOOL, id)(window, S("setFrameAutosaveName:"), str("shop")); msg1(window, "makeKeyAndOrderFront:", NULL); msg1(window, "makeFirstResponder:", web); msg(app, "run"); return 0;
}
