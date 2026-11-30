export const now = () => Math.floor(Date.now() / 1000);
export const id = () => crypto.randomUUID();
export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
export function string(value, max, required = false) {
  if (value != null && typeof value !== "string") fail(400, "字段格式错误");
  const result = (value || "").trim();
  if (result.length > max || (required && !result))
    fail(400, "请检查必填内容和字数");
  return result;
}
export function query(env, sql, ...values) {
  return env.DB.prepare(sql).bind(...values);
}
export async function rows(env, sql, ...args) {
  return (await query(env, sql, ...args).all()).results;
}
export const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
export async function rate(env, user, action, limit, seconds) {
  const slot = Math.floor(now() / seconds);
  const count = await query(
    env,
    "INSERT INTO limits VALUES(?,?,?,1) ON CONFLICT(user,action,slot) DO UPDATE SET n=n+1 RETURNING n",
    user,
    action,
    slot,
  ).first();
  if (count.n > limit) fail(429, "操作频繁，请稍后再试");
}
export const policy = {
  voiceBytes: 12 * 1024 * 1024,
  podcastBytes: 32 * 1024 * 1024,
  voiceSeconds: 300,
  podcastSeconds: 7200,
  playSeconds: 15,
  dedupe: 1800,
};
