import { button, channels, esc } from "./ui.js";

// The radio is a 128 x 72 pixel sprite. Lamp, needle and LCD sit on top of
// it in art-pixel coordinates and follow the real player state.
export function receiver() {
  return `<figure class="receiver" aria-label="收音机">
  <img class="px-art" src="/art/radio.svg" alt="粉色手提收音机，左侧圆形扬声器，右侧调频刻度和两个旋钮">
  <i class="pilot"></i><i class="needle"></i>
  <span class="lcd" aria-hidden="true"><b data-lcd>${channels.home.freq}</b></span>
  <button class="radio-key" data-action="toggle" aria-label="收音机播放键"></button>
</figure>`;
}
// Things on the desk you can touch, in room-art pixel coordinates.
const spots = [
  { tip: "投递箱", href: "/letters", label: "桌上的信：去投递箱", box: [91, 148, 32, 28] },
  { tip: "播客", href: "/podcast", label: "一摞磁带：去播客", box: [266, 145, 37, 23] },
  { tip: "往期直播", href: "/?archive=1", label: "电视塔：看往期直播", box: [116, 52, 18, 46] },
  { tip: "开关台灯", action: "lamp", label: "台灯开关", box: [32, 100, 40, 66] },
  { tip: "续一杯", action: "mug", label: "马克杯：续一杯热可可", box: [307, 147, 21, 21] },
  { tip: "许个愿", action: "wish", label: "月亮：许个愿", box: [254, 26, 24, 24] },
];
const spot = (x, i) => {
  const [l, t, w, h] = x.box,
    attrs =
      ' class="spot" data-tip="' + x.tip + '" aria-label="' + x.label +
      '" style="--x:' + l + ";--y:" + t + ";--w:" + w + ";--h:" + h + ";--d:" + i * 0.7 + 's"';
  return x.href
    ? "<a" + attrs + ' href="' + x.href + '"></a>'
    : "<button" + attrs + ' data-action="' + x.action + '"></button>';
};
export function homeScene() {
  return `<section class="scene home-scene"><div class="room"><div class="canvas">
    <img class="px-art" src="/art/room.png" alt="深夜房间：窗外是星空、远处的电视塔和城市灯火，书桌上放着台灯、几封信、磁带和马克杯">
    <i class="dusk" aria-hidden="true"></i><i class="lamp-glow" aria-hidden="true"></i>
    <i class="shooting-star" aria-hidden="true"></i><i class="steam" aria-hidden="true"><b></b><b></b><b></b></i>
    <i class="tower-light"></i><i class="tower-waves"></i>
    ${receiver()}
    <i class="notes" aria-hidden="true"><b>♪</b><b>♫</b><b>♪</b></i>
    ${spots.map(spot).join("")}
  </div></div></section>`;
}
export function turntable(first) {
  return `<section class="phono">
  <div class="deck" style="--arm:0">
    <img class="px-art" src="/art/phono.svg" alt="打开防尘盖的唱片机，奶油色面板、胡桃木机身和两侧扬声器">
    <i class="record"></i><i class="tonearm"></i><i class="speed-lamp"></i>
  </div>
  <div class="phono-readout window titled" data-title="33 RPM">
    <h2 data-disc-title>${esc(first?.title || (first ? "听众的声音" : "唱盘还空着"))}</h2>
    <p class="disc-state" data-disc-state>${first ? "从唱片架上挑一段声音。" : "还没有公开的声音投稿。"}</p>
    <p class="disc-time" data-disc-time></p>
    ${first ? button("播放唱片", "disc", first.id, "key primary") : ""}
  </div>
</section>`;
}
