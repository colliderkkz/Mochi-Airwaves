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
// Spectrum bars follow the live analyser frame by frame, and only while sound
// is actually arriving; otherwise they rest flat.
let frame = 0,
  slow = 0;
function meters() {
  const on = !!(player.live && analyser && audible()),
    bars = document.querySelectorAll(".meter, .lcd-meter");
  if (on) analyser.analyser.getByteFrequencyData(bins);
  bars.forEach((m) => {
    const step = m.classList.contains("meter") ? 1 : 3;
    [...m.children].forEach((b, i) =>
      b.style.setProperty("--v", on ? (bins[i * step] / 255).toFixed(2) : 0),
    );
  });
  cancelAnimationFrame(frame);
  clearTimeout(slow);
  if (on && bars.length) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches)
      slow = setTimeout(meters, 250);
    else frame = requestAnimationFrame(meters);
  }
}
// dial position, in radio-art pixels, for a frequency on the 88-106 scale
const tune = (f) => (56 + (f - 88) * 2.83).toFixed(1);
let lastArm = -1;
function signal() {
  const playing = audible(),
    livePage = document.body.dataset.page === "live";
  const devicePlaying = playing && (!livePage || !!player.live);
  const kind = player.live ? "live" : tracks.get(player.key)?.kind;
  document.body.classList.toggle("playing", devicePlaying);
  document.body.classList.toggle("on-air", !!state.live);
  document.body.classList.toggle("live-output", !!player.live);
  document.body.style.setProperty(
    "--tuned",
    tune(Number(channels[devicePlaying && channels[kind] ? kind : "home"].freq)),
  );
  document
    .querySelectorAll("[data-indicator]")
    .forEach(
      (n) =>
        (n.textContent = state.live
          ? "正在播出"
          : devicePlaying
            ? "播放中"
            : "待机"),
    );
  document.querySelectorAll("[data-action=track]").forEach((b) => {
    const active = b.dataset.value === player.key;
    b.setAttribute("aria-pressed", String(active && playing));
    b.closest("li")?.classList.toggle("current", active && !!player.title);
    b.querySelector("[data-track-state]").textContent =
      active && playing ? "暂停" : active && !el.ended ? "继续" : "播放";
  });
  const listen = $("[data-action=listen]");
  if (listen)
    listen.querySelector("span").textContent =
      player.live && playing ? "暂停收听" : "收听直播";
  listen?.setAttribute("aria-pressed", String(!!player.live && playing));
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
  meters();
  const lcd = player.live
    ? state.live
      ? time(Date.now() / 1000 - state.live.started)
      : "--:--"
    : player.title
      ? time(el.currentTime)
      : channels.home.freq;
  document.querySelectorAll("[data-lcd]").forEach((n) => (n.textContent = lcd));
  document
    .querySelectorAll("[data-now]")
    .forEach(
      (n) =>
        (n.textContent = player.title
          ? (devicePlaying ? "正在播放：" : "已暂停：") + player.title
          : state.live
            ? "正在播出：" + state.live.title
            : "电台待机中，窗外很安静。"),
    );
  document.querySelectorAll("[data-home-action] span").forEach(
    (n) =>
      (n.textContent = player.title
        ? el.paused
          ? "继续播放"
          : "暂停"
        : state.live
          ? "收听直播"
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
    kind = player.live ? "live" : tracks.get(player.key)?.kind;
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
    (player.live
      ? '<p class="seek live-tag">直播实时收听中</p>'
      : '<div class="seek"><span id="elapsed">0:00</span><input id="seek" aria-label="播放进度" type="range" step=".1" value="0"><span id="duration">0:00</span></div>') +
    '<label class="vol" title="音量">' +
    icon("vol") +
    '<input data-volume aria-label="音量" type="range" min="0" max="1" step=".01" value="' +
    el.volume +
    '"></label><button class="key close-player" data-action="closePlayer" aria-label="关闭播放器">' +
    icon("close") +
    "</button>";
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
  if (el.getAttribute("src")) toast("音频暂不可用，可能已撤回或媒体额度已用完，请稍后重试");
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
    throw new Error("直播连接失败，可能已满员或免费额度不足，请稍后再试。", { cause: err });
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
