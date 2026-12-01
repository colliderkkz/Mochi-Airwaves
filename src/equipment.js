import { button, channels, esc } from "./ui.js";

// The radio is a 128 x 72 pixel sprite. Lamp, needle and LCD sit on top of
// it in art-pixel coordinates and follow the real player state.
export function receiver() {
  return `<figure class="receiver" aria-label="收音机">
  <img class="px-art" src="/art/radio.svg" alt="粉色手提收音机，左侧圆形扬声器，右侧调频刻度和两个旋钮">
  <i class="pilot"></i><i class="needle"></i>
  <span class="lcd" aria-hidden="true"><b data-lcd>${channels.home.freq}</b>${meter(8, "lcd-meter")}</span>
  <button class="radio-key" data-action="toggle" tabindex="-1" aria-label="收音机播放键"></button>
</figure>`;
}
export function meter(n = 32, cls = "meter") {
  return (
    `<span class="${cls}" aria-hidden="true">` +
    "<i></i>".repeat(n) +
    "</span>"
  );
}
export function homeScene() {
  return `<section class="scene home-scene"><div class="room"><div class="canvas">
    <img class="px-art" src="/art/room.svg" alt="深夜房间：窗外是星空、远处的电视塔和城市灯火，书桌上放着台灯、几封信、磁带和马克杯">
    <i class="tower-light"></i><i class="tower-waves"></i>
    ${receiver()}
  </div></div></section>`;
}
export function turntable(first) {
  return `<section class="phono">
  <div class="deck" style="--arm:0">
    <img class="px-art" src="/art/phono.svg" alt="打开防尘盖的唱片机，奶油色面板、胡桃木机身和两侧扬声器">
    <i class="record"></i><i class="tonearm"></i><i class="speed-lamp"></i>
  </div>
  <div class="phono-readout">
    <p class="freq">33⅓ 转</p>
    <h2 data-disc-title>${esc(first?.title || (first ? "听众的声音" : "唱盘还空着"))}</h2>
    <p class="disc-state" data-disc-state>${first ? "从唱片架上挑一段声音。" : "还没有公开的声音投稿。"}</p>
    <p class="disc-time" data-disc-time></p>
    ${first ? button("播放唱片", "disc", first.id, "key primary") : ""}
  </div>
</section>`;
}
