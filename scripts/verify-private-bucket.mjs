// Run manually with this project's dedicated Free bucket and server-side environment file.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const { SUPABASE_URL: origin, SUPABASE_SERVICE_ROLE_KEY: service, SUPABASE_ANON_KEY: anon } = process.env;
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(origin) || !service || !anon)
  throw new Error("Provide the project URL, service_role JWT and anon JWT in a private env file");
const path = "/mochi-private/verify-" + randomUUID();
const root = origin + "/storage/v1/";
const headers = key => ({ apikey: key, Authorization: "Bearer " + key });
async function call(route, method, key, options = {}) {
  return fetch(root + route, { method, redirect: "manual", ...options, headers: { ...headers(key), ...options.headers } });
}
const bucket = await call("bucket/mochi-private", "GET", service);
assert.equal(bucket.status, 200);
assert.equal((await bucket.json()).public, false);
const bytes = Uint8Array.of(1, 2, 3, 4);
try {
  assert.equal((await call("object" + path, "POST", service, {body:bytes, headers:{"Content-Type":"audio/wav"}})).ok,true);
  for (const route of ["object/public","object/authenticated"]) {
    const read = await call(route + path, "GET", anon);
    assert.ok([400,401,403,404].includes(read.status), "Anonymous read must be denied");
  }
  const head = await call("object/authenticated" + path, "HEAD", service);
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("Content-Length"), "4");
  const read = await call("object/authenticated" + path, "GET", service, {headers:{Range:"bytes=1-2"}});
  assert.equal(read.status, 206);
  assert.equal(read.headers.get("Content-Range"), "bytes 1-2/4");
  assert.deepEqual(new Uint8Array(await read.arrayBuffer()), bytes.slice(1,3));
} finally {
  const cleanup = await call("object" + path, "DELETE", service);
  if (!cleanup.ok) throw new Error("Verify deletion of test object " + path);
}
console.log("Private bucket upload, anonymous denial, HEAD, Range and deletion passed.");
