export const $ = (s) => document.querySelector(s);
export const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const channels = {
  podcast: ["播客", "PODCAST ARCHIVE", "随时收听录下的声音。", "#e2a2b8"],
  live: ["直播区", "LIVE ROOM", "遇见正在发声的夜晚。", "#93c5b8"],
  letters: ["投递箱", "MAILBOX", "寄来你的心事与疑问。", "#b5a2d2"],
  voice: ["留声机", "PHONOGRAPH", "留下一段属于你的声音。", "#e0b592"],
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
export function modal(html) {
  $("#modal").innerHTML = html;
  if (!$("#dialog").open) $("#dialog").showModal();
}
export function login() {
  modal(
    '<img class="dlg-art" src="/art/logo.svg" alt=""><h2>登录<span data-station-name>' +
      esc(state.settings.name) +
      "</span></h2><p>使用 X 账号收听节目、参与直播和投递来信。</p>" +
      (state.loginReady
        ? '<a class="button primary" href="/api/auth/login">使用 𝕏 登录</a>'
        : '<p class="hint">电台主尚未配置 X 登录。登录配置完成后即可收听和投稿。</p>'),
  );
}
export const date = (n) =>
  new Date(n * 1000).toLocaleString("zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
export const time = (n) =>
  Math.floor((n || 0) / 60) +
  ":" +
  String(Math.floor((n || 0) % 60)).padStart(2, "0");
export const art = (k) => '<img src="/art/' + k + '.svg" alt="">';
export const head = (k) =>
  '<div class="page-title">' +
  art(k) +
  '<div><span class="eng">' +
  channels[k][1] +
  "</span><h1>" +
  channels[k][0] +
  "</h1></div></div>";
export const button = (label, action, value = "", cls = "") =>
  `<button class="${cls}" data-action="${action}" data-value="${esc(value)}">${esc(label)}</button>`;
export const field = (label, name, value = "", required = false) =>
  `<label>${label}<input name="${name}" value="${esc(value)}" ${required ? "required" : ""}></label>`;
export const area = (label, name, value = "", required = false) =>
  `<label>${label}<textarea name="${name}" maxlength="5000" ${required ? "required" : ""}>${esc(value)}</textarea></label>`;
export const actions = {},
  forms = {};
export function go(page) {
  history.pushState({}, "", page);
  document.querySelector("main")?.scrollTo(0, 0);
  window.scrollTo(0, 0);
  window.dispatchEvent(new Event("popstate"));
}
export function item(x, admin = false) {
  return `<article class="entry kind-${esc(x.kind)}">${x.kind === "podcast" ? '<img class="cover" src="' + esc(x.cover || "/art/podcast.svg") + '" alt="节目封面">' : ""}<small>${esc(x.category || channels[x.kind][0])} · ${esc(x.author)} · ${date(x.published || x.created)}</small><h3>${esc(x.title)}</h3><p>${esc(x.body)}</p>${x.kind !== "letters" ? '<button class="track-key" data-action="track" data-value="' + esc(x.id) + '"><span data-track-state>▶ 播放</span></button> <small class="track-meta">' + time(x.duration) + "　·　" + x.plays + " 次播放</small>" + " " : ""}${x.reply ? '<p class="reply">台主回复　' + esc(x.reply) + "</p>" : ""}${admin ? "<p>" + esc(x.status) + " · @" + esc(x.handle) + "</p>" + button("编辑 / 审核", "edit", x.id) : ""}</article>`;
}
export const tracks = new Map();
