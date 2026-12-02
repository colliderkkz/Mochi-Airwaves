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
    '" aria-label="收起' + titles[id] + '">_</button><button class="win-btn" data-action="winMin" data-value="' + id +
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
// pc: icons down the left of the screen; phone: the home screen's app grid
const deskIcons = [
  { id: "home", label: "回收站", icon: "bin", href: "/", only: "pc" },
  { id: "podcast", label: "播客", icon: "tape", href: "/podcast" },
  { id: "letters", label: "投递箱", icon: "letter", href: "/letters" },
  { id: "voice", label: "留声机", icon: "disc", href: "/voice" },
  { id: "archive", label: "往期直播", icon: "tower", href: "/?archive=1" },
  { id: "record", label: "收听记录", icon: "chart", action: "winOpen" },
  { id: "lamp", label: "台灯", icon: "lamp", action: "lamp", only: "phone" },
  { id: "rss", label: "订阅", icon: "rss", href: "/api/feed.xml" },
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
      const cls = 'class="desk-icon' + (x.only ? " " + x.only + "-only" : "") + '" data-icon="' + x.id + '"';
      return x.href
        ? "<a " + cls + ' href="' + x.href + '"' + (x.id === at ? ' aria-current="page"' : "") +
            (x.id === "rss" ? ' target="_blank" rel="noopener"' : "") + ">" + inner + "</a>"
        : "<button " + cls + ' data-action="' + x.action + '" data-value="' + x.id + '">' + inner + "</button>";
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
      '<div class="pl-head"><b>PLAYLIST</b><a href="/podcast">全部播客 ›</a></div><div data-playlist>' + playlistHtml + "</div>",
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
    '><img src="/art/desk-' + icon + '.svg" alt=""><span>' + label + "</span></" + (attrs ? "button" : "span") + ">";
  box.innerHTML =
    tab("app", name, ico, true) +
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

// ---------- start menu ----------
const startItems = () => {
  const keys = Object.keys(channels);
  const r = rank();
  return (
    '<header class="start-head">' +
    (state.user?.avatar ? '<img src="' + esc(state.user.avatar) + '" alt="">' : '<img src="/art/logo.svg" alt="">') +
    "<div><b>" + esc(state.user?.name || "访客") + '</b><small>LV ' + r.level + " · " + r.name + "</small></div></header>" +
    '<div class="start-list">' +
    keys
      .map(
        (k) =>
          '<a href="/' + (k === "home" ? "" : k) + '"><img src="/art/desk-' +
          { home: "tower", podcast: "tape", letters: "letter", voice: "disc" }[k] +
          '.svg" alt=""><span>' + channels[k].name + "</span><small>" + channels[k].freq + "</small></a>",
      )
      .join("") +
    '<a href="/?archive=1"><img src="/art/desk-tower.svg" alt=""><span>往期直播</span></a>' +
    '<hr><button data-action="winOpen" data-value="record"><img src="/art/desk-chart.svg" alt=""><span>收听记录</span></button>' +
    '<button data-action="lamp"><i class="glyph">☾</i><span>开关台灯</span></button>' +
    '<button data-action="keys"><i class="glyph">?</i><span>按键表</span></button>' +
    (state.user
      ? '<button data-action="profile"><i class="glyph">☺</i><span>我的账号</span></button>'
      : '<button data-action="login"><i class="glyph">→</i><span>登录</span></button>') +
    "</div>"
  );
};
// the main window's title bar names whichever app is open
const apps = {
  none: ["无信号", "tower"],
  home: ["收音机", "bin"],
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
  bar.querySelector("img").src = "/art/desk-" + icon + ".svg";
  bar.querySelector("b").textContent =
    here() === "home" ? (state.settings.name || "洋果子电波回收站") + " · FM " + channels.home.freq : name;
  bar.closest(".app-win").classList.toggle("at-home", here() === "home");
}
actions.home = () => go("/");
export function closeStart() {
  const m = $("#start");
  if (!m || m.hidden) return;
  m.hidden = true;
  $("[data-action=start]")?.setAttribute("aria-expanded", "false");
}
actions.start = () => {
  const m = $("#start");
  if (!m.hidden) return closeStart();
  m.innerHTML = startItems();
  m.hidden = false;
  $("[data-action=start]")?.setAttribute("aria-expanded", "true");
  m.querySelector("a, button")?.focus();
};
document.addEventListener(
  "click",
  (e) => {
    const m = $("#start");
    if (!m || m.hidden) return;
    if (e.target.closest("#start a, #start button")) return setTimeout(closeStart);
    if (!e.target.closest("#start, [data-action=start]")) closeStart();
  },
  true,
);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("#start")?.hidden) {
    closeStart();
    $("[data-action=start]")?.focus();
  }
});
