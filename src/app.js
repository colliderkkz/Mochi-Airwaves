import "./style.css";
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
  return `<section class="frame"><div class="cap"><span><i></i>MOCHI_FM.EXE</span><span class="window" aria-hidden="true">─　□</span></div><div class="scene"><div class="scene-copy"><span class="freq">FM 87.5 MHz</span><h1>Mochi<br>Airwaves</h1><h2>${esc(s.name)}</h2><p>${esc(s.intro)}</p></div><img class="receiver" src="/art/radio.svg" alt="夜色中的粉色像素收音机"></div><div class="console"><button class="play" data-action="toggle" aria-label="播放或暂停">▶</button><div class="now"><span class="tiny">NOW PLAYING</span><strong data-now></strong></div><div class="meter" aria-hidden="true">${Array.from({ length: 66 }, (_, i) => '<i style="height:' + Math.round(3 + Math.abs(Math.sin(i * 2.1) * Math.cos(i * 0.13)) * 18) + 'px"></i>').join("")}</div><span class="status">${state.live ? "ON AIR" : "STANDBY"}</span><label class="vol"><svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M2 7h4l5-4v14l-5-4H2z" fill="currentColor"/><path d="M14 6q4 4 0 8" fill="none" stroke="currentColor" stroke-width="2"/></svg><input aria-label="音量" data-volume type="range" min="0" max="1" step=".01" value="${$("#audio").volume}"></label></div></section><div class="section-head"><h2>电台频道</h2><span class="eng">STATION CHANNELS</span></div><section class="channels">${Object.entries(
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
    )}</section>${s.notice ? '<aside class="notice"><b>✧　电台公告</b><span>' + esc(s.notice) + "</span></aside>" : ""}`;
}
async function collection(k) {
  const data = await api("items/" + k);
  data.forEach((x) => tracks.set(x.id, x));
  const filtered = data.filter(
    (x) => k !== "letters" || filter === "全部" || x.category === filter,
  );
  return (
    head(k) +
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
  try {
    let html;
    if (k === "home") html = homepage();
    else if (!state.user)
      html =
        (channels[k] ? head(k) : "") +
        '<section class="panel"><h2>登录后进入电台</h2><p>使用 X 账号收听和投稿。</p>' +
        button("𝕏 登录", "login", "", "primary") +
        "</section>";
    else if (k === "admin") html = await admin();
    else if (k === "live") html = await livePage();
    else if (channels[k]) html = await collection(k);
    else html = '<h1>页面不存在</h1><a href="/">返回收音机</a>';
    if (version === routeVersion) {
      $("#app").innerHTML = html;
      signal();
      if (k === "live" && state.user) connectChat();
    }
  } catch (err) {
    if (version === routeVersion)
      $("#app").innerHTML = '<div class="panel">' + esc(err.message) + "</div>";
  }
}
actions.openChannel = (k) => {
  if (!state.user) return login();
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
  const on = await record(
    (file) => {
      recorded = file;
      if ($("#recStatus")) {
        $("#recStatus").textContent = "录制完成，可试听或重录";
        $("[name=audio]").value = "";
        b.textContent = "重新录制";
      }
    },
    (e) => toast(e.message),
  );
  b.textContent = on ? "停止录制" : "麦克风录制";
  $("#recStatus").textContent = on ? "正在录音…" : "正在处理声音…";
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
  toast("已投递，等待台主审核");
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
    if (a.pathname !== "/" && !state.user) return login();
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
      changed = JSON.stringify(data) !== JSON.stringify(state);
    Object.assign(state, data);
    if ((!data.live && player.live) || (!data.user && player.title))
      await stop();
    if ((!data.live || !data.user) && player.host) {
      await player.host.disconnect();
      player.host = null;
    }
    if (changed || force) await render();
  } catch (e) {
    if (force) {
      await render();
      toast(e.message);
    }
  }
}
window.addEventListener("station-change", () => refresh());
await refresh(true);
setInterval(() => refresh(), 10000);
