import { preferences } from "./listener.js";
import { $, actions, esc, state } from "./ui.js";

const specs = {
  home: ["收音机", 144, 265, 472, 264, 280, 200],
  podcast: ["节目档案", 150, 58, 500, 234, 270, 168],
  letters: ["投递箱", 651, 324, 408, 242, 250, 168],
  voice: ["留声机", 686, 115, 288, 210, 248, 168],
  profile: ["听众档案", 1010, 18, 266, 252, 248, 200],
  settings: ["系统设置", 440, 110, 410, 494, 260, 150],
  help: ["帮助与说明", 440, 180, 360, 210, 250, 150],
  admin: ["管理室", 120, 40, 1020, 580, 360, 240],
};
const directions = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
const storageKey = "airwaves.windows.v1";
const mobile = matchMedia("(max-width: 800px)");
export const art = (id) =>
  `<img draggable="false" src="/art/desktop/${id}.png" alt="">`;
const symbol = (id) =>
  ({ profile: "avatar", settings: "gear", help: "help", admin: "screen" })[
    id
  ] || id;
const windows = new Map();
let active = "",
  sequence = 0,
  menu = false,
  gesture,
  initialised = false;
let hooks;
export function client(id) {
  return windows.get(id)?.el?.querySelector(".client");
}
export function activeApp() {
  return active;
}
export function hasApp(id) {
  return Object.hasOwn(specs, id);
}
function allowed(id) {
  return hasApp(id) && (id !== "admin" || state.user?.admin);
}
function title(id) {
  return id === "home"
    ? "收音机 — " + (state.settings.name || "洋果子电台")
    : specs[id][0];
}
function area() {
  return { w: $("#app").clientWidth, h: $("#app").clientHeight };
}
const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
function fitStage() {
  const scale = mobile.matches
    ? 1
    : Math.min(innerWidth / 1280, innerHeight / 720);
  const el = $("#desktop");
  el.style.setProperty("--scale", scale);
  el.style.width = innerWidth / scale + "px";
  el.style.height = innerHeight / scale + "px";
  el.style.setProperty(
    "--offset-y",
    Math.round((innerHeight / scale - 720) / 2) + "px",
  );
  document.documentElement.style.setProperty(
    "--screen-task-height",
    (mobile.matches ? 36 : 28 * scale) + "px",
  );
}
function geometry(m) {
  const { w, h } = area(),
    [, x, y, width, height] = m.id === "profile" && m.cabinet
      ? ["", 0, 18, 504, 466] : specs[m.id];
  const r = m.normal || {
    x: m.id === "profile" ? w - width - 22 : x + Math.round((w - 1280) / 2),
    y: m.id === "profile" ? y : y + Math.round((h - 692) / 2),
    w: width,
    h: height,
  };
  const cw = clamp(r.w, Math.min(w, m.minW), w),
    ch = clamp(r.h, Math.min(h, m.minH), h);
  return { x: clamp(r.x, 0, w - cw), y: clamp(r.y, 0, h - ch), w: cw, h: ch };
}
export function fitProfile(cabinet) {
  const m = windows.get("profile");
  m.cabinet = cabinet;
  position(m);
}
function position(m) {
  if (!m.el) return;
  const r = geometry(m);
  Object.assign(m.el.style, {
    left: r.x + "px",
    top: r.y + "px",
    width: r.w + "px",
    height: r.h + "px",
    zIndex: m.z,
  });
  m.el.classList.toggle("full", m.full);
  m.el.classList.toggle("active-window", active === m.id);
  m.el.hidden = m.status !== "open" || (mobile.matches && active !== m.id);
}
export function saveLayout() {
  if (!preferences.remember) {
    try { localStorage.removeItem(storageKey); } catch {}
    return;
  }
  const entries = {};
  for (const m of windows.values())
    entries[m.id] = {
      status: ["settings", "help"].includes(m.id) ? "closed" : m.status,
      normal: m.normal,
      full: m.full,
      z: m.z,
    };
  try {
    localStorage.setItem(storageKey, JSON.stringify({ active, entries }));
  } catch {}
}
function create(m) {
  const el = document.createElement("section");
  el.className = "os-window";
  el.id = "win-" + m.id;
  el.dataset.win = m.id;
  el.setAttribute("aria-label", title(m.id));
  const controls = [
    ["min", "最小化", "▁"],
    ["max", "最大化或还原", "□"],
    ["close", "关闭", "×"],
  ];
  el.innerHTML =
    `<header class="caption">${art(symbol(m.id))}<b>${esc(title(m.id))}</b><div>${controls.map(([op, label, g]) => `<button data-action="windowCommand" data-value="${m.id}/${op}" aria-label="${label}${esc(title(m.id))}" title="${label}">${g}</button>`).join("")}</div></header><div class="client"></div>` +
    directions.map(d =>
      `<i class="resize-handle" data-edge="${d}" aria-hidden="true"></i>`
    ).join("");
  m.el = el;
  $("#app").append(el);
  position(m);
}
function refreshTasks() {
  const list = $("#taskbar .task-list");
  for (const m of windows.values()) {
    let task = list.querySelector(`[data-value="${m.id}"]`);
    if (m.status === "closed") {
      task?.remove();
      continue;
    }
    if (!task) {
      task = document.createElement("button");
      task.dataset.action = "task";
      task.dataset.value = m.id;
      task.innerHTML = art(symbol(m.id)) + "<span></span>";
      list.append(task);
    }
    task.querySelector("span").textContent = title(m.id);
    task.setAttribute("aria-label", title(m.id));
    task.setAttribute("aria-pressed", String(active === m.id));
  }
}
function draw() {
  for (const m of windows.values()) position(m);
  refreshTasks();
  const current = $(".task-list [aria-pressed=true]");
  current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  for (const a of $("#nav").children)
    a.classList.toggle("selected", a.dataset.open === active);
  $("#system-menu").hidden = !menu;
  $(".start").setAttribute("aria-expanded", String(menu));
}
function foreground() {
  active =
    [...windows.values()]
      .filter((m) => m.status === "open")
      .sort((a, b) => b.z - a.z)[0]?.id || "";
}
function commitFocus() {
  draw();
  saveLayout();
  hooks.focus(active);
}
export function openApp(id) {
  if (!allowed(id)) return;
  const m = windows.get(id),
    created = !m.el;
  if (!created && active === id && !menu) return hooks.focus(id);
  if (created) create(m);
  menu = false;
  m.status = "open";
  m.z = ++sequence;
  active = id;
  commitFocus();
  if (created) hooks.open(id);
}
function closeApp(m) {
  if (hooks.close(m.id) === false) return false;
  m.el?.remove();
  m.el = null;
  m.cabinet = false;
  m.status = "closed";
  m.full = false;
  return true;
}
actions.windowCommand = (value) => {
  const [id, op] = value.split("/"),
    m = windows.get(id);
  if (!m?.el) return;
  if (op === "max") {
    if (!m.full) m.normal = geometry(m);
    m.full = !m.full;
    m.z = ++sequence;
    active = id;
  }
  if (op === "close" && !closeApp(m)) return;
  if (op === "min") m.status = "min";
  if (op !== "max" && active === id) foreground();
  commitFocus();
};
actions.task = (id) =>
  active === id ? actions.windowCommand(id + "/min") : openApp(id);
actions.showDesktop = () => {
  for (const m of windows.values()) if (m.status === "open") m.status = "min";
  active = "";
  commitFocus();
};
actions.start = () => {
  setVolumePanel(false);
  menu = !menu;
  draw();
};
actions.showProfile = () => openApp("profile");
actions.settings = () => openApp("settings");
actions.help = () => openApp("help");
function setVolumePanel(open) {
  $("#volume-panel").hidden = !open;
  $("#volume-button").setAttribute("aria-expanded", String(open));
  if (open) $("#tray-volume").focus();
}
actions.volumePanel = () => {
  if (menu) {
    menu = false;
    draw();
  }
  setVolumePanel($("#volume-panel").hidden);
};
actions.resetLayout = () => {
  for (const m of windows.values()) {
    if (m.el && !closeApp(m)) {
      foreground();
      commitFocus();
      return;
    }
    m.normal = null;
    m.full = false;
    m.z = 0;
  }
  active = "";
  openApp("profile");
  openApp("home");
};
function clock() {
  $("#taskbar time").textContent = new Date().toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
export function shell() {
  document.title = (state.settings.name || "洋果子电台") + " · Mochi Airwaves";
  document
    .querySelectorAll("[data-station-name]")
    .forEach((n) => (n.textContent = state.settings.name));
  const cap = $("#win-home .caption b");
  if (cap) cap.textContent = title("home");
  $("#system-menu").innerHTML = [
    ["gear", "系统设置…", "settings"],
    ["person", "听众档案…", "showProfile"],
    ["help", "帮助与说明…", "help"],
    ...(state.user?.admin ? [["screen", "管理室…", "openAdmin"]] : []),
    ...(state.user ? [["power", "退出登录…", "logout"]]
      : state.loginReady ? [["person", "用 X 登录…", "beginXLogin"]] : []),
  ]
    .map(
      ([icon, label, action]) =>
        `<button data-action="${action}">${art(icon)}${label}</button>`,
    )
    .join("");
  if (initialised) refreshTasks();
}
export function boot(callbacks) {
  hooks = callbacks;
  let stored;
  try {
    stored = preferences.remember && JSON.parse(localStorage.getItem(storageKey));
  } catch {}
  fitStage();
  $("#app").replaceChildren();
  for (const [id, s] of Object.entries(specs)) {
    const data = stored?.entries?.[id],
      r = data?.normal;
    const status =
      allowed(id) && ["closed", "open", "min"].includes(data?.status)
        ? data.status
        : ["home", "profile"].includes(id)
          ? "open"
          : "closed";
    const m = {
      id,
      minW: s[5],
      minH: s[6],
      status,
      full: data?.full === true,
      normal:
        r && ["x", "y", "w", "h"].every((k) => Number.isFinite(r[k]))
          ? r
          : null,
      z: Number.isSafeInteger(data?.z) ? data.z : id === "home" ? 2 : 1,
      el: null,
    };
    windows.set(id, m);
    sequence = Math.max(sequence, m.z);
  }
  $("#nav").innerHTML = ["home", "podcast", "letters", "voice"]
    .map(
      (id) =>
        `<a data-open="${id}" href="/${id === "home" ? "" : id}">${art(id)}<b>${specs[id][0]}</b></a>`,
    )
    .join("");
  $("#taskbar").innerHTML =
    `<button class="start" data-action="start">${art("flag")} START</button><div class="quick-launch"><button data-action="showDesktop" aria-label="显示桌面">${art("screen")}</button></div><div class="task-list"></div><section id="mini" aria-label="迷你播放器" hidden>
      <button data-action="radioWindow" title="返回收音机"><img alt=""><span></span></button>
      <button data-action="skip" data-value="-1" aria-label="上一期">❙◀</button>
      <button data-action="toggle" aria-label="播放或暂停"></button>
      <button data-action="skip" data-value="1" aria-label="下一期">▶❙</button>
      <progress max="1" aria-label="播放进度"></progress></section>
    <div class="tray"><button id="notices" data-action="notices" aria-label="电波通知" aria-controls="notifications" aria-expanded="false">${art("mail")}</button><button id="volume-button" data-action="volumePanel" aria-label="播放音量" aria-controls="volume-panel" aria-expanded="false">${art("speaker")}</button>${art("wifi")}<time></time></div>`;
  initialised = true;
  shell();
  clock();
  setInterval(clock, 15000);
  foreground();
  if (windows.get(stored?.active)?.status === "open") active = stored.active;
  for (const m of windows.values())
    if (m.status !== "closed") {
      create(m);
      hooks.open(m.id);
    }
  draw();
}
window.addEventListener("resize", () => {
  fitStage();
  gesture = null;
  if (initialised) draw();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("#volume-panel").hidden) {
    setVolumePanel(false);
    $("#volume-button").focus();
  }
  if (menu && e.key === "Escape") {
    menu = false;
    draw();
  }
});
document.addEventListener("click", (e) => {
  if (!$("#volume-panel").hidden && !e.target.closest("#volume-button, #volume-panel"))
    setVolumePanel(false);
  if (menu && !e.target.closest(".start")) {
    menu = false;
    draw();
  }
});
document.addEventListener("dblclick", (e) => {
  const bar = e.target.closest(".caption");
  if (bar && !e.target.closest("button") && !mobile.matches)
    actions.windowCommand(bar.parentNode.dataset.win + "/max");
});
document.addEventListener("focusin", (e) => {
  const id = e.target.closest("[data-win]")?.dataset.win;
  if (id && id !== active) openApp(id);
});
document.addEventListener("pointerdown", (e) => {
  const el = e.target.closest("[data-win]");
  if (!el || e.button !== 0 || !e.isPrimary) return;
  const m = windows.get(el.dataset.win);
  if (active !== m.id) openApp(m.id);
  const edge = e.target.dataset.edge;
  if (
    mobile.matches ||
    m.full ||
    (!edge && (!e.target.closest(".caption") || e.target.closest("button")))
  )
    return;
  const target = edge ? e.target : e.target.closest(".caption");
  gesture = {
    id: e.pointerId,
    m,
    edge,
    x: e.clientX,
    y: e.clientY,
    rect: geometry(m),
    scale: $("#app").getBoundingClientRect().width / area().w,
  };
  target.setPointerCapture(e.pointerId);
  e.preventDefault();
});
document.addEventListener("pointermove", (e) => {
  if (!gesture || e.pointerId !== gesture.id) return;
  const { m, edge, rect: r, x, y, scale } = gesture,
    { w, h } = area();
  const dx = Math.round((e.clientX - x) / scale),
    dy = Math.round((e.clientY - y) / scale);
  let left = r.x,
    top = r.y,
    right = r.x + r.w,
    bottom = r.y + r.h;
  if (!edge) {
    left = clamp(r.x + dx, 0, w - r.w);
    top = clamp(r.y + dy, 0, h - r.h);
    // Snap at the work area's edges, including the top of the taskbar.
    if (left < 9) left = 0;
    else if (w - left - r.w < 9) left = w - r.w;
    if (top < 9) top = 0;
    else if (h - top - r.h < 9) top = h - r.h;
    right = left + r.w;
    bottom = top + r.h;
  } else {
    if (edge.includes("w")) left = clamp(left + dx, 0, right - m.minW);
    if (edge.includes("e")) right = clamp(right + dx, left + m.minW, w);
    if (edge.includes("n")) top = clamp(top + dy, 0, bottom - m.minH);
    if (edge.includes("s")) bottom = clamp(bottom + dy, top + m.minH, h);
  }
  m.normal = { x: left, y: top, w: right - left, h: bottom - top };
  position(m);
});
function endGesture(e) {
  if (gesture?.id === e.pointerId) {
    gesture = null;
    saveLayout();
  }
}
for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
  document.addEventListener(name, endGesture);
