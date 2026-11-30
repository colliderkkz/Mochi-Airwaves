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
  localUrl,
  analyser,
  reconnecting = false,
  flowing = false;
const bins = new Uint8Array(64);
const audible = () =>
  flowing &&
  !el.paused &&
  !el.ended &&
  !reconnecting &&
  (!player.live || !!el.srcObject?.active);
el.volume = 0.65;
export function volume(v) {
  el.volume = v;
  document.querySelectorAll("[data-volume]").forEach((i) => (i.value = v));
}
function signal() {
  const playing = audible(),
    livePage = document.body.dataset.page === "live";
  const devicePlaying = playing && (!livePage || !!player.live);
  document.body.classList.toggle("playing", devicePlaying);
  document.body.classList.toggle("on-air", !!state.live);
  document.body.classList.toggle("live-output", !!player.live);
  document
    .querySelectorAll("[data-indicator]")
    .forEach(
      (n) =>
        (n.textContent = state.live
          ? "ON AIR"
          : devicePlaying
            ? "PLAY"
            : "STANDBY"),
    );
  document.querySelectorAll("[data-action=track]").forEach((b) => {
    const active = b.dataset.value === player.key;
    b.setAttribute("aria-pressed", String(active && playing));
    b.querySelector("[data-track-state]").textContent =
      active && playing ? "Ⅱ 暂停" : active && !el.ended ? "▶ 继续" : "▶ 播放";
  });
  const listen = $("[data-action=listen]");
  if (listen)
    listen.textContent = player.live && playing ? "Ⅱ 暂停收听" : "▶ 收听直播";
  const voice = tracks.get(player.key)?.kind === "voice";
  const deck = $(".phono-machine");
  if (deck) {
    deck.classList.toggle("spinning", voice && playing);
    const first = tracks.get(
      deck.querySelector("[data-action=disc]")?.dataset.value,
    );
    deck.querySelector("[data-disc-title]").textContent = voice
      ? player.title
      : first?.title || (first ? "听众的声音" : "唱盘待机");
    deck.querySelector("[data-disc-state]").textContent = voice
      ? playing
        ? "唱针已落下 · 正在播放"
        : el.ended
          ? "本面播放结束"
          : "唱针已抬起 · 已暂停"
      : "选择下方的一段声音。";
    const key = deck.querySelector("[data-action=disc]");
    if (key) key.textContent = voice && playing ? "Ⅱ 暂停唱片" : "▶ 播放唱片";
  }
  if (analyser && devicePlaying) analyser.analyser.getByteFrequencyData(bins);
  if (player.live || livePage)
    document
      .querySelectorAll(".meter i")
      .forEach(
        (bar, i) =>
          (bar.style.height =
            (devicePlaying && analyser ? 2 + bins[i] * 0.09 : 2) + "px"),
      );
  else
    document
      .querySelectorAll(".meter i")
      .forEach((bar) => bar.style.removeProperty("height"));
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
async function presence(playing, key = showId) {
  if (key) await api("live/presence?show=" + key, { playing }).catch(() => {});
}
export async function stop() {
  session++;
  ticket = null;
  clearInterval(heart);
  const previous = player.live,
    oldShow = showId,
    oldAnalyser = analyser;
  player.live = null;
  analyser = null;
  flowing = false;
  reconnecting = false;
  el.pause();
  showId = null;
  el.srcObject = null;
  el.removeAttribute("src");
  el.load();
  if (localUrl) URL.revokeObjectURL(localUrl);
  localUrl = null;
  player.key = null;
  player.title = "";
  dock();
  if (previous)
    await Promise.all([
      presence(false, oldShow),
      previous.disconnect(),
      oldAnalyser?.cleanup(),
    ]);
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
    if (state.live) return actions.listen();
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
  if (player.live) presence(true);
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
  flowing = false;
  signal();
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
  const version = session + 1;
  await stop();
  if (version !== session) return;
  const data = await api("live/listen", {});
  const { Room, RoomEvent, createAudioAnalyser } =
      await import("livekit-client"),
    room = new Room();
  if (version !== session) return;
  player.live = room;
  player.title = data.id === state.live?.id ? state.live.title : "直播";
  showId = data.id;
  room.on(RoomEvent.TrackSubscribed, async (track) => {
    if (track.kind === "audio" && player.live === room) {
      track.attach(el);
      void analyser?.cleanup();
      try {
        analyser = createAudioAnalyser(track, {
          fftSize: 128,
          maxDecibels: -25,
        });
      } catch {
        analyser = null;
      }
      try {
        await el.play();
      } catch {
        toast("请点击播放开始收听");
      }
    }
  });
  room.on(RoomEvent.Reconnecting, () => {
    if (player.live === room) {
      reconnecting = true;
      signal();
      presence(false);
    }
  });
  room.on(RoomEvent.Reconnected, () => {
    if (player.live === room) {
      reconnecting = false;
      signal();
      presence(audible());
    }
  });
  room.on(RoomEvent.TrackUnsubscribed, (track) => {
    if (player.live === room) {
      track.detach(el);
      flowing = false;
      signal();
      presence(false);
    }
  });
  room.on(RoomEvent.Disconnected, () => {
    if (player.live === room) {
      stop();
    }
  });
  dock();
  try {
    await room.connect(data.url, data.token);
    if (version !== session) {
      await room.disconnect();
      return;
    }
    heart = setInterval(() => presence(audible()), 12000);
  } catch (err) {
    if (version === session) await stop();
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
