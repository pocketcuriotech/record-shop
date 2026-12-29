// Queue plus the official YouTube and SoundCloud players. Tells the interface about changes through onChange.
const script = (src, ready) => new Promise((ok, no) => {
  const s = document.createElement("script"); s.src = src; s.onload = () => ready(ok);
  s.onerror = () => { s.remove(); no(new Error("Couldn't load the player. Check your connection or ad blocker.")); };
  document.head.append(s);
});
let ytReady, scReady, yt, sc, pendingSkip, failures = 0, turn = 0, scAt = 0, scLen = 0;

export const player = {
  list: [], at: -1, playing: false, onChange() {}, onNotice() {},
  get track() { return this.list[this.at]; },
  play(list, at = 0) { this.list = list.slice(); failures = 0; return this.go(at); },
  async go(at) {
    clearTimeout(pendingSkip);
    if (at < 0 || at >= this.list.length) { this.playing = false; return this.onChange(); }
    const me = ++turn; this.at = at; this.playing = true; this.onChange();
    const t = this.track, isYt = t.source === "youtube";
    document.getElementById("yt").hidden = !isYt; document.getElementById("sc").hidden = isYt;
    const ytFrame = yt?.getIframe?.(); if (ytFrame) ytFrame.hidden = !isYt;
    try {
      if (isYt) { sc?.pause(); await this.youtube(t, me); }
      else { yt?.pauseVideo?.(); await this.soundcloud(t, me); }
    } catch (e) { if (me === turn) { this.playing = false; this.onNotice(e.message); this.onChange(); } }
  },
  next() { return this.go(this.at + 1); },
  prev() { return this.go(Math.max(0, this.at - 1)); },
  // Seconds into the current track. SoundCloud reports it through events instead of on request.
  position() { return this.track?.source === "youtube" ? yt?.getCurrentTime?.() || 0 : scAt; },
  length() { return this.track?.seconds || (this.track?.source === "youtube" ? yt?.getDuration?.() : scLen) || 0; },
  stop() { turn++; clearTimeout(pendingSkip); this.list = []; this.at = -1; this.playing = false; yt?.pauseVideo?.(); sc?.pause(); this.onChange(); },
  toggle() {
    if (!this.track) return;
    if (this.track.source === "youtube") this.playing ? yt?.pauseVideo?.() : yt?.playVideo?.();
    else this.playing ? sc?.pause() : sc?.play();
  },
  set(p) { if (p) failures = 0; if (this.playing !== p) { this.playing = p; this.onChange(); } },
  blocked(me) {
    if (me !== turn) return;
    const t = this.track, last = this.at + 1 >= this.list.length;
    if (++failures >= 5 || last) { this.playing = false; this.onChange();
      return this.onNotice(`"${t.title}" can't play here. Use "Open original" to hear it.`); }
    this.onNotice(`"${t.title}" can't play outside YouTube. Skipping to the next one.`);
    pendingSkip = setTimeout(() => me === turn && this.next(), 1500);
  },
  async youtube(t, me) {
    ytReady ??= script("https://www.youtube.com/iframe_api", ok => {
      if (window.YT?.Player) ok(); else window.onYouTubeIframeAPIReady = ok;
    }).catch(e => { ytReady = null; throw e; });
    await ytReady; if (me !== turn) return;
    if (yt?.loadVideoById) return yt.loadVideoById(t.videoId);
    if (yt) return; // still starting: onReady plays whatever is current by then
    yt = new YT.Player("yt", {
      width: 480, height: 360, videoId: t.videoId,
      playerVars: { autoplay: 1, playsinline: 1, rel: 0, origin: location.origin },
      events: {
        onReady: e => { const now = this.track;
          if (now?.source !== "youtube") return e.target.pauseVideo();
          if (now.videoId !== t.videoId) e.target.loadVideoById(now.videoId); else e.target.playVideo(); },
        onStateChange: e => {
          if (this.track?.source !== "youtube") return;
          if (e.data === 0) this.next(); else if (e.data === 1) this.set(true); else if (e.data === 2) this.set(false);
        },
        onError: () => this.track?.source === "youtube" && this.blocked(turn),
      },
    });
  },
  async soundcloud(t, me) {
    scReady ??= script("https://w.soundcloud.com/player/api.js", ok => ok()).catch(e => { scReady = null; throw e; });
    await scReady; if (me !== turn) return;
    // A fresh frame per track keeps one track's events from being mistaken for another's.
    const f = document.createElement("iframe"); f.allow = "autoplay"; f.title = "SoundCloud player";
    f.src = "https://w.soundcloud.com/player/?visual=true&auto_play=true&url=" + encodeURIComponent(t.scUrl);
    document.getElementById("sc").replaceChildren(f);
    scAt = scLen = 0; sc = SC.Widget(f); sc.bind(SC.Widget.Events.PLAY_PROGRESS, e => { if (me !== turn) return; scAt = e.currentPosition / 1000; if (e.relativePosition) scLen = scAt / e.relativePosition; }); const E = SC.Widget.Events, mine = fn => () => me === turn && fn();
    sc.bind(E.PLAY, mine(() => this.set(true))); sc.bind(E.PAUSE, mine(() => this.set(false)));
    sc.bind(E.ERROR, mine(() => this.blocked(me)));
    sc.bind(E.FINISH, mine(() => sc.getSounds(all => sc.getCurrentSoundIndex(i => me === turn && i >= all.length - 1 && this.next()))));
  },
};
