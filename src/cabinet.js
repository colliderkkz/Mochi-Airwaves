import { $, actions, date, esc, state, time, toast, tracks } from "./ui.js";
import { listener, preferences, saveListener, shelf } from "./listener.js";
const tabs = { favorites: "收藏", later: "稍后再听", continue: "继续收听", recent: "最近收听", done: "已听完" };
let tab = "favorites";
const button = (action,id,text,attrs="") =>
  `<button data-action="${action}" data-value="${esc(id)}" ${attrs}>${text}</button>`;

export function saveTools(id) {
  if (!state.user) return "";
  return `<span class="marks" data-marks="${esc(id)}">${marks(id)}</span>`;
}
function marks(id) {
  return button("favorite", id, listener.favorites[id] ? "★ 已收藏" : "☆ 收藏",
    `aria-pressed="${!!listener.favorites[id]}"`) +
    button("later", id, listener.later[id] ? "取消稍后" : "稍后再听",
      `aria-pressed="${!!listener.later[id]}"`);
}
function toggle(group,id) {
  if (!state.user) return actions.login();
  const set = listener[group];
  if (set[id]) delete set[id];
  else set[id] = Date.now();
  if (!saveListener()) toast("本机存储不可用，改动仅本次有效");
  for (const el of document.querySelectorAll("[data-marks]"))
    if (el.dataset.marks === id) el.innerHTML = marks(id);
  refreshShelf();
}
actions.favorite = id => toggle("favorites",id);
actions.later = id => toggle("later",id);

function status(id) {
  const h = listener.history[id];
  return !h ? "未收听" : h.done ? "已听完" :
    "收听中 " + Math.floor(100*h.position/h.duration) + "%";
}
export function progress(id) {
  return `<small data-history="${esc(id)}">${status(id)}</small>`;
}
function tape(x) {
  const id = x.id, h = listener.history[id];
  tracks.set(id,x);
  return `<li>
    <div class="tape-label"><img loading="lazy" alt="" src="${esc(x.cover || "/art/desktop/tower.png")}">
      <div><a href="/podcast?item=${encodeURIComponent(id)}">${esc(x.title)}</a>
      ${progress(id)} · ${time(x.duration)}</div></div>
    <div class="reels" aria-hidden="true"><i></i><i></i></div>
    ${h ? '<time>上次 ' + date(h.at/1000) + '</time>' : ""}
    <div class="tape-controls">${button("track", id, '<span data-track-state>播放</span>')}${saveTools(id)}</div>
  </li>`;
}
function contents() {
  const rows = shelf(state.catalog, tab);
  return `<ol class="${preferences.view === "tapes" ? "tapes" : "compact"}">${rows.map(tape).join("")}</ol>` +
    (rows.length ? "" : '<p>这里还没有磁带。<a href="/podcast">去节目档案看看 ›</a></p>');
}
export function cabinet() {
  return `<div class="reader cabinet"><nav>${button("showStats","","‹ 听众档案")} 我的磁带柜</nav>
    <div class="shelf-tabs">${Object.entries(tabs).map(([k,v]) => button("shelfTab", k,v, `aria-pressed="${k===tab}"`)).join("")}</div>
    <div class="shelf-tools"><select aria-label="磁带排序" id="shelf-sort">
    ${[["saved",["favorites","later"].includes(tab) ? "加入时间" : "收听时间"],["published","发布时间"],["status","收听状态"]].map(([k,v]) => `<option value="${k}" ${preferences.sort===k?"selected":""}>${v}</option>`).join("")}
    </select>${button("layoutTapes","",preferences.view==="tapes"?"紧凑列表":"磁带展示")}</div>
    <div id="shelf">${contents()}</div></div>`;
}
function refreshShelf() {
  if ($("#shelf")) actions.cabinet();
}
actions.shelfTab = name => { tab = name; refreshShelf(); };
actions.layoutTapes = () => {
  preferences.view = preferences.view === "tapes" ? "compact" : "tapes";
  saveListener();
  refreshShelf();
};
document.addEventListener("change", e => {
  if (e.target.id === "shelf-sort") {
    preferences.sort = e.target.value;
    saveListener();
    refreshShelf();
  }
});
actions.resumeEpisode = id => {
  const audio = $("#audio");
  if (audio.paused || !audio.getAttribute("src")?.startsWith("/api/media/" + id))
    return actions.track(id);
  actions.radioWindow();
};
let last;
export function syncHistory() {
  if (!state.catalog) return;
  const x = shelf(state.catalog, "continue", "saved")[0];
  for (const span of document.querySelectorAll("[data-resume]")) {
    if (span.dataset.id === (x?.id || "")) continue;
    span.dataset.id = x?.id || "";
    span.innerHTML = x ? button("resumeEpisode", x.id, "继续收听", `title="${esc(x.title)}"`) : "";
  }
  for (const el of document.querySelectorAll("[data-history]")) {
    const label = status(el.dataset.history);
    if (el.textContent !== label) el.textContent = label;
  }
  const signature = Object.keys(listener.history).length + "/" + (x?.id || "") + "/" +
    Object.values(listener.history).filter(h => h.done).length;
  if (signature !== last) {
    last = signature;
    if (["recent","done","continue"].includes(tab)) refreshShelf();
  }
}
window.addEventListener("radio-state",syncHistory);
