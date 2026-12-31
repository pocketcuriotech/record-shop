// Queue plus the official YouTube and SoundCloud players. Tells the interface about changes through onChange.
const script = (src, ready) => new Promise((ok, no) => {
  const s = document.createElement("script"); s.src = src; s.onload = () => ready(ok);
  s.onerror = () => { s.remove(); no(new Error("Couldn't load the player. Check your connection or ad blocker.")); };
  document.head.append(s);
});
let ytReady, scReady, yt, sc, pendingSkip, failures = 0, turn = 0, scAt = 0, scLen = 0, ytSet = null, heard = false; const CURVE = 1.5;

const scApi = () => scReady ??= script("https://w.soundcloud.com/player/api.js", ok => ok()).catch(e => { scReady = null; throw e; });

// Every track behind a SoundCloud artist or playlist, one record each, read through SoundCloud's own player.
export async function soundcloudRecords(scUrl) {
  await scApi(); const f = document.createElement("iframe"); f.className = "peek"; f.title = "SoundCloud lookup"; f.tabIndex = -1; f.setAttribute("aria-hidden", "true");
  f.src = "https://w.soundcloud.com/player/?auto_play=false&url=" + encodeURIComponent(scUrl); document.body.append(f);
  try {
    const w = SC.Widget(f), late = new Promise((_, no) => setTimeout(() => no(new Error("SoundCloud didn't answer. Check your connection and try again.")), 20000));
    await Promise.race([new Promise(ok => w.bind(SC.Widget.Events.READY, ok)), late]);
    let all = []; for (let i = 0; i < 4; i++) { all = await Promise.race([new Promise(ok => w.getSounds(ok)), late]) || []; if (all.length && all.every(s => s.title)) break; await new Promise(r => setTimeout(r, 500)); }
    return all.filter(s => s.title && s.streamable !== false && s.policy !== "BLOCK").map(s => {
      const url = "https://api.soundcloud.com/tracks/" + s.id, artist = s.user?.username || "", art = s.artwork_url || s.user?.avatar_url || "";
      return { id: "sc:" + url, source: "soundcloud", title: s.title, artist, artistId: "", year: String(s.display_date || s.created_at || "").slice(0, 4), cover: art.replace(/-large(\.\w+)/, "-t500x500$1"), link: s.permalink_url || "",
        tracks: [{ id: "sc:" + url, source: "soundcloud", scUrl: url, title: s.title, artist, seconds: Math.round((s.duration || 0) / 1000) }] };
    });
  } finally { f.remove(); }
}

export const player = {
  list: [], at: -1, playing: false, volume: .8, onChange() {}, onNotice() {}, onVolume() {}, onEnd() {}, onBlocked() {},
  // One volume for both services, curved because ears hear loudness in ratios. YouTube only takes whole numbers from 0 to
  // 100, so the curve is just gentle enough that every notch at the quiet end still changes something.
  setVolume(v) { this.volume = Math.min(1, Math.max(0, v)); if (yt?.isMuted?.() && v > 0) yt.unMute(); this.applyVolume(); },
  applyVolume() { const n = this.volume ** CURVE * 100; try { if (yt?.setVolume) { ytSet = n ? Math.max(1, Math.round(n)) : 0; yt.setVolume(ytSet); } sc?.setVolume(n); } catch {} },
  // If someone uses the slider inside YouTube's own player, follow it.
  followVolume() { if (this.track?.source != "youtube" || !yt?.getVolume || ytSet === null) return; const n = yt.isMuted?.() ? 0 : yt.getVolume(); if (typeof n == "number" && Math.abs(n - ytSet) > 1) { ytSet = n; this.volume = (n / 100) ** (1 / CURVE); sc?.setVolume(n); this.onVolume(); } },
  get track() { return this.list[this.at]; },
  play(list, at = 0) { this.list = list.slice(); failures = 0; heard = false; return this.go(at); },
  async go(at) {
    clearTimeout(pendingSkip);
    if (at < 0 || at >= this.list.length) { this.playing = false; if (at > 0) this.onEnd(this.track); return this.onChange(); }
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
  // Seconds until the song ends, or null when there's no telling yet.
  left() {
    const t = this.track; if (!t) return null; const isYt = t.source === "youtube", ready = !isYt || !yt?.getVideoData || yt.getVideoData()?.video_id === t.videoId;
    const all = ready && (isYt ? yt?.getDuration?.() : scLen) || t.seconds; return all ? Math.max(0, all - (ready ? this.position() : 0)) : null;
  },
  // How far into the song it really is, or null until the right one has loaded.
  spot() { const t = this.track; if (!t) return null; const isYt = t.source === "youtube"; if (isYt && yt?.getVideoData?.()?.video_id !== t.videoId) return null; const all = isYt ? yt.getDuration?.() : scLen; return all ? { pos: this.position(), all } : null; },
  stop() { turn++; clearTimeout(pendingSkip); this.list = []; this.at = -1; this.playing = false; yt?.pauseVideo?.(); sc?.pause(); this.onChange(); },
  toggle() {
    if (!this.track) return;
    if (this.track.source === "youtube") this.playing ? yt?.pauseVideo?.() : yt?.playVideo?.();
    else this.playing ? sc?.pause() : sc?.play();
  },
  set(p) { if (p) { failures = 0; heard = true; } if (this.playing !== p) { this.playing = p; this.onChange(); } },
  blocked(me) {
    if (me !== turn) return;
    const t = this.track, last = this.at + 1 >= this.list.length; this.onBlocked(t);
    if (++failures >= 5 || last) { this.playing = false; this.onChange();
      if (last && heard && failures < 5) pendingSkip = setTimeout(() => me === turn && this.next(), 1500);       // the rest of the record played, so it still counts as finished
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
        onReady: e => { this.applyVolume(); const now = this.track;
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
    await scApi(); if (me !== turn) return;
    // A fresh frame per track keeps one track's events from being mistaken for another's.
    const f = document.createElement("iframe"); f.allow = "autoplay"; f.title = "SoundCloud player";
    f.src = "https://w.soundcloud.com/player/?visual=true&auto_play=true&url=" + encodeURIComponent(t.scUrl);
    document.getElementById("sc").replaceChildren(f);
    scAt = scLen = 0; sc = SC.Widget(f); sc.bind(SC.Widget.Events.PLAY_PROGRESS, e => { if (me !== turn) return; scAt = e.currentPosition / 1000; if (e.relativePosition) scLen = scAt / e.relativePosition; }); const E = SC.Widget.Events, mine = fn => () => me === turn && fn();
    sc.bind(E.READY, mine(() => this.applyVolume())); sc.bind(E.PLAY, mine(() => { this.applyVolume(); this.set(true); })); sc.bind(E.PAUSE, mine(() => this.set(false)));
    sc.bind(E.ERROR, mine(() => this.blocked(me)));
    sc.bind(E.FINISH, mine(() => sc.getSounds(all => sc.getCurrentSoundIndex(i => me === turn && i >= all.length - 1 && this.next()))));
  },
};
