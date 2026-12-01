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
const rateWindows = { chat: 30, play: 3600, submit: 3600 };
export async function cleanLimits(env) {
  const time = now();
  await env.DB.batch([
    query(env, "DELETE FROM sessions WHERE expires<?", time),
    ...Object.entries(rateWindows).map(([action, seconds]) =>
      query(
        env,
        "DELETE FROM limits WHERE action=? AND slot<?",
        action,
        Math.floor(time / seconds),
      ),
    ),
  ]);
}
export async function rate(env, user, action, limit) {
  const slot = Math.floor(now() / rateWindows[action]);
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
  voiceBytes: 3 * 1024 * 1024,
  podcastBytes: 16 * 1024 * 1024,
  voiceSeconds: 90,
  podcastSeconds: 2700,
  playSeconds: 15,
  dedupe: 1800,
};

export async function pageRows(env, params, select, order, ...values) {
  if (!params.has("page")) return rows(env, select + order, ...values);
  const page = Number(params.get("page"));
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000000) fail(400, "页码无效");
  const size = 20;
  const [count, entries] = await env.DB.batch([
    query(env, "SELECT COUNT(*) AS total FROM (" + select + ")", ...values),
    query(env, select + order + " LIMIT ? OFFSET ?", ...values, size, (page - 1) * size),
  ]);
  return { items: entries.results, total: count.results[0].total, page, size };
}
