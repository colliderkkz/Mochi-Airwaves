// The homepage desk: desktop icons, windows you can drag and minimise,
// a listener record with levels, and the taskbar's start menu.
// Everything here lives in this browser only (localStorage), never the server.
import { $, actions, api, channels, esc, go, path, state, toast } from "./ui.js";

const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
};
const today = () => new Date().toLocaleDateString("sv-SE");

// ---------- listener record: days, minutes, letters, voices ----------
const RECORD = "mochi-record";
const ranks = [
  [0, "新来的听众"],
  [10, "常来的听众"],
  [30, "夜猫子"],
  [90, "深夜调频员"],
  [240, "电波收藏家"],
  [600, "回收站元老"],
];
const rec = read(RECORD, null) || { days: 0, last: "", seconds: 0, letters: 0, voices: 0 };
if (rec.last !== today()) {
  rec.days += 1;
  rec.last = today();
  write(RECORD, rec);
}
export function rank(seconds = rec.seconds) {
  const minutes = seconds / 60;
  let i = 0;
  while (i + 1 < ranks.length && minutes >= ranks[i + 1][0]) i++;
  const [from, name] = ranks[i],
    next = ranks[i + 1];
  return {
    level: i + 1,
    name,
    minutes: Math.floor(minutes),
    next: next && { name: next[1], left: Math.ceil(next[0] - minutes) },
    progress: next ? (minutes - from) / (next[0] - from) : 1,
  };
}
let unsaved = 0;
export function listened(seconds) {
  const before = rank().level;
  rec.seconds += seconds;
  unsaved += seconds;
  if (unsaved > 5) {
    unsaved = 0;
    write(RECORD, rec);
  }
  const now = rank();
  if (now.level > before) {
    write(RECORD, rec);
    toast("升级！LV " + now.level + "「" + now.name + "」");
    refreshRecord();
  } else if (Math.floor(rec.seconds / 60) !== Math.floor((rec.seconds - seconds) / 60)) refreshRecord();
}
export function posted(kind) {
  if (kind === "letters") rec.letters += 1;
  else rec.voices += 1;
  write(RECORD, rec);
  refreshRecord();
}
const stat = (label, value, pct, tone) =>
  '<div class="stat ' + tone + '"><span>' + label + "</span><b>" + value +
  '</b><i style="--fill:' + Math.round(Math.min(1, pct) * 100) + '%"></i></div>';
// the listener record reads like a character's stat sheet
export function recordBody() {
  const r = rank(),
    pct = Math.round(r.progress * 100);
  return (
    '<div class="stat-head"><img src="/art/desk-chart.svg" alt=""><div><small>收听分钟</small><b class="big">' +
    r.minutes + '</b></div><span class="lv">LV ' + r.level + "</span></div>" +
    '<p class="rank-name">「' + r.name + "」</p>" +
    stat("升级", pct + "<small>/100</small>", pct / 100, "mint") +
    stat("来信", rec.letters + "<small> 封</small>", rec.letters / 10, "rose") +
    stat("声音", rec.voices + "<small> 段</small>", rec.voices / 10, "lemon") +
    stat("夜晚", rec.days + "<small> 天</small>", rec.days / 30, "lav") +
    '<p class="next">' +
    (r.next ? "再听 " + r.next.left + " 分钟，升为「" + r.next.name + "」" : "已经是最高等级") +
    "</p>"
  );
}
function refreshRecord() {
  const body = $('[data-win="record"] .win-body');
  if (body) body.innerHTML = recordBody();
  renderTray();
}

// ---------- windows ----------
const DESK = "mochi-desk";
const layout = read(DESK, {});
const titles = { memo: "台主便签", record: "收听记录", playlist: "选播" };
const winIcons = { memo: "letter", record: "chart", playlist: "tape" };
const canDrag = () => matchMedia("(min-width: 901px) and (pointer: fine)").matches;
export function win(id, body, cls = "") {
  const at = layout[id] || {};
  return (
    '<section class="win light ' + cls + (at.min ? " min" : "") + '" data-win="' + id +
    '" aria-label="' + titles[id] + '" style="--dx:' + (at.x || 0) + "px;--dy:" + (at.y || 0) +
    'px"><header class="win-bar"><img src="/art/desk-' + winIcons[id] +
    '.svg" alt=""><b>' + titles[id] +
    '</b><span class="win-btns"><button class="win-btn" data-action="winMin" data-value="' + id +
    '" aria-label="关闭' + titles[id] + '">×</button></span></header><div class="win-body">' + body + "</div></section>"
  );
}
const persist = () => write(DESK, layout);
let top = 10;
function raise(w) {
  w.style.zIndex = ++top;
}
actions.winMin = (id) => {
  layout[id] = { ...layout[id], min: true };
  persist();
  $('[data-win="' + id + '"]')?.classList.add("min");
  renderChips();
};
actions.winToggle = (id) => (layout[id]?.min ? actions.winOpen(id) : actions.winMin(id));
actions.winOpen = (id) => {
  layout[id] = { ...layout[id], min: false };
  persist();
  const w = $('[data-win="' + id + '"]');
  if (!w) return;
  w.classList.remove("min");
  // widgets live on the phone's home screen, and beside the window on a computer
  if (!w.offsetParent) return go("/");
  w.classList.remove("opening");
  void w.offsetWidth;
  w.classList.add("opening");
  raise(w);
  w.querySelector(".win-btn")?.focus({ preventScroll: true });
  w.scrollIntoView({ block: "nearest" });
  renderChips();
};
// drag a window by its title bar; double-click the bar to put it back
let drag = null;
document.addEventListener("pointerdown", (e) => {
  const w = e.target.closest?.(".win[data-win]");
  if (!w) return;
  raise(w);
  const bar = e.target.closest(".win-bar");
  if (!bar || e.target.closest("button") || !canDrag() || e.button !== 0) return;
  const id = w.dataset.win,
    at = layout[id] || {},
    r = w.getBoundingClientRect();
  drag = { w, id, sx: e.clientX, sy: e.clientY, x: at.x || 0, y: at.y || 0, r };
  w.classList.add("dragging");
  bar.setPointerCapture(e.pointerId);
  e.preventDefault();
});
document.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const { r } = drag;
  // keep at least the title bar on screen
  const dx = Math.max(8 - r.left, Math.min(innerWidth - 120 - r.left, e.clientX - drag.sx)),
    dy = Math.max(72 - r.top, Math.min(innerHeight - 110 - r.top, e.clientY - drag.sy));
  drag.nx = Math.round(drag.x + dx);
  drag.ny = Math.round(drag.y + dy);
  drag.w.style.setProperty("--dx", drag.nx + "px");
  drag.w.style.setProperty("--dy", drag.ny + "px");
});
const drop = () => {
  if (!drag) return;
  drag.w.classList.remove("dragging");
  if (drag.nx !== undefined) {
    layout[drag.id] = { ...layout[drag.id], x: drag.nx, y: drag.ny };
    persist();
  }
  drag = null;
};
document.addEventListener("pointerup", drop);
document.addEventListener("pointercancel", drop);
document.addEventListener("dblclick", (e) => {
  const bar = e.target.closest?.(".win[data-win] .win-bar");
  if (!bar || e.target.closest("button")) return;
  const w = bar.closest(".win");
  layout[w.dataset.win] = { ...layout[w.dataset.win], x: 0, y: 0 };
  persist();
  w.style.setProperty("--dx", "0px");
  w.style.setProperty("--dy", "0px");
});

// ---------- desktop icons with "!" for anything new since you last looked ----------
const SEEN = "mochi-seen",
  LATEST = "mochi-latest";
// the only way around the station: one icon per channel
const deskIcons = [
  { id: "podcast", label: "播客", icon: "tape", href: "/podcast" },
  { id: "letters", label: "投递箱", icon: "letter", href: "/letters" },
  { id: "voice", label: "留声机", icon: "disc", href: "/voice" },
  { id: "archive", label: "往期直播", icon: "tower", href: "/?archive=1" },
];
export const here = () =>
  path() === "home" && new URLSearchParams(location.search).has("archive") ? "archive" : path();
export function renderIcons() {
  const box = $("#icons");
  if (!box) return;
  const at = here();
  box.innerHTML = deskIcons
    .map((x) => {
      const inner =
        '<span class="ico"><img src="/art/desk-' + x.icon + '.svg" alt=""><i class="badge" hidden>!</i></span><span class="name">' +
        x.label + "</span>";
      return '<a class="desk-icon" data-icon="' + x.id + '" href="' + x.href + '"' +
        (x.id === at ? ' aria-current="page"' : "") + ">" + inner + "</a>";
    })
    .join("");
  badges();
}
// the side widgets: the host's sticky note and the listener record
let playlistHtml = '<p class="hint">调谐中…</p>';
export function renderWidgets(notice) {
  const box = $("#widgets");
  if (!box) return;
  box.innerHTML =
    (notice ? win("memo", '<p class="memo">' + esc(notice) + "</p>", "memo-win") : "") +
    win("record", recordBody(), "record-win") +
    win(
      "playlist",
      '<div class="pl-head"><b>PLAYLIST</b></div><div data-playlist>' + playlistHtml + "</div>",
      "playlist-win",
    );
}
export function fillPlaylist(html) {
  playlistHtml = html;
  const box = $("[data-playlist]");
  if (box) box.innerHTML = html;
}
const stamp = (x) => (x ? x.published || x.created || 0 : 0);
export function seen(kind, items) {
  const seenAt = read(SEEN, {});
  const latest = Math.max(0, ...items.map(stamp));
  if (latest > (seenAt[kind] || 0)) {
    seenAt[kind] = latest;
    write(SEEN, seenAt);
  }
}
export async function badges() {
  let latest;
  try {
    latest = JSON.parse(sessionStorage.getItem(LATEST));
  } catch {}
  if (!latest || Date.now() - latest.at > 600000) {
    latest = { at: Date.now() };
    await Promise.all(
      ["podcast", "letters", "voice"].map((k) =>
        api("items/" + k + "?page=1")
          .then((r) => (latest[k] = Math.max(0, ...r.items.map(stamp))))
          .catch(() => {}),
      ),
    );
    try {
      sessionStorage.setItem(LATEST, JSON.stringify(latest));
    } catch {}
  }
  const seenAt = read(SEEN, {});
  document.querySelectorAll(".desk-icon").forEach((n) => {
    const k = n.dataset.icon,
      fresh = latest[k] > (seenAt[k] || 0);
    const b = n.querySelector(".badge");
    if (b) b.hidden = !fresh;
    n.setAttribute("aria-description", fresh ? "有新内容" : "");
  });
}

// ---------- taskbar: chips for minimised windows, the day and level ----------
// one tab per window, like any desktop's taskbar; the main window's tab is always lit
export function renderChips() {
  const box = $("#chips");
  if (!box) return;
  const [name, ico] = apps[here()] || apps.none;
  const tab = (id, label, icon, on, attrs) =>
    "<" + (attrs ? "button" : "span") + ' class="chip-win' + (on ? " on" : "") + '"' + (attrs || "") +
    '><img src="' + art(icon) + '" alt=""><span>' + label + "</span></" + (attrs ? "button" : "span") + ">";
  const home = here() === "home",
    open = !layout.room?.min;
  box.innerHTML =
    (home
      ? tab("app", name, ico, open, ' data-action="' + (open ? "closeApp" : "openApp") + '" aria-pressed="' + open + '"')
      : tab("app", name, ico, true)) +
    ($("#widgets")?.offsetParent !== null
      ? Object.keys(titles)
          .filter((id) => $('[data-win="' + id + '"]'))
          .map((id) =>
            tab(id, titles[id], winIcons[id], !layout[id]?.min,
              ' data-action="winToggle" data-value="' + id + '" aria-pressed="' + !layout[id]?.min + '"'),
          )
          .join("")
      : "");
}
export function renderTray() {
  const day = $("#day");
  if (day) {
    const r = rank();
    day.textContent = "DAY " + rec.days;
    day.title = "第 " + rec.days + " 天 · LV " + r.level + " " + r.name;
  }
  // the phone's battery is your progress to the next level
  const batt = $("#batt");
  if (batt) {
    const r = rank();
    batt.style.setProperty("--charge", Math.max(0.12, r.progress));
    batt.title = "LV " + r.level + " " + r.name;
  }
}

const art = (icon) => (icon === "radio" ? "/art/logo.svg" : "/art/desk-" + icon + ".svg");
// the main window's title bar names whichever app is open
const apps = {
  none: ["无信号", "tower"],
  home: ["收音机", "radio"],
  podcast: ["播客", "tape"],
  letters: ["投递箱", "letter"],
  voice: ["留声机", "disc"],
  archive: ["往期直播", "tower"],
  admin: ["管理室", "chart"],
};
export function renderAppBar() {
  const [name, icon] = apps[here()] || apps.none;
  const bar = $("#appbar");
  if (!bar) return;
  bar.querySelector("img").src = art(icon);
  bar.querySelector("b").textContent =
    here() === "home" ? (state.settings.name || "洋果子电波回收站") + " · FM " + channels.home.freq : name;
  roomState();
}
actions.home = () => go("/");
// on the desktop the room is just another window: close it and the desk is bare
function roomState() {
  document.body.classList.toggle("room-closed", here() === "home" && !!layout.room?.min);
}
actions.closeApp = () => {
  if (here() !== "home") return go("/");
  layout.room = { min: true };
  persist();
  roomState();
  renderChips();
};
actions.openApp = () => {
  layout.room = { min: false };
  persist();
  roomState();
  renderChips();
};
