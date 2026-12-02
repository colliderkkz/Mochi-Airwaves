import "./style.css";
import { homeScene, turntable } from "./equipment.js";
import {
  $,
  actions,
  api,
  area,
  button,
  calm,
  currentPage,
  pager,
  channels,
  clock,
  day,
  date,
  empty,
  esc,
  field,
  forms,
  go,
  head,
  icon,
  login,
  modal,
  path,
  state,
  time,
  toast,
  tracks,
} from "./ui.js";
import { dock, nudge, player, preview, signal, stop, tickClock } from "./player.js";
import { cancelRecording, record } from "./record.js";
import { admin } from "./admin.js";
import { closeStart, fillPlaylist, here, posted, renderAppBar, renderChips, renderIcons, renderWidgets, seen } from "./desk.js";
let recorded,
  recordClock,
  routeVersion = 0;
function shell() {
  document.title = [state.settings.name, "Mochi Airwaves"]
    .filter(Boolean)
    .join(" · ");
  document
    .querySelectorAll("[data-station-name]")
    .forEach((n) => (n.textContent = state.settings.name));
  const keys = Object.keys(channels),
    at = keys.indexOf(path());
  $("#nav").innerHTML =
    '<div class="dial" style="--at:' +
    at +
    '">' +
    keys
      .map(
        (k) =>
          '<a href="/' +
          (k === "home" ? "" : k) +
          '"' +
          (k === path() ? ' aria-current="page"' : "") +
          "><small>" +
          channels[k].freq +
          "</small>" +
          channels[k].name +
          "</a>",
      )
      .join("") +
    '<i class="needle" aria-hidden="true"></i></div>';
  $("#identity").innerHTML = state.user
    ? (state.user.admin
        ? '<a class="key small console-link" href="/admin"' +
          (path() === "admin" ? ' aria-current="page"' : "") +
          ">管理室</a>"
        : "") +
      '<button class="who" data-action="profile">' +
      (state.user.avatar
        ? '<img src="' + esc(state.user.avatar) + '" alt="">'
        : "") +
      "<span>" +
      esc(state.user.name) +
      "</span></button>"
    : '<button class="key small" data-action="login">登录</button>';
}
async function homepage() {
  const s = state.settings,
    live = state.live;
  return (
    '<div class="window home-window">' +
    homeScene() +
    '<section class="space-signal' + (live ? " live" : "") + '" aria-label="直播状态"><p class="status"><i class="lamp' + (live ? " on" : "") + '"></i>' +
    (live ? '正在播出 · ' + clock(live.started) + ' 开始</p><h2>' + esc(live.title) + '</h2>' +
      (live.description ? '<p>' + esc(live.description) + '</p>' : '') +
      '<a class="key primary" target="_blank" rel="noopener noreferrer" href="' + esc(live.space_url) + '">前往 X Space 收听</a>'
      : '暂未捕获电波</p>') +
    '<a class="archive-link" href="/?archive=1">往期直播</a></section></div>' +
    '<div class="scene-copy"><h1 class="sr" data-station-name>' + esc(s.name || "洋果子电波回收站") + "</h1></div>"
  );
}
// the playlist widget: the host's picks, fetched again whenever you come home
let featured = null;
async function playlist(refresh) {
  if (refresh || !featured)
    try {
      featured = await api("featured");
    } catch {
      featured ??= [];
    }
  featured.forEach((x) => tracks.set(x.id, x));
  fillPlaylist(
    featured.length
      ? '<ul class="pl">' +
          featured
            .map(
              (x) =>
                '<li class="home-pick pl-row"><button class="pl-play" data-action="track" data-value="' + esc(x.id) + '">' +
                icon("play") + icon("pause") + '<span class="sr"><span data-track-state>播放</span> ' + esc(x.title) +
                '</span></button><div class="pl-meta"><a href="/podcast?item=' + encodeURIComponent(x.id) + '">' + esc(x.title) +
                "</a><small>" + day(x.published) + "</small></div><time>" + time(x.duration) + "</time></li>",
            )
            .join("") +
          "</ul>"
      : '<p class="hint">暂无选播</p>',
  );
  signal();
}
const playKey = (x) =>
  '<button class="key play" data-action="track" data-value="' +
  esc(x.id) +
  '">' +
  icon("play") +
  icon("pause") +
  "<span data-track-state>播放</span></button>";
const stats = (x) =>
  "<span>" + time(x.duration) + "</span>" + (x.plays ? "<span>" + x.plays + " 次收听</span>" : "");
// the title (or a letter's date) is the item's own link
const permalink = (x, text) =>
  '<a href="/' + x.kind + "?item=" + encodeURIComponent(x.id) + '">' + text + "</a>";
function tape(x, n) {
  return (
    '<li class="tape hue-' +
    (n % 4) +
    '"><img class="cover" src="' +
    esc(x.cover || "/art/cover.svg") +
    '" alt="" loading="lazy"><div class="label"><p class="meta"><span>' +
    (n ? "第 " + n + " 卷" : "节目") +
    "</span><time>" +
    day(x.published || x.created) +
    "</time></p><h3>" +
    permalink(x, esc(x.title)) +
    "</h3>" +
    (x.body ? "<p>" + esc(x.body) + "</p>" : "") +
    '<footer class="controls">' +
    playKey(x) +
    '<i class="reels" aria-hidden="true"></i>' +
    stats(x) +
    "</footer></div></li>"
  );
}
function sleeve(x, n) {
  return (
    '<li class="sleeve hue-' +
    (n % 4) +
    '"><i class="cover" aria-hidden="true"></i><div><h3>' +
    permalink(x, esc(x.title || x.author + "的声音")) +
    '</h3><p class="meta"><span>' +
    esc(x.author) +
    "</span><time>" +
    day(x.published || x.created) +
    "</time></p>" +
    (x.body ? "<p>" + esc(x.body) + "</p>" : "") +
    '</div><footer class="controls">' +
    playKey(x) +
    stats(x) +
    "</footer></li>"
  );
}
function letter(x) {
  return (
    '<article class="letter"><span class="stamp" data-kind="' +
    esc(x.category) +
    '">' +
    esc(x.category) +
    "</span><p>" +
    esc(x.body) +
    '</p><p class="sign">' +
    esc(x.author) +
    "　" +
    permalink(x, day(x.published || x.created)) +
    "</p>" +
    (x.reply ? '<div class="reply"><b>台主回信</b><p>' + esc(x.reply) + "</p></div>" : "") +
    "</article>"
  );
}
async function collection(k) {
  const params = new URLSearchParams(location.search);
  const key = params.get("item");
  if (key) {
    const item = await api("items/" + k + "/" + encodeURIComponent(key));
    tracks.set(item.id, item);
    const card =
      k === "letters"
        ? letter(item)
        : k === "voice"
          ? '<ol class="sleeves">' + sleeve(item, 1) + "</ol>"
          : '<ol class="tapes">' + tape(item, null) + "</ol>";
    return head(k) + card + '<a class="key" href="/' + k + '">返回频道</a>';
  }
  const filter = params.get("category") || "全部";
  const query = new URLSearchParams({ page: currentPage() });
  if (k === "letters" && filter !== "全部") query.set("category", filter);
  const result = await api("items/" + k + "?" + query);
  const data = result.items;
  data.forEach((x) => tracks.set(x.id, x));
  if (result.page === 1 && filter === "全部") seen(k, data);
  const n = (i) => result.total - (result.page - 1) * result.size - i;
  if (k === "podcast")
    return (
      head(
        k,
        '<p class="tally">' +
          result.total +
          ' 卷磁带 · <a href="/api/feed.xml">RSS 订阅</a></p>',
        '<img class="px-art shelf" src="/art/shelf.svg" alt="">',
      ) +
      (data.length
        ? '<ol class="tapes">' + data.map((x, i) => tape(x, n(i))).join("") + "</ol>"
        : empty("还没有节目")) +
      pager(result)
    );
  if (k === "voice")
    return (
      head(k, button("投递一段声音", "compose", k, "key primary")) +
      turntable(data[0]) +
      '<h2 class="shelf-title">唱片架<small>' +
      result.total +
      " 张</small></h2>" +
      (data.length
        ? '<ol class="sleeves">' + data.map((x, i) => sleeve(x, n(i))).join("") + "</ol>"
        : empty("唱片架还空着")) +
      pager(result)
    );
  return (
    head(
      k,
      button("写一封信", "compose", k, "key primary"),
      '<img class="px-art mailbox" src="/art/mailbox.svg" alt="挂在墙上的淡紫色邮筒，上方有一盏小灯">',
    ) +
    '<div class="index-tabs" role="group" aria-label="按分类查看">' +
    ["全部", "碎碎念", "答疑解惑"]
      .map(
        (c) =>
          '<button data-action="filter" data-value="' +
          c +
          '" aria-pressed="' +
          (c === filter) +
          '">' +
          c +
          "</button>",
      )
      .join("") +
    "</div>" +
    (data.length
      ? '<div class="letters">' + data.map(letter).join("") + "</div>"
      : empty(
          filter !== "全部"
            ? "这个分类还没有来信"
            : "信箱还空着",
        )) +
    pager(result)
  );
}
async function render() {
  if (path() === "live") history.replaceState({}, "", "/");
  const version = ++routeVersion,
    k = path();
  shell();
  closeStart();
  document.body.dataset.page = k;
  document.body.classList.toggle("on-home", here() === "home");
  renderAppBar();
  renderIcons();
  renderWidgets(state.settings.notice);
  playlist(k === "home");
  $("#app").setAttribute("aria-busy", "true");
  if ($("#app").dataset.page !== k)
    $("#app").innerHTML = '<p class="tuning" role="status">正在调谐…</p>';
  const fresh = $("#app").dataset.page !== k;
  $("#app").dataset.page = k;
  $("#app").scrollTop = 0;
  try {
    let html;
    if (k === "home" && new URLSearchParams(location.search).has("archive")) {
      const result = await api("archive?page=" + currentPage());
      html = '<header class="channel-head"><div class="channel-copy"><h1>往期直播</h1></div></header>' +
        (result.items.length
          ? '<div class="shows">' + result.items.map(x => '<article class="show"><p class="meta">' + day(x.started) + ' ' + clock(x.started) + '</p><h2>' + esc(x.title) + '</h2>' +
            (x.description ? '<p>' + esc(x.description) + '</p>' : '') +
            (x.replay ? '<a class="key small" target="_blank" rel="noopener noreferrer" href="' + esc(x.replay) + '">前往 X Space 收听回放</a>' : '') +
            '</article>').join("") + '</div>'
          : empty("还没有往期直播")) + pager(result);
    } else if (k === "home") html = await homepage();
    else if (k === "admin") html = await admin();
    else if (channels[k]) html = await collection(k);
    else
      html =
        '<div class="static"><h1>这个频率没有信号</h1><p>也许电波走丢了。</p><a class="key" href="/">回到收音机</a></div>';
    if (version === routeVersion) {
      $("#app").innerHTML = html;
      $("#app").classList.toggle("arrive", fresh && !calm());
      signal();
      fitSpots();
      renderChips();
      $("#app .rail [aria-pressed=true]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  } catch (err) {
    if (version === routeVersion)
      $("#app").innerHTML =
        '<div class="static" role="alert"><h1>信号中断</h1><p>' +
        esc(err.message) +
        "</p>" +
        button("重新连接", "retry") +
        "</div>";
  } finally {
    if (version === routeVersion) $("#app").removeAttribute("aria-busy");
  }
}
// ---- the room: a lamp you can switch, a mug to refill, a moon to wish on ----
const lampKey = "mochi-lamp";
const lampOff = () => {
  try {
    return localStorage.getItem(lampKey) === "off";
  } catch {
    return false;
  }
};
document.body.classList.toggle("lamp-off", lampOff());
actions.lamp = () => {
  const off = !document.body.classList.contains("lamp-off");
  document.body.classList.toggle("lamp-off", off);
  try {
    localStorage.setItem(lampKey, off ? "off" : "on");
  } catch {}
  toast(off ? "关了台灯，只剩窗外的星光。" : "台灯亮了。");
};
let mugTimer;
actions.mug = () => {
  const room = $(".room");
  if (!room) return;
  room.classList.add("hot");
  clearTimeout(mugTimer);
  mugTimer = setTimeout(() => room.classList.remove("hot"), 9000);
  toast("续了一杯热可可，慢慢喝。");
};
const wishes = ["愿今晚的电波刚好被你接住。", "愿明天的末班车也很安静。", "愿你想听的那首歌，下一首就来。"];
let wishCount = 0;
actions.wish = () => {
  const room = $(".room");
  if (!room) return;
  room.classList.remove("wish");
  void room.offsetWidth;
  room.classList.add("wish");
  toast("流星划过：" + wishes[wishCount++ % wishes.length]);
};
// on narrow screens the room is cropped at the sides; objects out of view
// must not keep focus or catch taps
function fitSpots() {
  const room = $(".room");
  if (!room) return;
  const box = room.getBoundingClientRect();
  room.querySelectorAll(".spot").forEach((n) => {
    const r = n.getBoundingClientRect(),
      inside = r.left >= box.left - 1 && r.right <= box.right + 1;
    n.inert = !inside;
    n.classList.toggle("away", !inside);
  });
}
window.addEventListener("resize", fitSpots);
actions.retry = () => refresh(true);
actions.openChannel = (k) => {
  go("/" + k);
};
actions.login = login;
actions.profile = () =>
  modal(
    '<div class="signin">' +
      (state.user.avatar
        ? '<img class="avatar" src="' + esc(state.user.avatar) + '" alt="">'
        : "") +
      "<h2>" +
      esc(state.user.name) +
      "</h2><p>@" +
      esc(state.user.handle) +
      '</p><div class="row">' +
      button("我的投稿", "mine", 1, "key primary") +
      button("退出登录", "logout") +
      "</div></div>",
  );
let minePage = 1;
const submissionStates = {
  pending: "待审核",
  accepted: "已采纳",
  rejected: "未采纳",
  withdrawn: "已撤回",
};
actions.mine = async (page = 1) => {
  const result = await api("mine?page=" + page);
  minePage = result.page;
  modal(
    "<h2>我的投稿</h2>" +
      (result.items
        .map(
          (x) =>
            '<article class="original"><b>' +
            esc(x.title || (x.kind === "voice" ? "语音投稿" : "文字来信")) +
            "</b> · " +
            submissionStates[x.status] +
            " · " +
            day(x.created) +
            "<p>" +
            esc(x.body) +
            "</p>" +
            (x.reply ? "<p>台主回复：" + esc(x.reply) + "</p>" : "") +
            (x.status !== "withdrawn" ? button("撤回投稿", "withdraw", x.id) : "") +
            "</article>",
        )
        .join("") || empty("还没有投稿。")) +
      pager(result, "mine"),
  );
};
actions.withdraw = async (id) => {
  if (!confirm("撤回这份投稿？撤回后将无法再次公开。")) return;
  await api("mine/" + id, {});
  await render();
  await actions.mine(minePage);
};
actions.logout = async () => {
  await api("auth/logout", {});
  await stop();
  location.assign("/");
};
actions.filter = (k) => {
  go(k === "全部" ? "/letters" : "/letters?category=" + encodeURIComponent(k));
};
const choice = (name, options) =>
  '<div class="choices">' +
  options
    .map(
      ([value, label, hint], i) =>
        '<label><input type="radio" name="' +
        name +
        '" value="' +
        value +
        '"' +
        (i ? "" : " checked") +
        "><span>" +
        label +
        (hint ? "<small>" + hint + "</small>" : "") +
        "</span></label>",
    )
    .join("") +
  "</div>";
const signature = () =>
  '<fieldset><legend>署名</legend>' +
  choice("anonymous", [
    ["", esc(state.user.name)],
    ["on", "匿名", "台主仍可看到投稿账号"],
  ]) +
  "</fieldset>";
actions.compose = (k) => {
  if (!state.user) return login();
  recorded = null;
  if (k === "letters")
    return modal(
      '<form data-form="submitItem" data-kind="letters" class="form letter-form"><h2>写一封信</h2><fieldset><legend>分类</legend>' +
        choice("category", [
          ["碎碎念", "碎碎念", "今天的心情、路上的小事"],
          ["答疑解惑", "答疑解惑", "想请台主聊一聊的问题"],
        ]) +
        '</fieldset><label class="paper"><span class="sr">来信正文</span><textarea name="body" maxlength="5000" required placeholder="亲爱的电台："></textarea></label>' +
        signature() +
        '<p class="hint">寄出的信会先由台主读过，采纳后才会公开。</p><button class="key primary">' +
        icon("letter") +
        "投进信箱</button></form>",
      "paper-dialog",
    );
  modal(
    '<form data-form="submitItem" data-kind="voice" class="form voice-form"><h2>投递一段声音</h2>' +
      '<fieldset class="recorder"><legend>声音<small>最长 90 秒，3 MiB 以内</small></legend><div class="rec-row"><button type="button" class="rec" data-action="record">' +
      icon("record") +
      '<span>麦克风录制</span></button><label class="file key">' +
      icon("upload") +
      '<span>上传文件</span><input type="file" name="audio" accept=".wav,.mp3,.ogg,.flac"></label><span class="rec-time" id="recTime"></span></div><div class="rec-row take"><button type="button" class="key" data-action="preview" hidden>' +
      icon("play") +
      '<span>试听</span></button><small id="recStatus" role="status"></small></div></fieldset>' +
      field("标题（选填）", "title") +
      area("说明（选填）", "body") +
      signature() +
      '<button class="key primary">提交审核</button></form>',
  );
};
actions.record = async () => {
  const b = $("[data-action=record]");
  const form = b.form,
    label = b.querySelector("span");
  const controls = [
    form.querySelector("[name=audio]"),
    form.querySelector("[data-action=preview]"),
    form.querySelector("button.primary"),
  ];
  const busy = (value) => controls.forEach((n) => (n.disabled = value));
  const tick = (on) => {
    clearInterval(recordClock);
    const start = Date.now();
    if ($("#recTime")) $("#recTime").textContent = on ? "0:00" : "";
    if (on)
      recordClock = setInterval(() => {
        if ($("#recTime")) $("#recTime").textContent = time((Date.now() - start) / 1000);
      }, 500);
  };
  busy(true);
  try {
    const on = await record(
      (file) => {
        busy(false);
        recorded = file;
        if ($("#recStatus")) {
          form.querySelector("[data-action=preview]").hidden = false;
          $("#recStatus").textContent = "录制完成，可试听或重录";
          $("[name=audio]").value = "";
          label.textContent = "重新录制";
        }
      },
      (e) => {
        busy(false);
        toast(e.message);
      },
    );
    if (on === null || !b.isConnected) return;
    b.classList.toggle("on", on);
    label.textContent = on ? "停止录制" : "麦克风录制";
    $("#recStatus").textContent = on ? "正在录音…" : "正在处理声音…";
    tick(on);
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
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
forms.submitItem = async (f) => {
  const data = new FormData(f);
  if (recorded) data.set("audio", recorded);
  await api("items/" + f.dataset.kind, data);
  posted(f.dataset.kind);
  if (!calm()) {
    const letter = f.dataset.kind === "letters";
    // fold the page into an envelope and drop it through the slot
    $("#modal").innerHTML =
      '<div class="posting" role="status"><div class="drop"><img class="px-art" src="/art/' +
      (letter ? "envelope" : "cover") +
      '.svg" alt=""></div><i class="slot"></i><p>' +
      (letter ? "信已投进信箱。" : "声音已投递。") +
      "</p></div>";
    await pause(1500);
  }
  $("#dialog").close();
  toast(
    f.dataset.kind === "letters"
      ? "信已寄出，台主读过后会决定是否公开。"
      : "你的电波已被接收，正在等待台主审核。",
  );
};
document.addEventListener("change", (e) => {
  if (e.target.matches("input[name=audio]")) {
    recorded = null;
    const name = e.target.files[0]?.name;
    if ($("#recStatus")) $("#recStatus").textContent = name ? "已选择 " + name : "";
    const take = e.target.form?.querySelector("[data-action=preview]");
    if (take) take.hidden = !name;
  }
});
$("#dialog").onclose = () => {
  cancelRecording();
  clearInterval(recordClock);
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

    go(a.pathname + a.search + a.hash);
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
// ---- keys: the station can be tuned without a mouse ----
const keymap = [
  ["空格 / K", "播放或暂停"],
  ["← / J", "后退 10 秒"],
  ["→ / L", "前进 10 秒"],
  ["1 – 4", "切换频道"],
  ["?", "打开这张按键表"],
];
actions.keys = () =>
  modal(
    '<h2>按键表</h2><dl class="keymap">' +
      keymap.map(([k, v]) => "<dt><kbd>" + k.split(" / ").join("</kbd><kbd>") + "</kbd></dt><dd>" + v + "</dd>").join("") +
      '</dl><p class="hint">在输入框里打字时，这些按键不会生效。</p>',
  );
document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
  const at = e.target instanceof Element ? e.target : document.body;
  if (at.closest("input, textarea, select, [contenteditable]")) return;
  if ($("#dialog").open) return;
  const k = e.key.toLowerCase();
  // let space and enter press the focused key as usual
  if ((k === " " || k === "enter") && at.closest("button, a, label")) return;
  if (k === " " || k === "k") {
    if (!player.title && !document.querySelector("#app [data-action=track]")) return;
    e.preventDefault();
    return actions.toggle().catch((err) => toast(err.message));
  }
  if (k === "arrowleft" || k === "j") return player.title && (e.preventDefault(), nudge(-10));
  if (k === "arrowright" || k === "l") return player.title && (e.preventDefault(), nudge(10));
  if (k === "?" || (k === "/" && e.shiftKey)) return actions.keys();
  const n = Number(k);
  const keys = Object.keys(channels);
  if (n >= 1 && n <= keys.length) go("/" + (n === 1 ? "" : keys[n - 1]));
});
window.addEventListener("popstate", render);
let expiryTimer;
function scheduleExpiry(show) {
  clearTimeout(expiryTimer);
  if (!show?.expires) return;
  const delay = show.expires * 1000 - Date.now();
  expiryTimer = setTimeout(() => {
    if (state.live?.id !== show.id || state.live.expires !== show.expires) return;
    if (Date.now() < show.expires * 1000) return scheduleExpiry(show);
    state.live = null;
    signal();
    if (path() === "home" || path() === "admin") void render();
  }, Math.max(0, Math.min(delay, 2147483647)));
}
async function refresh(force = false) {
  try {
    const data = await api("station"),
      changed =
        JSON.stringify(data.live) !== JSON.stringify(state.live) ||
        JSON.stringify(data.user) !== JSON.stringify(state.user) ||
        data.loginReady !== state.loginReady ||
        (path() === "home" &&
          JSON.stringify(data.settings) !== JSON.stringify(state.settings));
    const renamed = data.settings.name !== state.settings.name;
    Object.assign(state, data);
    scheduleExpiry(state.live);
    if (renamed) shell();
    if (!data.user && player.title) await stop();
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
dock();
await refresh(true);
setInterval(() => refresh(), 10000);
setInterval(tickClock, 5000);
