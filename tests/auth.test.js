import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { auth, hash, viewer } from "../src/auth.js";
test("OAuth PKCE、一次性 state、资料读取、管理员 ID 与会话注销（模拟 X）", async (t) => {
  const db = new DatabaseSync(":memory:");
  db.exec(
    readFileSync(
      new URL("../migrations/0001_station.sql", import.meta.url),
      "utf8",
    ),
  );
  const DB = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            first: () => db.prepare(sql).get(...args),
            run: () => db.prepare(sql).run(...args),
          };
        },
      };
    },
    batch: (stmts) => stmts.map((s) => s.run()),
  };
  const env = {
      DB,
      X_LOGIN_VERIFIED: "yes",
      X_CLIENT_ID: "local-client",
      X_CLIENT_SECRET: "local-value",
      ADMIN_X_ID: "123",
    },
    origin = "https://station.example";
  const start = await auth(
    new Request(origin + "/api/auth/login"),
    env,
    "login",
  );
  const loc = new URL(start.headers.get("location")),
    state = loc.searchParams.get("state"),
    params = loc.searchParams;
  assert.equal(params.get("code_challenge_method"), "S256");
  const req = new Request(
    origin + "/api/auth/callback?code=test&state=" + state,
    { headers: { Cookie: "mochi_state=" + state } },
  );
  const mismatch = await auth(new Request(req.url), env, "callback");
  assert.equal(mismatch.headers.get("location"), "/#x-login=expired");
  assert.equal(mismatch.headers.has("set-cookie"), false);
  const mock = t.mock.method(globalThis, "fetch", async (url, opts) => {
    if (url.endsWith("/token")) {
      assert.equal(
        await hash(opts.body.get("code_verifier")),
        params.get("code_challenge"),
      );
      return Response.json({ access_token: "test" });
    }
    assert.equal(opts.headers.Authorization, "Bearer test");
    return Response.json({
      data: {
        id: "123",
        name: "台主",
        username: "host",
        profile_image_url: "https://example.com/avatar",
      },
    });
  });
  const callback = await auth(req, env, "callback");
  assert.equal(callback.status, 302);
  assert.equal(callback.headers.get("location"), "/#x-login=ok");
  assert.equal(mock.mock.callCount(), 2);
  const session = callback.headers
    .getSetCookie()
    .find((c) => c.startsWith("mochi_sid="));
  assert.match(session, /HttpOnly; Secure; SameSite=Lax/);
  const signed = new Request(origin, {
    headers: { Cookie: session.split(";")[0] },
  });
  assert.equal((await viewer(signed, env)).admin, true);
  assert.equal(
    (await viewer(signed, { ...env, ADMIN_X_ID: "different" })).admin,
    false,
  );
  assert.equal((await auth(signed, env, "login")).headers.get("location"), "/#x-login=ok");
  assert.equal(mock.mock.callCount(), 2);
  assert.equal((await auth(req, env, "callback")).headers.get("location"), "/#x-login=expired");
  const closed = { ...env, X_LOGIN_VERIFIED: "no" };
  assert.equal((await auth(signed, closed, "login")).headers.get("location"), "/#x-login=ok");
  assert.equal((await auth(new Request(origin), closed, "login")).headers.get("location"), "/#x-login=unavailable");
  async function reply(query) {
    const attempt = await auth(new Request(origin), env, "login");
    const state = new URL(attempt.headers.get("location")).searchParams.get("state");
    return auth(new Request(origin + "/api/auth/callback?state=" + state + "&" + query,
      { headers: { Cookie: "mochi_state=" + state } }), env, "callback");
  }
  const denied = await reply("error=access_denied");
  assert.equal(denied.headers.get("location"), "/#x-login=cancelled");
  assert.match(denied.headers.get("set-cookie"), /mochi_state=;.*Max-Age=0/);
  assert.equal(mock.mock.callCount(), 2);
  mock.mock.mockImplementation(async () => Response.json({}, {status: 503}));
  const unavailable = await reply("code=temporary");
  assert.equal(unavailable.headers.get("location"), "/#x-login=failed");
  assert.equal(unavailable.headers.getSetCookie().some(c => c.startsWith("mochi_sid=")), false);
  await auth(new Request(signed, { method: "POST" }), env, "logout");
  assert.equal(await viewer(signed, env), undefined);
  db.close();
});
