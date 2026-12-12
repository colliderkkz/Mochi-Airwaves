import { $, actions, esc, go, state, time, tracks } from "./ui.js";
import { art } from "./window-manager.js";
import { listener as record, preferences, saveListener, shelf, resumeAt } from "./listener.js";
import { applySound, player } from "./player.js";
import "./desktop.css";
const key = (label, action, value = "", attrs = "") =>
  `<button data-action="${action}" data-value="${esc(value)}" ${attrs}>${label}</button>`;
let playlist = [], savedAt = 0, shown;
export function loadQueue() {
  playlist = [...state.catalog].sort((a,b) => b.featured - a.featured);
  for (const x of playlist) tracks.set(x.id, x);
  shown = null;
  const queue = $("#queue");
  if (queue) queue.innerHTML = queueList();
}
function queueList() {
  return playlist.map(x => `<li>${key('<span data-track-state></span>', 'track', x.id)}
    <a href="/podcast?item=${encodeURIComponent(x.id)}">${esc(x.title)}</a><time>${time(x.duration)}</time></li>`).join("") || "暂无节目";
}
function heardAudio(delta, id) {
  if (!id || !state.user) return;
  record.seconds += delta;
  if (!record.items.includes(id)) record.items.push(id);
  if (Date.now() - savedAt > 5000) {
    savedAt = Date.now();
    updateStats();
  }
}
function updateStats() {
  const s = record,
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
function setCover(img, path) {
  const src = path || "/art/desktop/tower.png";
  if (img.getAttribute("src") !== src) img.src = src;
}
function syncRadio() {
  const mini = $("#mini"), el = $("#audio");
  if (!mini) return;
  const x = player.item || (!player.title && preferences.resume && shelf(state.catalog,"continue","saved")[0]) || playlist[0];
  const pos = player.held || el.currentTime || (!player.title ? resumeAt(x?.id) : 0);
  const duration = el.duration || player.item?.duration || (!player.title && x?.duration);
  mini.hidden = !player.title;
  if (player.title) {
    setCover(mini.querySelector("img"), player.item?.cover);
    const title = mini.querySelector("span");
    if (title.textContent !== player.title) title.textContent = player.title;
    mini.querySelector("[data-action=toggle]").textContent = el.paused ? "▶" : "Ⅱ";
    mini.querySelector("progress").value = pos / (duration || 1);
  }
  if (!$("#radio-title")) return;
  const index = state.catalog.findIndex(entry => entry.id === x?.id);
  const number = index < 0 || player.title && !player.item ? "" : "#" + String(state.catalog.length - index).padStart(3, "0") + " ";
  const detail = $("#radio-detail");
  if (shown !== x || !detail.hasChildNodes() || detail.dataset.title !== player.title) {
    shown = x;
    detail.dataset.title = player.title;
    const episode = x?.kind === "podcast" && (!player.title || player.item) && (!x.status || x.status === "accepted");
    setCover($(".sleeve-art img"), episode && x.cover);
    detail.innerHTML = episode
      ? `<a href="/podcast?item=${encodeURIComponent(x.id)}">${esc(x.title)}　› 节目详情</a><p>${esc(x.body || state.settings.intro)}</p>`
      : `<p>${esc(state.settings.notice || state.settings.intro)}</p>`;
  }
  $("#radio-title").textContent =
    number + (player.title || x?.title || "等待节目信号");
  $("#radio-stop").hidden = !player.title;
  $("#radio-status").textContent = player.title
    ? el.paused
      ? "已暂停"
      : "正在播放"
    : pos ? "可继续收听" : "待机中";
  $("#radio-time").textContent =
    padTime(pos) + " / " + padTime(duration);
  $("#radio-seek").disabled = !Number.isFinite(el.duration);
  $("#radio-seek").style.setProperty(
    "--p",
    (duration ? 100 * pos / duration : 0) +
      "%",
  );
  $("#radio-seek").max = duration || 1;
  $("#radio-seek").value = pos;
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
      ? actions.track((preferences.resume && shelf(state.catalog, "continue","saved")[0] || playlist[0]).id)
      : go("/podcast");
actions.skip = (step) => {
  const queue = player.item?.kind === "voice" && state.voices?.some(x => x.id === player.key)
    ? state.voices : playlist;
  if (!queue.length) return;
  const index = queue.findIndex(x => x.id === player.key);
  const next = index < 0 ? (Number(step) < 0 ? queue.length - 1 : 0)
    : (index + Number(step) + queue.length) % queue.length;
  if (queue[next].id !== player.key) return actions.track(queue[next].id);
};
actions.shuffle = () =>
  playlist.length
    ? actions.track(playlist[Math.floor(Math.random() * playlist.length)].id)
    : go("/podcast");
actions.repeat = () => {
  preferences.loop = !preferences.loop;
  applySound();
  saveListener();
  const input = document.querySelector("[data-pref=loop]");
  if (input) input.checked = preferences.loop;
  syncRadio();
};
export async function radioPane() {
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
      <aside class="radio-extra"><div id="radio-detail"></div><h3>播放队列</h3><ol id="queue">${queueList()}</ol></aside>
      <div class="live-line">${
        live
          ? `<h3>${esc(live.title)}</h3>
      <a target="_blank" rel="noopener" title="${esc(live.description)}" href="${esc(live.space_url)}">前往 X Space 收听</a>`
          : "<span>暂未捕获电波</span>"
      }<a href="/?archive=1">往期直播</a>
      </div>`;
}
export async function profilePane() {
  const mine = state.user ? state.mine : null;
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
      <dd>${1 + Math.max(0, Math.floor((Date.now() - record.first) / 86400000))} 天</dd>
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
      <dd>${mine ? mine.length + " 件" : "未登录"}</dd>
      </div>
      </dl>
      ${state.user ? '<div class="profile-links">' + key('<img src="/art/archive/cassette.png" alt=""> 我的磁带柜', "cabinet") + '<span data-resume></span></div>' : ""}
      </div>`;
}
export { updateStats };
window.addEventListener("radio-state", syncRadio);
window.addEventListener("radio-progress", (event) =>
  heardAudio(event.detail.seconds, event.detail.id),
);
