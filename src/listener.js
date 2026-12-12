// The original listener record retains the first visit and accumulated seconds.
export const preferences = {};
export const listener = {};
const defaults = {
  volume: .65, muted: false, resume: true, loop: false, rate: 1,
  theme: "light", remember: true, reduce: false, view: "tapes", sort: "saved",
  releases: true, broadcasts: true, replies: true,
};
let key, storage, lastSave = 0;
export function loadListener(owner, store) {
  key = "airwaves.listener." + (owner || "guest");
  let saved;
  try {
    storage = store || localStorage;
    saved = JSON.parse(storage.getItem(key));
  } catch {}
  Object.assign(preferences, defaults, saved?.preferences);
  if (!(preferences.volume >= 0 && preferences.volume <= 1)) preferences.volume = defaults.volume;
  if (![.75, 1, 1.25, 1.5, 2].includes(preferences.rate)) preferences.rate = defaults.rate;
  Object.assign(listener, {
    first: saved?.first || Date.now(), seconds: saved?.seconds || 0,
    items: saved?.items || [], history: saved?.history || {},
    favorites: saved?.favorites || {}, later: saved?.later || {},
    read: saved?.read || {}, observed: saved?.observed || {},
    preferences,
  });
  if (!saved) saveListener();
}
export function saveListener() {
  if (!key) return;
  try {
    storage.setItem(key, JSON.stringify(listener));
    lastSave = Date.now();
    return true;
  } catch { return false; }
}
export function checkpoint(id, position, duration, ended = false, flush = false) {
  if (!id || !Number.isFinite(duration) || duration <= 0 || !(position > 0)) return;
  listener.history[id] = {
    position: Math.min(position, duration), duration, at: Date.now(),
    done: ended || position >= duration,
  };
  if (flush || Date.now() - lastSave > 5000) saveListener();
}
export function resumeAt(id) {
  const entry = listener.history[id];
  return preferences.resume && !entry?.done ? entry?.position || 0 : 0;
}
export function clearHistory() {
  listener.history = {};
  listener.seconds = 0;
  listener.items = [];
  return saveListener();
}
export function shelf(episodes, tab, order = preferences.sort) {
  const { history, favorites, later } = listener;
  const saved = tab === "later" ? later : favorites;
  const value = x => {
    const h = history[x.id];
    if (order === "published") return x.published;
    if (order === "status") return !h ? 1 : h.done ? 0 : 2;
    return ["favorites", "later"].includes(tab) ? saved[x.id] : h.at;
  };
  return episodes.filter(({id}) => {
    const h = history[id];
    if (tab === "recent") return !!h;
    if (tab === "done") return h?.done;
    if (tab === "continue") return h && !h.done;
    return saved[id];
  }).sort((a,b) => value(b) - value(a) || b.published - a.published);
}
