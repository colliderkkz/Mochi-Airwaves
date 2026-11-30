import {
  $,
  actions,
  api,
  area,
  button,
  esc,
  field,
  forms,
  go,
  item,
  modal,
  state,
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
export async function admin() {
  if (!state.user?.admin) throw new Error("需要管理员权限");
  let content = "";
  if (tab === "stats") {
    const stats = await api("admin/stats"),
      labels = {
        users: "用户",
        submissions: "投稿",
        pending: "待审核",
        podcasts: "播客播放",
        voices: "语音播放",
        listeners: "独立听众",
        liveListeners: "直播累计听众",
        peak: "直播最高同时在线",
      };
    content =
      '<div class="readout-grid">' +
      Object.entries(stats)
        .map(
          ([k, v]) =>
            '<div class="readout"><small>' +
            labels[k] +
            "</small><b>" +
            v +
            "</b></div>",
        )
        .join("") +
      "</div>";
  }
  if (["podcast", "voice", "letters"].includes(tab)) {
    items = await api("admin/items/" + tab);
    items.forEach((x) => tracks.set(x.id, x));
    if (tab === "podcast") content += button("＋ 创建节目草稿", "draft");
    if (tab === "letters")
      content += ["全部", "碎碎念", "答疑解惑"]
        .map((t) => button(t, "filterAdmin", t, t === filter ? "sel" : ""))
        .join(" ");
    content +=
      "<p>" +
      Object.keys(names)
        .map((k) => names[k] + " " + items.filter((x) => x.status === k).length)
        .join("　") +
      "</p>";
    content +=
      items
        .filter(
          (x) =>
            tab !== "letters" || filter === "全部" || x.category === filter,
        )
        .map((x) => item({ ...x, status: names[x.status] }, true))
        .join("") || "<p>还没有内容。</p>";
  }
  if (tab === "settings") {
    const s = state.settings;
    content =
      '<form class="form" data-form="settings">' +
      field("电台名称", "name", s.name, true) +
      area("简介", "intro", s.intro, true) +
      area("公告", "notice", s.notice) +
      '<button class="primary">保存设置</button></form>';
  }
  if (tab === "users") {
    users = await api("admin/users");
    content = users
      .map(
        (u) =>
          '<div class="entry"><b>' +
          esc(u.name) +
          "</b>　@" +
          esc(u.handle) +
          "<p>" +
          esc(u.id) +
          "</p>" +
          button(u.muted ? "解除禁言" : "禁言", "mute", u.id) +
          " " +
          button(u.restricted ? "解除投稿限制" : "限制投稿", "restrict", u.id) +
          "</div>",
      )
      .join("");
  }
  if (tab === "live") {
    content = state.live
      ? "<h3>" +
        esc(state.live.title) +
        "</h3><p>正在直播 · <b id=audience>" +
        (await api("live/count")).count +
        "</b> 位听众</p>" +
        button("结束直播", "endShow") +
        ' <a class="button" href="/live">打开实时留言管理</a>'
      : '<form class="form" data-form="broadcast">' +
        field("直播标题", "title", "", true) +
        '<div class="actions"><button type="button" data-action="mic">检查麦克风</button><button class="primary">开启音频直播</button></div></form>';
    content +=
      "<h3>历史直播</h3>" +
      (await api("live/history"))
        .filter((x) => x.ended)
        .map((x) => button(x.title + " · 峰值 " + x.peak, "history", x.id))
        .join(" ");
  }
  return (
    '<div class="page-title"><div><span class="eng">STATION CONTROL</span><h1>电台管理室</h1></div></div><div class="tabs">' +
    Object.entries(tabs)
      .map(([k, v]) => button(v, "adminTab", k, k === tab ? "sel" : ""))
      .join("") +
    '</div><section class="panel">' +
    content +
    "</section>"
  );
}
const refresh = () => window.dispatchEvent(new Event("popstate"));
actions.adminTab = (k) => {
  tab = k;
  refresh();
};
actions.filterAdmin = (k) => {
  filter = k;
  refresh();
};
actions.draft = () =>
  modal(
    '<h2>新节目草稿</h2><form data-form="draft" class="form">' +
      field("节目标题", "title", "", true) +
      area("简介", "body") +
      '<label>音频（最多 32 MiB）<input type="file" name="audio" accept="audio/*" required></label><button>保存草稿</button></form>',
  );
forms.draft = async (f) => {
  await api("items/podcast", new FormData(f));
  $("#dialog").close();
  refresh();
};
actions.edit = (id) => {
  const x = items.find((i) => i.id === id);
  modal(
    "<h2>编辑" +
      (tab === "podcast" ? "节目" : "投稿") +
      '</h2><form class="form" data-id="' +
      x.id +
      '" data-form="edit">' +
      (tab === "podcast"
        ? field("标题", "title", x.title, true) +
          area("简介", "body", x.body) +
          field("封面 HTTPS 地址", "cover", x.cover)
        : area("台主回复", "reply", x.reply)) +
      '<label>状态<select name="status">' +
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
      '</select></label><button class="primary">保存</button></form><hr>' +
      button("删除", "deleteItem", id),
  );
};
forms.edit = async (f) => {
  await api("admin/items/" + f.dataset.id, Object.fromEntries(new FormData(f)));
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
