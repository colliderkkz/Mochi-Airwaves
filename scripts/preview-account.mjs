import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
import { origin, studioSession } from "./studio-session.mjs";
const host = process.argv.includes("--host");
const browser = await chromium.launch({
  headless: false,
  channel:
    process.env.CHROME_CHANNEL ||
    (existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe")
      ? "chrome"
      : undefined),
});
const ctx = await browser.newContext();
await ctx.addCookies([await studioSession(host)]);
const page = await ctx.newPage();
await page.goto(origin + (host ? "/admin" : "/"));
console.log("本地预览会话有效期一小时，关闭浏览器即可结束。");
