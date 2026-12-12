import { $, actions, button, esc, state, toast } from "./ui.js";
import { applySound, erasePosition, outputVolume, signal } from "./player.js";
import { clearHistory, preferences, saveListener } from "./listener.js";
import { saveLayout } from "./window-manager.js";
import { syncNotices } from "./notices.js";
import { updateStats } from "./desktop.js";

const system = matchMedia("(prefers-color-scheme: dark)");
export function appearance() {
  const root = document.documentElement;
  const dark = preferences.theme === "dark" || preferences.theme === "auto" && system.matches;
  root.classList.toggle("dark",dark);
  root.classList.toggle("calm",preferences.reduce);
  $('meta[name=theme-color]').content = dark ? "#403960" : "#dcd2f0";
}
system.addEventListener?.("change", appearance);
function check(name, label) {
  return `<label><input type="checkbox" data-pref="${name}" ${preferences[name] ? "checked" : ""}>${label}</label>`;
}
function select(name, label, options) {
  return `<label>${label} <select data-pref="${name}">${options.map(([k,v]) =>
    `<option value="${k}" ${preferences[name]===k ? "selected" : ""}>${v}</option>`).join("")}</select></label>`;
}
export function settings() {
  const user = state.user;
  return `<div class="reader preferences">
    <section><h3>外观</h3>${select("theme","主题",[["light","明亮"],["dark","暗色"],["auto","跟随系统"]])}</section>
    <section><h3>音频</h3><label>播放音量 <input type="range" data-volume min="0" max="1" step=".01" value="${outputVolume()}"></label>
    ${select("rate","语速",[.75,1,1.25,1.5,2].map(k=>[k,k+"×"]))}
    ${check("resume","记住续播位置")}${check("loop","单曲循环")}</section>
    <section><h3>通知</h3>${check("releases","节目更新")}${check("broadcasts","直播")}${check("replies","投稿审核与回复")}</section>
    <section><h3>桌面</h3>${check("remember","记住窗口布局")}${check("reduce","减少动画")}${button("恢复默认桌面布局","resetLayout")}</section>
    <section><h3>隐私</h3>${button("清除本机收听历史","clearHistory")}</section>
    <section><h3>账户</h3>${user ? esc(user.name) + " @" + esc(user.handle) + (user.admin ? " · 台主 " : " ") + button("退出登录","logout")
      : state.loginReady ? button("用 X 登录","beginXLogin") : "访客 · X 登录暂未开放"}</section>
    </div>`;
}
document.addEventListener("change", ({target}) => {
  const name = target.dataset.pref;
  if (!name) return;
  preferences[name] = target.type === "checkbox" ? target.checked : name === "rate" ? Number(target.value) : target.value;
  if (!saveListener()) toast("无法保存到本机");
  if (name === "remember") saveLayout();
  appearance();
  applySound();
  syncNotices();
  signal();
});
actions.clearHistory = () => {
  if (!confirm("清除本机当前账户的收听进度与累计统计？磁带收藏和稍后再听会保留。")) return;
  erasePosition();
  toast(clearHistory() ? "收听历史已清除" : "无法清除本机记录");
  updateStats();
  signal();
};
