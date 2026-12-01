import { fail, id, json, now, query } from "./common.js";
const encode = (b) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
export const hash = async (s) =>
  encode(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const cookie = (name, value, age) =>
  name +
  "=" +
  value +
  "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" +
  age;
const read = (r, name) =>
  (r.headers.get("cookie") || "")
    .split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(name + "="))
    ?.slice(name.length + 1);
export async function viewer(r, e) {
  const token = read(r, "mochi_sid");
  if (!token) return null;
  const u = await query(
    e,
    "SELECT u.* FROM users u JOIN sessions s ON s.user=u.id WHERE s.token=? AND s.expires>?",
    await hash(token),
    now(),
  ).first();
  return u && { ...u, admin: u.id === e.ADMIN_X_ID };
}
export const loginReady = (e) => !!(e.X_LOGIN_VERIFIED === "yes" && e.X_CLIENT_ID && e.X_CLIENT_SECRET);
export async function auth(r, e, path) {
  const url = new URL(r.url),
    callback = url.origin + "/api/auth/callback";
  if (path === "logout" && r.method === "POST") {
    await query(
      e,
      "DELETE FROM sessions WHERE token=?",
      await hash(read(r, "mochi_sid") || ""),
    ).run();
    const res = json({ ok: true });
    res.headers.set("Set-Cookie", cookie("mochi_sid", "", 0));
    return res;
  }
  if (r.method !== "GET") fail(405, "方法不支持");
  if (path === "login" && await viewer(r, e))
    return new Response(null, { status: 302, headers: { Location: "/", "Cache-Control": "no-store" } });
  if (!loginReady(e)) fail(503, "电台尚未配置 X 登录。");
  if (path === "login") {
    const state = id(),
      verifier = encode(crypto.getRandomValues(new Uint8Array(48)));
    await e.DB.batch([
      query(e, "DELETE FROM oauth WHERE expires<?", now()),
      query(e, "INSERT INTO oauth VALUES(?,?,?)", state, verifier, now() + 600),
    ]);
    const params = new URLSearchParams({
      response_type: "code",
      client_id: e.X_CLIENT_ID,
      redirect_uri: callback,
      scope: "tweet.read users.read",
      state,
      code_challenge: await hash(verifier),
      code_challenge_method: "S256",
    });
    return new Response(null, {
      status: 302,
      headers: {
        Location: "https://x.com/i/oauth2/authorize?" + params,
        "Set-Cookie": cookie("mochi_state", state, 600),
        "Cache-Control": "no-store",
      },
    });
  }
  if (path !== "callback") fail(404, "未找到入口");
  const state = url.searchParams.get("state");
  if (!state || state !== read(r, "mochi_state")) fail(400, "登录请求已失效");
  const row = await query(
    e,
    "DELETE FROM oauth WHERE state=? AND expires>? RETURNING verifier",
    state,
    now(),
  ).first();
  if (!row || !url.searchParams.get("code")) fail(400, "登录已取消或过期");
  const token = await fetch("https://api.x.com/2/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: "Basic " + btoa(e.X_CLIENT_ID + ":" + e.X_CLIENT_SECRET),
    },
    body: new URLSearchParams({
      code: url.searchParams.get("code"),
      grant_type: "authorization_code",
      redirect_uri: callback,
      code_verifier: row.verifier,
    }),
  });
  if (!token.ok) fail(502, "X 登录授权失败，请重新登录");
  const profile = await fetch(
    "https://api.x.com/2/users/me?user.fields=profile_image_url",
    {
      headers: { Authorization: "Bearer " + (await token.json()).access_token },
    },
  );
  if (!profile.ok) fail(502, "X 用户信息读取失败");
  const { data: u } = await profile.json(),
    sid = id() + id();
  await e.DB.batch([
    query(
      e,
      "INSERT INTO users(id,name,handle,avatar) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,handle=excluded.handle,avatar=excluded.avatar",
      u.id,
      u.name,
      u.username,
      u.profile_image_url || "",
    ),
    query(
      e,
      "INSERT INTO sessions VALUES(?,?,?)",
      await hash(sid),
      u.id,
      now() + 7 * 86400,
    ),
  ]);
  const headers = new Headers({ Location: "/", "Cache-Control": "no-store" });
  headers.append("Set-Cookie", cookie("mochi_sid", sid, 7 * 86400));
  headers.append("Set-Cookie", cookie("mochi_state", "", 0));
  return new Response(null, { status: 302, headers });
}
