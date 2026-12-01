// Operates only on the dedicated loopback studio, using its isolated local accounts.
import { chromium } from "@playwright/test";
import { mkdirSync, existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { origin, studioSession } from "./studio-session.mjs";
const host = await studioSession(true),
  listener = await studioSession(false);
async function api(path, body, account = host) {
  const response = await fetch(origin + "/api/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { Origin: origin, Cookie: "mochi_sid=" + account.value },
    body:
      body === undefined
        ? undefined
        : body instanceof FormData
          ? body
          : JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return data;
}
function chime(note) {
  const rate = 8000,
    seconds = 24,
    n = rate * seconds,
    b = Buffer.alloc(44 + n * 2);
  b.write("RIFF");
  b.writeUInt32LE(b.length - 8, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / rate,
      beat = t % 2,
      f = note * [1, 1.25, 1.5, 1.125][Math.floor(t / 2) % 4];
    b.writeInt16LE(
      Math.round(
        2200 *
          Math.sin(2 * Math.PI * f * t) *
          Math.min(1, beat * 30) *
          Math.exp(-beat * 3),
      ),
      44 + 2 * i,
    );
  }
  return new File([b], "studio-chimes.wav", { type: "audio/wav" });
}
async function fixture(kind, fields, note) {
  const adminList = await api("admin/items/" + kind);
  const existing = adminList.find(
    (x) => x.title === fields.title && x.body === fields.body,
  );
  if (existing) return existing.id;
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  if (note) data.set("audio", chime(note));
  const { id } = await api(
    "items/" + kind,
    data,
    kind === "podcast" ? host : listener,
  );
  await api("admin/items/" + id, {
    status: "accepted",
    reply: kind === "letters" ? "收到来信。把这份安静留在今晚的电波里。" : "",
  });
  return id;
}
const episode = await fixture(
  "podcast",
  {
    title: "午夜调频手记",
    body: "第一面磁带，收录四个轻轻落下的钟音。本地试听样带。",
  },
  262,
);
await fixture(
  "podcast",
  {
    title: "关灯以后的频率",
    body: "换一个音高，听听深夜接收机的另一面。本地试听样带。",
  },
  330,
);
const voice = await fixture(
  "voice",
  { title: "窗边的四声风铃", body: "投给唱片架的一段声音。本地试听样带。" },
  392,
);
await fixture("letters", {
  title: "",
  category: "碎碎念",
  body: "回家的末班车很安静。把今天最后一点好心情装进信封，寄来这里。",
  anonymous: "on",
});
await fixture("letters", {
  title: "",
  category: "答疑解惑",
  body: "如果要用一个声音记住今天，你会选什么？",
});
const testMic = resolve(".local/studio-mic.wav");
writeFileSync(testMic, new Uint8Array(await chime(392).arrayBuffer()));
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ||
    (existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe")
      ? "chrome"
      : undefined),
  args: [
    "--use-file-for-fake-audio-capture=" + testMic,
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
  ],
});
const output = "docs/screenshots";
mkdirSync(output, { recursive: true });
async function page(account) {
  const ctx = await browser.newContext({ permissions: ["microphone"] });
  await ctx.addCookies([account]);
  return ctx.newPage();
}
const reader = await page(listener),
  admin = await page(host);
const errors = [];
for (const p of [reader, admin])
  p.on("pageerror", (e) => errors.push(e.message));
async function visit(p, path) {
  await p.goto(origin + path);
  await p.waitForSelector("#app[data-page]:not([aria-busy])");
  await p.evaluate(() => document.fonts.ready);
}
async function capture(p, name) {
  for (const [label, width, height] of [
    ["desktop", 1280, 850],
    ["mobile", 390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => {
      scrollTo(0, 0);
      document.querySelector("main")?.scrollTo(0, 0);
    });
    await p.waitForTimeout(450);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      name + " overflow " + width,
    );
    await p.screenshot({
      path: output + "/" + name + "-" + label + ".png",
      fullPage: !(await p.evaluate(() => document.querySelector("dialog")?.open)),
    });
  }
  console.log(name);
}
let started = false;
try {
  await visit(reader, "/");
  await capture(reader, "home-standby");
  await visit(reader, "/podcast");
  await reader
    .locator('[data-action=track][data-value="' + episode + '"]')
    .click();
  await reader.waitForSelector("body.playing");
  await capture(reader, "podcast-playing");
  await reader.locator('nav a[href="/"]').click();
  await reader.waitForSelector(".receiver");
  await capture(reader, "home-playing");
  await reader.locator("#dock [data-action=closePlayer]").click();
  await visit(reader, "/letters");
  await capture(reader, "mailbox");
  await reader.locator("[data-action=compose]").click();
  await capture(reader, "letter-form");
  await reader.locator(".close").click();
  // the posting animation, with the submission answered locally so the
  // screenshot run leaves no extra letter behind
  await reader.route("**/api/items/letters", (r) =>
    r.request().method() === "POST"
      ? r.fulfill({ json: { id: "preview" } })
      : r.continue(),
  );
  await reader.locator("[data-action=compose]").click();
  await reader.locator("[name=body]").fill("今晚的月亮很细，像收音机上的指针。");
  await reader.locator("dialog button.primary").click();
  await reader.waitForTimeout(900);
  await reader.setViewportSize({ width: 1280, height: 850 });
  await reader.screenshot({ path: output + "/letter-posting-desktop.png" });
  await reader.locator("dialog[open]").waitFor({ state: "hidden" });
  await reader.unroute("**/api/items/letters");
  console.log("letter-posting");
  await visit(reader, "/voice");
  await capture(reader, "phono-standby");
  await reader
    .locator('[data-action=track][data-value="' + voice + '"]')
    .click();
  await reader.waitForSelector(".spinning");
  await capture(reader, "phono-playing");
  await reader.locator("[data-action=disc]").click();
  await capture(reader, "phono-paused");
  await reader.locator("[data-action=compose]").click();
  await capture(reader, "voice-form");
  await reader.locator("[data-action=record]").click();
  await reader.getByText("停止录制").waitFor();
  await capture(reader, "voice-recording");
  await reader.locator(".close").click();
  await visit(reader, "/live");
  await capture(reader, "live-standby");
  await visit(admin, "/admin");
  await capture(admin, "admin-overview");
  for (const tab of ["podcast", "voice", "users", "settings"]) {
    await admin
      .locator("[data-action=adminTab][data-value=" + tab + "]")
      .click();
    await admin.waitForSelector("#app:not([aria-busy])");
    await capture(admin, "admin-" + tab);
  }
  await admin.locator("[data-value=letters]").click();
  await admin.locator("[data-action=edit]").first().click();
  await capture(admin, "admin-review");
  await admin.locator(".close").click();
  await admin.locator("[data-value=live]").click();
  await admin.locator("[name=title]").fill("今晚的试音 · 窗边电波");
  await admin.getByText("开启音频直播").click();
  await admin.waitForURL("**/live");
  started = true;
  await visit(reader, "/live");
  await reader.locator("[data-action=listen]").click();
  await reader.waitForSelector("body.playing");
  await reader.locator("[name=text]").fill("信号收到了。晚上好！");
  await reader.getByText("发送留言").click();
  await admin.locator("#messages").getByText("信号收到了。晚上好！").waitFor();
  await admin.locator("#messages [data-action=pinChat]").first().click();
  await admin.locator("#messages [data-action=replyChat]").first().click();
  await admin.locator("[name=text]").fill("晚上好，小岬。");
  await admin.getByText("发送留言").click();
  await reader
    .locator("#messages")
    .getByText("晚上好，小岬。", { exact: false })
    .waitFor();
  await reader.waitForFunction(() =>
    [...document.querySelectorAll(".meter i")].some(
      (i) => parseFloat(i.style.getPropertyValue("--v")) > 0.1,
    ),
  );
  await capture(reader, "live-listening");
  await reader.locator("[data-action=listen]").click();
  await reader.waitForFunction(
    () => !document.body.classList.contains("playing"),
  );
  await capture(reader, "live-paused");
  await reader.locator("[data-action=listen]").click();
  await reader.waitForSelector("body.playing");
  await reader.locator('nav a[href="/"]').click();
  await reader.waitForSelector(".receiver");
  await capture(reader, "home-on-air");
  const controls = await page(host);
  await visit(controls, "/admin");
  await controls.locator("[data-value=live]").click();
  await controls.waitForFunction(
    () => document.querySelector("#audience")?.textContent === "1",
  );
  await capture(controls, "admin-broadcast");
  // empty shelves, shown by answering the public lists with nothing
  const fresh = await page(listener);
  await fresh.route(/\/api\/items\/(podcast|voice|letters)\?page=1$/, (r) =>
    r.fulfill({ json: {items: [], page: 1, size: 20, total: 0} }),
  );
  for (const k of ["podcast", "voice", "letters"]) {
    await visit(fresh, "/" + k);
    await capture(fresh, "empty-" + k);
  }
  assert.deepEqual(errors, []);
} finally {
  try {
    if (started) await api("live/end", {});
  } finally {
    await browser.close();
  }
}
