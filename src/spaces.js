import { showCategories } from "./show-categories.js";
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
  const conditions = ["(s.ended IS NOT NULL OR s.expires<=?)"];
  const args = [now()];
  if (!admin) conditions.push("s.listed=1");
  const category = params.get("category");
  if (category) {
    conditions.push("s.category=?");
    args.push(category);
  }
  const search = string(params.get("q"), 120);
  if (search) {
    conditions.push("(instr(lower(s.title),lower(?)) OR instr(lower(s.description),lower(?)))");
    args.push(search, search);
  }
  return pageRows(e, params, `SELECT s.id,s.title,s.description,s.started,
    coalesce(s.ended,s.expires) ended,s.listed,s.replay,s.category,
    ${admin ? "s.recording_id" : "i.id AS recording_id"},i.duration,i.cover
    FROM shows s LEFT JOIN items i ON i.id=s.recording_id AND i.kind='podcast'
    AND i.status='accepted' AND i.media IS NOT NULL
    WHERE ${conditions.join(" AND ")}`, " ORDER BY s.started DESC,s.id DESC", ...args);
}
export async function manageShow(e, key, data) {
  const at = now();
  if (key && data.action === "archive") {
    const title = data.title === undefined ? null : string(data.title, 120, true);
    const description = data.description === undefined ? null : string(data.description, 1000);
    const replay = data.replay ? spaceLink(data.replay) : "";
    const category = data.category === undefined ? null : string(data.category, 20);
    if (category && !showCategories.includes(category)) fail(400, "分类无效");
    const recording = string(data.recording_id, 120);
    if (recording && !await query(e, "SELECT id FROM items WHERE id=? AND kind='podcast' AND status='accepted' AND media IS NOT NULL", recording).first())
      fail(400, "请选择已公开且含音频的节目");
    const result = await query(e, `UPDATE shows SET title=coalesce(?,title),description=coalesce(?,description),listed=?,replay=?,category=coalesce(?,category),
      recording_id=CASE WHEN ? THEN ? ELSE recording_id END
      WHERE id=? AND (ended IS NOT NULL OR expires<=?)`, title, description, Number(data.listed === true), replay,
      category, Number(data.recording_id !== undefined), recording || null, key, at).run();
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
