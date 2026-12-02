// Draws the desktop wallpaper, a 320 x 180 night skyline, into public/art/wallpaper.png.
// Run: node scripts/draw-wallpaper.mjs
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 320,
  H = 180;
const px = Array.from({ length: H }, () => Array(W).fill(null));
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const set = (x, y, c) => {
  if (x >= 0 && x < W && y >= 0 && y < H) px[y][x] = c;
};
const rect = (x, y, w, h, c) => {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(i, j, c);
};

// sky: banded night, dithered at every band edge
const bands = ["#0c0b1d", "#120f2a", "#1a1438", "#241a48", "#33205a", "#4a2a66", "#6a3a78"];
const bandH = 150 / bands.length;
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const f = y / bandH,
      i = Math.min(bands.length - 1, Math.floor(f)),
      edge = f - i > 0.78 && (x + y) % 2 === 0;
    px[y][x] = bands[Math.min(bands.length - 1, i + (edge ? 1 : 0))];
  }

// stars, a few of them with a cross glint
for (let n = 0; n < 140; n++) {
  const x = Math.floor(rnd() * W),
    y = Math.floor(rnd() * 100);
  set(x, y, rnd() < 0.25 ? "#ffe58a" : rnd() < 0.5 ? "#a796d6" : "#ece5f5");
}
for (const [x, y] of [[38, 22], [142, 14], [206, 40], [88, 58], [292, 66], [168, 72]]) {
  set(x, y, "#ffffff");
  set(x - 1, y, "#a796d6");
  set(x + 1, y, "#a796d6");
  set(x, y - 1, "#a796d6");
  set(x, y + 1, "#a796d6");
}

// a crescent moon
for (let y = -12; y <= 12; y++)
  for (let x = -12; x <= 12; x++) {
    const d = Math.hypot(x, y),
      bite = Math.hypot(x + 6, y - 4);
    if (d <= 11.5 && bite > 10) set(250 + x, 34 + y, d > 10.5 ? "#f2c9a8" : "#fbe6cf");
  }

// skyline: a far row of soft towers, a near row framing both sides
function building(x, w, top, body, lit) {
  rect(x, top, w, H - top, body);
  for (let y = top + 3; y < H - 4; y += 4)
    for (let i = x + 2; i < x + w - 2; i += 3) if (rnd() < lit) rect(i, y, 1, 2, rnd() < 0.7 ? "#ffe58a" : "#e9a6c0");
}
for (let x = 0; x < W; ) {
  const w = 10 + Math.floor(rnd() * 16);
  building(x, w, 118 + Math.floor(rnd() * 26), "#2a1f52", 0.18);
  x += w + 1;
}
// the station's radio mast, red light on top
const mx = 160;
for (let y = 84; y < 130; y++) {
  const half = Math.floor((y - 84) / 7);
  set(mx - half, y, "#3b2f6e");
  set(mx + half, y, "#3b2f6e");
  if (y % 6 === 0) rect(mx - half, y, half * 2 + 1, 1, "#3b2f6e");
}
rect(mx, 80, 1, 4, "#3b2f6e");
rect(mx - 1, 78, 3, 2, "#ff6f86");
for (let x = 0; x < W; ) {
  const w = 14 + Math.floor(rnd() * 20),
    side = x < 84 || x > 236;
  if (side) building(x, w, 96 + Math.floor(rnd() * 36), "#16122f", 0.3);
  else building(x, w, 150 + Math.floor(rnd() * 14), "#16122f", 0.22);
  x += w;
}

// power lines sagging between two poles
for (const p of [28, 292]) {
  rect(p, 60, 2, 120, "#0b0a1c");
  rect(p - 8, 66, 18, 2, "#0b0a1c");
  rect(p - 6, 74, 14, 2, "#0b0a1c");
}
for (const [y0, sag] of [[66, 16], [70, 20], [74, 24]])
  for (let x = 29; x <= 292; x++) {
    const t = (x - 29) / 263;
    set(x, Math.round(y0 + sag * 4 * t * (1 - t)), "#0b0a1c");
  }
// two birds resting on the wire
for (const bx of [118, 124]) {
  const t = (bx - 29) / 263,
    by = Math.round(66 + 16 * 4 * t * (1 - t)) - 1;
  rect(bx, by - 2, 3, 2, "#0b0a1c");
  set(bx + 3, by - 3, "#0b0a1c");
}

// write a plain RGB PNG
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4),
    body = Buffer.concat([Buffer.from(type), data]),
    sum = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  sum.writeUInt32BE(crc(body));
  return Buffer.concat([len, body, sum]);
};
const raw = Buffer.alloc(H * (W * 3 + 1));
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const c = px[y][x],
      o = y * (W * 3 + 1) + 1 + x * 3;
    raw[o] = parseInt(c.slice(1, 3), 16);
    raw[o + 1] = parseInt(c.slice(3, 5), 16);
    raw[o + 2] = parseInt(c.slice(5, 7), 16);
  }
const head = Buffer.alloc(13);
head.writeUInt32BE(W, 0);
head.writeUInt32BE(H, 4);
head[8] = 8;
head[9] = 2;
writeFileSync(
  "public/art/wallpaper.png",
  Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]),
);
console.log("drew wallpaper.png");
