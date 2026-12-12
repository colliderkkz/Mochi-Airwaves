import { $, actions, esc, state } from "./ui.js";
import { listener, preferences, saveListener } from "./listener.js";

let notices = [];
const labels = { accepted:"已采纳", rejected:"未采纳", withdrawn:"已撤回", pending:"待审核" };
export function syncNotices() {
  const { read, observed } = listener;
  const entries = [];
  let dirty = false;
  // Store only event keys and observation times. Never persist submission text.
  function add(type, id, title, href, at) {
    const key = type + "/" + id;
    if (!observed[key]) {
      observed[key] = at || Date.now();
      dirty = true;
    }
    if (preferences[type]) entries.push({ key, title, href, at: observed[key] });
  }
  if (state.live) add("broadcasts", state.live.id, "正在直播 · " + state.live.title, state.live.space_url, state.live.started*1000);
  for (const x of state.catalog.slice(0,50))
    add("releases", x.id, "新节目 · " + x.title, "/podcast?item=" + encodeURIComponent(x.id), x.published*1000);
  for (const x of state.mine) {
    const url = "/" + x.kind + "?view=mine&submission=" + encodeURIComponent(x.id);
    const subject = (x.kind === "voice" ? "语音" : "来信") + " · " + new Date(x.created*1000).toLocaleDateString("zh-CN");
    const statusKey = "status/" + x.id;
    if (observed[statusKey] !== x.status) {
      observed[statusKey] = x.status;
      delete read["replies/" + x.id];
      delete observed["replies/" + x.id];
      dirty = true;
    }
    add("replies", x.id, subject + " · " + labels[x.status], url, x.status === "pending" ? x.created*1000 : 0);
    if (x.replyTag) add("replies", x.id + "/" + x.replyTag, "台主回复了你的" + subject, url);
  }
  if (dirty) saveListener();
  notices = entries.sort((a,b) => b.at-a.at);
  renderNotices();
}
export function renderNotices() {
  const panel = $("#notifications");
  const button = $("#notices");
  if (!button) return;
  const unread = notices.filter(x => !listener.read[x.key]).length;
  button.classList.toggle("unread", !!unread);
  button.title = "电波通知 · " + unread + " 条未读";
  if (panel.hidden) return;
  const html = `<header>电波通知 · ${unread} 条未读 <button data-action="readAll">全部已读</button></header>` +
    (notices.map(({key,title,href}, i) =>
      `<div><a data-notice="${i}" href="${esc(href)}" ${href.startsWith("/") ? "" : 'target="_blank" rel="noopener noreferrer"'}>${esc(title)}</a>
      ${listener.read[key] ? "<small>已读</small>" : `<button data-action="readOne" data-value="${i}">标为已读</button>`}</div>`).join("") || "<p>暂无电波通知</p>");
  panel.innerHTML = html;
}
function show(on) {
  $("#notifications").hidden = !on;
  $("#notices").setAttribute("aria-expanded", String(on));
  if (on) renderNotices();
}
actions.notices = () => {
  show($("#notifications").hidden);
  if (!$("#notifications").hidden) window.dispatchEvent(new Event("index-change"));
};
actions.readAll = () => {
  for (const item of notices) listener.read[item.key] = true;
  saveListener();
  renderNotices();
};
actions.readOne = index => {
  listener.read[notices[index].key] = true;
  saveListener();
  renderNotices();
};
document.addEventListener("click", e => {
  if ($("#notifications").hidden) return;
  const a = e.target.closest("[data-notice]");
  if (a) {
    show(false);
    actions.readOne(a.dataset.notice);
  } else if (!e.target.closest("#notifications,#notices")) show(false);
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !$("#notifications").hidden) {
    show(false);
    $("#notices").focus();
  }
});
