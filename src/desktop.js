import { $, actions, api, esc, go, state, time, tracks } from "./ui.js";
import { art } from "./window-manager.js";
import { player } from "./player.js";
import "./desktop.css";
const key = (label, action, value = "", attrs = "") =>
  `<button data-action="${action}" data-value="${esc(value)}" ${attrs}>${label}</button>`;
let playlist = [],
  library = { items: [], total: 0 };
let statsKey,
  record,
  savedAt = 0;
function localStats() {
  const key = "airwaves.listener." + (state.user?.id || "guest");
  if (statsKey !== key) {
    if (statsKey) saveStats();
    statsKey = key;
    try {
      record = JSON.parse(localStorage.getItem(key));
    } catch {
      record = null;
    }
    record ||= { first: Date.now(), seconds: 0, items: [] };
    saveStats();
  }
  return {
    ...record,
    days: 1 + Math.max(0, Math.floor((Date.now() - record.first) / 86400000)),
  };
}
function saveStats() {
  if (!statsKey || !record) return;
  try {
    localStorage.setItem(statsKey, JSON.stringify(record));
  } catch {}
}
window.addEventListener("pagehide", saveStats);
function heardAudio(delta, id) {
  if (!id || !state.user) return;
  localStats();
  record.seconds += delta;
  if (!record.items.includes(id)) record.items.push(id);
  if (Date.now() - savedAt > 5000) {
    savedAt = Date.now();
    saveStats();
    updateStats();
  }
}
function updateStats() {
  const s = localStats(),
    level = Math.floor(s.seconds / 3600) + 1;
  const el = $("#listener-level");
  if (!el) return;
  el.textContent = "Lv." + level;
  $("#level-meter").value = s.seconds % 3600;
  $("#level-value").textContent = Math.floor((s.seconds % 3600) / 60) + " / 60";
  $("#heard-time").textContent =
    Math.floor(s.seconds / 3600) +
    " h " +
    Math.floor((s.seconds % 3600) / 60) +
    " m";
  $("#heard-count").textContent = s.items.length + " 期";
}
const padTime = (n) => time(Number.isFinite(n) ? n : 0).padStart(5, "0");
function syncRadio() {
  if (!$("#radio-title")) return;
  const el = $("#audio"),
    x = tracks.get(player.key) || playlist[0];
  const index = library.items.findIndex((entry) => entry.id === x?.id);
  const number =
    index < 0 ? "" : "#" + String(library.total - index).padStart(3, "0") + " ";
  $("#radio-title").textContent =
    number + (player.title || x?.title || "等待节目信号");
  $("#radio-stop").hidden = !player.title;
  $("#radio-status").textContent = player.title
    ? el.paused
      ? "已暂停"
      : "正在播放"
    : "待机中";
  $("#radio-time").textContent =
    padTime(el.currentTime) + " / " + padTime(el.duration || x?.duration);
  $("#radio-seek").disabled = !Number.isFinite(el.duration);
  $("#radio-seek").style.setProperty(
    "--p",
    (Number.isFinite(el.duration) ? (100 * el.currentTime) / el.duration : 0) +
      "%",
  );
  $("#radio-seek").max = el.duration || 1;
  $("#radio-seek").value = el.currentTime;
  $("#repeat").setAttribute("aria-pressed", String(el.loop));
  $("#radio-toggle").textContent = el.paused ? "▶" : "Ⅱ";
}
document.addEventListener("input", (e) => {
  if (e.target.id === "radio-seek" && Number.isFinite($("#audio").duration))
    $("#audio").currentTime = Number(e.target.value);
});
actions.radioPlay = () =>
  player.title
    ? actions.toggle()
    : playlist.length
      ? actions.track(playlist[0].id)
      : go("/podcast");
actions.skip = (step) => {
  if (!playlist.length) return go("/podcast");
  const index = playlist.findIndex((x) => x.id === player.key);
  return actions.track(
    playlist[(index + Number(step) + playlist.length) % playlist.length].id,
  );
};
actions.shuffle = () =>
  playlist.length
    ? actions.track(playlist[Math.floor(Math.random() * playlist.length)].id)
    : go("/podcast");
actions.repeat = () => {
  const el = $("#audio");
  el.loop = !el.loop;
  $("#repeat").setAttribute("aria-pressed", String(el.loop));
};
export async function radioPane() {
  const [podcasts, featured] = await Promise.all([
    api("items/podcast?page=1"),
    api("featured"),
  ]);
  library = podcasts;
  playlist = [
    ...new Map([...featured, ...podcasts.items].map((x) => [x.id, x])).values(),
  ];
  playlist.forEach((x) => tracks.set(x.id, x));
  const live = state.live;
  return `<div class="radio-body">
      <div class="sleeve-art">
      ${art("tower")}
    </div>
      <div class="radio-info">
      <div class="station-title">
      <h1 data-station-name>${esc(state.settings.name)}</h1>
      <small>Mochi Airwaves</small>
      <i aria-hidden="true">▂▃▅▇▆▄▂</i>
      </div>
      <div class="radio-state">
      <small id="radio-status">
      </small>
      ${key("停止", "closePlayer", "", "hidden id=radio-stop")}
    </div>
      <h2 id="radio-title">
      </h2>
      <span id="radio-time">
      </span>
      <input type="range" id="radio-seek" aria-label="播放位置" step=".1">
      <div class="transport">
      ${key("⤨", "shuffle", "", "aria-label='随机播放'")}
      ${key("❙◀", "skip", "-1", "aria-label='上一首'")}
      ${key("▶", "radioPlay", "", "id='radio-toggle' aria-label='收音机播放键'")}
      ${key("▶❙", "skip", "1", "aria-label='下一首'")}
      ${key("⟳", "repeat", "", "id='repeat' aria-label='单曲循环'")}
    </div>
      </div>
      </div>
      <div class="live-line">${
        live
          ? `<h3>${esc(live.title)}</h3>
      <a target="_blank" rel="noopener" title="${esc(live.description)}" href="${esc(live.space_url)}">前往 X Space 收听</a>`
          : "<span>暂未捕获电波</span>"
      }<a href="/?archive=1">往期直播</a>
      </div>`;
}
export async function profilePane() {
  const mine = state.user ? await api("mine?page=1") : null;
  const guestLabel = state.loginReady ? "用 X 登录" : "访客听众";
  const accountLabel = state.user ? "查看 @" + state.user.handle + " 的账号资料" : guestLabel;
  const avatar = state.user?.avatar ? `<img src="${esc(state.user.avatar)}" alt="">` : art("avatar");
  const identity = state.user || state.loginReady
    ? `<button class="listener-avatar" data-action="account" title="${esc(accountLabel)}" aria-label="${esc(accountLabel)}">${avatar}</button>`
    : `<span class="listener-avatar">${avatar}</span>`;
  return `<div class="profile-body">
      <div class="listener" id="identity">
      ${identity}
      <div>
      <b>${esc(state.user?.name || guestLabel)}</b>
      <div>
      <label id="listener-level">
      </label> 本机档案</div>
      <progress id="level-meter" max="3600">
      </progress> <small id="level-value">
      </small>
      </div>
      </div>
      <dl>
      <div>
      <dt>
      ${art("headphones")}累计收听时间</dt>
      <dd id="heard-time">
      </dd>
      </div>
      <div>
      <dt>
      ${art("calendar")}相遇天数</dt>
      <dd>${localStats().days} 天</dd>
      </div>
      <div>
      <dt>
      ${art("disc")}已收听节目</dt>
      <dd id="heard-count">
      </dd>
      </div>
      <div>
      <dt>
      ${art("mail")}我的投稿</dt>
      <dd>${mine ? mine.total + " 件" : "未登录"}</dd>
      </div>
      </dl>
      </div>`;
}
export { updateStats };
window.addEventListener("radio-state", syncRadio);
window.addEventListener("radio-progress", (event) =>
  heardAudio(event.detail.seconds, event.detail.id),
);
