import { button, esc, state } from "./ui.js";

export function receiver() {
  return '<figure class="receiver" aria-label="调频收音机"><img src="/art/receiver.svg" alt="粉色收音机，带调频刻度、金属扬声器和双旋钮"><i class="pilot"></i></figure>';
}
export function turntable(first) {
  return `<section class="phono-machine"><div class="plinth"><div class="deck-art">
    <img src="/art/deck.svg" alt="打开防尘盖的唱片机"><div class="platter"><div class="record"><i></i></div></div><i class="tonearm"></i><i class="deck-light"></i>
  </div></div><div class="phono-readout"><small class="eng">PHONO / 33 RPM</small><h2 data-disc-title>${esc(first?.title || (first ? "听众的声音" : "唱盘待机"))}</h2><p data-disc-state>选择下方的一段声音。</p>
  ${first ? button("▶ 播放唱片", "disc", first.id, "primary") : ""}</div></section>`;
}
export function meter() {
  return (
    '<div class="meter" aria-hidden="true">' +
    Array.from(
      { length: 32 },
      (_, i) =>
        '<i style="--bar:' +
        (
          5 +
          Math.abs(Math.cos(i * 1.8) * Math.sin((i + 1) * 0.14)) * 18
        ).toFixed(0) +
        "px;--delay:-" +
        (i % 7) * 90 +
        'ms"></i>',
    ).join("") +
    "</div>"
  );
}
export function homeReceiver() {
  const s = state.settings;
  return `<section class="frame receiver-window"><div class="cap"><span><i></i>MOCHI FM　/　短波接收室</span><span aria-hidden="true">▱　▱　▱</span></div>
 <div class="scene"><div class="scene-copy"><span class="freq">FM　87.5 MHz</span><h1>${esc(s.name || "Mochi Airwaves")}</h1><div class="call-sign">Mochi Airwaves</div><p>${esc(s.intro)}</p></div>${receiver()}</div>
 <div class="console"><button class="play" data-action="toggle" aria-label="播放或暂停">▶</button><div class="now"><span class="tiny">RECEIVER OUTPUT</span><strong data-now></strong></div>${meter()}<span class="status" data-indicator></span>
 <label class="vol">音量<input aria-label="音量" data-volume type="range" min="0" max="1" step=".01" value="${document.querySelector("#audio").volume}"></label></div></section>`;
}
