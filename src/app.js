import "./style.css";
import { appearance, settings } from "./settings.js";
import { renderNotices, syncNotices } from "./notices.js";
import { cabinet } from "./cabinet.js";
import {
  $,
  actions,
  api,
  button,
  beginXLogin,
  esc,
  forms,
  go,
  login,
  loginReturn,
  state,
  toast,
} from "./ui.js";
import {
  activeApp,
  boot,
  client,
  fitProfile,
  hasApp,
  openApp,
  shell,
} from "./window-manager.js";
import { loadQueue, radioPane, profilePane, updateStats } from "./desktop.js";
import { inbox, podcast, liveArchive } from "./channels.js";
import {
  draftForm,
  forgetDrafts,
  registerSubmission,
  releaseMic,
} from "./submissions.js";
import { loadListener } from "./listener.js";
import { applySound, signal, stop } from "./player.js";
import { admin } from "./admin.js";
import "./listener.css";

const locations = new Map(),
  revisions = new Map();
let started = false,
  stationRequest = 0,
  expiry,
  adminQueue = Promise.resolve();
const publicApps = new Set(["home", "letters", "voice", "podcast", "admin"]);
const root = (id) => (id === "home" || !publicApps.has(id) ? "/" : "/" + id);
const address = (id) => locations.get(id) || root(id);
const routeUrl = (id) => new URL(address(id), location.origin);
function reflect(id) {
  const href = address(id);
  if (location.pathname + location.search !== href || history.state?.app !== id)
    history.replaceState({ app: id }, "", href);
  document.body.dataset.page = id;
}
function setView(id, href) {
  locations.set(id, href);
  if (activeApp() === id) reflect(id);
  if (client(id)) return renderPane(id);
}
function visitLocation() {
  const route = location.pathname + location.search,
    id = history.state?.app || location.pathname.split("/")[1] || "home";
  if (!hasApp(id)) return go("/");
  const mounted = !!client(id);
  locations.set(id, route);
  openApp(id);
  if (mounted) renderPane(id);
}
function navigateIcon(id) {
  const href = address(id);
  if (location.pathname + location.search !== href)
    history.pushState({ app: id }, "", href);
  openApp(id);
}
function systemPane(id) {
  if (id === "settings") return settings();
  return (
    '<div class="reader"><h2>帮助与说明</h2><p>' +
    esc(state.settings.intro) +
    "</p><p>" +
    esc(state.settings.notice) +
    "</p><p>拖动标题栏移动窗口，拖动边缘调整大小。双击标题栏可以最大化或还原。</p></div>"
  );
}
async function content(id, url) {
  if (id === "home")
    return url.searchParams.has("archive") ? liveArchive(url) : radioPane();
  if (id === "profile") {
    if (url.searchParams.has("cabinet") && state.user) return cabinet();
    if (url.searchParams.has("account") && state.user)
      return (
        '<div class="reader">' +
        button("‹ 返回档案", "showStats") +
        "<h2>" +
        esc(state.user.name) +
        '</h2><p><a target="_blank" rel="noopener noreferrer" href="https://x.com/' +
        encodeURIComponent(state.user.handle) + '">@' + esc(state.user.handle) + '</a>' +
        '</p><a href="/letters?view=mine">我的来信</a> · <a href="/voice?view=mine">我的语音</a><p>' +
        button("退出登录", "logout") +
        "</p></div>"
      );
    return profilePane();
  }
  if (id === "podcast") return podcast(url);
  if (id === "voice" || id === "letters") return inbox(id, url);
  if (id === "admin") {
    // The review/edit actions share the currently loaded admin list.
    const job = adminQueue.then(() => admin(url));
    adminQueue = job.catch(() => {});
    return '<div class="document">' + (await job) + "</div>";
  }
  return systemPane(id);
}
async function renderPane(id) {
  const pane = client(id);
  if (!pane) return;
  const token = (revisions.get(id) || 0) + 1;
  revisions.set(id, token);
  const url = routeUrl(id);
  pane.setAttribute("aria-busy", "true");
  try {
    const html = await content(id, url);
    if (revisions.get(id) !== token || client(id) !== pane) return;
    const scroll = pane.querySelector(".cabinet") && pane.scrollTop;
    pane.innerHTML = html;
    if (id === "profile") fitProfile(!!pane.querySelector(".cabinet"));
    const slot = pane.querySelector("[data-draft-slot]");
    if (slot) slot.append(draftForm(id));
    pane.scrollTop = scroll && pane.querySelector(".cabinet") ? scroll : 0;
    signal();
    if (id === "profile") updateStats();
  } catch (err) {
    if (revisions.get(id) === token && client(id) === pane)
      pane.innerHTML =
        '<div class="reader" role="alert">' +
        esc(err.message) +
        " " +
        button("重新连接", "retry", id) +
        "</div>";
  } finally {
    if (revisions.get(id) === token) pane.removeAttribute("aria-busy");
  }
}
function closePane(id) {
  revisions.set(id, (revisions.get(id) || 0) + 1);
  locations.delete(id);
  if (id === "voice") releaseMic();
}
actions.login = (target) => login(target || undefined);
actions.dismissLogin = () => $("#dialog").close();
actions.beginXLogin = (target) => beginXLogin(target || undefined);
actions.radioWindow = () => {
  if (routeUrl("home").searchParams.has("archive")) return go("/");
  openApp("home");
};
actions.openAdmin = () => navigateIcon("admin");
actions.openChannel = navigateIcon;
actions.account = () =>
  state.user ? setView("profile", "/?account=1") : beginXLogin("/?account=1");
actions.cabinet = () => setView("profile", "/?cabinet=1");
actions.showStats = () => setView("profile", "/");
actions.retry = (id) => renderPane(id);
actions.logout = async () => {
  await api("auth/logout", {});
  forgetDrafts(state.user?.id);
  await stop();
  location.assign("/");
};
actions.withdraw = async (id, node) => {
  if (!confirm("撤回这份投稿？撤回后将无法再次公开。")) return;
  const owner = node.closest("[data-win]").dataset.win;
  await api("mine/" + encodeURIComponent(id), {});
  window.dispatchEvent(new Event("index-change"));
  await renderPane(owner);
};
registerSubmission((id) => setView(id, "/" + id + "?view=mine"));
actions.page = (page, node) => {
  const id = node.closest("[data-win]").dataset.win,
    url = routeUrl(id);
  url.searchParams.set("page", page);
  go(url.pathname + url.search);
};
$("#dialog .close").onclick = () => $("#dialog").close();
document.addEventListener("click", async (e) => {
  const a = e.target.closest("a");
  if (
    a &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.shiftKey &&
    a.origin === location.origin &&
    !a.target &&
    !a.pathname.startsWith("/api/")
  ) {
    e.preventDefault();
    if (a.dataset.open) return navigateIcon(a.dataset.open);
    if (
      a.search.includes("view=") &&
      ["mine", "compose"].includes(new URL(a.href).searchParams.get("view")) &&
      !state.user
    )
      return login(a.pathname + a.search);
    return go(a.pathname + a.search);
  }
  const b = e.target.closest("[data-action]");
  if (!b) return;
  e.preventDefault();
  b.disabled = true;
  try {
    await actions[b.dataset.action]?.(b.dataset.value, b);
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
  if (f.dataset.sending) return;
  f.dataset.sending = "1";
  if (e.submitter) e.submitter.disabled = true;
  try {
    await forms[f.dataset.form](f);
  } catch (err) {
    toast(err.message);
  } finally {
    delete f.dataset.sending;
    if (e.submitter) e.submitter.disabled = false;
  }
});
window.addEventListener("popstate", visitLocation);
window.addEventListener("admin-change", () => renderPane("admin"));
function updateLive() {
  signal();
  if (client("home") && !routeUrl("home").searchParams.has("archive"))
    renderPane("home");
}
function scheduleExpiry() {
  clearTimeout(expiry);
  const live = state.live;
  if (!live?.expires) return;
  expiry = setTimeout(
    () => {
      if (Date.now() < live.expires * 1000) return scheduleExpiry();
      state.live = null;
      syncNotices();
      updateLive();
      if (
        client("admin") &&
        routeUrl("admin").searchParams.get("tab") === "live"
      )
        renderPane("admin");
    },
    Math.max(0, Math.min(2147483647, live.expires * 1000 - Date.now())),
  );
}
function offline() {
  Object.assign($("#connection"), {
    hidden: false,
    textContent: "连接中断，网络恢复后将重新连接。",
  });
}
let indexedAt = 0, pendingStation = false;
async function refresh(force = false) {
  if (force !== true && pendingStation) return;
  const request = ++stationRequest;
  pendingStation = true;
  try {
    const index = force === true || Date.now() - indexedAt > 300000 && !document.hidden || !started;
    const next = await api("station", undefined, index ? { "X-Station-Index": "1" } : undefined);
    if (request !== stationRequest) return;
    const previousOwner = state.user?.id,
      identity = previousOwner !== next.user?.id;
    const changedLive =
      JSON.stringify(state.live) !== JSON.stringify(next.live);
    const changedSettings =
      JSON.stringify(state.settings) !== JSON.stringify(next.settings);
    const changedLogin = state.loginReady !== next.loginReady;
    const changedUser =
      JSON.stringify(state.user) !== JSON.stringify(next.user);
    if (started && identity) {
      forgetDrafts(previousOwner);
      stop();
      location.replace("/");
      return;
    }
    const newCatalog = next.catalog && JSON.stringify(next.catalog) !== JSON.stringify(state.catalog);
    const newMail = next.mine && JSON.stringify(next.mine) !== JSON.stringify(state.mine);
    Object.assign(state, next);
    if (!started) {
      loadListener(state.user?.id);
      applySound();
      appearance();
    }
    if (next.catalog) {
      indexedAt = Date.now();
      if (newCatalog) loadQueue();
    }
    scheduleExpiry();
    $("#connection").hidden = true;
    if (!started) {
      started = true;
      const returned = loginReturn();
      if (returned) history.replaceState(null, "", returned.view);
      const target = location.pathname + location.search;
      const targetApp = ["/?account=1", "/?cabinet=1"].includes(target) ? "profile" : location.pathname.split("/")[1] || "home";
      const explicit = target !== "/" && hasApp(targetApp);
      if (explicit) locations.set(targetApp, target);
      boot({ open: renderPane, close: closePane, focus: reflect });
      syncNotices();
      if (explicit) openApp(targetApp);
      reflect(activeApp());
      if (returned) {
        const messages = {
          ok: "已登录 @" + (state.user?.handle || ""),
          cancelled: "已取消 X 登录。",
          expired: "本次授权已过期，请重新登录。",
          failed: "未能完成 X 登录，请稍后重试。",
          unavailable: "电台暂未开放 X 登录。",
        };
        if (["ok", "cancelled"].includes(returned.result)) toast(messages[returned.result]);
        else login(returned.to, messages[returned.result]);
      }
      return;
    }
    if (changedLive || newMail || newCatalog) syncNotices();
    if (newCatalog) {
      signal();
      if (client("podcast") && !routeUrl("podcast").searchParams.has("item")) renderPane("podcast");
    }
    if (changedUser) {
      if (!state.user?.admin && client("admin")) actions.windowCommand("admin/close");
      if (!state.user?.admin && $("#dialog.archive-editor[open]")) $("#dialog").close();
      refreshArchive();
    }
    if (changedSettings || changedUser || changedLogin) shell();
    if ((changedUser || changedLogin) && client("settings")) renderPane("settings");
    const prompt = $("#dialog[open] [data-login-target]");
    if (prompt && state.user) $("#dialog").close();
    else if (prompt && changedLogin) login(prompt.dataset.loginTarget);
    if (changedLive || changedSettings) updateLive();
    if ((changedUser || changedLogin || newCatalog || newMail) && client("profile")) renderPane("profile");
    for (const b of document.querySelectorAll("[data-action=retry]"))
      renderPane(b.dataset.value);
  } catch {
    offline();
  } finally {
    if (request === stationRequest) pendingStation = false;
  }
}
window.addEventListener("storage", event => {
  if (!started || event.key !== "airwaves.listener." + (state.user?.id || "guest")) return;
  loadListener(state.user?.id);
  appearance();
  applySound();
  renderNotices();
  signal();
  updateStats();
});
window.addEventListener("index-change", () => refresh(true));
window.addEventListener("online", () => refresh(true));
window.addEventListener("offline", offline);
function refreshArchive() {
  if (client("home") && routeUrl("home").searchParams.has("archive")) renderPane("home");
}
window.addEventListener("archive-change", refreshArchive);
window.addEventListener("station-change", async () => {
  const revision = revisions.get("admin");
  await refresh(true);
  if (revision === revisions.get("admin")) await renderPane("admin");
});
await refresh();
setInterval(refresh, 10000);
