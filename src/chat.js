import { receiver, meter } from "./equipment.js";
import {
  $,
  actions,
  api,
  button,
  date,
  esc,
  forms,
  head,
  modal,
  path,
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
  return (
    messages
      .map((m) => {
        const to = messages.find((x) => x.id === m.parent);
        return (
          '<article class="entry' +
          (m.pinned ? " pinned" : "") +
          '">' +
          (m.avatar
            ? '<img class="avatar" src="' + esc(m.avatar) + '" alt=""> '
            : "") +
          "<b>" +
          esc(m.name) +
          "</b> " +
          (m.host ? '<span class="host-label">台主</span> ' : "") +
          "<small>" +
          date(m.at) +
          "</small><p>" +
          (m.pinned ? "📌 " : "") +
          (m.parent ? "回复 " + esc(to?.name || "已删除留言") + "　" : "") +
          esc(m.text) +
          "</p>" +
          (history
            ? ""
            : button("回复", "replyChat", m.id) +
              (state.user?.admin
                ? " " +
                  button(
                    m.pinned ? "取消置顶" : "置顶",
                    "pinChat",
                    m.id + ":" + Number(!m.pinned),
                  ) +
                  " " +
                  button("删除", "deleteChat", m.id) +
                  " " +
                  button("禁言", "muteChat", m.user)
                : "")) +
          "</article>"
        );
      })
      .join("") || '<p class="hint">这里还没有留言。</p>'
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
      if (current() && messageRequest === messageSequence && $("#messages"))
        $("#messages").innerHTML = markup(messages);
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
    history = state.user ? await api("live/history") : [];
  return (
    head("live") +
    '<div class="cols"><section class="panel broadcast"><div class="scene live-scene">' +
    receiver() +
    '</div><div class="live-controls"><span class="status" data-indicator></span>' +
    meter() +
    "</div><h2>" +
    esc(live?.title || "电台正在休息") +
    "</h2>" +
    (live
      ? '<p>ON AIR · <span id="elapsedLive">' +
        time(Date.now() / 1000 - live.started) +
        '</span> · <span id="audience">…</span> 位听众</p>' +
        button("▶ 收听 / 暂停", "listen")
      : "<p>台主开播后，可以在这里收听和留言。</p>") +
    '</section><section class="panel correspondence"><h2>实时留言板</h2><small id="chatConnection" role="status"></small><div id="messages" class="chatlist">' +
    (live
      ? state.user
        ? "连接中…"
        : "登录后可以收听直播、参与留言。"
      : "未开播，留言暂时关闭。") +
    "</div>" +
    (live && state.user
      ? '<form class="form" data-form="chat"><small id="replyTo"></small><input maxlength="500" required name="text" placeholder="写一条留言…"><button>发送留言</button></form>'
      : "") +
    "</section></div>" +
    (history.some((x) => x.ended) ? "<h2>往期直播</h2>" : "") +
    history
      .filter((x) => x.ended)
      .map((x) => button(x.title + " · " + date(x.started), "history", x.id))
      .join(" ")
  );
}
actions.history = async (key) =>
  modal(
    '<h2>直播留言记录</h2><div class="chatlist">' +
      markup(await api("live/messages?show=" + key), true) +
      "</div>",
  );
actions.replyChat = (id) => {
  reply = id;
  $("#replyTo").textContent = "回复已选留言";
  $("[name=text]").focus();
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
