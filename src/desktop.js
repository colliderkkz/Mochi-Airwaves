import { $, actions, api, esc, go, modal, state, time, tracks } from "./ui.js";
import { player } from "./player.js";
import "./desktop.css";

const names = {
  home: "收音机",
  podcast: "节目档案",
  letters: "投递箱",
  voice: "留声机",
  profile: "听众档案",
};
const art = (id) =>
  `<img draggable="false" src="/art/desktop/${id}.png" alt="">`;
const key = (label, action, value = "", attrs = "") =>
  `<button data-action="${action}" data-value="${esc(value)}" ${attrs}>${label}</button>`;
const stamp = (n) => new Date(n * 1000).toLocaleDateString("sv-SE").slice(5);
const windows = new Map();
let layer = 6,
  active = "home",
  menuOpen = false,
  playlist = [],
  featuredOnly = false;
const small = matchMedia("(max-width: 800px)");
// All shell metrics and saved positions use the same 1280 × 720 grid.
const stage = $("#desktop");
function fitDesktop() {
  const scale = small.matches
    ? 1
    : Math.min(innerWidth / 1280, innerHeight / 720);
  stage.style.setProperty("--scale", scale);
  document.documentElement.style.setProperty(
    "--screen-task-height",
    (small.matches ? 36 : 28 * scale) + "px",
  );
  stage.style.width = innerWidth / scale + "px";
  stage.style.height = innerHeight / scale + "px";
  stage.style.setProperty(
    "--offset-x",
    Math.round((innerWidth / scale - 1280) / 2) + "px",
  );
  stage.style.setProperty(
    "--offset-y",
    Math.round((innerHeight / scale - 720) / 2) + "px",
  );
}
fitDesktop();
window.addEventListener("resize", () => {
  fitDesktop();
  if ($("#win-home")) apply();
});
function model(id) {
  if (!windows.has(id))
    windows.set(id, { status: "open", z: id === "home" ? 5 : 1 });
  return windows.get(id);
}
function frame(id, title, content) {
  const tools = [
    ["min", "最小化", "▁"],
    ["max", "最大化或还原", "□"],
    ["close", "关闭", "×"],
  ];
  return `<section class="os-window" id="win-${id}" data-win="${id}" aria-label="${esc(title)}"><header class="caption">${art(id === "profile" ? "avatar" : names[id] ? id : "letters")}<b>${esc(title)}</b><div>${tools.map(([op, label, glyph]) => key(glyph, "windowCommand", id + "/" + op, `aria-label="${label}${esc(title)}" title="${label}"`)).join("")}</div></header><div class="client">${content}</div></section>`;
}
function apply() {
  document.querySelectorAll("[data-win]").forEach((el) => {
    const id = el.dataset.win,
      m = model(id);
    el.hidden = m.status !== "open" || (small.matches && id !== active);
    el.classList.toggle("full", !!m.full);
    el.style.zIndex = m.z;
    el.classList.toggle("active-window", active === id);
    if (m.x != null && !small.matches && !m.full && !el.hidden) {
      m.x = Math.max(0, Math.min(m.x, $("#app").clientWidth - el.offsetWidth));
      m.y = Math.max(
        0,
        Math.min(m.y, $("#app").clientHeight - el.offsetHeight),
      );
      el.style.left = m.x + "px";
      el.style.top = m.y + "px";
    }
  });
  const ids = [
    "home",
    "podcast",
    "voice",
    "letters",
    "profile",
    "detail",
  ].filter(
    (id) =>
      $("#win-" + id) &&
      model(id).status !== "closed" &&
      (id !== "profile" || model(id).status === "min" || active === id),
  );
  document
    .querySelectorAll("#nav [data-open]")
    .forEach((link) =>
      link.classList.toggle(
        "selected",
        link.dataset.open === active && model(active).status === "open",
      ),
    );
  $("#taskbar").innerHTML =
    key(
      art("flag") + " START",
      "start",
      "",
      `class="start" aria-expanded="${menuOpen}"`,
    ) +
    '<div class="quick-launch">' +
    key(
      art("screen"),
      "showDesktop",
      "",
      "aria-label='显示桌面' title='显示桌面'",
    ) +
    '</div><div class="task-list">' +
    ids
      .map((id) =>
        key(
          art(names[id] ? (id === "profile" ? "avatar" : id) : "letters") +
            "<span>" +
            esc($("#win-" + id + " .caption b").textContent) +
            "</span>",
          "task",
          id,
          `aria-label="${esc($("#win-" + id + " .caption b").textContent)}" aria-pressed="${active === id && model(id).status === "open"}"`,
        ),
      )
      .join("") +
    "</div>" +
    '<div class="tray">' +
    key(
      $("#audio").muted ? "×" : art("speaker"),
      "mute",
      "",
      'aria-label="静音或取消静音"',
    ) +
    art("wifi") +
    " <time></time></div>";
  $("#system-menu").hidden = !menuOpen;
  updateClock();
}
function updateClock() {
  const el = $("#taskbar time");
  if (el)
    el.textContent = new Date().toLocaleString("zh-CN", {
      month: "numeric",
      day: "numeric",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
}
setInterval(updateClock, 15000);
function focusWin(id) {
  const m = model(id);
  menuOpen = false;
  m.status = "open";
  m.z = ++layer;
  active = id;
  apply();
}
function nextFocus() {
  active =
    [...document.querySelectorAll("[data-win]")]
      .map((el) => el.dataset.win)
      .filter((id) => model(id).status === "open")
      .sort((a, b) => model(b).z - model(a).z)[0] || "";
}
actions.windowCommand = (value) => {
  const [id, op] = value.split("/"),
    m = model(id);
  if (op === "max") {
    m.full = !m.full;
    focusWin(id);
    return;
  }
  m.status = op === "min" ? "min" : "closed";
  nextFocus();
  if (id === "detail" && op === "close") go("/");
  else apply();
};
actions.task = (id) =>
  active === id && model(id).status === "open"
    ? actions.windowCommand(id + "/min")
    : focusWin(id);
actions.showDesktop = () => {
  for (const m of windows.values()) if (m.status === "open") m.status = "min";
  nextFocus();
  apply();
};
actions.start = () => {
  menuOpen = !menuOpen;
  apply();
};
actions.mute = () => {
  $("#audio").muted = !$("#audio").muted;
  apply();
};
actions.settings = () =>
  modal(
    '<h2>系统设置</h2><label>播放音量 <input data-volume aria-label="播放音量" type="range" min="0" max="1" step=".01" value="' +
      $("#audio").volume +
      '"></label>',
  );
actions.help = () =>
  modal(
    "<h2>帮助与说明</h2><p>" +
      esc(state.settings.intro) +
      "</p><p>" +
      esc(state.settings.notice) +
      "</p><p>拖动标题栏移动窗口，双击标题栏最大化。任务栏可以恢复最小化的窗口。</p>",
  );
actions.showProfile = () => focusWin("profile");
actions.account = () => (state.user ? actions.profile() : actions.login());
actions.myMail = () => (state.user ? actions.mine() : actions.login());
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && menuOpen) {
    menuOpen = false;
    apply();
  }
});
small.addEventListener("change", () => {
  menuOpen = false;
  apply();
});
document.addEventListener("dblclick", (e) => {
  const bar = e.target.closest(".caption");
  if (bar && !e.target.closest("button"))
    actions.windowCommand(bar.parentNode.dataset.win + "/max");
});
document.addEventListener("click", (event) => {
  if (menuOpen && !event.target.closest("#taskbar")) {
    menuOpen = false;
    apply();
  }
});
document.addEventListener("focusin", (event) => {
  const id = event.target.closest("[data-win]")?.dataset.win;
  if (id && id !== active) focusWin(id);
});
let drag;
document.addEventListener("pointerdown", (e) => {
  const win = e.target.closest("[data-win]");
  if (!win || e.button !== 0) return;
  const id = win.dataset.win;
  if (active !== id || menuOpen) focusWin(id);
  const bar = e.target.closest(".caption");
  if (!bar || e.target.closest("button") || small.matches || model(id).full)
    return;
  const r = win.getBoundingClientRect();
  bar.setPointerCapture(e.pointerId);
  drag = { win, dx: e.clientX - r.left, dy: e.clientY - r.top };
});
document.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const { win, dx, dy } = drag,
    bounds = $("#app").getBoundingClientRect(),
    m = model(win.dataset.win);
  const area = $("#app");
  const scale = bounds.width / area.offsetWidth;
  m.x = Math.round(
    Math.min(
      Math.max(0, (e.clientX - dx - bounds.left) / scale),
      area.offsetWidth - win.offsetWidth,
    ),
  );
  m.y = Math.round(
    Math.min(
      Math.max(0, (e.clientY - dy - bounds.top) / scale),
      area.offsetHeight - win.offsetHeight,
    ),
  );
  win.style.left = m.x + "px";
  win.style.top = m.y + "px";
});
document.addEventListener("lostpointercapture", () => (drag = null));
document.addEventListener("pointerup", () => (drag = null));
export function chrome() {
  document.title = (state.settings.name || "洋果子电台") + " · Mochi Airwaves";
  document
    .querySelectorAll("[data-station-name]")
    .forEach((n) => (n.textContent = state.settings.name));
  const radioCaption = "收音机 — " + (state.settings.name || "洋果子电台");
  for (const node of document.querySelectorAll(
    '#win-home .caption b, .task-list [data-value="home"] span',
  ))
    node.textContent = radioCaption;
  $("#nav").innerHTML = ["home", "podcast", "letters", "voice"]
    .map(
      (id) =>
        `<a href="/${id === "home" ? "" : id}" data-open="${id}">${art(id)}<b>${names[id]}</b></a>`,
    )
    .join("");
  $("#system-menu").innerHTML =
    key(art("gear") + "系统设置…", "settings") +
    key(art("person") + "听众档案…", "showProfile") +
    key(art("help") + "帮助与说明…", "help") +
    (state.user?.admin ? '<a href="/admin">▣　管理室…</a>' : "") +
    (state.user
      ? key(art("power") + "退出登录…", "logout")
      : key(art("person") + "账号登录…", "login"));
}
document.addEventListener(
  "click",
  (e) => {
    const a = e.target.closest("[data-open]");
    if (
      active === "detail" ||
      !a ||
      e.ctrlKey ||
      e.metaKey ||
      !$("#win-" + a.dataset.open)
    )
      return;
    e.preventDefault();
    e.stopImmediatePropagation();
    focusWin(a.dataset.open);
  },
  true,
);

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
let library, picks;
function archiveRows() {
  const rows = featuredOnly ? picks.items : library.items;
  return (
    rows
      .map(
        (x, i) =>
          `<li class="program-row"><button data-action="track" data-value="${esc(x.id)}" aria-label="播放 ${esc(x.title)}">${art("play")}<span class="sr" data-track-state></span></button><span>#${String((featuredOnly ? picks.total : library.total) - i).padStart(3, "0")}</span><a href="/podcast?item=${encodeURIComponent(x.id)}">${esc(x.title)}</a><time>${padTime(x.duration)}</time><time>${stamp(x.published)}</time></li>`,
      )
      .join("") || "<li>暂无节目</li>"
  );
}
actions.archiveFilter = (value) => {
  featuredOnly = value === "featured";
  $("#archive-list").innerHTML = archiveRows();
  document
    .querySelectorAll("[data-action=archiveFilter]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.value === value)),
    );
};
export async function desktop() {
  const [podcasts, featured, letters, voice, mine] = await Promise.all([
    api("items/podcast?page=1"),
    api("featured"),
    api("items/letters?page=1"),
    api("items/voice?page=1"),
    state.user ? api("mine?page=1") : null,
  ]);
  library = podcasts;
  picks = { items: featured, total: featured.length };
  playlist = [
    ...new Map([...featured, ...podcasts.items].map((x) => [x.id, x])).values(),
  ];
  playlist.forEach((x) => tracks.set(x.id, x));
  const archive = frame(
    "podcast",
    names.podcast,
    `<div class="archive-grid">
      <div class="folders">
      ${key(art("folder") + "全部节目 (" + podcasts.total + ")", "archiveFilter", "all", `aria-pressed="${!featuredOnly}"`)}
      ${key(art("folder") + "台主选播 (" + featured.length + ")", "archiveFilter", "featured", `aria-pressed="${featuredOnly}"`)}<a href="/podcast" aria-label="全部播客">
      ${art("folder")}浏览档案</a>
      <a href="/api/feed.xml">
      ${art("folder")}RSS 订阅</a>
      </div>
      <div class="library">
      <div class="columns">
      <b>#</b>
      <b>标题</b>
      <b>时长</b>
      <b>日期</b>
      </div>
      <ol id="archive-list">${archiveRows()}</ol>
      </div>
      </div>`,
  );
  const live = state.live;
  const radio = frame(
    "home",
    "收音机 — " + (state.settings.name || "洋果子电台"),
    `<div class="radio-body">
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
      </div>`,
  );
  const phono = frame(
    "voice",
    "留声机",
    `<div class="voice-body">
      ${art("gramophone")}<div>
      <a href="/voice">▷　公开语音(${voice.total})</a>
      ${key(art("mic") + "录制投稿", "compose", "voice")}
    </div>
      </div>`,
  );
  const mail = frame(
    "letters",
    "投递箱",
    `<div class="mail-tabs">
      <a href="/letters">公开来信</a>
      ${key("我的投稿", "myMail")}
      ${key("✎ 写信", "compose", "letters")}
    </div>
      <div class="mail-content">
      <div>${
        letters.items
          .map(
            (
              x,
            ) => `<a class="mail-row" href="/letters?item=${encodeURIComponent(x.id)}">
      ${art("letters")}<span>${esc(x.title || x.body)}</span>
      <time>${stamp(x.published)}</time>
      </a>`,
          )
          .join("") || "<p>暂无公开来信</p>"
      }
    </div>
      ${art("stationery")}
    </div>`,
  );
  const profile = frame(
    "profile",
    "听众档案",
    `<div class="profile-body">
      <div class="listener" id="identity">
      <button data-action="account" title="账号与资料">${state.user?.avatar ? `<img src="${esc(state.user.avatar)}" alt="">` : art("avatar")}</button>
      <div>
      <b>${esc(state.user?.name || "访客听众")}</b>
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
      </div>`,
  );
  return archive + phono + profile + mail + radio;
}
export function detail(title, html) {
  return frame("detail", title, '<div class="document">' + html + "</div>");
}
export function mount(isDetail, fresh) {
  if (isDetail && fresh) {
    menuOpen = false;
    model("detail").full = true;
    focusWin("detail");
  } else if (!isDetail && active === "detail") {
    focusWin("home");
  }
  apply();
  updateStats();
  syncRadio();
}

window.addEventListener("radio-state", syncRadio);
window.addEventListener("radio-progress", (event) =>
  heardAudio(event.detail.seconds, event.detail.id),
);
