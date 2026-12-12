import {
  actions,
  api,
  area,
  calm,
  esc,
  field,
  forms,
  icon,
  state,
  time,
  toast,
} from "./ui.js";
import { record, cancelRecording, finishRecording } from "./record.js";
import { preview } from "./player.js";
const drafts = new Map();
let recorded,
  recordClock,
  recordingPending = false;
const storageName = (kind) => "airwaves.draft." + state.user?.id + "." + kind;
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
  "<fieldset><legend>署名</legend>" +
  choice("anonymous", [
    ["", esc(state.user.name)],
    ["on", "匿名", "台主仍可看到投稿账号"],
  ]) +
  "</fieldset>";
function formMarkup(k) {
  if (k === "letters")
    return (
      '<form data-form="submitItem" data-kind="letters" class="form letter-form"><h2>写一封信</h2><fieldset><legend>分类</legend>' +
      choice("category", [
        ["碎碎念", "碎碎念", "今天的心情、路上的小事"],
        ["答疑解惑", "答疑解惑", "想请台主聊一聊的问题"],
      ]) +
      '</fieldset><label class="paper"><span class="sr">来信正文</span><textarea name="body" maxlength="5000" required placeholder="亲爱的电台："></textarea></label>' +
      signature() +
      '<p class="hint">寄出的信会先由台主读过，采纳后才会公开。</p><button class="key primary">' +
      icon("letter") +
      "投进信箱</button></form>"
    );
  return (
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
    '<button class="key primary">提交审核</button></form>'
  );
}
actions.record = async () => {
  const b = drafts.get("voice").querySelector("[data-action=record]");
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
    if (form.querySelector("#recTime"))
      form.querySelector("#recTime").textContent = on ? "0:00" : "";
    if (on)
      recordClock = setInterval(() => {
        if (form.querySelector("#recTime"))
          form.querySelector("#recTime").textContent = time(
            (Date.now() - start) / 1000,
          );
      }, 500);
  };
  busy(true);
  try {
    recordingPending = true;
    const on = await record(
      (file) => {
        busy(false);
        tick(false);
        b.classList.remove("on");
        recordingPending = false;
        recorded = file;
        if (form.querySelector("#recStatus")) {
          form.querySelector("[data-action=preview]").hidden = false;
          form.querySelector("#recStatus").textContent =
            "录制完成，可试听或重录";
          form.querySelector("[name=audio]").value = "";
          label.textContent = "重新录制";
        }
      },
      (e) => {
        recordingPending = false;
        busy(false);
        tick(false);
        b.classList.remove("on");
        label.textContent = "重新录制";
        form.querySelector("#recStatus").textContent = e.message;
        toast(e.message);
      },
    );
    if (on === null) return;
    recordingPending = false;
    b.classList.toggle("on", on);
    label.textContent = on ? "停止录制" : "麦克风录制";
    form.querySelector("#recStatus").textContent = on
      ? "正在录音…"
      : "正在处理声音…";
    tick(on);
  } catch (err) {
    recordingPending = false;
    busy(false);
    throw err;
  }
};
actions.preview = async () => {
  const file = recorded || drafts.get("voice")?.elements.audio.files[0];
  if (!file) throw new Error("请先上传或录制音频");
  await preview(file);
};

export function draftForm(kind) {
  if (drafts.has(kind)) return drafts.get(kind);
  const template = document.createElement("template");
  template.innerHTML = formMarkup(kind);
  const f = template.content.firstElementChild;
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageName(kind))) || {};
    for (const [name, value] of Object.entries(saved)) {
      const control = f.elements.namedItem(name);
      if (control && name !== "audio") control.value = value;
    }
  } catch {}
  f.addEventListener("input", () => {
    const data = Object.fromEntries(new FormData(f));
    delete data.audio;
    try {
      sessionStorage.setItem(storageName(kind), JSON.stringify(data));
    } catch {}
  });
  f.addEventListener("change", (e) => {
    if (e.target.name !== "audio") return;
    recorded = null;
    const file = e.target.files[0];
    f.querySelector("#recStatus").textContent = file
      ? "已选择 " + file.name
      : "";
    f.querySelector("[data-action=preview]").hidden = !file;
  });
  drafts.set(kind, f);
  return f;
}
export function releaseMic() {
  if (finishRecording() || !recordingPending) return;
  cancelRecording();
  recordingPending = false;
  clearInterval(recordClock);
  const f = drafts.get("voice");
  if (!f) return;
  for (const control of f.elements) control.disabled = false;
  const key = f.querySelector("[data-action=record]");
  key.classList.remove("on");
  key.querySelector("span").textContent = "麦克风录制";
  f.querySelector("#recTime").textContent = "";
  if (!recorded && !f.elements.audio.files[0])
    f.querySelector("#recStatus").textContent = "";
}
export function forgetDrafts(owner) {
  cancelRecording();
  clearInterval(recordClock);
  recordingPending = false;
  for (const kind of ["letters", "voice"])
    try {
      sessionStorage.removeItem("airwaves.draft." + owner + "." + kind);
    } catch {}
  drafts.clear();
  recorded = null;
}
export function registerSubmission(onSuccess) {
  forms.submitItem = async (f) => {
    const kind = f.dataset.kind,
      data = new FormData(f),
      owner = state.user?.id;
    if (kind === "voice" && recorded) data.set("audio", recorded);
    await api("items/" + kind, data);
    if (state.user?.id !== owner) return;
    drafts.delete(kind);
    window.dispatchEvent(new Event("index-change"));
    try {
      sessionStorage.removeItem(storageName(kind));
    } catch {}
    if (kind === "voice") {
      clearInterval(recordClock);
      recorded = null;
    }
    const showing = f.isConnected;
    if (showing && !calm()) {
      const sending = document.createElement("div");
      sending.className = "posting";
      sending.setAttribute("role", "status");
      sending.innerHTML =
        '<div class="drop"><img class="px-art" src="/art/' +
        (kind === "letters" ? "envelope" : "cover") +
        '.svg" alt=""></div><i class="slot"></i><p>已投递</p>';
      f.replaceWith(sending);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      if (!sending.isConnected) return;
    }
    toast("投稿已送达，等待台主审核。");
    if (showing) onSuccess(kind);
  };
}
