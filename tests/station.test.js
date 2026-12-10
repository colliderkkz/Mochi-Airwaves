import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { chromium } from "@playwright/test";
const origin = "http://127.0.0.1:5179",
  uid = randomUUID(),
  tokens = { host: randomUUID(), listener: randomUUID() },
  db = "00000000-0000-4000-8000-000000000001";
const sql = (statement) =>
  execFileSync(
    process.execPath,
    [
      "node_modules/cf/bin/cf",
      "d1",
      "raw",
      db,
      "--local",
      "--persist-to",
      ".local/test-state",
      "--sql",
      statement,
    ],
    { stdio: "pipe" },
  );
let browser, host, listener, guest, letter, voice;
async function request(path, who, body, headers = {}) {
  const res = await fetch(origin + "/api/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Origin: origin,
      ...(who ? { Cookie: "mochi_sid=" + tokens[who] } : {}),
      ...headers,
    },
    body:
      body === undefined
        ? undefined
        : body instanceof FormData
          ? body
          : JSON.stringify(body),
  });
  return res;
}
function form(values) {
  const data = new FormData();
  for (const [k, v] of Object.entries(values)) data.set(k, v);
  return data;
}
const ok = async (res) => {
  res = await res;
  const text = await res.text();
  assert.ok(res.ok, text);
  return JSON.parse(text);
};
before(async () => {
  sql(
    `INSERT OR IGNORE INTO users(id,name,handle) VALUES('test-host','测试台主','testhost'),('${uid}','测试听众','listener');` +
      Object.entries(tokens)
        .map(
          ([k, v]) =>
            `INSERT INTO sessions VALUES('${createHash("sha256").update(v).digest("base64url")}','${k === "host" ? "test-host" : uid}',unixepoch()+3600);`,
        )
        .join(""),
  );
  browser = await chromium.launch({
    channel:
      process.env.CHROME_CHANNEL ||
      (existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe")
        ? "chrome"
        : undefined),
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--autoplay-policy=no-user-gesture-required",
    ],
  });
  for (const k of ["host", "listener", "guest"]) {
    const ctx = await browser.newContext({
      permissions: ["microphone"],
      viewport: { width: 1280, height: 850 },
    });
    if (tokens[k])
      await ctx.addCookies([
        { name: "mochi_sid", value: tokens[k], url: origin },
      ]);
    const page = await ctx.newPage();
    page.setDefaultTimeout(13000);
    if (k === "host") host = page;
    else if (k === "listener") listener = page;
    else guest = page;
  }
});
after(async () => {
  await browser?.close();
});
test("游客首页、登录提示、移动端布局与服务端权限", async () => {
  await guest.goto(origin);
  await guest.locator("#win-home").waitFor();
  const key = guest.getByRole("button", { name: "收音机播放键" });
  await key.focus();
  assert.equal(await key.evaluate((el) => el.tabIndex), 0);
  await key.press("Enter");
  if (await guest.locator("dialog[open]").count()) await guest.locator(".close").click();
  else { await guest.waitForURL(origin + "/podcast"); await guest.goBack(); }
  await key.waitFor();
  await guest.screenshot({ path: ".local/desktop.png", fullPage: true });
  await guest.getByRole("link", { name: "全部播客" }).click();
  await guest.waitForURL("**/podcast");
  await guest.getByRole("button",{name:"关闭节目档案",exact:true}).last().click();
  await guest.locator("#identity button").click();
  await guest.locator("dialog[open]").waitFor();
  await guest.locator(".close").click();
  await guest.setViewportSize({ width: 375, height: 812 });
  await guest.screenshot({ path: ".local/mobile.png", fullPage: true });
  assert.equal(
    await guest.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  for (const path of ["admin/stats", "admin/shows", "media/missing"])
    assert.equal((await request(path)).status, 401);
  assert.equal((await request("admin/stats", "listener")).status, 403);
  assert.equal(
    (
      await request("items/letters", "listener", form({}), {
        Origin: "https://other.invalid",
      })
    ).status,
    403,
  );
});
test("匿名投递、审核、回复、公开字段与撤回", async () => {
  letter = (
    await ok(
      request(
        "items/letters",
        "listener",
        form({ body: uid, category: "答疑解惑", anonymous: "on" }),
      ),
    )
  ).id;
  const list = () => ok(request("items/letters", "listener"));
  assert.ok(!(await list()).some((x) => x.id === letter));
  await ok(request("admin/items/" + letter, "host", { reply: "私下草稿" }));
  const mine = await ok(request("mine?page=1", "listener"));
  assert.equal(mine.items.find((x) => x.id === letter).reply, "私下草稿");
  assert.equal((await request("mine?page=1")).status, 401);
  assert.equal((await request("mine/" + letter, "host", {})).status, 404);
  assert.equal((await request("items/letters/" + letter)).status, 404);
  assert.ok(!(await list()).some((x) => x.id === letter));
  await ok(
    request("admin/items/" + letter, "host", {
      reply: "已读",
      status: "accepted",
    }),
  );
  const x = (await list()).find((x) => x.id === letter);
  assert.deepEqual(
    (await ok(request("items/letters"))).find((i) => i.id === letter),
    x,
  );
  assert.equal(x.author, "匿名");
  assert.equal(x.reply, "已读");
  assert.ok(!("owner" in x || "handle" in x || "avatar" in x));
  await guest.goto(origin + "/letters?item=" + letter);
  await guest.locator(".letter").getByText(uid).waitFor();
  await ok(request("mine/" + letter, "listener", {}));
  assert.equal((await request("items/letters/" + letter)).status, 404);
  assert.equal(
    (await request("admin/items/" + letter, "host", { status: "accepted" })).status,
    409,
  );
  assert.ok(!(await list()).some((x) => x.id === letter));
});
test("浏览器麦克风录制、试听、私有音频 Range 与跨页播放计数", async () => {
  await listener.goto(origin + "/voice");
  await listener.getByText("投递一段声音").click();
  await listener.getByText("麦克风录制").click();
  await listener.getByText("停止录制").waitFor();
  await new Promise((r) => setTimeout(r, 4000));
  await listener.getByText("停止录制").click();
  await listener.getByText("录制完成，可试听或重录").waitFor();
  await listener.locator("[name=title]").fill(uid);
  await listener.getByText("试听", { exact: true }).click();
  await listener.waitForFunction(() => !document.querySelector("audio").paused);
  await listener.setViewportSize({ width: 375, height: 812 });
  await listener.getByText("提交审核", { exact: true }).click();
  await captureDelivery(listener, "voice");
  await listener.waitForSelector("dialog[open]", { state: "hidden" });
  await listener.setViewportSize({ width: 1280, height: 850 });
  voice = (await ok(request("admin/items/voice", "host"))).find(
    (x) => x.title === uid,
  ).id;
  assert.equal((await request("media/" + voice, "listener")).status, 404);
  await ok(request("admin/items/" + voice, "host", { status: "accepted" }));
  const res = await request("media/" + voice, "listener", undefined, {
    Range: "bytes=4-11",
  });
  assert.equal(res.status, 206);
  assert.equal((await res.arrayBuffer()).byteLength, 8);
  const head = await fetch(origin + "/api/media/" + voice, { method: "HEAD", headers: { Cookie: "mochi_sid=" + tokens.listener } });
  const size = Number(head.headers.get("Content-Length"));
  assert.ok(size > 12);
  assert.equal((await head.arrayBuffer()).byteLength, 0);
  assert.equal((await request("media/" + voice)).status, 401);
  const suffix = await request("media/" + voice, "listener", undefined, { Range: "bytes=-3" });
  assert.equal(suffix.headers.get("Content-Range"), `bytes ${size - 3}-${size - 1}/${size}`);
  assert.equal((await suffix.arrayBuffer()).byteLength, 3);
  assert.equal((await request("media/" + voice, "listener", undefined, { Range: "bytes=" + size + "-" })).status, 416);
  await listener.reload();
  await listener
    .locator('[data-action=track][data-value="' + voice + '"]')
    .click();
  await listener.waitForFunction(
    () => document.querySelector("audio").currentTime > 0.1,
  );
  await listener.locator('nav a[href="/letters"]').click();
  assert.ok(
    await listener.evaluate(() => !document.querySelector("audio").paused),
  );
  await listener.waitForFunction(() => document.querySelector("audio").ended);
  assert.equal(
    (await ok(request("items/voice", "listener"))).find((x) => x.id === voice)
      .plays,
    1,
  );
  const ticket = await ok(request("begin/" + voice, "listener", {}));
  assert.equal(
    (await request("finish/" + voice, "listener", { ticket: ticket.ticket }))
      .status,
    400,
  );
  await ok(request("admin/items/" + voice, "host", { status: "withdrawn" }));
  assert.equal((await request("media/" + voice, "listener")).status, 404);
});
test("播客草稿、预览、发布、并发计数去重、下架与删除", async () => {
  const audio = await (await request("media/" + voice, "host")).blob();
  const data = form({
    title: "测试节目",
    body: "简介",
    audio: new File([audio], "episode.wav", { type: "audio/wav" }),
  });
  const { id } = await ok(request("items/podcast", "host", data));
  assert.equal((await request("media/" + id, "listener")).status, 404);
  assert.equal((await request("media/" + id, "host")).status, 200);
  await ok(
    request("admin/items/" + id, "host", {
      title: "修改后",
      coverImage:
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aBp0AAAAASUVORK5CYII=",
      status: "accepted",
    }),
  );
  assert.equal((await request("admin/featured/" + id, "listener", {selected: true})).status, 403);
  await host.goto(origin + "/admin?tab=podcast");
  const entry = host.locator("li.row").filter({has:host.locator('[data-action=edit][data-value="' + id + '"]')});
  await entry.getByRole("button",{name:"选入首页"}).click();
  await entry.getByRole("button",{name:"移出首页"}).waitFor();
  await listener.goto(origin);
  await listener.locator('[data-action=archiveFilter][data-value="featured"]').click();
  const pick = listener.locator("#archive-list li").filter({hasText:"修改后"});
  await pick.getByRole("button").click();
  await listener.waitForFunction(() => !document.querySelector("#audio").paused);
  await listener.locator("#win-home [data-action=closePlayer]").click();
  await entry.getByRole("button",{name:"移出首页"}).click();
  await entry.getByRole("button",{name:"选入首页"}).waitFor();
  assert.ok(!(await ok(request("featured"))).some(x => x.id === id));
  await ok(request("admin/featured/" + id, "host", {selected:true}));
  const cover = await request("cover/" + id);
  assert.equal(cover.headers.get("content-type"), "image/png");
  assert.equal(new Uint8Array(await cover.arrayBuffer())[0], 137);
  assert.ok((await (await request("feed.xml")).text()).includes("?item=" + id));
  const receipts = await Promise.all(
    [1, 2].map(() => ok(request("begin/" + id, "listener", {}))),
  );
  for (const receipt of receipts)
    await (
      await request("media/" + id + "?ticket=" + receipt.ticket, "listener")
    ).arrayBuffer();
  await new Promise((r) =>
    setTimeout(r, Math.ceil(receipts[0].threshold * 1000) + 100),
  );
  await Promise.all(
    receipts.map((v) =>
      ok(request("finish/" + id, "listener", { ticket: v.ticket })),
    ),
  );
  assert.equal(
    (await ok(request("items/podcast", "listener"))).find((x) => x.id === id)
      .plays,
    1,
  );
  await ok(request("admin/items/" + id, "host", { status: "withdrawn" }));
  assert.ok(!(await ok(request("featured"))).some(x => x.id === id));
  assert.equal((await request("cover/" + id)).status, 404);
  assert.ok(!(await (await request("feed.xml")).text()).includes("?item=" + id));
  assert.equal((await request("media/" + id, "listener")).status, 404);
  await ok(request("admin/items/" + id, "host", { remove: true }));
  assert.equal((await request("media/" + id, "host")).status, 404);
});
test("后台发布、编辑、结束电波，首页状态及档案公开控制", async () => {
  const data = {title:"窗边的午夜选曲", description:"聊聊这个冬夜反复听的几卷磁带。", space_url:"https://x.com/i/spaces/1AbcDefGhijkL"};
  assert.equal((await request("admin/shows", "listener", data)).status, 403);
  assert.equal((await request("admin/shows", null, data)).status, 401);
  const old = await fetch(origin + "/live?show=legacy", {redirect:"manual"});
  assert.equal(old.status,302);
  assert.equal(old.headers.get("location"),"/");
  async function capture(state) {
    for (const [device,width,height] of [["desktop",1280,850],["mobile",390,844]]) {
      await guest.setViewportSize({width,height});
      await guest.evaluate(() => document.fonts.ready);
      assert.ok(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const dir = process.env.MOCHI_CAPTURE_HOME ? "docs/screenshots" : ".local";
      await guest.screenshot({path:dir+"/space-"+state+"-"+device+".png",fullPage:true,animations:"disabled"});
    }
  }
  await guest.goto(origin);
  await guest.getByText("暂未捕获电波").waitFor();
  await capture("standby");
  await host.goto(origin + "/admin?tab=live");
  await host.getByLabel("直播标题").fill(data.title);
  await host.getByLabel("直播简介").fill(data.description);
  await host.getByLabel("X Space 链接").fill(data.space_url);
  await host.getByRole("button",{name:"发布直播"}).click();
  await host.getByRole("button",{name:"保存直播信息"}).waitFor();
  const show = (await ok(request("station"))).live;
  try {
    await guest.getByRole("link",{name:"前往 X Space 收听"}).waitFor();
    assert.equal(await guest.locator(".live-line a").first().getAttribute("href"),data.space_url);
    assert.ok(await guest.locator("body.on-air").count());
    await capture("on-air");
    assert.equal((await request("admin/shows","host",data)).status,409);
    assert.equal((await request("admin/shows/"+show.id,"listener",{action:"end"})).status,403);
    await host.getByLabel("直播标题").fill("收尾曲");
    await host.getByRole("button",{name:"保存直播信息"}).click();
    await guest.getByRole("heading",{name:"收尾曲"}).waitFor();
    await host.getByRole("button",{name:"结束直播"}).click();
    await guest.getByText("暂未捕获电波").waitFor();
    const edit = fields => ok(request("admin/shows/"+show.id,"host",{action:"archive",...fields}));
    const listed = async () => (await ok(request("archive?page=1"))).items.find(x => x.id === show.id);
    assert.equal(await listed(),undefined);
    await edit({listed:true});
    await guest.goto(origin + "/?archive=1");
    await guest.getByRole("heading",{name:"收尾曲"}).waitFor();
    assert.equal(await guest.locator("article").filter({hasText:"收尾曲"}).getByRole("link").count(),0);
    await edit({listed:true,replay:data.space_url});
    assert.equal((await listed()).replay,data.space_url);
    await guest.reload();
    assert.equal(await guest.getByRole("link",{name:"前往 X Space 收听回放"}).getAttribute("href"), data.space_url);
    await edit({listed:true,replay:""});
    await guest.reload();
    await guest.getByRole("heading",{name:"收尾曲"}).waitFor();
    assert.equal(await guest.getByRole("link",{name:"前往 X Space 收听回放"}).count(),0);
    await edit({listed:false,replay:""});
    assert.equal(await listed(),undefined);
  } finally { sql("DELETE FROM shows WHERE id='"+show.id+"'"); }
});
test("限制投稿继续阻止听众提交", async () => {
  await ok(request("admin/users/"+uid,"host",{restricted:true}));
  try {
    assert.equal((await request("items/letters","listener",form({body:"限制期间",category:"碎碎念"}))).status,403);
  } finally { await ok(request("admin/users/"+uid,"host",{restricted:false})); }
});
test("台名设置同步到页签、任务栏、首页和打开的访客登录框", async () => {
  const original = (await ok(request("station"))).settings;
  try {
    await guest.goto(origin);
    await guest.getByRole("button",{name:"START"}).click();
    await guest.getByRole("button",{name:"听众档案…"}).click();
    await guest.locator("#identity button").click();
    await host.goto(origin + "/admin");
    await host.locator("[data-value=settings]").click();
    await host.locator("[name=name]").fill("夜航试音室");
    await host.getByText("保存设置").click();
    await guest.waitForFunction(
      () =>
        document.title.startsWith("夜航试音室") &&
        document.querySelector("dialog h2")?.textContent.includes("夜航试音室"),
      null,
      { timeout: 18000 },
    );
    assert.equal(
      await guest.locator("#win-home h1").textContent(),
      "夜航试音室",
    );
    assert.match(await guest.locator('.task-list [data-value="home"]').textContent(), /夜航试音室/);
  } finally {
    await ok(request("admin/settings", "host", original));
    await guest.locator(".close").click();
  }
});
test("访客浏览采纳内容，私有音频与互动保持登录权限", async () => {
  await ok(request("admin/items/" + voice, "host", { status: "accepted" }));
  try {
    assert.ok((await ok(request("items/voice"))).some((x) => x.id === voice));
    await guest.goto(origin + "/voice");
    await guest
      .locator("[data-action=track][data-value='" + voice + "']")
      .click();
    await guest.locator("dialog[open]").waitFor();
    for (const path of ["media/" + voice, "admin/stats"])
      assert.equal((await request(path)).status, 401);
    assert.equal(
      (await request("items/letters", null, form({ body: "未登录" }))).status,
      401,
    );
  } finally {
    await ok(request("admin/items/" + voice, "host", { status: "withdrawn" }));
  }
  assert.ok(!(await ok(request("items/voice"))).some((x) => x.id === voice));
});
test("唱片控制、跨页恢复与网络重连", async () => {
  await ok(request("admin/items/" + voice, "host", { status: "accepted" }));
  try {
    await listener.goto(origin + "/voice");
    await listener
      .locator("[data-action=track][data-value='" + voice + "']")
      .click();
    await listener.locator(".phono.spinning").waitFor();
    await listener.locator("[data-action=disc]").click();
    assert.equal(await listener.locator(".spinning").count(), 0);
    await listener.locator("nav a[href='/podcast']").click();
    await listener.locator("#dock [data-action=toggle]").click();
    await listener.locator("nav a[href='/voice']").click();
    await listener.locator(".phono.spinning").waitFor();
    await listener.locator("#dock [data-action=closePlayer]").click();
    await listener.context().setOffline(true);
    await listener.locator("#connection").waitFor();
    await listener.locator("nav a[href='/letters']").click();
    await listener.locator("[data-action=retry]").waitFor();
    await listener.context().setOffline(false);
    await listener.locator("#win-detail [data-action=compose]").waitFor();
  } finally {
    await listener.context().setOffline(false);
    await ok(request("admin/items/" + voice, "host", { status: "withdrawn" }));
  }
});
test("快速切换音频时迟到的播放凭证不会抢回播放器", async () => {
  const source = await (await request("media/" + voice, "host")).blob();
  const { id } = await ok(
    request(
      "items/podcast",
      "host",
      form({
        title: "切换测试",
        body: "",
        audio: new File([source], "clip.wav", { type: "audio/wav" }),
      }),
    ),
  );
  try {
    await ok(request("admin/items/" + id, "host", { status: "accepted" }));
    await ok(request("admin/items/" + voice, "host", { status: "accepted" }));
    let release, intercepted;
    const gate = new Promise((r) => (release = r)),
      pending = new Promise((r) => (intercepted = r));
    await listener.route("**/api/begin/" + id, async (route) => {
      const response = await route.fetch();
      intercepted();
      await gate;
      await route.fulfill({ response });
    });
    await listener.goto(origin + "/podcast");
    await listener
      .locator('#win-detail [data-action=track][data-value="' + id + '"]')
      .click();
    await pending;
    await listener.locator('nav a[href="/voice"]').click();
    await listener
      .locator('[data-action=track][data-value="' + voice + '"]')
      .click();
    await listener.locator(".spinning").waitFor();
    const returned = listener.waitForResponse((r) =>
      r.url().endsWith("/begin/" + id),
    );
    release();
    await returned;
    assert.ok(
      (await listener.locator("audio").getAttribute("src")).includes(voice),
    );
    assert.equal(await listener.locator(".spinning").count(), 1);
    await listener.unroute("**/api/begin/" + id);
  } finally {
    await ok(request("admin/items/" + id, "host", { remove: true }));
    await ok(request("admin/items/" + voice, "host", { status: "withdrawn" }));
  }
});
async function captureDelivery(page, kind) {
  const posting = page.locator(".posting");
  await posting.waitFor();
  await posting.locator("img").evaluate((img) => {
    const animation = img.getAnimations()[0];
    animation.pause();
    animation.currentTime = 750;
  });
  assert.ok(await posting.isVisible());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: ".local/" + kind + "-posting-mobile.png" });
}
test("手机端文字投递动画与个人投稿入口", async () => {
  await listener.setViewportSize({ width: 375, height: 812 });
  await listener.goto(origin + "/letters");
  await listener.getByRole("button", { name: "写一封信" }).click();
  await listener.locator("textarea[name=body]").fill("手机端来信");
  await listener.getByRole("button", { name: "投进信箱" }).click();
  await captureDelivery(listener, "letter");
  await listener.locator("dialog[open]").waitFor({ state: "hidden" });
  await listener.getByRole("button",{name:"START"}).click();
  await listener.getByRole("button",{name:"听众档案…"}).click();
  await listener.locator("#identity button").click();
  await listener.getByRole("button", { name: "我的投稿" }).click();
  await listener.locator("dialog").getByText("手机端来信").waitFor();
});
test("往期直播可翻过第 100 场", async () => {
  sql(
    `WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<101) INSERT INTO shows(id,title,started,ended,listed) SELECT '${uid}-'||i,'分页验收',4000000000+i,4000000102,1 FROM n;`,
  );
  try {
    const result = await ok(request("archive?page=6", "listener"));
    assert.equal(result.items[0].id, uid + "-1");
    await listener.goto(origin + "/?archive=1&page=5");
    await listener.getByRole("button", { name: "下一页" }).click();
    await listener.waitForURL(url => url.searchParams.get("page") === "6");
    await listener.getByRole("heading",{name:"分页验收"}).first().waitFor();
  } finally {
    sql(`DELETE FROM shows WHERE id LIKE '${uid}-%'`);
  }
});
test("听众撤回匿名语音后，原 Range 地址立即失效", async () => {
  const sound = await (await request("media/" + voice, "host")).blob();
  const { id } = await ok(request("items/voice", "listener", form({
    anonymous: "on", title: "撤回验证", audio: new File([sound], "voice.wav"),
  })));
  assert.equal((await request("media/" + id, "listener")).status, 404);
  await ok(request("admin/items/" + id, "host", { status: "accepted" }));
  assert.equal((await ok(request("items/voice/" + id))).author, "匿名");
  await ok(request("mine/" + id, "listener", {}));
  for (const who of ["listener", "host"])
    assert.equal((await request("media/" + id, who, undefined, { Range: "bytes=-1" })).status, 404);
});
test("拒绝非法直播及回放地址，过期场次自动离开首页", async () => {
  const data = {title:"过期测试",space_url:"https://twitter.com/i/spaces/1AbcDefGhijkL?s=20"};
  for (const link of ["javascript:alert(1)","http://x.com/i/spaces/demo","https://x.com.fake/i/spaces/demo","https://x.com@evil.test/i/spaces/demo","https://x.com/home","https://x.com/i/spaces/../home"])
    assert.equal((await request("admin/shows","host",{...data,space_url:link})).status,400);
  assert.equal((await request("admin/shows","host",{...data,expires:1})).status,400);
  const expires = Math.floor(Date.now()/1000)+2;
  const {id} = await ok(request("admin/shows","host",{...data,expires}));
  try {
    assert.equal((await ok(request("station"))).live.space_url,"https://x.com/i/spaces/1AbcDefGhijkL");
    await new Promise(resolve => setTimeout(resolve,2100));
    assert.equal((await ok(request("station"))).live,null);
    assert.equal((await request("admin/shows/"+id,"host",data)).status,409);
    assert.equal((await request("admin/shows/"+id,"host",{action:"archive",listed:true,replay:"https://example.org"})).status,400);
    assert.ok((await ok(request("admin/shows?page=1","host"))).items.some(x=>x.id===id));
  } finally { sql("DELETE FROM shows WHERE id='"+id+"'"); }
});
test("会话退出生效", async () => {
  await ok(request("auth/logout", "listener", {}));
  assert.equal((await request("admin/shows", "listener")).status, 401);
});

test("桌面窗口拖动、最大化还原、任务栏恢复和关闭重开", async () => {
  await guest.setViewportSize({width:1672,height:941});
  await guest.goto(origin);
  const win=guest.locator("#win-home");
  const bar=win.locator(".caption");
  await bar.waitFor();
  const original=await win.boundingBox();
  await guest.mouse.move(original.x+120,original.y+18);
  await guest.mouse.down();
  await guest.mouse.move(original.x+210,original.y+68,{steps:5});
  await guest.mouse.up();
  const moved=await win.boundingBox();
  assert.ok(Math.abs(moved.x-original.x-90)<2 && Math.abs(moved.y-original.y-50)<2);
  await bar.getByRole("button",{name:/最大化/}).click();
  assert.ok((await win.boundingBox()).width>original.width*2);
  await bar.getByRole("button",{name:/最大化/}).click();
  assert.deepEqual(await win.boundingBox(),moved);
  await bar.getByRole("button",{name:/最小化/}).click();
  assert.ok(await win.isHidden());
  const task=guest.locator('.task-list [data-value="home"]');
  await task.click();
  assert.deepEqual(await win.boundingBox(),moved);
  await bar.getByRole("button",{name:/关闭/}).click();
  assert.equal(await task.count(),0);
  await guest.locator('#nav [data-open="home"]').click();
  assert.ok(await win.isVisible());
});

test("桌面逻辑画布等比缩放，保留底栏空位和独立原画", async () => {
  await guest.setViewportSize({width:1280,height:720});
  await guest.goto(origin);
  const radio = guest.locator("#win-home");
  await radio.waitFor();
  const original = await radio.boundingBox();
  const titleHeight = await radio.locator(".caption").evaluate(el => el.offsetHeight);
  assert.equal(titleHeight, 22);
  assert.equal(await guest.locator("#taskbar").evaluate(el => el.offsetHeight), 28);
  const widths = await guest.locator(".task-list button").evaluateAll(nodes => nodes.map(el => el.offsetWidth));
  assert.ok(widths[0] > widths[1]);
  const wallpaper = guest.locator("#wallpaper");
  await wallpaper.evaluate(img => img.decode());
  assert.match(await wallpaper.getAttribute("src"), /desktop-wallpaper\.png$/);
  assert.equal(await wallpaper.evaluate(img => getComputedStyle(img).objectFit), "cover");
  await guest.setViewportSize({width:1024,height:768});
  await guest.waitForFunction(() => document.querySelector("#desktop").style.getPropertyValue("--scale") === "0.8");
  const scaled = await radio.boundingBox();
  assert.ok(Math.abs(scaled.width / original.width - 0.8) < 0.001);
  assert.ok(Math.abs(scaled.height / original.height - 0.8) < 0.001);
});
