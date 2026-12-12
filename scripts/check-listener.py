"""After npm test, run with the loopback test station still up. Requires Python Playwright."""
import base64
import hashlib
import io
import subprocess
import uuid
import wave
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

origin = "http://127.0.0.1:5179"
out = Path(".local/listener")
out.mkdir(exist_ok=True)
owner, session, letter = (str(uuid.uuid4()) for _ in range(3))
digest = base64.urlsafe_b64encode(hashlib.sha256(session.encode()).digest()).decode().rstrip("=")
titles = ["云朵收件人", "凌晨两点的便利店", "和猫一起等雨停", "窗边的午夜选曲"]
ids = [str(uuid.uuid4()) for _ in titles]


def sql(statement):
    subprocess.run(["node", "node_modules/cf/bin/cf", "d1", "raw",
                    "00000000-0000-4000-8000-000000000001", "--local",
                    "--persist-to", ".local/test-state", "--sql", statement],
                   check=True, stdout=subprocess.DEVNULL)


def seed():
    data = f"""
    INSERT INTO users(id,name,handle) VALUES('{owner}','小岬','radio_test');
    INSERT INTO sessions VALUES('{digest}','{owner}',unixepoch()+3600);
    INSERT INTO items(id,kind,owner,status,body,reply,created,published) VALUES(
    '{letter}','letters','{owner}','accepted','周末好！','谢谢你的来信。',unixepoch(),unixepoch());
    """
    for i, (key, title) in enumerate(zip(ids, titles)):
        data += f"""
        INSERT INTO items(id,kind,owner,status,title,body,media,mime,duration,created,published)
        SELECT '{key}','podcast','test-host','accepted','{title}',
        '今晚的来信寄给天边那朵云。泡好一杯茶，一起听听窗外的声音。',media,mime,duration,unixepoch(),unixepoch()-{i}
        FROM items WHERE kind='voice' AND media IS NOT NULL AND duration>3
        ORDER BY created DESC LIMIT 1;
        """
    sql(data)


def cleanup():
    keys = ",".join(f"'{key}'" for key in ids + [letter])
    sql(f"DELETE FROM items WHERE id IN ({keys}); DELETE FROM sessions WHERE user='{owner}';"
        f"DELETE FROM users WHERE id='{owner}';")


def check(browser):
    ctx = browser.new_context(viewport={"width": 1280, "height": 720})
    ctx.add_cookies([dict(name="mochi_sid", value=session, url=origin, httpOnly=True)])
    page = ctx.new_page()
    page.set_default_timeout(5500)
    errors, media = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("request", lambda r: media.append(r.url) if "/api/media/" in r.url else None)
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin + "/") else r.abort())
    find = page.locator
    click = lambda selector: find(selector).click()
    audio = find("#audio")
    mini = find("#mini span")

    def capture(name):
        page.evaluate("document.fonts.ready")
        overflow = page.evaluate("""() => [...document.querySelectorAll(
            '#taskbar,.client,.reader,.radio-body,.library,.preferences,.app-pane,#notifications')]
            .filter(e => e.clientWidth && e.scrollWidth > e.clientWidth + 1)
            .map(e => [e.id || e.className,e.clientWidth,e.scrollWidth])""")
        page.screenshot(path=out / (name + ".png"))
        assert not overflow, (name, overflow)

    page.goto(origin, wait_until="networkidle")
    expect(find("#radio-title")).to_contain_text(titles[0])
    assert not media
    click("#notices")
    click("#notifications [data-action=readOne]:visible >> nth=0")
    click("#notifications a:has-text('台主回复')")
    expect(find(".submission")).to_contain_text("谢谢你的来信")
    click("#notices")
    click("[data-action=readAll]")
    expect(find("#notifications header")).to_contain_text("0 条未读")
    click("#notifications a:has-text('云朵收件人')")
    click(".episode-tools [data-action=favorite]")
    click(".episode-tools [data-action=later]")
    click("#win-podcast article [data-action=track]")
    page.wait_for_function("audio.currentTime > .65")
    click("#mini [data-action=toggle]")
    position = audio.evaluate("a=>a.currentTime")
    assert position > .6
    click("#volume-button")
    find("#tray-volume").press("Home")
    find("#tray-volume").press("ArrowRight")
    click("[data-action=mute]")
    page.reload(wait_until="networkidle")
    assert audio.evaluate("a=>a.muted && a.volume===.01 && a.paused && !a.src")
    expect(find("#notices")).not_to_have_class("unread")
    click("#win-profile [data-action=cabinet]")
    click("#shelf [data-action=track]")
    page.wait_for_function("t=>audio.currentTime>=t && !audio.paused", arg=position)
    click("#mini [data-action=toggle]")
    click("#shelf [data-action=favorite]")
    expect(find("#shelf li")).to_have_count(0)
    click("[data-action=shelfTab][data-value=later]")
    click("#shelf [data-action=favorite]")
    click("[data-action=layoutTapes]")
    expect(find("#shelf .compact li")).to_have_count(1)
    click("[data-action=layoutTapes]")
    click("#mini [data-action=radioWindow]")
    click('[data-value="home/close"]')
    click('#mini [data-value="1"]')
    expect(mini).to_have_text(titles[1])
    assert find("#win-home").count() == 0
    click("#mini [data-action=toggle]")
    click("#nav [data-open=voice]")
    click("#win-voice a[href*=compose]")
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav:
        wav.setparams((1, 2, 16000, 0, "NONE", ""))
        wav.writeframes(bytes(12000))
    find("input[name=audio]").set_input_files(dict(name="preview.wav", mimeType="audio/wav", buffer=buf.getvalue()))
    click("[data-action=preview]")
    expect(mini).to_have_text("投稿试听")
    expect(mini).to_have_text(titles[1])
    assert audio.evaluate("a=>a.paused && !a.src")
    click("#mini [data-action=toggle]")
    page.wait_for_function("audio.currentTime>.3")
    click("[data-action=preview]")
    expect(mini).to_have_text("投稿试听")
    expect(mini).to_have_text(titles[1])
    page.wait_for_function("audio.currentTime>.3 && !audio.paused")
    click("#mini [data-action=toggle]")
    assert page.evaluate("document.querySelectorAll('audio').length") == 1
    click('[data-value="voice/close"]')
    click('[data-value="podcast/close"]')
    click("[data-action=showStats]")
    click("#mini [data-action=radioWindow]")
    click("#mini [data-action=toggle]")
    page.wait_for_function("audio.currentTime > .55")
    click("#mini [data-action=toggle]")
    if page.evaluate("'mediaSession' in navigator"):
        assert page.evaluate("navigator.mediaSession.metadata.title") == titles[1]
    capture("desktop")
    box = find("#win-home [data-edge=se]").bounding_box()
    x, y = box["x"]+6, box["y"]+6
    page.mouse.move(x,y)
    page.mouse.down()
    page.mouse.move(x-200,y-80,steps=5)
    page.mouse.up()
    capture("small")
    click('[data-value="home/max"]')
    capture("wide")
    click(".start")
    click("[data-action=settings]")
    find("[data-pref=theme]").select_option("dark")
    capture("dark")
    click('[data-value="settings/close"]')
    page.set_viewport_size({"width":768, "height":1024})
    capture("tablet")
    page.set_viewport_size({"width":375, "height":812})
    capture("mobile")
    click("#notices")
    capture("notifications")
    click("#notices")
    click("#nav [data-open=podcast]")
    find("#archive-list").wait_for()
    capture("archive")
    for title in titles[1:]:
        find("#archive-list a").filter(has_text=title).click()
        click(".episode-tools [data-action=favorite]")
        click("#win-podcast .reader nav a")
    click(".task-list [data-value=profile]")
    click("[data-action=cabinet]")
    find(".tapes li").first.wait_for()
    click("[data-action=shelfTab][data-value=favorites]")
    expect(find(".tapes li")).to_have_count(4)
    capture("cabinet")
    page.set_viewport_size({"width":1280, "height":720})
    capture("tapes")
    page.set_viewport_size({"width":375, "height":812})
    click(".start")
    click("[data-action=settings]")
    find("[data-pref=theme]").select_option("auto")
    page.emulate_media(color_scheme="light")
    expect(find("html")).not_to_have_class("dark")
    page.once("dialog",lambda dialog: dialog.accept())
    click("[data-action=clearHistory]")
    assert page.evaluate("k=>Object.keys(JSON.parse(localStorage[k]).history).length", "airwaves.listener."+owner) == 0
    find("[data-pref=replies]").uncheck()
    click("#notices")
    expect(find("#notifications a:has-text('台主回复')")).to_have_count(0)
    click("#notices")
    find("[data-pref=replies]").check()
    click("#notices")
    expect(find("#notifications a:has-text('台主回复')")).to_have_count(1)
    click("#notices")
    click('[data-value="settings/close"]')
    click('[data-action=shelfTab][data-value=favorites]')
    expect(find(".tapes li")).to_have_count(4)
    click("#shelf li:first-child [data-action=track]")
    page.wait_for_function("audio.currentTime > 0 && Number.isFinite(audio.duration) && !audio.paused")
    audio.evaluate("a=>a.currentTime=a.duration-.3")
    page.wait_for_function("audio.ended")
    click("[data-action=shelfTab][data-value=done]")
    expect(find(".tapes li")).to_have_count(1)
    assert not errors, errors
    assert "interrupted" not in find("#toast").text_content()
    page.route("**/api/media/**", lambda r: r.fulfill(status=503, body="quota"))
    click('#mini [data-value="1"]')
    expect(find("#toast")).to_contain_text("媒体额度")
    click("#nav [data-open=letters]")
    expect(find("#win-letters .app-tabs")).to_be_visible()
    page.route("**/api/items/voice?*", lambda r: r.fulfill(status=503, json={"error":"本地测试故障"}), times=1)
    click("#nav [data-open=voice]")
    click("#win-voice [data-action=retry]")
    expect(find("#win-voice .app-tabs")).to_be_visible()
    click(".start")
    click("#system-menu [data-action=logout]")
    expect(find("#identity")).to_contain_text("访客听众")
    expect(find("[data-action=cabinet]")).to_have_count(0)
    click("#notices")
    expect(find("#notifications a:has-text('台主回复')")).to_have_count(0)
    assert len(media)<10, len(media)
    print("Passed listener interactions, captures and quota fallback. Media requests", len(media))
    ctx.close()


if __name__ == "__main__":
    try:
        seed()
        with sync_playwright() as p:
            chrome = p.chromium.launch(channel="chrome")
            try:
                check(chrome)
            finally:
                chrome.close()
    finally:
        cleanup()
