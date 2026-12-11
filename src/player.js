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
el.volume = 0.65;
let lastVolume = el.volume;
export const outputVolume = () => el.muted ? 0 : el.volume;
function syncVolume() {
  const value = outputVolume();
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
el.addEventListener("volumechange", syncVolume);
syncVolume();
function signal() {
  const playing = audible();
  document.body.classList.toggle("playing", playing);
  document.body.classList.toggle("on-air", !!state.live);
  for (const b of document.querySelectorAll("[data-action=track]")) {
    const selected = b.dataset.value === player.key;
    b.setAttribute("aria-pressed", String(selected && playing));
    b.closest("li")?.classList.toggle("current", selected);
    const label = b.querySelector("[data-track-state]");
    if (label)
      label.textContent =
        selected && playing ? "暂停" : selected && !el.ended ? "继续" : "播放";
  }
  window.dispatchEvent(new Event("radio-state"));
}
export async function stop() {
  session++;
  ticket = null;
  flowing = false;
  el.pause();
  el.removeAttribute("src");
  el.load();
  if (localUrl) URL.revokeObjectURL(localUrl);
  localUrl = null;
  player.key = null;
  player.title = "";
  signal();
}
export async function preview(blob) {
  const version = session + 1;
  await stop();
  if (session !== version) return;
  localUrl = URL.createObjectURL(blob);
  el.src = localUrl;
  player.title = "投稿试听";
  signal();
  await el.play();
}
actions.closePlayer = stop;
actions.track = async (key) => {
  if (!state.user) return actions.login();
  if (player.key === key && !el.ended && !el.error) {
    return actions.toggle();
  }
  const version = session + 1;
  await stop();
  if (session !== version) return;
  const x = tracks.get(key);
  if (!x) return;
  const info = await api("begin/" + key, {});
  if (version !== session) return;
  ticket = info.ticket;
  threshold = info.threshold;
  heard = 0;
  last = 0;
  player.key = key;
  player.title = x.title || x.author + "的声音";
  el.src =
    "/api/media/" +
    key +
    (ticket ? "?ticket=" + encodeURIComponent(ticket) : "");
  signal();
  await el.play();
};
actions.toggle = async () => {
  if (player.key && (el.ended || el.error)) return actions.track(player.key);
  if (!player.title) {
    return actions.openChannel("podcast");
  }
  if (!el.paused) {
    el.pause();
    signal();
  } else await el.play();
};
el.onplaying = () => {
  flowing = true;
  signal();
};
el.onwaiting =
  el.onended =
  el.onemptied =
    () => {
      flowing = false;
      signal();
    };
el.onpause = () => {
  flowing = false;
  signal();
};
el.onseeking = () => {
  last = el.currentTime;
};
el.ontimeupdate = () => {
  const t = el.currentTime,
    d = t - last;
  last = t;
  if (d > 0 && d < 1.6 && !el.seeking) {
    heard += d;
    if (flowing)
      window.dispatchEvent(
        new CustomEvent("radio-progress", {
          detail: { seconds: d, id: player.key },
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
  signal();
};
el.onerror = () => {
  flowing = false;
  signal();
  if (el.getAttribute("src"))
    toast("音频暂不可用，可能已撤回或媒体额度已用完，请稍后重试");
};
document.addEventListener("input", (e) => {
  if (e.target.matches("[data-volume]")) volume(Number(e.target.value));
});
export { signal };
