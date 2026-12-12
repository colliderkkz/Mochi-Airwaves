import { showCategories } from "./show-categories.js";
import {
  $,
  actions,
  pager,
  api,
  area,
  button,
  date,
  esc,
  field,
  forms,
  go,
  modal,
  state,
  time,
  toast,
  tracks,
} from "./ui.js";
const tabs = {
  stats: "数据概览",
  podcast: "播客",
  letters: "文字投稿",
  voice: "语音投稿",
  live: "直播管理",
  users: "用户管理",
  settings: "电台设置",
};
const names = {
  pending: "待审核",
  accepted: "已采纳",
  rejected: "未采纳",
  withdrawn: "已撤回",
  draft: "草稿",
};
let tab = "stats",
  users = [],
  items = [],
  filter = "全部";
const excerpt = (t, n = 90) => {
  const c = [...String(t || "")];
  return esc(c.slice(0, n).join("") + (c.length > n ? "…" : ""));
};
// podcasts are published or taken down, not accepted or withdrawn
const label = (kind, status) =>
  kind === "podcast"
    ? { accepted: "已发布", withdrawn: "已下架" }[status] || names[status]
    : names[status];
const sender = (x) =>
  (x.anon ? "匿名投递" : esc(x.author)) +
  "<small>@" +
  esc(x.handle) +
  "</small>";
function row(x) {
  const audio = x.kind !== "letters";
  return (
    '<li class="row status-' +
    esc(x.status) +
    '"><span class="chip">' +
    label(x.kind, x.status) +
    '</span><div class="what">' +
    (x.title ? "<b>" + esc(x.title) + "</b>" : "") +
    (x.kind === "letters"
      ? '<span class="cat">' + esc(x.category) + "</span>"
      : "") +
    "<p>" +
    excerpt(x.body) +
    "</p>" +
    (x.reply
      ? '<p class="replied">已回复：' + excerpt(x.reply, 40) + "</p>"
      : "") +
    '</div><p class="by">' +
    (x.kind === "podcast" ? "" : sender(x)) +
    '</p><p class="when">' +
    date(x.published || x.created) +
    (audio
      ? "<small>" + time(x.duration) + " · " + x.plays + " 次收听</small>"
      : "") +
    '</p><div class="ops">' +
    (audio
      ? '<button class="key small" data-action="track" data-value="' +
        esc(x.id) +
        '"><span data-track-state>播放</span></button>'
      : "") +
    (x.kind === "podcast" && x.status === "accepted"
      ? button(
          x.featured ? "移出首页" : "选入首页",
          "feature",
          x.id,
          "key small",
        )
      : "") +
    button(
      x.kind === "podcast" ? "编辑" : "审核",
      "edit",
      x.id,
      "key small primary",
    ) +
    "</div></li>"
  );
}
export async function admin(url) {
  if (!state.user?.admin) throw new Error("需要管理员权限");
  const params = url.searchParams;
  tab = Object.keys(tabs).includes(params.get("tab"))
    ? params.get("tab")
    : "stats";
  filter = params.get("category") || "全部";
  const stats = await api("admin/stats");
  let content = "",
    result;
  if (tab === "stats") {
    const groups = [
      [
        "听众与投稿",
        { users: "登录听众", submissions: "累计投稿", pending: "等待审核" },
      ],
      [
        "点播",
        { podcasts: "播客收听", voices: "语音收听", listeners: "独立听众" },
      ],
    ];
    content =
      '<div class="meters">' +
      groups
        .map(
          ([title, keys]) =>
            "<section><h3>" +
            title +
            "</h3>" +
            Object.entries(keys)
              .map(
                ([k, label]) =>
                  '<p class="readout' +
                  (k === "pending" && stats.pending ? " alert" : "") +
                  '"><small>' +
                  label +
                  "</small><b>" +
                  stats[k] +
                  "</b></p>",
              )
              .join("") +
            "</section>",
        )
        .join("") +
      "</div>";
  }
  if (["podcast", "voice", "letters"].includes(tab)) {
    result = await api(
      "admin/items/" +
        tab +
        "?page=" +
        (params.get("page") || 1) +
        (tab === "letters" && filter !== "全部"
          ? "&category=" + encodeURIComponent(filter)
          : ""),
    );
    items = result.items;
    items.forEach((x) => tracks.set(x.id, x));
    if (tab !== "voice")
      content +=
        '<div class="toolbar">' +
        (tab === "letters"
          ? '<div class="index-tabs small" role="group" aria-label="分类">' +
            ["全部", "碎碎念", "答疑解惑"]
              .map(
                (t) =>
                  '<button data-action="filterAdmin" data-value="' +
                  t +
                  '" aria-pressed="' +
                  (t === filter) +
                  '">' +
                  t +
                  "</button>",
              )
              .join("") +
            "</div>"
          : "") +
        (tab === "podcast"
          ? button("新建节目草稿", "draft", "", "key primary")
          : "") +
        "</div>";
    content += items.length
      ? '<ol class="rows">' + items.map(row).join("") + "</ol>"
      : '<p class="empty">这里还没有内容。</p>';
  }
  if (tab === "settings") {
    const s = state.settings;
    content =
      '<form class="form narrow" data-form="settings">' +
      field("电台名称", "name", s.name, true) +
      area("简介 · 显示在首页收音机旁", "intro", s.intro, true) +
      area("台主留言 · 显示在首页，可留空", "notice", s.notice) +
      '<button class="key primary">保存设置</button></form>';
  }
  if (tab === "users") {
    result = await api("admin/users?page=" + (params.get("page") || 1));
    users = result.items;
    content =
      '<ol class="rows users">' +
      users
        .map(
          (u) =>
            '<li class="row"><span class="avatar">' +
            (u.avatar
              ? '<img src="' + esc(u.avatar) + '" alt="">'
              : esc([...(u.name || "?")][0])) +
            '</span><div class="what"><b>' +
            esc(u.name) +
            "</b><p>@" +
            esc(u.handle) +
            " · " +
            esc(u.id) +
            '</p></div><p class="flags">' +
            (u.restricted
              ? '<span class="chip status-withdrawn">限制投稿</span>'
              : "") +
            '</p><div class="ops">' +
            button(
              u.restricted ? "解除投稿限制" : "限制投稿",
              "restrict",
              u.id,
              "key small",
            ) +
            "</div></li>",
        )
        .join("") +
      "</ol>";
  }
  if (tab === "live") {
    const show = state.live;
    let until = "";
    if (show?.expires) {
      const end = new Date(show.expires * 1000);
      until = new Date(end.getTime() - end.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
    }
    content =
      '<form class="form narrow" data-form="space" data-id="' +
      esc(show?.id) +
      '">' +
      field("直播标题", "title", show?.title, true) +
      area("直播简介", "description", show?.description) +
      field("X Space 链接", "space_url", show?.space_url, true) +
      '<label class="field"><span>预计结束时间（可选）</span><input type="datetime-local" name="expires" value="' +
      until +
      '"></label>' +
      '<button class="key primary">' +
      (show ? "保存直播信息" : "发布直播") +
      "</button></form>" +
      (show ? button("结束直播", "endShow", show.id, "key danger") : "");
    result = await api("admin/shows?page=" + (params.get("page") || 1));
    content +=
      "<h3>往期直播</h3>" +
      (result.items
        .map(
          (x) =>
            '<details class="original"><summary>' +
            esc(x.title) +
            " · " +
            date(x.started) +
            (x.listed ? " · 已公开" : " · 私有") +
            "</summary>" + archiveForm(x) + "</details>",
        )
        .join("") || '<p class="empty">还没有往期电波。</p>');
  }
  return (
    '<div class="console"><header class="console-head"><h1>电台管理室</h1><p class="status"><span class="lamp ' +
    (state.live ? "on" : "") +
    '"></span>' +
    (state.live ? "正在播出 · " + esc(state.live.title) : "未开播") +
    (stats.pending ? '<span class="sep"></span>待审核 ' + stats.pending : "") +
    '</p></header><nav class="rail" aria-label="管理分区">' +
    Object.entries(tabs)
      .map(
        ([k, v]) =>
          '<button data-action="adminTab" data-value="' +
          k +
          '" aria-pressed="' +
          (k === tab) +
          '"><i class="lamp"></i>' +
          v +
          "</button>",
      )
      .join("") +
    '</nav><section class="bay" aria-label="' +
    tabs[tab] +
    '">' +
    content +
    (result ? pager(result) : "") +
    "</section></div>"
  );
}
const refresh = () => {
  window.dispatchEvent(new Event("admin-change"));
  window.dispatchEvent(new Event("index-change"));
};
function editor(html) {
  const pane = $("#win-admin .client");
  if (pane)
    pane.innerHTML =
      '<div class="document">' +
      button("‹ 返回管理室", "adminBack") +
      html +
      "</div>";
}
actions.adminBack = refresh;
actions.adminTab = (k) => {
  go("/admin?tab=" + encodeURIComponent(k));
};
actions.filterAdmin = (k) => {
  go("/admin?tab=letters&category=" + encodeURIComponent(k));
};
actions.draft = () =>
  editor(
    '<h2>新节目草稿</h2><form data-form="draft" class="form">' +
      field("节目标题", "title", "", true) +
      area("简介", "body") +
      '<label class="field"><span>音频 · 最长 45 分钟，最大 16 MiB</span><input type="file" name="audio" accept="audio/*" required></label><button class="key primary">保存草稿</button></form>',
  );
forms.draft = async (f) => {
  await api("items/podcast", new FormData(f));
  refresh();
};
actions.edit = (id) => {
  const x = items.find((i) => i.id === id);
  editor(
    "<h2>" +
      (tab === "podcast" ? "编辑节目" : "审核投稿") +
      "</h2>" +
      (tab === "podcast"
        ? ""
        : '<blockquote class="original"><p class="meta">' +
          esc(x.category || "语音") +
          " · " +
          (x.anon ? "匿名投递" : esc(x.author)) +
          " · @" +
          esc(x.handle) +
          " · " +
          date(x.created) +
          "</p>" +
          (x.title ? "<b>" + esc(x.title) + "</b>" : "") +
          "<p>" +
          esc(x.body || "（没有附言）") +
          "</p>" +
          (x.kind === "voice"
            ? '<button class="key small" data-action="track" data-value="' +
              esc(x.id) +
              '"><span data-track-state>播放</span></button>'
            : "") +
          "</blockquote>") +
      '<form class="form" data-id="' +
      x.id +
      '" data-form="edit">' +
      (tab === "podcast"
        ? field("标题", "title", x.title, true) +
          area("简介", "body", x.body) +
          field("封面地址", "cover", x.cover) +
          '<label class="field"><span>上传封面 · PNG 或 JPEG，最大 512 KiB</span><input type="file" name="image" accept="image/png,image/jpeg"></label>'
        : area("台主回复 · 采纳后和投稿一起公开", "reply", x.reply)) +
      '<label class="field"><span>状态</span><select name="status">' +
      (tab === "podcast"
        ? ["draft", "accepted", "withdrawn"]
        : ["pending", "accepted", "rejected", "withdrawn"]
      )
        .map(
          (k) =>
            '<option value="' +
            k +
            '" ' +
            (k === x.status ? "selected" : "") +
            ">" +
            label(x.kind, k) +
            "</option>",
        )
        .join("") +
      '</select></label><div class="row-actions"><button class="key primary">保存</button>' +
      button("删除", "deleteItem", id, "key danger") +
      "</div></form>",
  );
};
forms.edit = async (f) => {
  const { image, ...data } = Object.fromEntries(new FormData(f));
  if (image?.size) {
    if (image.size > 524288) throw new Error("封面不能超过 512 KiB");
    data.coverImage = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.onerror = () => reject(new Error("读取封面失败"));
      reader.readAsDataURL(image);
    });
  }
  await api("admin/items/" + f.dataset.id, data);
  refresh();
};
actions.deleteItem = async (id) => {
  if (confirm("永久删除这条内容？")) {
    await api("admin/items/" + id, { remove: true });
    refresh();
  }
};
forms.settings = async (f) => {
  await api("admin/settings", Object.fromEntries(new FormData(f)));
  window.dispatchEvent(new Event("station-change"));
  toast("设置已保存");
};
actions.feature = async (id) => {
  const episode = items.find((x) => x.id === id);
  await api("admin/featured/" + id, { selected: !episode.featured });
  refresh();
};
actions.restrict = async (id) => {
  const user = users.find((u) => u.id === id);
  await api("admin/users/" + id, { restricted: !user.restricted });
  refresh();
};
async function saveShow(key, data) {
  await api("admin/shows" + (key ? "/" + key : ""), data);
  window.dispatchEvent(new Event("station-change"));
}
forms.space = (f) => {
  const data = Object.fromEntries(new FormData(f));
  data.expires = data.expires
    ? Math.floor(new Date(data.expires).getTime() / 1000)
    : null;
  return saveShow(f.dataset.id, data);
};
function archiveForm(show) {
  const options = ["", ...showCategories].map(category =>
    `<option value="${category}" ${category === show.category ? "selected" : ""}>${category || "未分类"}</option>`
  ).join("");
  return `<form class="form" data-form="archive" data-id="${esc(show.id)}">
    ${field("档案标题", "title", show.title, true)}${area("档案简介", "description", show.description)}
    <label><input type="checkbox" name="listed" ${show.listed ? "checked" : ""}>公开这场档案</label>
    <label class="field">直播分类<select name="category">${options}</select></label>
    ${field("站内录音（公开节目详情链接中的 item 编号）", "recording_id", show.recording_id)}
    ${field("回放链接（失效时请清空）", "replay", show.replay)}
    <button class="key">保存档案</button></form>`;
}
actions.editArchive = async (id, button) => {
  if (!state.user?.admin) return;
  const show = await api("admin/shows/" + encodeURIComponent(id));
  if (state.user?.admin && button.isConnected)
    modal("<h2>编辑直播档案</h2>" + archiveForm(show), "archive-editor");
};
forms.archive = async (f) => {
  const values = new FormData(f);
  await saveShow(f.dataset.id, {
    action: "archive",
    title: values.get("title"),
    description: values.get("description"),
    listed: values.has("listed"),
    replay: values.get("replay"),
    category: values.get("category"),
    recording_id: values.get("recording_id"),
  });
  if (f.closest("dialog")) $("#dialog").close();
  window.dispatchEvent(new Event("archive-change"));
};
actions.endShow = (key) => saveShow(key, { action: "end" });
