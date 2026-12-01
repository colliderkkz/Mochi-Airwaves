import { auth, viewer } from "./auth.js";
import { live, active, Studio, webhook } from "./live.js";
import { list, create, edit, media } from "./items.js";
import { cleanLimits, fail, json, pageRows, query, rows, string } from "./common.js";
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
  if (area === "feed.xml" && r.method === "GET") return feed(e, url);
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
    return json(await list(e, op, false, key ? new URLSearchParams() : url.searchParams, key));
  if (area === "cover" && ["GET", "HEAD"].includes(r.method)) {
    const cover = await query(
      e,
      "SELECT c.image,c.mime FROM covers c JOIN items i ON i.id=c.item WHERE i.id=? AND i.cover=? AND (i.status='accepted' OR ?=1)",
      op,
      url.pathname,
      Number(!!u?.admin),
    ).first();
    if (!cover) fail(404, "封面不存在");
    return new Response(r.method === "HEAD" ? null : new Uint8Array(cover.image), {
      headers: {
        "Content-Type": cover.mime,
        "Cache-Control": "private,no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  if (area === "live" && (u || (op === "count" && r.method === "GET")))
    return live(r, e, u, op);
  if (!u) fail(401, "请先使用 X 账号登录");
  if (area === "mine" && r.method === "GET")
    return json(
      await pageRows(
        e,
        url.searchParams,
        "SELECT id,kind,title,body,status,reply,created FROM items WHERE owner=? AND kind!='podcast'",
        " ORDER BY created DESC,id DESC",
        u.id,
      ),
    );
  if (area === "mine" && r.method === "POST") {
    const result = await query(
      e,
      "UPDATE items SET status='withdrawn',owner_withdrawn=1 WHERE id=? AND owner=? AND kind!='podcast'",
      op,
      u.id,
    ).run();
    if (!result.meta.changes) fail(404, "投稿不存在");
    return json({ ok: true });
  }
  if (area === "items" && r.method === "POST") return create(r, e, u, op);
  if (
    (area === "media" && ["GET", "HEAD"].includes(r.method)) ||
    (["begin", "finish"].includes(area) && r.method === "POST")
  )
    return media(r, e, u, op, area);
  if (area !== "admin") fail(404, "入口不存在");
  if (!u.admin) fail(403, "需要管理员权限");
  if (r.method === "GET") {
    if (op === "items") return json(await list(e, key, true, url.searchParams));
    if (op === "users")
      return json(
        await pageRows(e, url.searchParams, "SELECT * FROM users", " ORDER BY name,id"),
      );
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
async function feed(e, url) {
  const settings = await query(e, "SELECT name,intro FROM settings").first();
  const episodes = await rows(
    e,
    "SELECT id,title,body,published FROM items WHERE kind='podcast' AND status='accepted' ORDER BY published DESC,id DESC LIMIT 100",
  );
  const xml = (value) =>
    String(value ?? "")
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  const link = xml(url.origin + "/podcast");
  const entries = episodes.map((x) => {
    const permalink = link + "?item=" + encodeURIComponent(x.id);
    return `<item><title>${xml(x.title)}</title><link>${permalink}</link><guid>${permalink}</guid><pubDate>${new Date(x.published * 1000).toUTCString()}</pubDate><description>${xml(x.body)}</description></item>`;
  });
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${xml(settings.name)}</title><link>${link}</link><description>${xml(settings.intro)}</description>${entries.join("")}</channel></rss>`,
    {
      headers: {
        "Content-Type": "application/rss+xml; charset=utf-8",
        "Cache-Control": "no-cache",
      },
    },
  );
}
export default {
  async scheduled(event, env) {
    await cleanLimits(env);
  },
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
