import { checkpoint, preferences, resumeAt, saveListener } from "./listener.js";
import { $, actions, api, state, toast, tracks } from "./ui.js";
const el = $("#audio");
export const player = { key: null, title: "" };
let ticket,
  threshold,
  last = 0,
  heard = 0,
  session = 0,
  localUrl,
  flowing = false;
const audible = () => flowing && !el.paused && !el.ended;
let interrupted, official = false, started = false;
export function applySound() {
  el.volume = preferences.volume;
  el.muted = preferences.muted;
  el.loop = !localUrl && preferences.loop;
  el.defaultPlaybackRate = el.playbackRate = localUrl ? 1 : preferences.rate;
  syncVolume();
}
let lastVolume = .65;
export const outputVolume = () => el.muted ? 0 : el.volume;
function syncVolume() {
  const value = outputVolume();
  if (el.volume) lastVolume = el.volume;
  document.querySelectorAll("[data-volume]").forEach((input) => {
    input.value = value;
    input.style.setProperty("--p", Math.round(value * 100) + "%");
  });
  $("#volume-level").value = Math.round(value * 100) + "%";
  $("#volume-panel button").textContent = value ? "静音" : "恢复音量";
}
export function volume(v) {
  if (v > 0) lastVolume = v;
  el.volume = v;
  el.muted = false;
}
actions.mute = () => {
  if (outputVolume()) el.muted = true;
  else volume(el.volume || lastVolume);
};
el.addEventListener("volumechange", () => {
  syncVolume();
  preferences.volume = el.volume;
  preferences.muted = el.muted;
  saveListener();
});
syncVolume();
function signal(progressOnly = false) {
  const playing = audible();
  document.body.classList.toggle("playing", playing);
  document.body.classList.toggle("on-air", !!state.live);
  if (!progressOnly) for (const b of document.querySelectorAll("[data-action=track]")) {
    const selected = b.dataset.value === player.key;
    b.setAttribute("aria-pressed", String(selected && playing));
    b.closest("li")?.classList.toggle("current", selected);
    const label = b.querySelector("[data-track-state]");
    if (label)
      label.textContent =
        selected && playing ? "暂停" : selected && !el.ended || resumeAt(b.dataset.value) ? "继续" : "播放";
  }
  syncMedia();
  window.dispatchEvent(new Event("radio-state"));
}
function remember(flush = true) {
  if (official && started && !el.error && !(el.paused && !flush))
    checkpoint(player.key, el.currentTime, el.duration, el.ended, flush);
}
export function erasePosition() {
  started = false;
  interrupted = null;
  if (player.held) stop();
}
window.addEventListener("pagehide", () => { remember(); saveListener(); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { remember(); saveListener(); }
});
function reset() {
  remember();
  session++;
  ticket = null;
  flowing = official = started = false;
  el.onloadedmetadata = null;
  el.pause();
  el.removeAttribute("src");
  el.load();
  if (localUrl) URL.revokeObjectURL(localUrl);
  localUrl = null;
  Object.assign(player, { key: null, title: "", held: 0, item: null });
}
export function stop() {
  interrupted = null;
  reset();
  signal();
}
async function play(version) {
  try { await el.play(); }
  catch (err) {
    if (session !== version || el.error || err.name === "AbortError" && el.paused) return;
    signal();
    throw err;
  }
}
export async function preview(blob) {
  if (player.key) interrupted = {
    item: player.item, at: player.held || el.currentTime, playing: !el.paused,
  };
  reset();
  localUrl = URL.createObjectURL(blob);
  el.src = localUrl;
  player.title = "投稿试听";
  applySound();
  signal();
  await play(session);
}
function restorePreview() {
  const previous = interrupted;
  stop();
  if (!previous) return;
  const { item, at, playing } = previous;
  if (playing) start(item, at).catch(e => toast(e.message));
  else {
    Object.assign(player, { key: item.id, title: title(item), item, held: at });
    signal();
  }
}
const title = x => x.title || x.author + "的声音";
actions.closePlayer = () => localUrl ? restorePreview() : stop();
actions.track = (key) => {
  if (!state.user) return actions.login();
  if (player.key === key && !el.ended && !el.error) return actions.toggle();
  const item = tracks.get(key);
  if (item) return start(item, resumeAt(key));
};
async function start(item, at) {
  stop();
  const version = session, key = item.id;
  const info = await api("begin/" + encodeURIComponent(key), {});
  if (version !== session) return;
  ticket = info.ticket;
  official = !info.preview && item.kind === "podcast";
  threshold = info.threshold;
  heard = last = 0;
  Object.assign(player, { key, item, title: title(item) });
  el.onloadedmetadata = () => {
    if (version !== session) return;
    if (at > 0 && at < el.duration) el.currentTime = last = at;
    signal();
  };
  el.src = "/api/media/" + encodeURIComponent(key) +
    (ticket ? "?ticket=" + encodeURIComponent(ticket) : "");
  applySound();
  signal();
  await play(version);
}
actions.toggle = () => {
  if (player.key && (!el.getAttribute("src") || el.error || el.ended))
    return start(player.item, player.held || resumeAt(player.key));
  if (!player.title) return actions.radioPlay();
  if (!el.paused) {
    el.pause();
    remember();
    signal();
  } else return play(session);
};
// Local browser tabs only. No connection to the station is opened here.
const tabs = typeof BroadcastChannel === "function" ? new BroadcastChannel("mochi.audio") : null;
tabs?.addEventListener("message", () => {
  if (!el.paused) el.pause();
});
el.onplaying = () => {
  if (el.paused) return;
  tabs?.postMessage("playing");
  started = flowing = true;
  signal();
};
el.onended = () => {
  if (!el.ended) return;
  remember();
  flowing = false;
  if (localUrl) return restorePreview();
  signal();
};
el.onwaiting =
  el.onemptied =
    () => {
      flowing = false;
      signal();
    };
el.onpause = () => {
  if (!el.paused) return;
  remember();
  started = flowing = false;
  signal();
};
el.onseeked = () => {
  if (el.paused && official && !el.error) {
    checkpoint(player.key, el.currentTime, el.duration, el.ended, true);
    signal();
  }
};
el.onseeking = () => {
  last = el.currentTime;
};
el.ontimeupdate = () => {
  const t = el.currentTime,
    d = t - last;
  last = t;
  if (flowing && !el.seeking && d > 0) {
    started = true;
    remember(false);
  }
  if (d > 0 && d < 1.6 && !el.seeking && !localUrl) {
    // Count real listening time at faster speeds, matching the server clock.
    const seconds = d / Math.max(1, el.playbackRate);
    heard += seconds;
    if (flowing && (official || player.item?.kind === "voice" && threshold))
      window.dispatchEvent(
        new CustomEvent("radio-progress", {
          detail: { seconds, id: player.key },
        }),
      );
  }
  if (ticket && heard >= threshold) {
    const value = ticket;
    ticket = null;
    api("finish/" + player.key, { ticket: value }).catch((e) =>
      toast(e.message),
    );
  }
  signal(true);
};
el.onerror = () => {
  if (!el.error) return;
  if (localUrl) {
    toast("无法试听该音频");
    return restorePreview();
  }
  flowing = false;
  signal();
  if (el.getAttribute("src"))
    toast("音频暂不可用，可能已撤回或媒体额度已用完，请稍后重试");
};
document.addEventListener("input", (e) => {
  if (e.target.matches("[data-volume]")) volume(Number(e.target.value));
});
export { signal };

// Browsers can expose individual Media Session actions independently.
const media = navigator.mediaSession;
let mediaTitle;
function syncMedia() {
  if (!media) return;
  try {
    media.playbackState = !player.title ? "none" : el.paused ? "paused" : "playing";
    const identity = JSON.stringify([player.key, player.title, state.settings.name]);
    if (identity !== mediaTitle) {
      mediaTitle = identity;
      media.metadata = player.title ? new MediaMetadata({
        title: player.title, artist: state.settings.name,
        artwork: [{ src: player.item?.cover || "/art/desktop/tower.png" }],
      }) : null;
      media.setPositionState?.();
    }
    if (Number.isFinite(el.duration) && el.duration > 0)
      media.setPositionState?.({ position: Math.min(el.currentTime, el.duration),
        duration: el.duration, playbackRate: el.playbackRate });
  } catch {}
}
if (media) {
  const handlers = {
    play: () => el.paused && actions.toggle(),
    pause: () => el.pause(), stop,
    previoustrack: () => actions.skip("-1"),
    nexttrack: () => actions.skip("1"),
    seekto: ({ seekTime }) => { if (Number.isFinite(el.duration)) el.currentTime = seekTime; },
  };
  for (const [name, handler] of Object.entries(handlers)) {
    try {
      media.setActionHandler(name, event => Promise.resolve(handler(event)).catch(e => toast(e.message)));
    } catch {}
  }
}
