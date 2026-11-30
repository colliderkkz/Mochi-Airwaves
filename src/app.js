import "./style.css";
import "./studio.css";
import { homeReceiver, turntable } from "./equipment.js";
import {
  $,
  actions,
  api,
  art,
  area,
  button,
  channels,
  esc,
  field,
  forms,
  go,
  head,
  item,
  login,
  modal,
  path,
  state,
  toast,
  tracks,
} from "./ui.js";
import { endShow, player, preview, signal, stop } from "./player.js";
import { cancelRecording, record } from "./record.js";
import { admin } from "./admin.js";
import { connectChat, leaveChat, livePage } from "./chat.js";
let filter = "全部",
  recorded,
  routeVersion = 0;
function shell() {
  document.title = [state.settings.name, "Mochi Airwaves"]
    .filter(Boolean)
    .join(" · ");
  document
    .querySelectorAll("[data-station-name]")
    .forEach((n) => (n.textContent = state.settings.name));
  $("#nav").innerHTML = Object.entries({
    home: "收音机",
    ...Object.fromEntries(Object.entries(channels).map(([k, c]) => [k, c[0]])),
  })
    .map(
      ([k, v]) =>
        '<a class="' +
        (path() === k ? "active" : "") +
        '" href="/' +
        (k === "home" ? "" : k) +
        '">' +
        v +
        "</a>",
    )
    .join("");
  $("#identity").innerHTML = state.user
    ? button(state.user.name, "profile")
    : '<button class="login" data-action="login"><b>𝕏</b>登录</button>';
}
function homepage() {
  const s = state.settings;
  return (
    homeReceiver() +
    `<div class="section-head"><h2>电台频道</h2><span class="eng">STATION CHANNELS</span></div><section class="channels">${Object.entries(
      channels,
    )
      .map(
        ([k, c]) =>
          '<a class="card" style="--accent:' +
          c[3] +
          '" href="/' +
          k +
          '">' +
          art(k) +
          '<span class="arrow">↗</span><h3>' +
          c[0] +
          '</h3><span class="eng">' +
          c[1] +
          "</span><p>" +
          c[2] +
          "</p></a>",
      )
      .join(
        "",
      )}</section>${s.notice ? '<aside class="notice"><b>✧　电台公告</b><span>' + esc(s.notice) + "</span></aside>" : ""}`
  );
}
async function collection(k) {
  const data = await api("items/" + k);
  data.forEach((x) => tracks.set(x.id, x));
  const filtered = data.filter(
    (x) => k !== "letters" || filter === "全部" || x.category === filter,
  );
  return (
    head(k) +
    (k === "voice" ? turntable(data[0]) : "") +
    '<div class="actions tabs">' +
    (k === "letters"
      ? ["全部", "碎碎念", "答疑解惑"]
          .map((c) => button(c, "filter", c, c === filter ? "sel" : ""))
          .join("")
      : "") +
    (k === "podcast"
      ? ""
      : button(
          k === "voice" ? "＋ 投递声音" : "＋ 写一封信",
          "compose",
          k,
          "primary",
        )) +
    "</div>" +
    (filtered.map((x) => item(x)).join("") ||
      '<div class="panel"><p>' +
        {
          letters: "信箱里还没有公开来信。",
          voice: "唱片架上还没有公开的语音。",
          podcast: "第一期节目还在准备中。",
        }[k] +
        "</p></div>")
  );
}
async function render() {
  const version = ++routeVersion,
    k = path();
  leaveChat();
  shell();
  document.body.dataset.page = k;
  $("#app").setAttribute("aria-busy", "true");
  if ($("#app").dataset.page !== k)
    $("#app").innerHTML = '<p class="panel" role="status">正在调谐…</p>';
  $("#app").dataset.page = k;
  try {
    let html;
    if (k === "home") html = homepage();
    else if (k === "admin") html = await admin();
    else if (k === "live") html = await livePage();
    else if (channels[k]) html = await collection(k);
    else html = '<h1>页面不存在</h1><a href="/">返回收音机</a>';
    if (version === routeVersion) {
      $("#app").innerHTML = html;
      signal();
      if ($("#audience")) connectChat();
    }
  } catch (err) {
    if (version === routeVersion)
      $("#app").innerHTML =
        '<div class="panel">' +
        esc(err.message) +
        "　" +
        button("重新连接", "retry") +
        "</div>";
  } finally {
    if (version === routeVersion) $("#app").removeAttribute("aria-busy");
  }
}
actions.retry = () => refresh(true);
actions.openChannel = (k) => {
  go("/" + k);
};
actions.login = login;
actions.profile = () =>
  modal(
    "<h2>" +
      esc(state.user.name) +
      "</h2><p>@" +
      esc(state.user.handle) +
      "</p>" +
      (state.user.admin
        ? '<a href="/admin" class="button">管理后台</a> '
        : "") +
      button("退出登录", "logout"),
  );
actions.logout = async () => {
  if (player.host && state.live) await endShow();
  await api("auth/logout", {});
  await stop();
  await player.host?.disconnect();
  location.assign("/");
};
actions.filter = (k) => {
  filter = k;
  render();
};
actions.compose = (k) => {
  if (!state.user) return login();
  recorded = null;
  modal(
    "<h2>" +
      (k === "letters" ? "写一封信" : "投递声音") +
      '</h2><form data-form="submitItem" data-kind="' +
      k +
      '" class="form">' +
      (k === "letters"
        ? '<label>投稿分类<select name="category"><option>碎碎念</option><option>答疑解惑</option></select></label>' +
          area("来信正文", "body", "", true)
        : field("标题（选填）", "title") +
          area("说明（选填）", "body") +
          '<label>上传音频 · 最长 5 分钟，最大 12 MiB<input type="file" name="audio" accept=".wav,.mp3,.ogg,.flac"></label><div class="actions"><button type="button" data-action="record">麦克风录制</button><button type="button" data-action="preview">试听</button></div><small id="recStatus"></small>') +
      '<label><span><input type="checkbox" name="anonymous"> 匿名投递</span></label><small>署名使用你的 X 昵称。匿名时公开显示「匿名」，台主仍可查看投稿账号。</small><button class="primary">提交审核</button></form>',
  );
};
actions.record = async () => {
  const b = $("[data-action=record]");
  const form = b.form;
  const controls = [
    form.querySelector("[name=audio]"),
    form.querySelector("[data-action=preview]"),
    form.querySelector("button.primary"),
  ];
  const busy = (value) => controls.forEach((n) => (n.disabled = value));
  busy(true);
  try {
    const on = await record(
      (file) => {
        busy(false);
        recorded = file;
        if ($("#recStatus")) {
          $("#recStatus").textContent = "录制完成，可试听或重录";
          $("[name=audio]").value = "";
          b.textContent = "重新录制";
        }
      },
      (e) => {
        busy(false);
        toast(e.message);
      },
    );
    if (on === null || !b.isConnected) return;
    b.textContent = on ? "停止录制" : "麦克风录制";
    $("#recStatus").textContent = on ? "正在录音…" : "正在处理声音…";
  } catch (err) {
    busy(false);
    throw err;
  }
};
actions.preview = async () => {
  const file = recorded || $("[name=audio]").files[0];
  if (!file) throw new Error("请先上传或录制音频");
  await preview(file);
};
forms.submitItem = async (f) => {
  const data = new FormData(f);
  if (recorded) data.set("audio", recorded);
  await api("items/" + f.dataset.kind, data);
  $("#dialog").close();
  toast("你的电波已被接收，正在等待台主审核。");
};
document.addEventListener("change", (e) => {
  if (e.target.matches("input[name=audio]")) {
    recorded = null;
    if ($("#recStatus")) $("#recStatus").textContent = "已选择文件，可试听";
  }
});
$("#dialog").onclose = () => {
  cancelRecording();
  recorded = null;
  if (player.title === "投稿试听") stop();
};
$(".close").onclick = () => $("#dialog").close();
document.addEventListener("click", async (e) => {
  const a = e.target.closest("a");
  if (
    a &&
    !e.ctrlKey &&
    !e.metaKey &&
    a.origin === location.origin &&
    !a.pathname.startsWith("/api/")
  ) {
    e.preventDefault();
    $("#dialog").close();

    go(a.pathname);
    return;
  }
  const b = e.target.closest("[data-action]");
  if (!b) return;
  e.preventDefault();
  b.disabled = true;
  try {
    await actions[b.dataset.action]?.(b.dataset.value);
  } catch (err) {
    toast(err.message);
  } finally {
    b.disabled = false;
  }
});
document.addEventListener("submit", async (e) => {
  const f = e.target.closest("[data-form]");
  if (!f) return;
  e.preventDefault();
  const b = e.submitter;
  if (b) b.disabled = true;
  try {
    await forms[f.dataset.form](f);
  } catch (err) {
    toast(err.message);
  } finally {
    if (b) b.disabled = false;
  }
});
window.addEventListener("popstate", render);
async function refresh(force = false) {
  try {
    const data = await api("station"),
      changed =
        data.live?.id !== state.live?.id ||
        JSON.stringify(data.user) !== JSON.stringify(state.user) ||
        data.loginReady !== state.loginReady ||
        (path() === "home" &&
          JSON.stringify(data.settings) !== JSON.stringify(state.settings));
    const renamed = data.settings.name !== state.settings.name;
    Object.assign(state, data);
    if (renamed) shell();
    if ((!data.live && player.live) || (!data.user && player.title))
      await stop();
    if ((!data.live || !data.user) && player.host) {
      await player.host.disconnect();
      player.host = null;
    }
    const recovered =
      !$("#connection").hidden &&
      !!document.querySelector("[data-action=retry]");
    $("#connection").hidden = true;
    if (changed || force || recovered) await render();
  } catch (e) {
    offline();
    if (force) {
      await render();
      toast(e.message);
    }
  }
}
function offline() {
  $("#connection").hidden = false;
  $("#connection").textContent = "连接中断，网络恢复后将重新连接。";
}
window.addEventListener("offline", offline);
window.addEventListener("online", () => refresh());
window.addEventListener("station-change", () => refresh());
await refresh(true);
setInterval(() => refresh(), 10000);
