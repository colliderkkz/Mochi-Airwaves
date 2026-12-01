import {
  $,
  actions,
  currentPage,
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
import { broadcast, endShow, micCheck } from "./player.js";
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
function row(x) {
  const audio = x.kind !== "letters";
  return (
    '<li class="row status-' +
    esc(x.status) +
    '"><span class="chip">' +
    names[x.status] +
    '</span><div class="what">' +
    (x.title ? "<b>" + esc(x.title) + "</b>" : "") +
    (x.kind === "letters" ? '<span class="cat">' + esc(x.category) + "</span>" : "") +
    "<p>" +
    excerpt(x.body) +
    "</p>" +
    (x.reply ? '<p class="replied">已回复：' + excerpt(x.reply, 40) + "</p>" : "") +
    '</div><p class="by">' +
    esc(x.author) +
    (x.anon ? "（匿名）" : "") +
    "<small>@" +
    esc(x.handle) +
    "</small></p><p class=\"when\">" +
    date(x.published || x.created) +
    (audio ? "<small>" + time(x.duration) + " · " + x.plays + " 次收听</small>" : "") +
    '</p><div class="ops">' +
    (audio
      ? '<button class="key small" data-action="track" data-value="' +
        esc(x.id) +
        '"><span data-track-state>播放</span></button>'
      : "") +
    button(x.kind === "podcast" ? "编辑" : "审核", "edit", x.id, "key small primary") +
    "</div></li>"
  );
}
export async function admin() {
  if (!state.user?.admin) throw new Error("需要管理员权限");
  const params = new URLSearchParams(location.search);
  tab = Object.keys(tabs).includes(params.get("tab")) ? params.get("tab") : "stats";
  filter = params.get("category") || "全部";
  const stats = await api("admin/stats");
  let content = "",
    result;
  if (tab === "stats") {
    const groups = [
      ["听众与投稿", { users: "登录听众", submissions: "累计投稿", pending: "等待审核" }],
      ["点播", { podcasts: "播客收听", voices: "语音收听", listeners: "独立听众" }],
      ["直播", { liveListeners: "累计听众", peak: "最高同时在线" }],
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
      "</div>" +
      (stats.pending
        ? '<p class="hint">有 ' +
          stats.pending +
          " 份投稿在等待审核，来自文字和语音两个信箱。</p>"
        : '<p class="hint">投稿都处理完了。</p>');
  }
  if (["podcast", "voice", "letters"].includes(tab)) {
    result = await api(
      "admin/items/" +
        tab +
        "?page=" +
        currentPage() +
        (tab === "letters" && filter !== "全部"
          ? "&category=" + encodeURIComponent(filter)
          : ""),
    );
    items = result.items;
    items.forEach((x) => tracks.set(x.id, x));
    const counts = Object.keys(names)
      .filter((k) => items.some((x) => x.status === k))
      .map((k) => '<span class="chip status-' + k + '">' + names[k] + " " + items.filter((x) => x.status === k).length + "</span>")
      .join("");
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
      '<p class="counts">' +
      (counts ? "本页 " + counts : "还没有内容") +
      "</p>" +
      (tab === "podcast" ? button("新建节目草稿", "draft", "", "key primary") : "") +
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
      area("台主留言 · 显示在首页频道表旁，可留空", "notice", s.notice) +
      '<button class="key primary">保存设置</button></form>';
  }
  if (tab === "users") {
    result = await api("admin/users?page=" + currentPage());
    users = result.items;
    content =
      '<ol class="rows users">' +
      users
        .map(
          (u) =>
            '<li class="row"><span class="avatar">' +
            (u.avatar ? '<img src="' + esc(u.avatar) + '" alt="">' : esc([...(u.name || "?")][0])) +
            '</span><div class="what"><b>' +
            esc(u.name) +
            "</b><p>@" +
            esc(u.handle) +
            " · " +
            esc(u.id) +
            '</p></div><p class="flags">' +
            (u.muted ? '<span class="chip status-rejected">禁言中</span>' : "") +
            (u.restricted ? '<span class="chip status-withdrawn">限制投稿</span>' : "") +
            '</p><div class="ops">' +
            button(u.muted ? "解除禁言" : "禁言", "mute", u.id, "key small") +
            button(u.restricted ? "解除投稿限制" : "限制投稿", "restrict", u.id, "key small") +
            "</div></li>",
        )
        .join("") +
      "</ol>";
  }
  if (tab === "live") {
    content = state.live
      ? '<div class="on-air-card"><p class="status"><span class="lamp"></span>正在播出</p><h3>' +
        esc(state.live.title) +
        "</h3><p><b id=audience>" +
        (await api("live/count")).count +
        '</b> 位听众在线</p><div class="row-actions">' +
        button("结束直播", "endShow", "", "key danger") +
        '<a class="key" href="/live">打开留言板</a></div></div>'
      : '<form class="form narrow" data-form="broadcast">' +
        field("直播标题", "title", "", true) +
        '<p class="hint">开播后会使用这台设备的麦克风，听众只能收听，不能发言。</p><div class="row-actions"><button type="button" class="key" data-action="mic">检查麦克风</button><button class="key primary">开启音频直播</button></div></form>';
    result = await api("live/history?page=" + currentPage());
    const past = result.items;
    content +=
      "<h3>往期直播</h3>" +
      (past.length
        ? '<ol class="rows">' +
          past
            .map(
              (x) =>
                '<li class="row"><div class="what"><b>' +
                esc(x.title) +
                "</b><p>" +
                date(x.started) +
                " · 时长 " +
                time(x.ended - x.started) +
                '</p></div><p class="when">最多 ' +
                x.peak +
                ' 人同时收听</p><div class="ops">' +
                button("留言记录", "history", x.id, "key small") +
                "</div></li>",
            )
            .join("") +
          "</ol>"
        : '<p class="empty">还没有往期直播。</p>');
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
const refresh = () => window.dispatchEvent(new Event("popstate"));
actions.adminTab = (k) => {
  go("/admin?tab=" + encodeURIComponent(k));
};
actions.filterAdmin = (k) => {
  go("/admin?tab=letters&category=" + encodeURIComponent(k));
};
actions.draft = () =>
  modal(
    '<h2>新节目草稿</h2><form data-form="draft" class="form">' +
      field("节目标题", "title", "", true) +
      area("简介", "body") +
      '<label class="field"><span>音频 · 最长 45 分钟，最大 16 MiB</span><input type="file" name="audio" accept="audio/*" required></label><button class="key primary">保存草稿</button></form>',
  );
forms.draft = async (f) => {
  await api("items/podcast", new FormData(f));
  $("#dialog").close();
  refresh();
};
actions.edit = (id) => {
  const x = items.find((i) => i.id === id);
  modal(
    "<h2>" +
      (tab === "podcast" ? "编辑节目" : "审核投稿") +
      "</h2>" +
      (tab === "podcast"
        ? ""
        : '<blockquote class="original"><p class="meta">' +
          esc(x.category || "语音") +
          " · " +
          esc(x.author) +
          (x.anon ? "（匿名投递）" : "") +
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
            (tab === "podcast" && k === "accepted" ? "发布" : names[k]) +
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
  $("#dialog").close();
  refresh();
};
actions.deleteItem = async (id) => {
  if (confirm("永久删除这条内容？")) {
    await api("admin/items/" + id, { remove: true });
    $("#dialog").close();
    refresh();
  }
};
forms.settings = async (f) => {
  await api("admin/settings", Object.fromEntries(new FormData(f)));
  Object.assign(state, await api("station"));
  toast("设置已保存");
  refresh();
};
for (const [key, field] of [
  ["mute", "muted"],
  ["restrict", "restricted"],
])
  actions[key] = async (id) => {
    const u = users.find((u) => u.id === id);
    await api("admin/users/" + id, { ...u, [field]: !u[field] });
    refresh();
  };
actions.mic = micCheck;
forms.broadcast = async (f) => {
  await broadcast(new FormData(f).get("title"));
  Object.assign(state, await api("station"));
  go("/live");
};
actions.endShow = async () => {
  await endShow();
  Object.assign(state, await api("station"));
  refresh();
};
