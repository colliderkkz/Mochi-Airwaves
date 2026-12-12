export const $ = (s) => document.querySelector(s);
export const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const state = {
  settings: {
    name: "",
    intro: "在夜色里，分享声音、故事和偶尔的心事。",
    notice: "",
  },
  user: null,
  live: null,
};
export async function api(path, body, headers) {
  const opt =
    body === undefined
      ? { headers }
      : {
          method: "POST",
          body: body instanceof FormData ? body : JSON.stringify(body),
          headers:
            body instanceof FormData
              ? {}
              : { "Content-Type": "application/json" },
        };
  const res = await fetch("/api/" + path, opt).catch(() => {
    throw new Error("连接中断，请检查网络后重试");
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "请求失败");
  return data;
}
let timer;
export function toast(msg) {
  const layer = $("#dialog").open ? $("#dialog") : document.body;
  layer.append($("#toast"));
  $("#toast").textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").textContent = ""), 4200);
}
export function modal(html, kind = "") {
  $("#dialog").className = kind;
  $("#modal").innerHTML = html;
  if (!$("#dialog").open) $("#dialog").showModal();
}
export const calm = () => document.documentElement.classList.contains("calm") || matchMedia("(prefers-reduced-motion: reduce)").matches;
const loginReturnKey = "mochi.x-login.return";
const currentView = () => location.pathname + location.search;
function stationView(value) {
  if (typeof value !== "string" || !value.startsWith("/")) return "/";
  try {
    const url = new URL(value, location.origin);
    if (url.origin === location.origin && ["/", "/letters", "/voice", "/podcast"].includes(url.pathname))
      return url.pathname + url.search;
  } catch {}
  return "/";
}
export function beginXLogin(target = currentView()) {
  if (!state.loginReady) return login(target);
  try {
    sessionStorage.setItem(loginReturnKey, JSON.stringify({ from: currentView(), to: stationView(target) }));
  } catch {}
  location.assign("/api/auth/login");
}
// Only the station marker comes back from OAuth. Navigation stays in the initiating tab.
export function loginReturn() {
  const match = /^#x-login=(ok|cancelled|expired|unavailable|failed)$/.exec(location.hash);
  if (!match) return;
  const result = match[1] === "ok" && !state.user ? "expired" : match[1];
  let saved;
  try {
    saved = JSON.parse(sessionStorage.getItem(loginReturnKey));
    sessionStorage.removeItem(loginReturnKey);
  } catch {}
  const to = stationView(saved?.to);
  return { result, to, view: result === "ok" ? to : stationView(saved?.from) };
}
export function login(target = currentView(), message = "") {
  const ready = state.loginReady;
  modal(
    '<div class="signin" data-login-target="' + esc(stationView(target)) + '"><img class="px-art" src="/art/logo.svg" alt=""><h2>' +
      (ready ? "用 X 登录" : "访客模式") + '<span data-station-name>' +
      esc(state.settings.name) +
      "</span></h2><p>" + esc(ready ? message || "登录后即可收听节目、写信和投递录音。" : "X 登录暂未开放。你可以继续浏览节目和公开来信。") + "</p>" +
      (ready
        ? button("用 X 登录", "beginXLogin", stationView(target || currentView()), "key primary")
        : button("继续浏览", "dismissLogin")) +
      "</div>",
  );
}
export const date = (n) =>
  new Date(n * 1000).toLocaleString("zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
export const day = (n) =>
  new Date(n * 1000).toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
export const clock = (n) =>
  new Date(n * 1000).toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
  });
export const time = (n) =>
  Math.floor((n || 0) / 60) +
  ":" +
  String(Math.floor((n || 0) % 60)).padStart(2, "0");
export const icon = (name) =>
  `<svg class="i" aria-hidden="true"><use href="/art/icons.svg#${name}"/></svg>`;
export const button = (label, action, value = "", cls = "key") =>
  `<button class="${cls}" data-action="${action}" data-value="${esc(value)}">${esc(label)}</button>`;
export const field = (label, name, value = "", required = false) =>
  `<label class="field"><span>${label}</span><input name="${name}" value="${esc(value)}" ${required ? "required" : ""}></label>`;
export const area = (label, name, value = "", required = false) =>
  `<label class="field"><span>${label}</span><textarea name="${name}" maxlength="5000" ${required ? "required" : ""}>${esc(value)}</textarea></label>`;
export const empty = (text) => `<p class="empty">${text}</p>`;
export const actions = {},
  forms = {};
export function go(page) {
  history.pushState({}, "", page);
  window.scrollTo(0, 0);
  window.dispatchEvent(new Event("popstate"));
}
export const tracks = new Map();

export function pager(result, action = "page") {
  const { page, size, total } = result;
  if (total <= size && page === 1) return "";
  return (
    '<nav class="row-actions pagination" aria-label="翻页">' +
    (page > 1 ? button("上一页", action, page - 1) : "") +
    "<span>第 " +
    page +
    " 页 · 共 " +
    total +
    " 条</span>" +
    (page * size < total ? button("下一页", action, page + 1) : "") +
    "</nav>"
  );
}
