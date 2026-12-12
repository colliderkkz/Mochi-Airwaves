import { cleanObjects, readObject } from "./storage.js";
import { hash, auth, viewer, loginReady } from "./auth.js";
import { active, archive, manageShow } from "./spaces.js";
import { list, create, edit, media } from "./items.js";
import { cleanLimits, fail, json, now, pageRows, query, rows, string } from "./common.js";

async function route(r, e) {
  const url = new URL(r.url),
    [, api, area, op, key] = url.pathname.split("/");
  if (api === "live") return new Response(null, {status:302, headers:{Location:"/", "Cache-Control":"no-store"}});
  if (api !== "api") {
    if (!["admin", "podcast", "letters", "voice"].includes(api))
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
  if (!(await e.API_LIMIT.limit({ key: "mochi-airwaves:" + (r.headers.get("CF-Connecting-IP") || "local") })).success)
    fail(429, "请求频繁，请稍后再试");
  if (
    (!["GET", "HEAD"].includes(r.method) || r.headers.has("Upgrade")) &&
    r.headers.get("Origin") !== url.origin
  )
    fail(403, "请求来源无效");
  if (area === "feed.xml" && r.method === "GET") return feed(e, url);
  if (area === "auth") return auth(r, e, op);
  const u = await viewer(r, e);
  if (area === "station") {
    // Optional on first load and occasional refresh, never on every live check.
    const extra = {};
    if (r.headers.get("X-Station-Index") === "1") {
      const statements = [
        query(e, `SELECT id,kind,title,cover,duration,published,featured,substr(body,1,320) body
          FROM items WHERE kind='podcast' AND status='accepted' ORDER BY published DESC,id DESC`),
      ];
      if (u) statements.push(query(e, `SELECT id,kind,status,reply,created
        FROM items WHERE owner=? AND kind IN ('letters','voice') ORDER BY created DESC,id DESC`, u.id));
      const [catalog, mine] = await e.DB.batch(statements);
      extra.catalog = catalog.results;
      extra.mine = await Promise.all((mine?.results || []).map(async ({ reply, ...item }) => ({
        ...item, replyTag: reply ? await hash(item.id + reply) : "",
      })));
    }
    return json({
      ...extra,
      settings: await query(e, "SELECT * FROM settings").first(),
      live: await active(e),
      user: u,
      loginReady: loginReady(e),
    });
  }
  if (area === "featured" && r.method === "GET")
    return json(await rows(e, "SELECT id,kind,title,cover,duration,published FROM items WHERE kind='podcast' AND status='accepted' AND featured=1 ORDER BY published DESC,id DESC"));
  if (area === "items" && r.method === "GET")
    return json(await list(e, op, false, key ? new URLSearchParams() : url.searchParams, key));
  if (area === "cover" && ["GET", "HEAD"].includes(r.method)) {
    const cover = await query(
      e,
      "SELECT i.cover_key,coalesce(m.mime,c.mime) mime,c.image FROM items i LEFT JOIN media_objects m ON m.key=i.cover_key LEFT JOIN covers c ON c.item=i.id WHERE i.id=? AND i.cover=? AND (i.status='accepted' OR ?=1)",
      op,
      url.pathname,
      Number(!!u?.admin),
    ).first();
    if (cover?.cover_key) return readObject(r, e, cover.cover_key, cover.mime);
    if (!cover?.image) fail(404, "封面不存在");
    return new Response(r.method === "HEAD" ? null : new Uint8Array(cover.image), {
      headers: {
        "Content-Type": cover.mime,
        "Cache-Control": "private,no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  if (area === "archive" && r.method === "GET") return json(await archive(e, url.searchParams, false));
  if (!u) fail(401, "请先使用 X 账号登录");
  if (area === "mine" && r.method === "GET") {
    const kind = url.searchParams.get("kind");
    if (op) {
      const entry = await query(e, "SELECT id,kind,title,body,status,reply,created FROM items WHERE owner=? AND id=? AND kind!='podcast'", u.id, op).first();
      if (!entry) fail(404, "投稿不存在");
      return json(entry);
    }
    if (kind && !["voice","letters"].includes(kind)) fail(400,"投稿类型无效");
    return json(
      await pageRows(
        e,
        url.searchParams,
        "SELECT id,kind,title,body,status,reply,created FROM items WHERE owner=? AND kind!='podcast'" + (kind ? " AND kind=?" : ""),
        " ORDER BY created DESC,id DESC",
        u.id, ...(kind ? [kind] : []),
      ),
    );
  }
  if (area === "mine" && r.method === "POST") {
    const result = await query(
      e,
      "UPDATE items SET status='withdrawn',owner_withdrawn=1,media=NULL WHERE id=? AND owner=? AND kind!='podcast'",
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
    if (op === "shows" && key) {
      const show = await query(e, `SELECT id,title,description,listed,category,recording_id,replay
        FROM shows WHERE id=? AND (ended IS NOT NULL OR expires<=?)`, key, now()).first();
      if (!show) fail(404, "档案不存在或尚在播出");
      return json(show);
    }
    if (op === "shows") return json(await archive(e, url.searchParams, true));
    if (op === "users")
      return json(
        await pageRows(e, url.searchParams, "SELECT * FROM users", " ORDER BY name,id"),
      );
    if (op === "stats")
      return json(
        await query(
          e,
          `SELECT (SELECT COUNT(*) FROM users) users,(SELECT COUNT(*) FROM items WHERE kind!='podcast') submissions,(SELECT COUNT(*) FROM items WHERE status='pending') pending,(SELECT COUNT(*) FROM plays JOIN items ON items.id=item WHERE kind='podcast') podcasts,(SELECT COUNT(*) FROM plays JOIN items ON items.id=item WHERE kind='voice') voices,(SELECT COUNT(DISTINCT user) FROM plays) listeners`,
        ).first(),
      );
  }
  if (r.method === "POST") {
    const data = await r.json();
    if (op === "featured") {
      if (typeof data.selected !== "boolean") fail(400, "请选择是否在首页展示");
      const result = await query(e, "UPDATE items SET featured=? WHERE id=? AND kind='podcast' AND status='accepted'", Number(data.selected), key).run();
      if (!result.meta.changes) fail(409, "只能选择已发布的播客");
      return json({ ok: true });
    }
    if (op === "shows") return manageShow(e, key, data);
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
        "UPDATE users SET restricted=? WHERE id=?",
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
    await Promise.all([cleanLimits(env), cleanObjects(env)]);
  },
  async fetch(r, e) {
    try {
      return await route(r, e);
    } catch (err) {
      if (/D1_ERROR/.test(err.message)) return json({ error: "数据库暂不可用或免费额度已满，请稍后再试" }, 503);
      if (!err.status) console.error(err.name);
      return json(
        { error: err.status ? err.message : "服务暂时不可用，请稍后重试" },
        err.status || 500,
      );
    }
  },
};
