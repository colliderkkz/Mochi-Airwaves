import "./live-archive.css";
import { saveTools, progress } from "./cabinet.js";
import { showCategories } from "./show-categories.js";
import { actions, toast, api, button, clock, day, esc, forms, go, state, time, tracks } from "./ui.js";
import { art } from "./window-manager.js";

function link(url, label, current = false) {
  return `<a href="${esc(url)}"${current ? ' aria-current="page"' : ""}>${label}</a>`;
}
const shortDate = (n) =>
  new Date(n * 1000).toLocaleDateString("sv-SE").slice(5);
function play(item) {
  tracks.set(item.id, item);
  return `<button data-action="track" data-value="${esc(item.id)}" aria-label="播放或暂停 ${esc(item.title || "投稿")}">${art("play")}<span data-track-state>播放</span></button>`;
}
function pages(url, result) {
  const pageLink = (page, label) => {
    const next = new URL(url);
    next.searchParams.set("page", page);
    return link(next.pathname + next.search, label);
  };
  return result.total > result.size || result.page > 1
    ? `<nav class="pane-pages">${result.page > 1 ? pageLink(result.page - 1, "上一页") : ""} 第 ${result.page} 页 ${result.page * result.size < result.total ? pageLink(result.page + 1, "下一页") : ""}</nav>`
    : "";
}
function listUrl(url) {
  const back = new URL(url);
  back.searchParams.delete("item");
  return back.pathname + back.search;
}
actions.shareItem = async (path) => {
  const url = new URL(path, location.origin).href;
  try {
    if (navigator.share) return await navigator.share({ url });
    await navigator.clipboard.writeText(url);
    toast("分享链接已复制");
  } catch (err) {
    if (err.name !== "AbortError") prompt("复制分享链接", url);
  }
};
async function itemView(kind, url) {
  const x = await api(
    "items/" + kind + "/" + encodeURIComponent(url.searchParams.get("item")),
  );
  const metadata = [x.category, x.author, day(x.published || x.created)]
    .filter(Boolean)
    .map(esc)
    .join(" · ");
  const cover =
    kind === "podcast" && x.cover
      ? '<img class="episode-cover" alt="节目封面" src="' + esc(x.cover) + '">'
      : "";
  return `<div class="reader"><nav>${link(listUrl(url), "‹ 返回列表")}</nav><article class="${kind === "letters" ? "letter" : "episode"}"><h2>${esc(x.title || (kind === "letters" ? x.author + "的来信" : x.author + "的声音"))}</h2>${cover}<small>${metadata}</small><p>${esc(x.body)}</p>${kind === "letters" ? "" : play(x) + " " + time(x.duration) + " · " + (x.plays || 0) + " 次收听"}${x.reply ? "<h3>台主回复</h3><p>" + esc(x.reply) + "</p>" : ""}</article><div class="episode-tools">${kind === "podcast" ? progress(x.id) + saveTools(x.id) : ""}${button("分享链接", "shareItem", "/" + kind + "?item=" + encodeURIComponent(x.id))}</div></div>`;
}
function itemUrl(url, x) {
  const next = new URL(url);
  next.searchParams.set("item", x.id);
  return next.pathname + next.search;
}
export async function podcast(url) {
  if (url.searchParams.has("item")) return itemView("podcast", url);
  const chosen = url.searchParams.get("view") === "featured";
  const page = Number(url.searchParams.get("page") || 1), size = 20;
  if (!Number.isSafeInteger(page) || page < 1) throw new Error("页码无效");
  const all = {
    page, size, total: state.catalog.length,
    items: state.catalog.slice((page - 1) * size, page * size),
  };
  const featured = state.catalog.filter(x => x.featured);
  const rows = chosen ? featured : all.items;
  return `<div class="archive-grid"><nav class="folders">${link("/podcast", art("folder") + "全部节目 (" + all.total + ")", !chosen)}${link("/podcast?view=featured", art("folder") + "台主选播 (" + featured.length + ")", chosen)}${link("/api/feed.xml", art("folder") + "RSS 订阅")}<span data-resume></span></nav><div class="library"><div class="columns"><b>#</b><b>标题</b><b>时长</b><b>日期</b><b>进度</b></div><ol id="archive-list">${rows.map((x, i) => `<li class="program-row">${play(x)}<span>#${String((chosen ? featured.length : all.total - (all.page - 1) * all.size) - i).padStart(3, "0")}</span>${link(itemUrl(url, x), esc(x.title))}<time>${time(x.duration)}</time><time>${shortDate(x.published)}</time>${progress(x.id)}</li>`).join("") || "暂无节目"}</ol>${chosen ? "" : pages(url, all)}</div></div>`;
}
const statusNames = {
  pending: "待审核",
  accepted: "已采纳",
  rejected: "未采纳",
  withdrawn: "已撤回",
};
function tabs(id, view) {
  const labels =
    id === "voice"
      ? ["公开语音", "我的投稿", "录音投稿"]
      : ["公开来信", "我的投稿", "写一封信"];
  return (
    '<nav class="app-tabs">' +
    ["public", "mine", "compose"]
      .map((name, i) =>
        link("/" + id + (i ? "?view=" + name : ""), labels[i], view === name),
      )
      .join("") +
    "</nav>"
  );
}
async function mine(id, url) {
  const target = url.searchParams.get("submission");
  const result = target ? { items: [await api("mine/" + encodeURIComponent(target))], total: 1, size: 1, page: 1 } : await api(
    "mine?kind=" +
      id +
      "&page=" +
      encodeURIComponent(url.searchParams.get("page") || 1),
  );
  return (
    (target ? link("/" + id + "?view=mine", "‹ 全部投稿") : "") + result.items
      .map(
        (x) =>
          `<article class="submission"><header>${esc(x.title || (id === "voice" ? "语音投稿" : "文字来信"))} · ${esc(statusNames[x.status])}</header><small>${day(x.created)}</small><p>${esc(x.body)}</p>${x.reply ? "<p>台主回复：" + esc(x.reply) + "</p>" : ""}${x.status === "withdrawn" ? "" : button("撤回投稿", "withdraw", x.id)}</article>`,
      )
      .join("") + pages(url, result) || "还没有投稿。"
  );
}
export async function inbox(id, url) {
  const view = url.searchParams.get("view") || "public";
  let body;
  if (view !== "public" && !state.user) body = button("登录后继续", "login");
  else if (view === "compose") body = "<div data-draft-slot></div>";
  else if (view === "mine") body = await mine(id, url);
  else if (url.searchParams.has("item")) body = await itemView(id, url);
  else {
    const params = new URLSearchParams({
      page: url.searchParams.get("page") || 1,
    });
    if (url.searchParams.has("category"))
      params.set("category", url.searchParams.get("category"));
    const result = await api("items/" + id + "?" + params);
    const nav =
      id === "letters"
        ? '<nav class="category-filter">' +
          ["全部", "碎碎念", "答疑解惑"]
            .map((c) =>
              link(
                "/letters" +
                  (c === "全部" ? "" : "?category=" + encodeURIComponent(c)),
                c,
                c === (params.get("category") || "全部"),
              ),
            )
            .join("") +
          "</nav>"
        : "";
    if (id === "voice") state.voices = result.items;
    const list = result.items
      .map((x) =>
        id === "letters"
          ? `<a class="mail-row" href="${esc(itemUrl(url, x))}">${art("letters")}<span>${esc(x.title || x.body)}</span><time>${shortDate(x.published)}</time></a>`
          : `<li class="voice-row">${play(x)}${link(itemUrl(url, x), esc(x.title || x.author + "的声音"))}<time>${time(x.duration)}</time></li>`,
      )
      .join("");
    body =
      nav +
      `<div class="publication-list"><div>${id === "voice" ? "<ol>" + (list || "尚无公开语音") + "</ol>" : list || "尚无公开来信"}${pages(url, result)}</div>${art(id === "voice" ? "gramophone" : "stationery")}</div>`;
  }
  return tabs(id, view) + '<div class="app-pane">' + body + "</div>";
}
function archiveRow(x) {
  const date = day(x.started) + " " + clock(x.started);
  const external = x.replay
    ? `<a class="archive-play" target="_blank" rel="noopener noreferrer" aria-label="前往 X Space 收听回放" href="${esc(x.replay)}">↗ X 回放</a>`
    : "";
  const control = x.recording_id ? play(state.catalog.find(item => item.id === x.recording_id) || { id: x.recording_id, title: x.title, kind: "podcast", duration: x.duration, cover: x.cover }) : external;
  return `<article class="broadcast-row">
    <div class="broadcast-cover"><img alt="" loading="lazy" src="${esc(x.cover || "/art/archive/cover.png")}">
      ${x.recording_id && x.duration > 0 ? `<small>▸ ${time(x.duration)}</small>` : ""}</div>
    <div class="broadcast-info"><h3>${esc(x.title)}</h3><p>${esc(x.description)}</p>
      <time datetime="${new Date(x.started * 1000).toISOString()}">${art("calendar")}${date}</time></div>
    <div class="broadcast-actions">${control || '<span class="no-recording">暂无录音</span>'}
      ${x.recording_id ? external : ""}
      ${state.user?.admin ? `<button type="button" class="archive-more" aria-label="编辑档案：${esc(x.title)}" data-action="editArchive" data-value="${esc(x.id)}">•••</button>` : ""}
    </div></article>`;
}
forms.archiveSearch = (form) => {
  const url = new URL(location.href);
  const q = form.elements.q.value.trim();
  if (q) url.searchParams.set("q", q);
  else url.searchParams.delete("q");
  url.searchParams.delete("page");
  go(url.pathname + url.search);
};
export async function liveArchive(url) {
  const params = new URLSearchParams(url.search);
  params.delete("archive");
  const result = await api("archive?" + params);
  const filters = ["", ...showCategories].map(category => {
    const next = new URL(url);
    if (category) next.searchParams.set("category", category);
    else next.searchParams.delete("category");
    next.searchParams.delete("page");
    return link(next.pathname + next.search, category || "全部", category === (params.get("category") || ""));
  }).join("");
  return `<section class="live-archive">
    <a class="archive-back" href="/">‹　返回收音机</a>
    <header class="archive-heading"><img src="/art/archive/cassette.png" alt=""><h2>往期直播</h2></header>
    <div class="archive-tools"><nav aria-label="直播分类">${filters}</nav>
      <form data-form="archiveSearch" role="search"><button aria-label="搜索往期直播"></button><input type="search" name="q" aria-label="搜索往期直播" placeholder="搜索往期直播…" maxlength="120" value="${esc(params.get("q"))}"></form></div>
    <div class="broadcast-list">${result.items.map(archiveRow).join("") || `<p>${params.has("category") || params.has("q") ? "没有找到匹配的直播。" : "尚无公开的往期直播。"}</p>`}${pages(url, result)}</div>
    <div class="archive-footer" aria-hidden="true"></div></section>`;
}
