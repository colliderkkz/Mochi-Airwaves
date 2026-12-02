import { fail, id, json, now, pageRows, query, string } from "./common.js";

function spaceLink(value) {
  const raw = string(value, 1000, true);
  const match = /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/i\/spaces\/([A-Za-z0-9]{1,64})\/?(?:\?[^#\s]*)?$/.exec(raw);
  if (!match) fail(400, "请输入有效的 X Space HTTPS 链接");
  return "https://x.com/i/spaces/" + match[1];
}
export function active(e) {
  return query(e, "SELECT id,title,description,space_url,started,expires FROM shows WHERE ended IS NULL AND (expires IS NULL OR expires>?)", now()).first();
}
export function archive(e, params, admin) {
  params.set("page", params.get("page") || "1");
  return pageRows(e, params, "SELECT id,title,description,started,coalesce(ended,expires) ended,listed,replay FROM shows WHERE (ended IS NOT NULL OR expires<=?)" + (admin ? "" : " AND listed=1"), " ORDER BY started DESC,id DESC", now());
}
export async function manageShow(e, key, data) {
  const at = now();
  if (key && data.action === "archive") {
    const replay = data.replay ? spaceLink(data.replay) : "";
    const result = await query(e, "UPDATE shows SET listed=?,replay=? WHERE id=? AND (ended IS NOT NULL OR expires<=?)", Number(data.listed === true), replay, key, at).run();
    if (!result.meta.changes) fail(409, "档案不存在或尚在播出");
  } else if (key && data.action === "end") {
    const result = await query(e, "UPDATE shows SET ended=? WHERE id=? AND ended IS NULL AND (expires IS NULL OR expires>?)", at, key, at).run();
    if (!result.meta.changes) fail(409, "这场直播已结束");
  } else {
    const title = string(data.title, 120, true), description = string(data.description, 1000);
    const url = spaceLink(data.space_url), expires = data.expires ?? null;
    if (expires !== null && (!Number.isSafeInteger(expires) || expires <= at || expires > 253402300799))
      fail(400, "预计结束时间须晚于现在");
    if (key) {
      const result = await query(e, "UPDATE shows SET title=?,description=?,space_url=?,expires=? WHERE id=? AND ended IS NULL AND (expires IS NULL OR expires>?)", title, description, url, expires, key, at).run();
      if (!result.meta.changes) fail(409, "这场直播已结束");
    } else {
      key = id();
      const [,insert] = await e.DB.batch([
        query(e, "UPDATE shows SET ended=expires WHERE ended IS NULL AND expires<=?", at),
        query(e, "INSERT INTO shows(id,title,description,space_url,started,expires) SELECT ?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM shows WHERE ended IS NULL)", key,title,description,url,at,expires),
      ]);
      if (!insert.meta.changes) fail(409, "请先结束当前直播");
    }
  }
  return json({ id: key });
}
