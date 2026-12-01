import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { cleanObjects, readObject, uploadObject } from "../src/storage.js";
import { media } from "../src/items.js";

function setup(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const file of readdirSync("migrations").sort()) db.exec(readFileSync("migrations/" + file, "utf8"));
  const DB = { prepare(sql) {
    const stmt = db.prepare(sql);
    return { bind(...args) { return {
      run: () => stmt.run(...args), first: () => stmt.get(...args), all: () => ({ results: stmt.all(...args) }),
    }; } };
  } };
  return { db, e: { DB, SUPABASE_URL: "https://fixture.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "local-fixture" } };
}
const audio = new Uint8Array([1, 2, 3, 4]);
const request = () => new Request("https://station.example/api/media/track", { headers: { Range: "bytes=1-2" } });

test("上传先占容量，并发时只有剩余额度内的写入能到达私有桶", async (t) => {
  const { db, e } = setup(t);
  db.exec("UPDATE media_usage SET bytes=749999996 WHERE period='stored'");
  const mock = t.mock.method(globalThis, "fetch", async (url, opts) => {
    if (url.endsWith("/bucket/mochi-private")) return Response.json({public:false});
    assert.match(url, /\/storage\/v1\/object\/mochi-private\/[\w-]+$/);
    assert.equal(opts.method, "POST");
    assert.equal(opts.headers.Authorization, "Bearer local-fixture");
    assert.deepEqual(opts.body, audio);
    return new Response("{}");
  });
  const results = await Promise.allSettled([uploadObject(e, audio, "audio/wav"), uploadObject(e, audio, "audio/wav")]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(results.find(r => r.status === "rejected").reason.status, 507);
  assert.equal(mock.mock.calls.filter(c => c.arguments[1].method === "POST").length, 1);
});

test("流量耗尽时拒绝读取，HEAD 不消耗流量，拒绝伪装成 Range 的完整响应", async (t) => {
  const { db, e } = setup(t);
  db.exec("INSERT INTO media_objects VALUES('k',4,'audio/wav',0)");
  db.prepare("INSERT INTO media_usage VALUES(?,4000000000)").run(new Date().toISOString().slice(0,7));
  const mock = t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.ok(url.includes("/object/authenticated/mochi-private/k"));
    if (opts.method === "HEAD") return new Response(null, {headers: {"Content-Length":"4"}});
    assert.equal(opts.headers.Range, "bytes=1-2");
    return new Response(audio, { status: 200, headers: { "Content-Length": "4" } });
  });
  await assert.rejects(readObject(request(), e, "k", "audio/wav"), { status: 503 });
  assert.equal((await readObject(new Request(request(), {method:"HEAD"}), e, "k", "audio/wav")).status, 206);
  assert.equal(mock.mock.callCount(), 1);
  db.exec("DELETE FROM media_usage WHERE period!='stored'");
  await assert.rejects(readObject(request(), e, "k", "audio/wav"), { status: 503 });
  assert.equal(mock.mock.callCount(), 2);
});

test("上游暂停保留容量，重试清理后释放；未审核、拒绝和听众撤回均先检查权限", async (t) => {
  const { db, e } = setup(t);
  const mock = t.mock.method(globalThis, "fetch", async url => url.endsWith("/bucket/mochi-private") ? Response.json({public:false}) : new Response(null, {status:402}));
  await assert.rejects(uploadObject(e, audio, "audio/wav"), {status:503});
  const {key} = db.prepare("SELECT key FROM media_objects").get();
  db.exec("INSERT INTO users(id,name,handle) VALUES('owner','A','a')");
  db.prepare("INSERT INTO items(id,kind,owner,anon,status,media,created) VALUES('track','voice','owner',1,'pending',?,0)").run(key);
  for (const status of ["pending","rejected","withdrawn"]) {
    db.prepare("UPDATE items SET status=?").run(status);
    await assert.rejects(media(request(), e, {id:"owner"}, "track", "media"), {status:404});
  }
  assert.equal(mock.mock.callCount(),2);
  db.exec("UPDATE media_objects SET created=0; UPDATE items SET owner_withdrawn=1,media=NULL");
  await assert.rejects(cleanObjects(e), {status:503});
  assert.equal(db.prepare("SELECT bytes FROM media_usage WHERE period='stored'").get().bytes,4);
  mock.mock.mockImplementation(async () => new Response(null,{status:404}));
  await cleanObjects(e);
  assert.equal(db.prepare("SELECT bytes FROM media_usage WHERE period='stored'").get().bytes,0);
});

test("存储桶公开时停止上传，不写入对象或占用空间", async (t) => {
  const { db, e } = setup(t);
  const mock = t.mock.method(globalThis, "fetch", async () => Response.json({public:true}));
  await assert.rejects(uploadObject(e, audio, "audio/wav"), {status:503});
  assert.equal(mock.mock.callCount(), 1);
  assert.equal(db.prepare("SELECT bytes FROM media_usage WHERE period='stored'").get().bytes,0);
});
