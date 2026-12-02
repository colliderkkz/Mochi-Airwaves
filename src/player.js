import {
  $,
  actions,
  api,
  channels,
  esc,
  icon,
  state,
  time,
  toast,
  tracks,
} from "./ui.js";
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
export function volume(v) {
  el.volume = v;
  document.querySelectorAll("[data-volume]").forEach((i) => (i.value = v));
}
// dial position, in radio-art pixels, for a frequency on the 88-106 scale
const tune = (f) => (56 + (f - 88) * 2.83).toFixed(1);
let lastArm = -1;
function signal() {
  const playing = audible();
  const kind = tracks.get(player.key)?.kind;
  document.body.classList.toggle("playing", playing);
  document.body.classList.toggle("on-air", !!state.live);
  document.body.style.setProperty(
    "--tuned",
    tune(Number(channels[playing && channels[kind] ? kind : "home"].freq)),
  );
  document.querySelectorAll("[data-action=track]").forEach((b) => {
    const active = b.dataset.value === player.key;
    b.setAttribute("aria-pressed", String(active && playing));
    b.closest("li")?.classList.toggle("current", active && !!player.title);
    b.querySelector("[data-track-state]").textContent =
      active && playing ? "暂停" : active && !el.ended ? "继续" : "播放";
  });
  const voice = tracks.get(player.key)?.kind === "voice";
  const deck = $(".phono");
  if (deck) {
    const spinning = voice && playing;
    deck.classList.toggle("spinning", spinning);
    deck.classList.toggle("loaded", voice && !!player.title);
    const progress =
      voice && Number.isFinite(el.duration) && el.duration
        ? el.currentTime / el.duration
        : 0;
    // frame 0 is the rest, frames 1..8 track the groove from edge to label
    const arm = spinning ? 1 + Math.min(7, Math.floor(progress * 8)) : 0;
    if (arm !== lastArm) deck.querySelector(".deck").style.setProperty("--arm", arm);
    lastArm = arm;
    const first = tracks.get(
      deck.querySelector("[data-action=disc]")?.dataset.value,
    );
    deck.querySelector("[data-disc-title]").textContent = voice
      ? player.title
      : first?.title || (first ? "听众的声音" : "唱盘还空着");
    deck.querySelector("[data-disc-state]").textContent = voice
      ? playing
        ? "唱针已落下，正在播放"
        : el.ended
          ? "这一面播完了"
          : "唱针已抬起，暂停中"
      : first
        ? "从唱片架上挑一段声音。"
        : "还没有公开的声音投稿。";
    deck.querySelector("[data-disc-time]").textContent = voice
      ? time(el.currentTime) + " / " + time(el.duration)
      : "";
    const key = deck.querySelector("[data-action=disc]");
    if (key) key.textContent = voice && playing ? "暂停唱片" : "播放唱片";
  } else lastArm = -1;
  const lcd = player.title ? time(el.currentTime) : channels.home.freq;
  document.querySelectorAll("[data-lcd]").forEach((n) => (n.textContent = lcd));
  const nowLine = $("[data-now]");
  if (nowLine) {
    nowLine.parentElement.hidden = !player.title;
    nowLine.textContent = (playing ? "正在播放：" : "已暂停：") + player.title;
  }
  document.querySelectorAll("[data-home-action] span").forEach(
    (n) =>
      (n.textContent = player.title
        ? el.paused
          ? "继续播放"
          : "暂停"
        : "去播客挑一卷"),
  );
  document
    .querySelectorAll('[data-action="toggle"]')
    .forEach((b) => b.setAttribute("aria-pressed", String(!el.paused)));
  if ($("#seek")) {
    $("#seek").max = Number.isFinite(el.duration) ? el.duration : 1;
    $("#seek").value = el.currentTime || 0;
    $("#seek").style.setProperty("--p", ($("#seek").value / $("#seek").max) * 100 + "%");
  }
  if ($("#elapsed")) $("#elapsed").textContent = time(el.currentTime);
  if ($("#duration")) $("#duration").textContent = time(el.duration);
}
function dock() {
  const d = $("#dock"),
    kind = tracks.get(player.key)?.kind;
  d.hidden = !player.title;
  document.body.classList.toggle("dock-visible", !d.hidden);
  d.dataset.kind = kind || "preview";
  d.innerHTML =
    '<button class="key toggle" data-action="toggle" aria-label="播放或暂停">' +
    icon("play") +
    icon("pause") +
    '</button><div class="np"><small><i class="lamp"></i>' +
    (channels[kind] ? "FM " + channels[kind].freq + " · " + channels[kind].name : "本地试听") +
    "</small><b>" +
    esc(player.title) +
    "</b></div>" +
    '<div class="seek"><span id="elapsed">0:00</span><input id="seek" aria-label="播放进度" type="range" step=".1" value="0"><span id="duration">0:00</span></div>' +
    '<label class="vol" title="音量">' +
    icon("vol") +
    '<input data-volume aria-label="音量" type="range" min="0" max="1" step=".01" value="' +
    el.volume +
    '"></label><button class="key close-player" data-action="closePlayer" aria-label="关闭播放器">' +
    icon("close") +
    "</button>";
  signal();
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
  dock();

}
export async function preview(blob) {
  const version = session + 1;
  await stop();
  if (session !== version) return;
  localUrl = URL.createObjectURL(blob);
  el.src = localUrl;
  player.title = "投稿试听";
  dock();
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
  dock();
  await el.play();
};
actions.disc = (id) =>
  actions.track(tracks.get(player.key)?.kind === "voice" ? player.key : id);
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
  if (d > 0 && d < 1.6 && !el.seeking) heard += d;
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
  if (el.getAttribute("src")) toast("音频暂不可用，可能已撤回或媒体额度已用完，请稍后重试");
};
document.addEventListener("input", (e) => {
  if (e.target.matches("[data-volume]")) volume(Number(e.target.value));
  if (e.target.id === "seek") el.currentTime = Number(e.target.value);
});
export { signal };
