import { auth, viewer } from "./auth.js";
import { live, active, Studio, webhook } from "./live.js";
import { list, create, edit, media } from "./items.js";
import { fail, json, query, rows, string } from "./common.js";
export { Studio };
async function route(r, e) {
  const url = new URL(r.url),
    [, api, area, op, key] = url.pathname.split("/");
  if (api !== "api") {
    if (!["admin", "podcast", "live", "letters", "voice"].includes(api))
      return new Response("Not found", { status: 404 });
    const user = await viewer(r, e);
    if (api === "admin" && !user)
      return new Response(null, {
        status: 302,
        headers: { Location: "/", "Cache-Control": "private, no-store" },
      });
    if (api === "admin" && !user.admin) fail(403, "需要管理员权限");
    const page = await e.ASSETS.fetch(new Request(new URL("/", url), r));
    const response = new Response(page.body, page);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  if (area === "webhook" && op === "livekit") return webhook(r, e);
  if (
    (!["GET", "HEAD"].includes(r.method) || r.headers.has("Upgrade")) &&
    r.headers.get("Origin") !== url.origin
  )
    fail(403, "请求来源无效");
  if (area === "auth") return auth(r, e, op);
  const u = await viewer(r, e);
  if (area === "station")
    return json({
      settings: await query(e, "SELECT * FROM settings").first(),
      live: await active(e),
      user: u,
      loginReady: !!(e.X_CLIENT_ID && e.X_CLIENT_SECRET),
    });
  if (area === "items" && r.method === "GET")
    return json(await list(e, op, false));
  if (area === "live" && (u || (op === "count" && r.method === "GET")))
    return live(r, e, u, op);
  if (!u) fail(401, "请先使用 X 账号登录");
  if (area === "items" && r.method === "POST") return create(r, e, u, op);
  if (
    (area === "media" && ["GET", "HEAD"].includes(r.method)) ||
    (["begin", "finish"].includes(area) && r.method === "POST")
  )
    return media(r, e, u, op, area);
  if (area !== "admin") fail(404, "入口不存在");
  if (!u.admin) fail(403, "需要管理员权限");
  if (r.method === "GET") {
    if (op === "items") return json(await list(e, key, true));
    if (op === "users")
      return json(await rows(e, "SELECT * FROM users ORDER BY name"));
    if (op === "stats")
      return json(
        await query(
          e,
          `SELECT (SELECT COUNT(*) FROM users) users,(SELECT COUNT(*) FROM items WHERE kind!='podcast') submissions,(SELECT COUNT(*) FROM items WHERE status='pending') pending,(SELECT COUNT(*) FROM plays JOIN items ON items.id=item WHERE kind='podcast') podcasts,(SELECT COUNT(*) FROM plays JOIN items ON items.id=item WHERE kind='voice') voices,(SELECT COUNT(DISTINCT user) FROM plays) listeners,(SELECT COUNT(*) FROM audience) liveListeners,(SELECT coalesce(max(peak),0) FROM shows) peak`,
        ).first(),
      );
  }
  if (r.method === "POST") {
    const data = await r.json();
    if (op === "items") return edit(e, u, key, data);
    if (op === "settings")
      await query(
        e,
        "UPDATE settings SET name=?,intro=?,notice=?",
        string(data.name, 50, true),
        string(data.intro, 250, true),
        string(data.notice, 350),
      ).run();
    else if (op === "users")
      await query(
        e,
        "UPDATE users SET muted=?,restricted=? WHERE id=?",
        Number(!!data.muted),
        Number(!!data.restricted),
        key,
      ).run();
    else fail(404, "入口不存在");
    return json({ ok: true });
  }
  fail(404, "入口不存在");
}
export default {
  async fetch(r, e) {
    try {
      return await route(r, e);
    } catch (err) {
      if (!err.status) console.error(err.name, err.message);
      return json(
        { error: err.status ? err.message : "服务暂时不可用，请稍后重试" },
        err.status || 500,
      );
    }
  },
};
