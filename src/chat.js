import { receiver, meter } from "./equipment.js";
import {
  $,
  actions,
  api,
  button,
  pager,
  currentPage,
  clock as hm,
  date,
  esc,
  forms,
  head,
  icon,
  modal,
  state,
  time,
  toast,
} from "./ui.js";
let ws,
  retry,
  epoch = 0,
  reply = "",
  clock,
  countSequence = 0,
  messageSequence = 0;
export function leaveChat() {
  epoch++;
  clearTimeout(retry);
  clearInterval(clock);
  if (ws) {
    ws.onclose = null;
    ws.close();
    ws = null;
  }
  reply = "";
}
function markup(messages, history = false) {
  const tool = (label, action, value) =>
    '<button class="tool" data-action="' + action + '" data-value="' + esc(value) + '">' + label + "</button>";
  return (
    messages
      .map((m) => {
        const to = messages.find((x) => x.id === m.parent);
        return (
          '<article class="msg' +
          (m.pinned ? " pinned" : "") +
          (m.host ? " from-host" : "") +
          '">' +
          (m.avatar
            ? '<img class="avatar" src="' + esc(m.avatar) + '" alt="" loading="lazy">'
            : '<span class="avatar">' + esc([...(m.name || "?")][0]) + "</span>") +
          '<div class="bubble"><p class="byline"><b>' +
          esc(m.name) +
          "</b>" +
          (m.host ? '<span class="host-tag">台主</span>' : "") +
          (m.pinned ? '<span class="pin-tag">' + icon("pin") + "已置顶</span>" : "") +
          "<time>" +
          (history ? date(m.at) : hm(m.at)) +
          "</time></p><p>" +
          (m.parent
            ? '<span class="re">回复 ' +
              esc(m.parentName || to?.name || "已删除留言") +
              "</span>"
            : "") +
          esc(m.text) +
          "</p>" +
          (history
            ? ""
            : '<p class="tools">' +
              tool("回复", "replyChat", m.id) +
              (state.user?.admin
                ? tool(
                    m.pinned ? "取消置顶" : "置顶",
                    "pinChat",
                    m.id + ":" + Number(!m.pinned),
                  ) +
                  tool("删除", "deleteChat", m.id) +
                  tool("禁言", "muteChat", m.user)
                : "") +
              "</p>") +
          "</div></article>"
        );
      })
      .join("") || '<p class="hint quiet">还没有人留言。第一句晚上好，可以由你来说。</p>'
  );
}
async function sync(key, countOnly = false) {
  const version = epoch,
    countRequest = ++countSequence;
  const current = () => version === epoch && state.live?.id === key;
  const count = api("live/count?show=" + key).then((n) => {
    if (current() && countRequest === countSequence && $("#audience"))
      $("#audience").textContent = n.count;
  });
  if (countOnly || !state.user || !$("#messages")) return count;
  const messageRequest = ++messageSequence;
  await Promise.all([
    count,
    api("live/messages?show=" + key).then((messages) => {
      const list = $("#messages");
      if (current() && messageRequest === messageSequence && list) {
        // stay with the conversation unless the reader scrolled back
        const following =
          list.scrollHeight - list.scrollTop - list.clientHeight < 48;
        list.innerHTML = markup(messages);
        if (following) list.scrollTop = list.scrollHeight;
      }
    }),
  ]);
}
export function connectChat() {
  if (!$("#audience") || !state.live) return;
  const key = state.live.id,
    version = epoch;
  const connect = () => {
    if (version !== epoch) return;
    ws = new WebSocket(
      (location.protocol === "https:" ? "wss://" : "ws://") +
        location.host +
        "/api/live/socket?show=" +
        key,
    );
    ws.onopen = () => {
      if ($("#chatConnection")) $("#chatConnection").textContent = "";
      sync(key).catch(() => {
        if ($("#chatConnection"))
          $("#chatConnection").textContent = "正在重新读取留言…";
      });
    };
    ws.onmessage = (event) =>
      sync(key, event.data === "audience").catch(() =>
        window.dispatchEvent(new Event("station-change")),
      );
    ws.onclose = () => {
      if (version === epoch) {
        if ($("#chatConnection"))
          $("#chatConnection").textContent = "留言连接中断，正在重连…";
        retry = setTimeout(connect, 2000);
      }
    };
  };
  if (state.user) connect();
  else sync(key, true).catch(() => {});
  let ticks = 0;
  clock = setInterval(() => {
    if ($("#elapsedLive"))
      $("#elapsedLive").textContent = time(
        Date.now() / 1000 - state.live.started,
      );
    if (++ticks % 10 === 0) sync(key).catch(() => {});
  }, 1000);
}
export async function livePage() {
  const live = state.live,
    archive = state.user ? await api("live/history?page=" + currentPage()) : null,
    history = archive?.items || [];
  const stage =
    '<section class="stage"><div class="studio"><img class="px-art" src="/art/studio.svg" alt="小小的播音室：吸音墙、圆窗外的夜空、麦克风和耳机"><i class="onair-lit"></i>' +
    receiver() +
    "</div>" +
    meter() +
    '<div class="stage-info"><p class="status"><span class="lamp"></span><span data-indicator></span>' +
    (live
      ? '<span class="sep"></span><span>已播 <b id="elapsedLive">' +
        time(Date.now() / 1000 - live.started) +
        '</b></span><span class="sep"></span><span><b id="audience">…</b> 位在收听</span>'
      : "") +
    "</p><h2>" +
    esc(live?.title || "今晚还没有开播") +
    "</h2>" +
    (live
      ? '<button class="key primary" data-action="listen">' +
        icon("play") +
        icon("pause") +
        "<span>收听直播</span></button>"
      : "<p>台主开麦时，收音机上的灯会亮起来。可以先去听听往期的播客。</p>") +
    "</div></section>";
  const board =
    '<section class="board' + (live ? " open" : "") + '" aria-label="留言板"><header><h2>留言板</h2><small id="chatConnection" role="status"></small></header><div id="messages" class="chatlist" aria-live="polite">' +
    (live
      ? state.user
        ? '<p class="hint quiet">正在接通留言板…</p>'
        : '<p class="hint quiet">登录后可以收听直播、和大家一起留言。</p>' +
          button("登录", "login", "", "key")
      : '<p class="hint quiet">没有开播的时候，留言板也在休息。</p>') +
    "</div>" +
    (live && state.user
      ? '<form class="composer" data-form="chat"><p id="replyTo" class="reply-to"></p><input maxlength="500" required name="text" placeholder="说点什么…" autocomplete="off" enterkeyhint="send"><button class="key primary">发送留言</button></form>'
      : "") +
    "</section>";
  return (
    head("live") +
    '<div class="live-room">' +
    stage +
    board +
    "</div>" +
    (history.length
      ? '<section class="archive"><h2>往期直播</h2><ol>' +
        history
          .map(
            (x) =>
              '<li><button class="row" data-action="history" data-value="' +
              esc(x.id) +
              '"><b>' +
              esc(x.title) +
              "</b><span>" +
              date(x.started) +
              "</span><span>" +
              time(x.ended - x.started) +
              "</span><span>最多 " +
              x.peak +
              " 人同时收听</span></button></li>",
          )
          .join("") +
        "</ol></section>"
      : "") +
    (archive ? pager(archive) : "")
  );
}
let historyKey;
actions.history = (key) => {
  historyKey = key;
  return actions.historyPage(1);
};
actions.historyPage = async (page) => {
  const result = await api(
    "live/messages?show=" + encodeURIComponent(historyKey) + "&page=" + page,
  );
  modal(
    '<h2>直播留言记录</h2><div class="chatlist history">' +
      markup(result.items, true) +
      "</div>" +
      pager(result, "historyPage"),
  );
};
actions.replyChat = (id) => {
  reply = id;
  const name = document
    .querySelector('[data-action=replyChat][data-value="' + id + '"]')
    ?.closest(".msg")
    ?.querySelector(".byline b")?.textContent;
  $("#replyTo").innerHTML =
    "回复 " + esc(name || "这条留言") + ' <button type="button" class="tool" data-action="cancelReply">取消</button>';
  $("[name=text]").focus();
};
actions.cancelReply = () => {
  reply = "";
  $("#replyTo").textContent = "";
};
forms.chat = async (f) => {
  await api("live/messages?show=" + state.live.id, {
    text: new FormData(f).get("text"),
    parent: reply,
  });
  f.reset();
  reply = "";
  $("#replyTo").textContent = "";
};
actions.pinChat = async (val) => {
  const [id, pin] = val.split(":");
  await api("live/moderate", { id, pin: pin === "1" });
};
actions.deleteChat = async (id) => {
  if (confirm("删除这条留言？"))
    await api("live/moderate", { id, remove: true });
};
actions.muteChat = async (id) => {
  const user = (await api("admin/users")).find((x) => x.id === id);
  await api("admin/users/" + id, { ...user, muted: true });
  toast("已禁言，可在用户管理中解除");
};
