import {
  AccessToken,
  RoomServiceClient,
  TrackSource,
  WebhookReceiver,
} from "livekit-server-sdk";
import { DurableObject } from "cloudflare:workers";
import { fail, id, json, now, pageRows, query, rate, string } from "./common.js";
export const active = (e) =>
  query(e, "SELECT * FROM shows WHERE ended IS NULL").first();
const service = (e) =>
  new RoomServiceClient(
    e.LIVEKIT_URL.replace(/^ws/, "http"),
    e.LIVEKIT_API_KEY,
    e.LIVEKIT_API_SECRET,
  );
export async function webhook(r, e) {
  if (!e.LIVEKIT_API_SECRET || r.method !== "POST") fail(404, "入口不存在");
  let event;
  try {
    event = await new WebhookReceiver(
      e.LIVEKIT_API_KEY,
      e.LIVEKIT_API_SECRET,
    ).receive(await r.text(), r.headers.get("authorization"));
  } catch {
    fail(401, "签名无效");
  }
  const key = event.room?.name;
  if (
    key &&
    (event.event === "room_finished" ||
      (event.event === "participant_left" &&
        event.participant?.identity === (await identity(e.ADMIN_X_ID))))
  ) {
    await query(
      e,
      "UPDATE shows SET ended=? WHERE id=? AND ended IS NULL",
      now(),
      key,
    ).run();
    await e.STUDIO.getByName(key).notify();
  }
  return json({ ok: true });
}
export class Studio extends DurableObject {
  async fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }
  notify(message = "refresh") {
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(message);
      } catch {
        socket.close();
      }
    }
  }
  webSocketClose(ws) {
    ws.close();
  }
}
async function issue(e, u, show, host) {
  if (!e.LIVEKIT_URL || !e.LIVEKIT_API_KEY || !e.LIVEKIT_API_SECRET)
    fail(503, "请先配置 LiveKit 直播服务");
  const token = new AccessToken(e.LIVEKIT_API_KEY, e.LIVEKIT_API_SECRET, {
    identity: await identity(u.id),
    ttl: "2m",
  });
  token.addGrant({
    room: show,
    roomJoin: true,
    canPublish: host,
    canPublishSources: host ? [TrackSource.MICROPHONE] : [],
    canSubscribe: !host,
    canPublishData: false,
  });
  return { url: e.LIVEKIT_URL, token: await token.toJwt(), id: show };
}
async function identity(user) {
  return [
    ...new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(user)),
    ),
  ]
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("");
}
export async function live(r, e, u, op) {
  const url = new URL(r.url),
    isPost = r.method === "POST";
  if (op === "prepare" && isPost) {
    if (!u.admin) fail(403, "需要管理员权限");
    if (await active(e)) fail(409, "直播已经开启");
    return json(await issue(e, u, id(), true));
  }
  if (op === "start" && isPost) {
    if (!u.admin) fail(403, "需要管理员权限");
    const data = await r.json(),
      key = string(data.id, 60, true);
    const title = string(data.title, 120, true);
    if (await active(e)) fail(409, "已有直播");
    const broadcaster = await service(e).getParticipant(
      key,
      await identity(u.id),
    );
    if (
      !broadcaster.tracks.some(
        (t) => t.source === TrackSource.MICROPHONE && !t.muted,
      )
    )
      fail(409, "请先连接直播麦克风");
    await query(
      e,
      "INSERT INTO shows(id,title,started) VALUES(?,?,?)",
      key,
      title,
      now(),
    ).run();
    return json({ ok: true });
  }
  const current = await active(e);
  if (op === "history")
    return json(
      await pageRows(
        e,
        url.searchParams,
        "SELECT * FROM shows" +
          (url.searchParams.has("page") ? " WHERE ended IS NOT NULL" : ""),
        " ORDER BY started DESC,id DESC",
      ),
    );
  const key = url.searchParams.get("show") || current?.id;
  if (!key) fail(409, "电台正在休息");
  const studio = e.STUDIO.getByName(key);
  if (op === "messages" && !isPost)
    return json(
      await pageRows(
        e,
        url.searchParams,
        `SELECT m.*,u.name,u.avatar,(m.user=?) host,pu.name parentName
         FROM messages m JOIN users u ON u.id=m.user
         LEFT JOIN messages parent ON parent.id=m.parent AND parent.show=m.show
         LEFT JOIN users pu ON pu.id=parent.user
         WHERE m.show=?`,
        " ORDER BY m.pinned DESC, m.at,m.rowid",
        e.ADMIN_X_ID || "",
        key,
      ),
    );
  if (key !== current?.id) fail(409, "这场直播已经结束");
  if (
    op === "socket" &&
    r.headers.get("Upgrade")?.toLowerCase() === "websocket"
  )
    return studio.fetch(r);
  if (op === "count")
    return json({
      count: (
        await query(
          e,
          "SELECT COUNT(*) n FROM audience WHERE show=? AND last>?",
          key,
          now() - 32,
        ).first()
      ).n,
    });
  if (!isPost) fail(405, "方法不支持");
  if (op === "listen") return json(await issue(e, u, key, false));
  if (op === "presence") {
    const { playing } = await r.json();
    if (playing) {
      await e.DB.batch([
        query(
          e,
          "INSERT INTO audience VALUES(?,?,?) ON CONFLICT(show,user) DO UPDATE SET last=excluded.last",
          key,
          u.id,
          now(),
        ),
        query(
          e,
          "UPDATE shows SET peak=max(peak,(SELECT COUNT(*) FROM audience WHERE show=? AND last>?)) WHERE id=?",
          key,
          now() - 32,
          key,
        ),
      ]);
    } else
      await query(
        e,
        "UPDATE audience SET last=0 WHERE show=? AND user=?",
        key,
        u.id,
      ).run();
    await studio.notify("audience");
    return json({ ok: true });
  }
  if (op === "end") {
    if (!u.admin) fail(403, "需要管理员权限");
    const svc = new RoomServiceClient(
      e.LIVEKIT_URL.replace(/^ws/, "http"),
      e.LIVEKIT_API_KEY,
      e.LIVEKIT_API_SECRET,
    );
    await svc.deleteRoom(key).catch((err) => {
      if (err.code !== "not_found" && err.status !== 404) throw err;
    });
    await query(e, "UPDATE shows SET ended=? WHERE id=?", now(), key).run();
  } else if (op === "messages") {
    if (u.muted) fail(403, "当前账号已被禁言");
    await rate(e, u.id, "chat", 12);
    const data = await r.json(),
      body = string(data.text, 500, true),
      parent = string(data.parent, 60);
    if (
      parent &&
      !(await query(
        e,
        "SELECT id FROM messages WHERE id=? AND show=?",
        parent,
        key,
      ).first())
    )
      fail(400, "回复的留言不存在");
    const result = await query(
      e,
      "INSERT INTO messages(id,show,user,text,parent,at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM shows WHERE id=? AND ended IS NULL)",
      id(),
      key,
      u.id,
      body,
      parent,
      now(),
      key,
    ).run();
    if (!result.meta.changes) fail(409, "直播已结束");
  } else if (op === "moderate") {
    if (!u.admin) fail(403, "需要管理员权限");
    const data = await r.json();
    if (data.remove)
      await query(
        e,
        "DELETE FROM messages WHERE id=? AND show=?",
        data.id,
        key,
      ).run();
    else
      await query(
        e,
        "UPDATE messages SET pinned=? WHERE id=? AND show=?",
        Number(!!data.pin),
        data.id,
        key,
      ).run();
  } else fail(404, "未知操作");
  await studio.notify();
  return json({ ok: true });
}
