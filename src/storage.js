import { fail, id, now, query, rows } from "./common.js";

const unavailable = () => fail(503, "媒体服务休眠、额度不足或暂不可用，请稍后再试。文字频道仍可使用。");

async function storageRequest(e, path, method, options = {}) {
  const origin = e.SUPABASE_URL;
  const localFixture = import.meta.env?.DEV && /^http:\/\/127\.0\.0\.1:(5173|5179|5180)$/.test(origin);
  if (!e.SUPABASE_SERVICE_ROLE_KEY || (!localFixture && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(origin))) unavailable();
  const url = origin + "/storage/v1/" + path;
  const response = await fetch(url, {
    ...options, method, redirect: "manual",
    headers: { apikey: e.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + e.SUPABASE_SERVICE_ROLE_KEY, ...options.headers },
  }).catch(err => { console.warn("Storage connection", err.name); unavailable(); });
  if (!response.ok) {
    console.warn("Storage response", method, response.status);
    // Supabase also represents missing objects as HTTP 400 with a JSON statusCode.
    if (method !== "POST" && (response.status === 404 ||
        response.status === 400 && String((await response.json().catch(() => ({}))).statusCode) === "404")) return null;
    unavailable();
  }
  return response;
}

function objectRequest(e, key, method, options) {
  const path = method === "GET" || method === "HEAD" ? "object/authenticated" : "object";
  return storageRequest(e, path + "/mochi-private/" + encodeURIComponent(key), method, options);
}

export async function uploadObject(e, data, mime) {
  const bucket = await storageRequest(e, "bucket/mochi-private", "GET");
  if (!bucket || (await bucket.json()).public !== false) fail(503, "私有媒体桶尚未就绪，上传已暂停");
  const key = id();
  try {
    await query(e, "INSERT INTO media_objects VALUES(?,?,?,?)", key, data.byteLength, mime, now()).run();
  } catch (err) {
    if (String(err.message).includes("media capacity")) fail(507, "媒体空间已满，请稍后再投稿");
    throw err;
  }
  // An ambiguous upstream write keeps its reservation until reconciliation.
  await objectRequest(e, key, "POST", { headers: { "Content-Type": mime }, body: data });
  return key;
}

export async function cleanObjects(e) {
  const stale = await rows(e, `SELECT key FROM media_objects m WHERE created<? AND
    NOT EXISTS(SELECT 1 FROM items WHERE media=m.key) AND
    NOT EXISTS(SELECT 1 FROM items WHERE cover_key=m.key) ORDER BY created LIMIT 10`, now() - 3600);
  for (const { key } of stale) {
    await objectRequest(e, key, "DELETE");
    await query(e, "DELETE FROM media_objects WHERE key=?", key).run();
  }
}

export async function readObject(r, e, key, mime) {
  const meta = await query(e, "SELECT bytes FROM media_objects WHERE key=?", key).first();
  if (!meta) fail(404, "媒体尚未导入或已删除");
  const size = meta.bytes;
  const headers = { "Content-Type": mime, "Accept-Ranges": "bytes", "Cache-Control": "private,no-store", "X-Content-Type-Options": "nosniff" };
  let start = 0, end = size - 1;
  const range = r.headers.get("Range");
  if (range !== null) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match && (match[1] || match[2])) {
      start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
      if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
    } else start = size;
    if (start > end) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": "bytes */" + size } });
    headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  }
  const length = end - start + 1;
  headers["Content-Length"] = String(length);
  if (r.method === "HEAD") {
    const head = await objectRequest(e, key, "HEAD");
    if (!head) fail(404, "媒体不存在");
    if (head.status !== 200 || head.headers.get("Content-Length") !== String(size)) unavailable();
    return new Response(null, { status: range ? 206 : 200, headers });
  }
  const period = new Date().toISOString().slice(0, 7);
  const usage = await query(e, `INSERT INTO media_usage VALUES(?,?) ON CONFLICT(period) DO UPDATE
    SET bytes=bytes+excluded.bytes WHERE bytes+excluded.bytes<=4000000000 RETURNING bytes`, period, length).first();
  if (!usage) fail(503, "本月媒体流量已用完，文字频道仍可使用");
  const response = await objectRequest(e, key, "GET", { headers: range ? { Range: `bytes=${start}-${end}` } : {} });
  if (!response) fail(404, "媒体不存在");
  if (response.status !== (range ? 206 : 200) || response.headers.get("Content-Length") !== String(length) ||
      (range && response.headers.get("Content-Range") !== headers["Content-Range"])) {
    await response.body?.cancel();
    unavailable();
  }
  return new Response(response.body, { status: response.status, headers });
}
