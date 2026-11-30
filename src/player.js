import {
  $,
  actions,
  api,
  button,
  esc,
  state,
  time,
  toast,
  tracks,
} from "./ui.js";
const el = $("#audio");
export const player = { key: null, title: "", live: null, host: null };
let ticket,
  threshold,
  last = 0,
  heard = 0,
  session = 0,
  showId,
  heart,
  localUrl;
el.volume = 0.65;
export function volume(v) {
  el.volume = v;
  document.querySelectorAll("[data-volume]").forEach((i) => (i.value = v));
}
function signal() {
  document.body.classList.toggle("playing", !el.paused);
  document
    .querySelectorAll("[data-now]")
    .forEach(
      (n) =>
        (n.textContent =
          player.title || (state.live ? "直播已开启" : "电台待机中")),
    );
  document
    .querySelectorAll('[data-action="toggle"]')
    .forEach((b) => (b.textContent = el.paused ? "▶" : "Ⅱ"));
  if ($("#seek")) {
    $("#seek").value = el.currentTime || 0;
    $("#seek").max = Number.isFinite(el.duration) ? el.duration : 1;
  }
  if ($("#elapsed")) $("#elapsed").textContent = time(el.currentTime);
}
function dock() {
  const d = $("#dock");
  d.hidden = !player.title;
  d.innerHTML =
    '<div class="actions">' +
    button("▶", "toggle") +
    "<b>" +
    esc(player.title) +
    "</b>" +
    (player.live
      ? "直播中"
      : '<span id="elapsed"></span><input id="seek" aria-label="播放进度" type="range" step=".1">') +
    '<label class="vol">音量 <input data-volume aria-label="播放器音量" type="range" min="0" max="1" step=".01" value="' +
    el.volume +
    '"></label>' +
    button("×", "closePlayer") +
    "</div>";
  signal();
}
async function presence(playing) {
  if (showId)
    await api("live/presence?show=" + showId, { playing }).catch(() => {});
}
export async function stop() {
  session++;
  ticket = null;
  clearInterval(heart);
  el.pause();
  const previous = player.live;
  player.live = null;
  if (previous) {
    await presence(false);
    await previous.disconnect();
  }
  showId = null;
  el.srcObject = null;
  el.removeAttribute("src");
  el.load();
  if (localUrl) URL.revokeObjectURL(localUrl);
  localUrl = null;
  player.key = null;
  player.title = "";
  dock();
}
export async function preview(blob) {
  await stop();
  localUrl = URL.createObjectURL(blob);
  el.src = localUrl;
  player.title = "投稿试听";
  dock();
  await el.play();
}
actions.closePlayer = stop;
actions.track = async (key) => {
  if (player.key === key) {
    return actions.toggle();
  }
  await stop();
  const version = session,
    x = tracks.get(key);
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
actions.toggle = async () => {
  if (!player.title) {
    if (state.live) return actions.listen();
    return actions.openChannel("podcast");
  }
  if (!el.paused) el.pause();
  else await el.play();
};
el.onplaying = () => {
  signal();
  if (player.live) presence(true);
};
el.onpause = () => {
  signal();
  if (player.live) presence(false);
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
  if (el.getAttribute("src")) toast("音频无法播放，请刷新频道后重试");
};
document.addEventListener("input", (e) => {
  if (e.target.matches("[data-volume]")) volume(Number(e.target.value));
  if (e.target.id === "seek") el.currentTime = Number(e.target.value);
});
actions.listen = async () => {
  if (!state.user) return actions.login();
  if (!state.live) throw new Error("电台正在休息");
  if (player.host) throw new Error("主播麦克风已开启");
  if (player.live) return actions.toggle();
  await stop();
  const data = await api("live/listen", {});
  const { Room, RoomEvent } = await import("livekit-client"),
    room = new Room();
  player.live = room;
  player.title = data.id === state.live?.id ? state.live.title : "直播";
  showId = data.id;
  room.on(RoomEvent.TrackSubscribed, async (track) => {
    if (track.kind === "audio" && player.live === room) {
      track.attach(el);
      try {
        await el.play();
      } catch {
        toast("请点击播放开始收听");
      }
    }
  });
  room.on(RoomEvent.Disconnected, () => {
    if (player.live === room) {
      player.live = null;
      stop();
    }
  });
  dock();
  try {
    await room.connect(data.url, data.token);
    heart = setInterval(
      () => presence(!el.paused && !!el.srcObject?.active),
      12000,
    );
  } catch (err) {
    await stop();
    throw err;
  }
};
export async function micCheck() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  stream.getTracks().forEach((t) => t.stop());
  toast("麦克风可用");
}
export async function broadcast(title) {
  await stop();
  const data = await api("live/prepare", {});
  const { Room } = await import("livekit-client"),
    room = new Room();
  try {
    await room.connect(data.url, data.token);
    await room.localParticipant.setMicrophoneEnabled(true);
    await api("live/start", { id: data.id, title });
    player.host = room;
  } catch (err) {
    await room.disconnect();
    throw err;
  }
}
export async function endShow() {
  await api("live/end", {});
  await player.host?.disconnect();
  player.host = null;
}
export { signal };
