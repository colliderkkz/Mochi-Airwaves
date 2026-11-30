import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
const host = process.argv.includes("--host"),
  id = host ? "test-host" : randomUUID(),
  session = randomUUID(),
  origin = "http://127.0.0.1:5179";
const response = await fetch(origin + "/api/station").catch(() => null);
if (!response?.ok) throw new Error("请先运行 npm run dev:test");
const name = host ? "测试台主" : "测试听众",
  digest = createHash("sha256").update(session).digest("base64url");
execFileSync(
  process.execPath,
  [
    "node_modules/cf/bin/cf",
    "d1",
    "raw",
    "00000000-0000-4000-8000-000000000001",
    "--local",
    "--persist-to",
    ".local/test-state",
    "--sql",
    `INSERT OR IGNORE INTO users(id,name,handle) VALUES('${id}','${name}','local_preview'); INSERT INTO sessions VALUES('${digest}','${id}',unixepoch()+3600);`,
  ],
  { stdio: "ignore" },
);
const browser = await chromium.launch({
  headless: false,
  channel:
    process.env.CHROME_CHANNEL ||
    (existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe")
      ? "chrome"
      : undefined),
});
const ctx = await browser.newContext();
await ctx.addCookies([
  {
    name: "mochi_sid",
    value: session,
    url: origin,
    httpOnly: true,
    sameSite: "Lax",
  },
]);
const page = await ctx.newPage();
await page.goto(origin + (host ? "/admin" : "/"));
console.log("本地预览会话有效期一小时，关闭浏览器即可结束。");
