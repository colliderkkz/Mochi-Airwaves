import { parseBuffer } from "music-metadata";
import { fail, id, json, now, policy, query, rate, pageRows, string } from "./common.js";
const kinds = ["letters", "voice", "podcast"];
const published = "i.status='accepted'";
export async function list(e, kind, admin, params, key) {
  if (!kinds.includes(kind)) fail(400, "未知频道");
  const category = params.get("category");
  const entries = await pageRows(
    e,
    params,
    `SELECT i.id,i.kind,i.title,i.body,i.category,i.reply,i.duration,i.created,i.published,i.cover,
    CASE WHEN i.anon=1 THEN '匿名' ELSE u.name END AS author,
    (SELECT COUNT(*) FROM plays WHERE item=i.id) plays
    ${admin ? ",i.owner,u.handle,i.status,i.anon" : ""} FROM items i JOIN users u ON u.id=i.owner
    WHERE i.kind=? ${admin ? "" : "AND " + published} ${key ? "AND i.id=?" : ""} ${category ? "AND i.category=?" : ""}`,
    " ORDER BY " +
      (admin ? "(i.status='pending') DESC," : "") +
      "COALESCE(i.published,i.created) DESC,i.id DESC",
    kind,
    ...(key ? [key] : []),
    ...(category ? [category] : []),
  );
  if (!key) return entries;
  if (!entries[0]) fail(404, "内容尚未公开或已撤回");
  return entries[0];
}
async function audioFile(file, kind) {
  const voice = kind === "voice";
  if (
    !(file instanceof File) ||
    !file.size ||
    file.size > (voice ? policy.voiceBytes : policy.podcastBytes)
  )
    fail(400, "音频为空或超过容量限制");
  const data = new Uint8Array(await file.arrayBuffer());
  let metadata;
  try {
    metadata = await parseBuffer(data, undefined, {
      duration: true,
      skipCovers: true,
    });
  } catch {
    fail(400, "无法解析音频");
  }
  const duration = metadata.format.duration,
    container = metadata.format.container;
  const mime = {
    WAVE: "audio/wav",
    MPEG: "audio/mpeg",
    FLAC: "audio/flac",
    Ogg: "audio/ogg",
  }[container];
  if (
    !mime ||
    !Number.isFinite(duration) ||
    duration <= 0 ||
    duration > (voice ? policy.voiceSeconds : policy.podcastSeconds)
  )
    fail(400, "支持 WAV、MP3、FLAC 或 Ogg，请检查文件和时长");
  if (
    container === "WAVE" &&
    new DataView(data.buffer).getUint32(4, true) + 8 > data.length
  )
    fail(400, "WAV 文件不完整");
  return { data, duration, mime };
}
export async function create(r, e, u, kind) {
  if (!kinds.includes(kind)) fail(400, "未知频道");
  if ((kind === "podcast" && !u.admin) || (kind !== "podcast" && u.restricted))
    fail(403, "当前账号无法提交");
  await rate(e, u.id, "submit", 10);
  const maxSize =
    (kind === "letters"
      ? 0
      : kind === "voice"
        ? policy.voiceBytes
        : policy.podcastBytes) + 65536;
  if (!r.body || Number(r.headers.get("content-length")) > maxSize)
    fail(413, "表单超过容量限制");
  let bytes = 0;
  const bounded = r.body.pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        if (bytes > maxSize) fail(413, "表单超过容量限制");
        controller.enqueue(chunk);
      },
    }),
  );
  let form;
  try {
    form = await new Response(bounded, {
      headers: { "Content-Type": r.headers.get("content-type") || "" },
    }).formData();
  } catch {
    fail(bytes > maxSize ? 413 : 400, "表单无效或超过容量限制");
  }
  const g = (k) => form.get(k);
  const title = string(g("title"), 150, kind === "podcast"),
    body = string(g("body"), 5000, kind === "letters"),
    category = string(g("category"), 10);
  if (kind === "letters" && !["碎碎念", "答疑解惑"].includes(category))
    fail(400, "请选择投稿分类");
  const key = id(),
    audio = kind === "letters" ? null : await audioFile(g("audio"), kind);
  if (audio)
    await e.MEDIA.put(key, audio.data, {
      httpMetadata: { contentType: audio.mime },
    });
  try {
    await query(
      e,
      "INSERT INTO items(id,kind,owner,anon,status,category,title,body,media,mime,duration,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
      key,
      kind,
      u.id,
      Number(g("anonymous") === "on"),
      kind === "podcast" ? "draft" : "pending",
      category,
      title,
      body,
      audio ? key : null,
      audio?.mime || "",
      audio?.duration || 0,
      now(),
    ).run();
  } catch (err) {
    if (audio) await e.MEDIA.delete(key);
    throw err;
  }
  return json({ id: key }, 201);
}
export async function edit(e, u, key, data) {
  if (!u.admin) fail(403, "需要管理员权限");
  const item = await query(e, "SELECT * FROM items WHERE id=?", key).first();
  if (!item) fail(404, "内容不存在");
  if (data.remove) {
    await query(e, "DELETE FROM items WHERE id=?", key).run();
    if (item.media) await e.MEDIA.delete(item.media);
    return json({ ok: true });
  }
  const status = data.status || item.status;
  if (
    !(
      item.kind === "podcast"
        ? ["draft", "accepted", "withdrawn"]
        : ["pending", "accepted", "rejected", "withdrawn"]
    ).includes(status)
  )
    fail(400, "状态无效");
  if (item.owner_withdrawn && status !== "withdrawn") fail(409, "听众已撤回投稿");
  let cover = string(data.cover ?? item.cover, 1000);
  let image;
  const localCover = "/api/cover/" + key;
  if (data.coverImage) {
    if (
      item.kind !== "podcast" ||
      typeof data.coverImage !== "string" ||
      data.coverImage.length > 700000
    )
      fail(400, "封面超过容量限制");
    let binary;
    try {
      binary = Uint8Array.from(atob(data.coverImage), (c) => c.charCodeAt(0));
    } catch {
      fail(400, "封面格式无效");
    }
    const png = [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => binary[i] === b);
    const jpeg = binary[0] === 255 && binary[1] === 216 && binary[2] === 255;
    if ((!png && !jpeg) || binary.length > 524288)
      fail(400, "请选择 512 KiB 以内的 PNG 或 JPEG");
    image = query(
      e,
      "INSERT OR REPLACE INTO covers VALUES(?,?,?)",
      key,
      png ? "image/png" : "image/jpeg",
      binary.buffer,
    );
    cover = localCover;
  }
  if (cover && cover !== localCover && !/^https:\/\//.test(cover))
    fail(400, "封面需使用 HTTPS 地址");
  const update = query(
    e,
    "UPDATE items SET status=?,title=?,body=?,reply=?,cover=?,published=CASE WHEN ?='accepted' THEN coalesce(published,?) ELSE published END WHERE id=? AND (owner_withdrawn=0 OR ?='withdrawn')",
    status,
    string(data.title ?? item.title, 150, item.kind === "podcast"),
    string(data.body ?? item.body, 5000),
    string(data.reply ?? item.reply, 5000),
    cover,
    status,
    now(),
    key,
    status,
  );
  const updates = [update];
  if (image) updates.push(image);
  else if (cover !== localCover && item.kind === "podcast")
    updates.push(query(e, "DELETE FROM covers WHERE item=?", key));
  const [result] = await e.DB.batch(updates);
  if (!result.meta.changes) fail(409, "投稿状态已更改，请刷新");
  return json({ ok: true });
}
export async function media(r, e, u, key, action) {
  const item = await query(
    e,
    "SELECT * FROM items WHERE id=? AND media IS NOT NULL",
    key,
  ).first();
  if (!item || (item.status !== "accepted" && !u.admin))
    fail(404, "音频不存在");
  if (action === "media") {
    const head = await e.MEDIA.head(item.media);
    if (!head) fail(404, "音频不存在");
    const h = {
      "Content-Type": item.mime,
      "Accept-Ranges": "bytes",
      "Cache-Control": "private,no-store",
      "X-Content-Type-Options": "nosniff",
    };
    let start = 0,
      end = head.size - 1,
      range = r.headers.get("range");
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (m && (m[1] || m[2])) {
        start = m[1] ? Number(m[1]) : Math.max(0, head.size - Number(m[2]));
        end = m[1] && m[2] ? Math.min(end, Number(m[2])) : end;
      } else start = head.size;
      if (start > end)
        return new Response(null, {
          status: 416,
          headers: { ...h, "Content-Range": "bytes */" + head.size },
        });
      h["Content-Range"] = `bytes ${start}-${end}/${head.size}`;
    }
    h["Content-Length"] = String(end - start + 1);
    const receipt = new URL(r.url).searchParams.get("ticket");
    if (receipt && r.method === "GET")
      await query(
        e,
        "UPDATE tickets SET served=1 WHERE id=? AND user=? AND item=?",
        receipt,
        u.id,
        key,
      ).run();
    return new Response(
      r.method === "HEAD"
        ? null
        : (
            await e.MEDIA.get(item.media, {
              range: { offset: start, length: end - start + 1 },
            })
          ).body,
      { status: range ? 206 : 200, headers: h },
    );
  }
  if (item.status !== "accepted") return json({ preview: true });
  const threshold = Math.min(policy.playSeconds, item.duration * 0.8);
  if (action === "begin") {
    await rate(e, u.id, "play", 120);
    const ticket = id();
    await e.DB.batch([
      query(e, "DELETE FROM tickets WHERE start<?", now() - 86400),
      query(
        e,
        "INSERT INTO tickets(id,user,item,start) VALUES(?,?,?,?)",
        ticket,
        u.id,
        key,
        now(),
      ),
    ]);
    return json({ ticket, threshold });
  }
  const { ticket } = await r.json();
  const valid = await query(
    e,
    "DELETE FROM tickets WHERE id=? AND user=? AND item=? AND served=1 AND start<=? AND start>=? RETURNING id",
    ticket,
    u.id,
    key,
    now() - Math.floor(threshold),
    now() - 86400,
  ).first();
  if (!valid) fail(400, "播放凭证已失效");
  await query(
    e,
    "INSERT INTO plays SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM plays WHERE user=? AND item=? AND at>?)",
    u.id,
    key,
    now(),
    u.id,
    key,
    now() - policy.dedupe,
  ).run();
  return json({ ok: true });
}
