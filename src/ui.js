export const $ = (s) => document.querySelector(s);
export const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
// Each page is a frequency on the station dial.
export const channels = {
  home: { name: "收音机", freq: "87.5" },
  podcast: { name: "播客", freq: "89.1", desc: "翻一翻录好的旧电波，随时收听。" },
  live: { name: "直播间", freq: "91.7", desc: "台主开麦的夜晚，围在收音机旁一起听。" },
  letters: { name: "投递箱", freq: "94.3", desc: "把碎碎念和想问的事，写成一封信寄来。" },
  voice: { name: "留声机", freq: "98.0", desc: "留下一段声音，放上唱盘慢慢转。" },
};
export const state = {
  settings: {
    name: "",
    intro: "在夜色里，分享声音、故事和偶尔的心事。",
    notice: "",
  },
  user: null,
  live: null,
};
export const path = () => location.pathname.split("/")[1] || "home";
export async function api(path, body) {
  const opt =
    body === undefined
      ? {}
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
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export function login() {
  modal(
    '<div class="signin"><img class="px-art" src="/art/logo.svg" alt=""><h2>登录<span data-station-name>' +
      esc(state.settings.name) +
      "</span></h2><p>收听节目、参与直播留言、寄信和投递声音，需要先用 X 账号登录。</p>" +
      (state.loginReady
        ? '<a class="key primary" href="/api/auth/login">使用 𝕏 账号登录</a>'
        : '<p class="hint">电台主尚未配置 X 登录。配置完成后即可收听和投稿。</p>') +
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
export const head = (k, aside = "", art = "") =>
  `<header class="channel-head">${art}<div class="channel-copy"><p class="freq">FM ${channels[k].freq}</p><h1>${channels[k].name}</h1><p>${channels[k].desc}</p></div>${aside}</header>`;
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

export const currentPage = () => new URLSearchParams(location.search).get("page") || "1";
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
actions.page = (value) => {
  const url = new URL(location.href);
  url.searchParams.set("page", value);
  go(url.pathname + url.search);
};
