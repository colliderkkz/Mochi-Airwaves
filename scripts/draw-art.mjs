// Draws every pixel asset in public/art from code, so all art shares one
// palette and one pixel grain. Run `node scripts/draw-art.mjs` after edits.
import sharp from "sharp";
import { writeFileSync } from "node:fs";

const C = {
  // night sky, horizon haze
  n0: "#100e22", n1: "#16132d", n2: "#1d1938", n3: "#252045", n4: "#2f2853",
  h1: "#3d3163", h2: "#4f3b70", h3: "#64477a", h4: "#7b5585",
  s1: "#fbf1ff", s2: "#c9c0ee", s3: "#8e88c6",
  moon1: "#fff3dc", moon2: "#f3d6b6", moon3: "#c9a7a0",
  city0: "#141128", city1: "#1b1734", city2: "#231d40",
  warm: "#ffd38f", warm2: "#f3a46b", pinkLit: "#f5a3bd", blueLit: "#9cc4f2",
  // room
  wall0: "#141226", wall1: "#191630", wall2: "#1f1b39",
  frame0: "#2c2340", frame1: "#45375c", frame2: "#65517c", frame3: "#8a73a0",
  cur0: "#2b2448", cur1: "#3b3263", cur2: "#4e437b", cur3: "#66599a",
  wood0: "#1e1520", wood1: "#2e2030", wood2: "#45303f", wood3: "#5f4253", wood4: "#80596c", wood5: "#a37a8b",
  // rose body
  r0: "#2a1a2c", r1: "#7c4262", r2: "#a95f84", r3: "#cf88a6", r4: "#eab0c6", r5: "#ffdce8",
  // cream
  p0: "#5f4a57", p1: "#b9988f", p2: "#e3c9b9", p3: "#f8e7d8", p4: "#fff6ec",
  // metal
  m0: "#211f2e", m1: "#3d3a52", m2: "#68648a", m3: "#a19db9", m4: "#dad7ec",
  glass: "#17142a", glass2: "#1f1b36", tick: "#6e6890", tick2: "#9a93bb",
  lcd0: "#142225", lcd1: "#1b2e31",
  red: "#ff6f86", red0: "#5a2534", red1: "#8a3349",
  vinyl0: "#141220", vinyl1: "#1d1a2b", vinyl2: "#2a2640", vinyl3: "#46415f", vinyl4: "#6f6993",
  ink: "#3b2c45", ink2: "#7a6378",
  lav0: "#3a2f5c", lav1: "#5a4b8a", lav2: "#7d6cb4", lav3: "#a796d6", lav4: "#cfc3f0",
  blue0: "#25335a", blue1: "#3b5187", blue2: "#5f7fbd", blue3: "#8faee0",
  leaf0: "#1f3a3a", leaf1: "#2f5a52", leaf2: "#4a8574",
};

// 3x5 pixel font for the tiny printed labels on devices
const F = {
  0: "111101101101111", 1: "010110010010111", 2: "111001111100111", 3: "111001111001111",
  4: "101101111001001", 5: "111100111001111", 6: "111100111101111", 7: "111001010010010",
  8: "111101111101111", 9: "111101111001111", A: "010101111101101", C: "111100100100111",
  D: "110101101101110", E: "111100110100111", F: "111100110100100", H: "101101111101101",
  I: "111010010010111", K: "101101110101101", L: "100100100100111", O: "111101101101111", P: "111101111100100", R: "110101110101101",
  S: "111100111001111", T: "111010010010010", U: "101101101101111", V: "101101101101010",
  Z: "111001010100111", M: "10001 11011 10101 10001 10001", N: "1001 1101 1011 1001 1001", W: "10001 10001 10101 11011 10001", ".": "000000000000010", "-": "000000111000000", " ": "000000000000000",
  "/": "001001010100100", "〒": "111000111010010",
};

class Canvas {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.p = new Array(w * h).fill(null);
  }
  px(x, y, c) {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.p[y * this.w + x] = c;
  }
  get(x, y) {
    return this.p[y * this.w + x];
  }
  rect(x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
  }
  // checkerboard blend between two colours
  dither(x, y, w, h, a, b, phase = 0) {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) this.px(x + i, y + j, (x + i + y + j + phase) % 2 ? b : a);
  }
  line(x0, y0, x1, y1, c, t = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n),
        y = Math.round(y0 + ((y1 - y0) * i) / n);
      this.rect(x, y, t, t, c);
    }
  }
  disc(cx, cy, r, c, ry = r) {
    for (let y = -ry; y <= ry; y++)
      for (let x = -r; x <= r; x++)
        if ((x * x) / (r * r + r) + (y * y) / (ry * ry + ry) <= 1) this.px(cx + x, cy + y, c);
  }
  // fills a box with chamfered corners
  box(x, y, w, h, c, cut = 1) {
    for (let j = 0; j < h; j++) {
      const k = Math.max(0, cut - Math.min(j, h - 1 - j));
      this.rect(x + k, y + j, w - 2 * k, 1, c);
    }
  }
  text(x, y, s, c) {
    for (const ch of s) {
      const g = F[ch] || F[" "],
        rows = g.includes(" ") ? g.split(" ") : g.match(/.{3}/g);
      rows.forEach((row, j) => [...row].forEach((b, i) => b === "1" && this.px(x + i, y + j, c)));
      x += rows[0].length + 1;
    }
  }
  each(fn) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) fn(x, y);
  }
  paths(ox = 0, colour) {
    const groups = new Map();
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; ) {
        const c = this.get(x, y);
        let e = x + 1;
        while (e < this.w && this.get(e, y) === c) e++;
        if (c) groups.set(colour || c, (groups.get(colour || c) || "") + `M${x + ox} ${y}h${e - x}v1h-${e - x}z`);
        x = e;
      }
    return [...groups].map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join("");
  }
}
const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" shape-rendering="crispEdges">${body}</svg>\n`;
const save = (name, w, h, body) => writeFileSync(`public/art/${name}.svg`, svg(w, h, body));
const sheet = (name, frames) => {
  const { w, h } = frames[0];
  save(name, w * frames.length, h, frames.map((f, i) => f.paths(i * w)).join(""));
};
// deterministic scatter
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/* ---------- night sky, shared by every window ---------- */
function sky(cv, x0, y0, w, h, { moon = true, tower = null, stars = 1 } = {}) {
  const bands = [C.n0, C.n1, C.n2, C.n3, C.n4, C.h1, C.h2, C.h3, C.h4];
  for (let y = 0; y < h; y++) {
    const t = (y / h) ** 1.8 * (bands.length - 1),
      i = Math.floor(t),
      f = t - i;
    for (let x = 0; x < w; x++) {
      // ordered 2x2 dither at band edges keeps gradients pixel-honest
      const m = [0.2, 0.7, 0.95, 0.45][(x % 2) + (y % 2) * 2];
      cv.px(x0 + x, y0 + y, bands[Math.min(bands.length - 1, i + (f > m ? 1 : 0))]);
    }
  }
  seed = 11;
  for (let n = 0; n < ((w * h) / 240) * stars; n++) {
    const x = x0 + Math.floor(rnd() * w),
      y = y0 + Math.floor(rnd() ** 1.7 * h * 0.66),
      r = rnd();
    cv.px(x, y, r > 0.88 ? C.s1 : r > 0.5 ? C.s2 : C.s3);
  }
  for (const [x, y] of [[0.16, 0.14], [0.47, 0.24], [0.6, 0.07], [0.9, 0.42], [0.31, 0.36]].slice(0, Math.round(5 * stars))) {
    const cx = x0 + Math.round(x * w),
      cy = y0 + Math.round(y * h);
    cv.px(cx, cy, C.s1);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) cv.px(cx + a, cy + b, C.s3);
  }
  if (moon) {
    const mx = x0 + Math.round(w * 0.8),
      my = y0 + Math.round(h * 0.22);
    for (let y = -10; y <= 10; y++)
      for (let x = -10; x <= 10; x++) {
        const inside = x * x + y * y <= 90,
          cut = (x + 4) ** 2 + (y + 3) ** 2 <= 80;
        if (inside && !cut) cv.px(mx + x, my + y, x + y > 7 ? C.moon2 : C.moon1);
      }
    for (const [a, b] of [[4, 5], [6, 0], [2, 7]]) cv.px(mx + a, my + b, C.moon3);
  }
  // distant hills
  for (let x = 0; x < w; x++) {
    const hh = Math.round(9 + 4 * Math.sin(x / 23) + 3 * Math.sin(x / 9 + 1));
    for (let y = h - hh; y < h; y++) cv.px(x0 + x, y0 + y, y === h - hh ? C.h2 : C.city2);
  }
  // skyline
  seed = 23;
  let x = 0;
  while (x < w) {
    const bw = 5 + Math.floor(rnd() * 9),
      bh = 7 + Math.floor(rnd() * 16);
    const col = rnd() > 0.5 ? C.city0 : C.city1;
    cv.rect(x0 + x, y0 + h - bh, bw, bh, col);
    if (rnd() > 0.6) cv.rect(x0 + x + 1, y0 + h - bh - 2, 2, 2, col);
    for (let wy = h - bh + 2; wy < h - 2; wy += 3)
      for (let wx = x + 1; wx < x + bw - 1; wx += 2)
        if (rnd() > 0.85) cv.px(x0 + wx, y0 + wy, rnd() > 0.8 ? C.pinkLit : rnd() > 0.7 ? C.blueLit : C.warm);
    x += bw + (rnd() > 0.7 ? 2 : 0);
  }
  if (tower) {
    const [tx, top] = tower,
      base = h;
    for (let y = top; y < base; y++) {
      const half = Math.round(1 + ((y - top) / (base - top)) * 5);
      cv.px(x0 + tx - half, y0 + y, C.city1);
      cv.px(x0 + tx + half, y0 + y, C.city1);
      if ((y - top) % 5 === 0) cv.rect(x0 + tx - half, y0 + y, half * 2 + 1, 1, C.city1);
      else if ((y - top) % 5 === 2) cv.px(x0 + tx, y0 + y, C.city1);
    }
    cv.rect(x0 + tx, y0 + top - 6, 1, 6, C.city2);
    cv.px(x0 + tx, y0 + top - 7, C.red1);
  }
}

/* ---------- room: wall, window, curtains, desk and props ---------- */
export const ROOM = { w: 384, h: 200, desk: 146, front: 182 };
async function room() {
  const { w: W, h: H, desk: dy, front: fy } = ROOM,
    cv = new Canvas(W, H);
  cv.rect(0, 0, W, H, C.wall1);
  for (let x = 6; x < W; x += 12) cv.dither(x, 0, 1, dy, C.wall1, C.wall2);
  // a small framed sea picture on the left wall
  cv.rect(8, 38, 26, 22, C.frame0);
  cv.rect(9, 39, 24, 20, C.p1);
  const pic = new Canvas(20, 16);
  sky(pic, 0, 0, 20, 16, { moon: false, stars: 0.3 });
  for (let y = 0; y < 16; y++) for (let x = 0; x < 20; x++) cv.px(11 + x, 41 + y, y > 10 ? (x + y) % 3 ? C.blue0 : C.blue1 : pic.get(x, y));
  cv.disc(25, 45, 2, C.moon1);
  cv.rect(20, 36, 2, 2, C.m2);
  // a paper calendar on the right wall
  cv.rect(352, 34, 22, 28, C.p1);
  cv.rect(353, 35, 20, 26, C.p3);
  cv.rect(353, 35, 20, 6, C.r3);
  cv.rect(362, 32, 2, 4, C.m2);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) cv.px(355 + c * 4, 44 + r * 4, r === 2 && c === 3 ? C.red : C.p0);
  // window
  const wx = 72,
    wy = 14,
    ww = 240,
    wh = 110;
  cv.rect(wx - 6, wy - 6, ww + 12, wh + 12, C.frame0);
  cv.rect(wx - 5, wy - 5, ww + 10, 1, C.frame2);
  cv.rect(wx - 5, wy - 5, 1, wh + 10, C.frame1);
  cv.rect(wx - 2, wy - 2, ww + 4, wh + 4, C.frame1);
  sky(cv, wx, wy, ww, wh, { tower: [52, 50] });
  cv.rect(wx + ww / 2 - 2, wy, 4, wh, C.frame1);
  cv.rect(wx + ww / 2 - 2, wy, 1, wh, C.frame2);
  cv.rect(wx, wy + 40, ww, 3, C.frame1);
  cv.rect(wx, wy + 40, ww, 1, C.frame2);
  for (let i = 0; i < 7; i++) cv.px(wx + 10 + i, wy + 12 - i, C.s3);
  for (let i = 0; i < 4; i++) cv.px(wx + 136 + i, wy + 10 - i, C.s3);
  // sill
  cv.rect(wx - 12, wy + wh + 4, ww + 24, 5, C.frame1);
  cv.rect(wx - 12, wy + wh + 4, ww + 24, 1, C.frame3);
  cv.rect(wx - 10, wy + wh + 9, ww + 20, 2, C.wall0);
  // curtains gathered by a ribbon, flaring below it
  for (const side of [0, 1]) {
    const edge = side ? wx + ww + 26 : wx - 26,
      tie = 82;
    cv.rect(side ? wx + ww - 8 : wx - 40, 2, 48, 3, C.frame1);
    cv.rect(side ? wx + ww - 8 : wx - 40, 2, 48, 1, C.frame3);
    for (let y = 5; y < dy - 8; y++) {
      const width = y < tie ? 34 - Math.round(((y - 5) / (tie - 5)) ** 2 * 18) : 16 + Math.round(((y - tie) / (dy - 8 - tie)) ** 0.8 * 16);
      for (let i = 0; i < width; i++) {
        const fold = Math.floor((i / width) * 34) % 8;
        const col = fold < 2 ? C.cur3 : fold < 4 ? C.cur2 : fold < 7 ? C.cur1 : C.cur0;
        cv.px(side ? edge - i : edge + i, y, col);
      }
      if (y === dy - 9) for (let i = 0; i < width; i++) cv.px(side ? edge - i : edge + i, y, C.cur0);
    }
    for (let i = 0; i < 18; i++) cv.px(side ? edge - i : edge + i, tie, C.r4), cv.px(side ? edge - i : edge + i, tie + 1, C.r2);
    cv.rect(side ? edge - 18 : edge + 15, tie - 1, 3, 4, C.r3);
  }
  // desk top plane seen from above, then the front lip
  cv.rect(0, dy, W, fy - dy, C.wood3);
  for (let y = dy; y < fy; y++) {
    const t = (y - dy) / (fy - dy);
    if (t < 0.12) cv.dither(0, y, W, 1, C.wood2, C.wood3, y);
    if (t > 0.86) cv.rect(0, y, W, 1, C.wood4);
  }
  seed = 5;
  for (let n = 0; n < 34; n++) {
    const y = dy + 5 + Math.floor(rnd() * (fy - dy - 6)),
      x = Math.floor(rnd() * W);
    cv.rect(x, y, 10 + Math.floor(rnd() * 36), 1, rnd() > 0.5 ? C.wood2 : C.wood4);
  }
  cv.rect(0, fy, W, 2, C.wood5);
  cv.rect(0, fy + 2, W, 6, C.wood2);
  cv.rect(0, fy + 8, W, H - fy - 8, C.wood0);
  cv.dither(0, fy + 8, W, 2, C.wood1, C.wood0);
  // lamp light pool
  const lx = 52;
  for (let j = 0; j < 12; j++)
    for (let i = -34; i <= 34; i++) {
      const d = (i / 34) ** 2 + ((j - 6) / 6) ** 2;
      if (d < 1 && (d < 0.45 || (i + j) % 2 === 0)) cv.px(lx + i, dy + 8 + j, C.wood4);
    }
  // radio shadow on the desk
  cv.dither(128, 170, 128, 4, C.wood2, C.wood3);
  cv.rect(132, 172, 120, 2, C.wood2);
  // desk lamp: weighted base, stem, dome shade
  cv.disc(lx, 160, 10, C.r0, 3);
  cv.disc(lx, 159, 9, C.r2, 3);
  cv.rect(lx - 6, 157, 8, 1, C.r4);
  cv.rect(lx - 1, 116, 2, 43, C.m2);
  cv.rect(lx - 1, 116, 1, 43, C.m4);
  for (let j = 0; j < 14; j++) {
    const half = Math.round(5 + Math.sqrt(j / 14) * 13);
    cv.rect(lx - half, 104 + j, half * 2, 1, j < 3 ? C.r4 : j < 11 ? C.r3 : C.r2);
  }
  cv.rect(lx - 18, 118, 36, 1, C.r1);
  cv.rect(lx - 13, 119, 26, 1, C.warm);
  cv.rect(lx - 8, 120, 16, 1, C.warm2);
  cv.rect(lx - 1, 102, 2, 2, C.m3);
  // letters fanned on the desk
  for (const [x, y, c2] of [[94, 160, C.p2], [98, 155, C.p3], [92, 151, C.p4]]) {
    cv.rect(x, y, 24, 14, C.p1);
    cv.rect(x + 1, y, 22, 13, c2);
    for (let i = 0; i < 11; i++) cv.px(x + 1 + i, y + Math.round(i * 0.5), C.p1), cv.px(x + 22 - i, y + Math.round(i * 0.5), C.p1);
  }
  cv.rect(108, 152, 5, 4, C.r3);
  cv.px(110, 153, C.r5);
  // cassette stack
  const kx = 268;
  for (let k = 0; k < 3; k++) {
    const y = 160 - k * 6,
      x = kx + [0, 3, 1][k];
    cv.rect(x, y, 30, 6, C.m0);
    cv.rect(x, y, 30, 1, C.m2);
    cv.rect(x + 3, y + 2, 24, 3, [C.p3, C.lav3, C.r4][k]);
    cv.rect(x + 5, y + 3, 12, 1, C.ink2);
  }
  cv.dither(kx - 1, 166, 34, 2, C.wood2, C.wood3);
  // mug
  const ux = 310,
    uy = 150;
  cv.disc(ux + 6, uy + 14, 8, C.wood2, 2);
  cv.rect(ux, uy, 13, 14, C.lav2);
  cv.rect(ux, uy, 13, 2, C.lav4);
  cv.rect(ux + 1, uy + 1, 11, 1, C.lav0);
  cv.rect(ux + 10, uy + 2, 3, 12, C.lav1);
  cv.rect(ux + 13, uy + 3, 3, 1, C.lav2);
  cv.rect(ux + 15, uy + 3, 1, 6, C.lav2);
  cv.rect(ux + 13, uy + 8, 3, 1, C.lav2);
  cv.rect(ux + 3, uy + 5, 4, 3, C.lav4);
  // little plant
  const px = 342,
    py = 156;
  cv.dither(px - 2, py + 10, 15, 2, C.wood2, C.wood3);
  cv.rect(px, py, 11, 10, C.r2);
  cv.rect(px, py, 11, 2, C.r4);
  cv.rect(px + 8, py + 2, 3, 8, C.r1);
  for (const [a, b, c2] of [[2, -8, 1], [5, -12, 2], [8, -7, 1], [4, -5, 0], [7, -4, 0]]) {
    cv.rect(px + a, py + b, 2, -b, [C.leaf0, C.leaf1, C.leaf2][c2]);
    cv.px(px + a, py + b, C.leaf2);
  }
  await sharp(Buffer.from(svg(W, H, cv.paths()))).png({ palette: true, colours: 256, effort: 10, dither: 0 }).toFile("public/art/room.png");
}

/* ---------- radio, 128 x 72; overlays are positioned in CSS ---------- */
function radio() {
  const cv = new Canvas(128, 72);
  // antenna
  cv.line(112, 20, 123, 1, C.m1, 2);
  cv.line(112, 20, 123, 1, C.m3, 1);
  cv.line(116, 13, 123, 1, C.m4, 1);
  cv.rect(122, 0, 3, 2, C.m4);
  cv.rect(109, 18, 7, 4, C.m1);
  cv.rect(110, 18, 5, 1, C.m3);
  // handle
  cv.rect(22, 8, 84, 4, C.m0);
  cv.rect(23, 9, 82, 2, C.m2);
  cv.rect(23, 9, 82, 1, C.m4);
  for (const x of [22, 101]) {
    cv.rect(x, 8, 5, 14, C.m0);
    cv.rect(x + 1, 9, 3, 12, C.m2);
    cv.rect(x + 1, 9, 1, 12, C.m3);
  }
  // body
  cv.box(1, 20, 126, 51, C.r0, 3);
  cv.box(2, 21, 124, 49, C.r3, 2);
  cv.rect(3, 23, 2, 44, C.r4);
  cv.rect(121, 23, 3, 44, C.r2);
  cv.rect(4, 64, 120, 4, C.r2);
  cv.rect(4, 67, 120, 1, C.r1);
  // top panel with keys
  cv.rect(4, 22, 118, 9, C.p2);
  cv.rect(4, 22, 118, 1, C.p4);
  cv.rect(4, 30, 118, 1, C.p1);
  cv.rect(4, 31, 118, 1, C.r1);
  for (let k = 0; k < 5; k++) {
    const x = 10 + k * 10;
    cv.rect(x - 1, 23, 10, 7, C.p0);
    cv.rect(x, 23, 8, 5, k === 0 ? C.r4 : C.p4);
    cv.rect(x, 27, 8, 1, k === 0 ? C.r2 : C.p1);
  }
  // key glyphs: play, pause, stop, rew, ff
  cv.px(13, 24, C.r1); cv.rect(13, 25, 2, 1, C.r1); cv.px(13, 26, C.r1);
  cv.rect(23, 24, 1, 3, C.p0); cv.rect(25, 24, 1, 3, C.p0);
  cv.rect(33, 24, 3, 3, C.p0);
  cv.text(76, 24, "MOCHI", C.r1);
  // pilot lamp socket
  cv.rect(110, 24, 5, 5, C.p0);
  cv.rect(111, 25, 3, 3, C.red0);
  // speaker
  const sx = 28,
    sy = 48;
  cv.disc(sx, sy, 15, C.r0);
  cv.disc(sx, sy, 14, C.r1);
  cv.disc(sx, sy, 12, C.p0);
  for (let y = -12; y <= 12; y++)
    for (let x = -12; x <= 12; x++)
      if (x * x + y * y <= 132) cv.px(sx + x, sy + y, (x + 12) % 2 === 0 && (y + 12) % 2 === 0 ? C.r0 : x + y < -8 ? C.p2 : C.p1);
  for (let a = 0; a < 40; a++) {
    const t = Math.PI * (1.05 + a / 50);
    cv.px(sx + Math.round(Math.cos(t) * 14), sy + Math.round(Math.sin(t) * 14), C.r4);
  }
  cv.disc(sx, sy, 3, C.r1);
  cv.disc(sx, sy, 2, C.r2);
  cv.px(sx - 1, sy - 1, C.r4);
  // dial window
  cv.rect(48, 34, 72, 17, C.m0);
  cv.rect(49, 35, 70, 15, C.m2);
  cv.rect(49, 35, 70, 1, C.m4);
  cv.rect(51, 37, 66, 11, C.glass);
  cv.rect(51, 37, 66, 1, C.glass2);
  const labels = [["88", 54], ["94", 70], ["100", 84], ["106", 102]];
  for (const [t, x] of labels) cv.text(x, 38, t, C.tick);
  for (let x = 53; x <= 115; x += 2) cv.rect(x, x % 8 === 5 ? 44 : 45, 1, x % 8 === 5 ? 3 : 2, x % 8 === 5 ? C.tick2 : C.tick);
  // lcd
  cv.rect(50, 53, 34, 11, C.m0);
  cv.rect(51, 54, 32, 9, C.lcd0);
  cv.rect(51, 54, 32, 1, C.lcd1);
  // knobs
  for (const [kx, ky, r] of [[96, 58, 5], [112, 57, 7]]) {
    cv.disc(kx, ky + 1, r, C.r0);
    cv.disc(kx, ky, r, C.m1);
    for (let a = 0; a < 24; a++) {
      const t = (a / 24) * Math.PI * 2;
      cv.px(kx + Math.round(Math.cos(t) * r), ky + Math.round(Math.sin(t) * r), a % 2 ? C.m2 : C.m0);
    }
    cv.disc(kx, ky, r - 2, C.m3);
    cv.disc(kx - 1, ky - 1, r - 4, C.m4);
    cv.rect(kx, ky - r + 2, 1, 3, C.m1);
  }
  // screws and a cream pinstripe
  for (const [x, y] of [[6, 34], [6, 62], [119, 34], [119, 62]]) cv.px(x, y, C.r1), cv.px(x + 1, y, C.r4);
  cv.rect(48, 66, 72, 1, C.p2);
  // feet
  cv.rect(10, 70, 10, 2, C.r0);
  cv.rect(108, 70, 10, 2, C.r0);
  save("radio", 128, 72, cv.paths());
}

/* ---------- live studio wall ---------- */
function studio() {
  const W = 344,
    H = 152,
    mid = W / 2,
    cv = new Canvas(W, H);
  cv.rect(0, 0, W, H, C.wall1);
  for (let x = 6; x < W; x += 12) cv.dither(x, 0, 1, 118, C.wall1, C.wall2);
  // acoustic panels either side
  for (const ox of [mid - 156, mid + 60])
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 5; i++) {
        const x = ox + i * 19,
          y = 18 + j * 19;
        cv.rect(x, y, 17, 17, C.wall0);
        cv.rect(x + 1, y + 1, 15, 15, C.wall2);
        for (let k = 1; k < 16; k += 3)
          if ((i + j) % 2) cv.rect(x + k, y + 1, 1, 15, C.wall0);
          else cv.rect(x + 1, y + k, 15, 1, C.wall0);
      }
  // small round window
  const cx = mid,
    cy = 54;
  cv.disc(cx, cy, 30, C.frame0);
  cv.disc(cx, cy, 28, C.frame2);
  cv.disc(cx, cy, 26, C.frame1);
  const tmp = new Canvas(52, 52);
  sky(tmp, 0, 0, 52, 52, { moon: false, stars: 0.6 });
  for (let y = -24; y <= 24; y++) for (let x = -24; x <= 24; x++) if (x * x + y * y <= 24 * 24 + 6) cv.px(cx + x, cy + y, tmp.get(x + 26, y + 26));
  for (let y = -6; y <= 6; y++)
    for (let x = -6; x <= 6; x++) if (x * x + y * y <= 30 && (x + 3) ** 2 + (y + 2) ** 2 > 22) cv.px(cx + 10 + x, cy - 10 + y, C.moon1);
  for (let i = 0; i < 6; i++) cv.px(cx - 14 + i, cy - 8 - i, C.s3);
  // ON AIR sign housing (lit state is a CSS overlay)
  cv.rect(mid - 30, 4, 60, 2, C.m1);
  cv.rect(mid - 2, 0, 4, 6, C.m1);
  cv.rect(mid - 32, 6, 64, 16, C.m0);
  cv.rect(mid - 31, 7, 62, 14, C.red0);
  cv.text(mid - 12, 11, "ON AIR", C.red1);
  // shelf
  const dy = 118;
  cv.rect(0, dy, W, 2, C.wood5);
  cv.rect(0, dy + 2, W, 6, C.wood3);
  cv.rect(0, dy + 8, W, 2, C.wood1);
  cv.rect(0, dy + 10, W, H - dy - 10, C.wood2);
  for (let n = 0; n < 22; n++) cv.rect((n * 53) % W, dy + 14 + ((n * 7) % 20), 18 + (n % 3) * 9, 1, C.wood1);
  cv.dither(mid - 66, dy + 1, 132, 3, C.wood3, C.wood2);
  // microphone on a stand, left
  const mx = mid - 90;
  cv.rect(mx - 8, dy - 3, 18, 3, C.m1);
  cv.rect(mx - 8, dy - 3, 18, 1, C.m3);
  cv.rect(mx, dy - 30, 2, 27, C.m2);
  cv.box(mx - 3, dy - 46, 8, 17, C.m1, 2);
  for (let y = dy - 44; y < dy - 31; y += 2) cv.rect(mx - 2, y, 6, 1, C.m3);
  // headphones and a mug, right
  const hx = mid + 90;
  for (let a = 0; a <= 20; a++) {
    const t = Math.PI * (1 + a / 20);
    cv.rect(hx + Math.round(Math.cos(t) * 12), dy - 10 + Math.round(Math.sin(t) * 12), 2, 2, C.lav1);
  }
  cv.box(hx - 14, dy - 10, 6, 10, C.lav2, 1);
  cv.box(hx + 10, dy - 10, 6, 10, C.lav2, 1);
  const ux = mid + 118;
  cv.rect(ux, dy - 12, 11, 12, C.r2);
  cv.rect(ux, dy - 12, 11, 2, C.r4);
  cv.rect(ux + 11, dy - 9, 3, 6, C.r2);
  cv.rect(ux + 12, dy - 8, 1, 4, C.wall1);
  save("studio", W, H, cv.paths());
}

/* ---------- phonograph; record and tonearm are animated sheets ---------- */
const PH = { w: 176, h: 108, cx: 66, cy: 58, rx: 46, ry: 21, pivot: [140, 42] };
function phono() {
  const { w, h, cx, cy, rx, ry } = PH,
    cv = new Canvas(w, h);
  // open smoked-acrylic dust cover leaning back
  cv.rect(12, 2, 152, 1, C.m3);
  cv.rect(12, 3, 1, 27, C.m2);
  cv.rect(163, 3, 1, 27, C.m2);
  for (let y = 4; y < 30; y += 2) for (let x = 13; x < 163; x++) if ((x + y) % 6 === 0) cv.px(x, y, C.m1);
  for (let i = 0; i < 20; i++) cv.px(28 + i * 2, 27 - i, C.m3), cv.px(29 + i * 2, 27 - i, C.m2);
  for (let i = 0; i < 8; i++) cv.px(76 + i * 2, 27 - i, C.m2);
  cv.rect(28, 28, 12, 3, C.m3);
  cv.rect(136, 28, 12, 3, C.m3);
  // plinth top
  cv.rect(4, 30, 168, 54, C.wood0);
  cv.rect(5, 31, 166, 52, C.p2);
  cv.rect(5, 31, 166, 1, C.p4);
  cv.rect(5, 81, 166, 2, C.p1);
  cv.rect(8, 34, 160, 1, C.p3);
  cv.rect(8, 78, 160, 1, C.p1);
  // platter with strobe dots on the rim
  cv.disc(cx, cy + 3, rx + 2, C.p0, ry + 2);
  cv.disc(cx, cy + 2, rx + 1, C.m1, ry + 1);
  cv.disc(cx, cy, rx + 1, C.m2, ry + 1);
  for (let a = 0; a < 64; a++) {
    const t = (a / 64) * Math.PI * 2;
    if (Math.sin(t) > 0) cv.px(cx + Math.round(Math.cos(t) * (rx + 1)), cy + Math.round(Math.sin(t) * (ry + 1)) + 1, a % 2 ? C.m4 : C.m1);
  }
  cv.disc(cx, cy, rx - 1, C.vinyl0, ry - 1);
  // tonearm base and rest
  const [px, py] = PH.pivot;
  cv.disc(px, py + 2, 9, C.p0, 5);
  cv.disc(px, py, 9, C.m1, 5);
  cv.disc(px, py, 7, C.m3, 4);
  cv.disc(px - 1, py - 1, 4, C.m4, 2);
  cv.rect(158, 66, 4, 8, C.m1);
  cv.rect(157, 65, 6, 2, C.m3);
  // speed and power controls on the deck
  cv.rect(132, 62, 14, 8, C.p1);
  cv.rect(133, 63, 5, 5, C.p4);
  cv.rect(140, 63, 5, 5, C.p0);
  cv.text(130, 72, "33 45", C.ink2);
  // front face
  cv.rect(4, 84, 168, 20, C.wood1);
  cv.rect(4, 84, 168, 1, C.wood4);
  cv.rect(5, 85, 166, 17, C.wood2);
  for (let n = 0; n < 9; n++) cv.rect(8 + ((n * 37) % 150), 88 + ((n * 5) % 12), 14, 1, C.wood1);
  // speaker grilles
  for (const gx of [12, 132]) {
    cv.rect(gx, 87, 32, 13, C.wood0);
    for (let y = 88; y < 99; y += 2) for (let x = gx + 1; x < gx + 31; x += 2) cv.px(x, y, C.p0);
  }
  // centre plate and lamp
  cv.rect(56, 88, 64, 11, C.m1);
  cv.rect(57, 89, 62, 9, C.m2);
  cv.rect(57, 89, 62, 1, C.m4);
  cv.text(62, 91, "MOCHI", C.m0);
  cv.text(87, 91, "PHONO", C.r1);
  cv.rect(112, 91, 4, 4, C.red0);
  // feet and shadow
  cv.rect(10, 104, 14, 3, C.wood0);
  cv.rect(152, 104, 14, 3, C.wood0);
  save("phono", w, h, cv.paths());

  // record sheet: grooves and sheen stay put, the label turns
  const frames = [],
    n = 12,
    R = rx - 2,
    RY = ry - 1;
  for (let f = 0; f < n; f++) {
    const fr = new Canvas(R * 2 + 1, RY * 2 + 1),
      turn = (f / n) * Math.PI * 2;
    for (let y = -RY; y <= RY; y++)
      for (let x = -R; x <= R; x++) {
        const u = x / R,
          v = y / RY,
          d = Math.hypot(u, v);
        if (d > 1.0) continue;
        const ang = Math.atan2(v, u);
        let c;
        if (d > 0.96) c = C.vinyl2;
        else if (d > 0.34) {
          c = Math.floor(d * 34) % 2 ? C.vinyl1 : C.vinyl0;
          const sheen = Math.cos(2 * (ang + 0.75));
          if (sheen > 0.93 && d > 0.45 && d < 0.9) c = d > 0.6 && d < 0.75 ? C.vinyl4 : C.vinyl3;
          else if (sheen > 0.8 && d > 0.5 && d < 0.85) c = C.vinyl2;
        } else if (d > 0.3) c = C.r1;
        else {
          c = C.r3;
          const a = ang - turn,
            ux = Math.cos(a) * d,
            uy = Math.sin(a) * d;
          if (Math.abs(uy) < 0.045 && ux > 0.08) c = C.p4;
          if (Math.hypot(ux + 0.17, uy - 0.1) < 0.05) c = C.r5;
          if (d > 0.22 && Math.cos(a) < -0.6) c = C.r2;
          if (d < 0.05) c = C.vinyl0;
        }
        fr.px(x + R, y + RY, c);
      }
    frames.push(fr);
  }
  sheet("record", frames);

  // tonearm sheet: frame 0 rests, frames 1..8 travel outer to inner groove
  const arm = [];
  const restHead = [158, 63];
  const outer = [cx + 32, cy + 6],
    inner = [cx + 14, cy + 2];
  for (let f = 0; f < 9; f++) {
    const a = new Canvas(w, h);
    const t = (f - 1) / 7,
      head = f === 0 ? restHead : [outer[0] + (inner[0] - outer[0]) * t, outer[1] + (inner[1] - outer[1]) * t];
    const [hx, hy] = head.map(Math.round);
    // counterweight behind the pivot
    const dx = hx - px,
      dy2 = hy - py,
      len = Math.hypot(dx, dy2);
    const bx = Math.round(px - (dx / len) * 9),
      by = Math.round(py - (dy2 / len) * 5);
    a.disc(bx, by, 3, C.m0, 3);
    a.disc(bx, by, 2, C.m2, 2);
    a.line(px, py, hx, hy, C.m0, 2);
    a.line(px, py - 1, hx, hy - 1, C.m3, 2);
    a.line(px, py - 1, hx, hy - 1, C.m4, 1);
    a.rect(px - 1, py - 2, 3, 3, C.m1);
    // headshell and finger lift
    a.rect(hx - 3, hy - 2, 6, 4, C.m0);
    a.rect(hx - 2, hy - 2, 4, 2, C.m3);
    a.rect(hx - 2, hy + 1, 2, 1, C.r2);
    arm.push(a);
  }
  sheet("tonearm", arm);
}

/* ---------- mailbox ---------- */
function mailbox() {
  const W = 120,
    H = 120,
    cv = new Canvas(W, H);
  // wall-mounted post with a little hood lamp
  cv.rect(56, 0, 8, 6, C.m1);
  cv.rect(48, 6, 24, 4, C.m2);
  cv.rect(48, 6, 24, 1, C.m4);
  cv.rect(56, 10, 8, 2, C.warm);
  for (let i = -6; i <= 6; i++) if (i % 2 === 0) cv.px(60 + i, 12, C.warm2);
  // body
  const x = 28,
    y = 26,
    w = 64,
    h = 82;
  for (let j = 0; j < 14; j++) {
    const k = Math.round(14 - Math.sqrt(196 - (14 - j) ** 2) * 1);
    cv.rect(x + k, y + j, w - 2 * k, 1, C.r0);
  }
  cv.rect(x, y + 14, w, h - 14, C.r0);
  for (let j = 1; j < 14; j++) {
    const k = Math.round(14 - Math.sqrt(196 - (14 - j) ** 2)) + 1;
    cv.rect(x + k, y + j, w - 2 * k, 1, j < 4 ? C.lav4 : C.lav3);
  }
  cv.rect(x + 1, y + 14, w - 2, h - 15, C.lav2);
  cv.rect(x + 2, y + 14, 3, h - 16, C.lav3);
  cv.rect(x + w - 6, y + 14, 4, h - 16, C.lav1);
  // slot with lip
  cv.rect(x + 12, y + 20, 40, 3, C.lav4);
  cv.rect(x + 12, y + 23, 40, 4, C.n0);
  cv.rect(x + 12, y + 27, 40, 1, C.lav1);
  // emblem
  cv.rect(x + 22, y + 34, 20, 16, C.p3);
  cv.rect(x + 22, y + 49, 20, 1, C.p1);
  for (const [a, b, c2] of [[4, 3, 13], [4, 6, 13]]) cv.rect(x + 22 + a, y + 34 + b, c2, 1, C.r2);
  cv.rect(x + 32, y + 40, 1, 7, C.r2);
  // door
  cv.rect(x + 8, y + 56, 48, 22, C.lav1);
  cv.rect(x + 9, y + 57, 46, 20, C.lav2);
  cv.rect(x + 9, y + 57, 46, 1, C.lav3);
  cv.rect(x + 30, y + 65, 4, 4, C.warm2);
  cv.px(x + 31, y + 66, C.warm);
  // mount and post
  cv.rect(x + 20, y + h, 24, 4, C.m1);
  cv.rect(x + 26, y + h + 4, 12, H - y - h - 4, C.m1);
  cv.rect(x + 26, y + h + 4, 2, H - y - h - 4, C.m2);
  save("mailbox", W, H, cv.paths());
}

function envelope() {
  const cv = new Canvas(28, 18);
  cv.rect(0, 0, 28, 18, C.p1);
  cv.rect(1, 1, 26, 16, C.p3);
  for (let i = 0; i < 13; i++) cv.px(1 + i, 1 + Math.round(i * 0.62), C.p1), cv.px(26 - i, 1 + Math.round(i * 0.62), C.p1);
  cv.rect(19, 3, 6, 5, C.r3);
  cv.rect(20, 4, 4, 3, C.r4);
  cv.disc(14, 9, 2, C.r2);
  cv.px(13, 8, C.r4);
  save("envelope", 28, 18, cv.paths());
}

/* ---------- cassette window with turning reels ---------- */
function reels() {
  const frames = [];
  for (let f = 0; f < 4; f++) {
    const cv = new Canvas(26, 11);
    cv.rect(0, 0, 26, 11, C.m0);
    cv.rect(1, 1, 24, 9, C.glass2);
    cv.rect(7, 3, 12, 5, C.wood1);
    for (const rx of [6, 19]) {
      cv.disc(rx, 5, 4, C.p2);
      cv.disc(rx, 5, 2, C.m1);
      for (let s = 0; s < 3; s++) {
        const t = (s / 3) * Math.PI * 2 + (f / 4) * ((Math.PI * 2) / 3);
        cv.px(rx + Math.round(Math.cos(t) * 3), 5 + Math.round(Math.sin(t) * 3), C.m0);
      }
      cv.px(rx, 5, C.p4);
    }
    frames.push(cv);
  }
  sheet("reels", frames);
}

/* ---------- default podcast cover: a tape on a night label ---------- */
function cover() {
  const cv = new Canvas(32, 32);
  sky(cv, 0, 0, 32, 32, { moon: false });
  cv.disc(24, 7, 3, C.moon1);
  cv.disc(23, 6, 3, C.n1);
  const x = 4,
    y = 12;
  cv.box(x, y, 24, 15, C.m0, 1);
  cv.rect(x + 1, y + 1, 22, 13, C.r3);
  cv.rect(x + 1, y + 1, 22, 1, C.r4);
  cv.rect(x + 3, y + 3, 18, 7, C.p3);
  cv.rect(x + 6, y + 5, 12, 3, C.m0);
  cv.px(x + 8, y + 6, C.p2);
  cv.px(x + 15, y + 6, C.p2);
  cv.rect(x + 6, y + 11, 12, 3, C.r1);
  save("cover", 32, 32, cv.paths());
}

/* ---------- archive shelf for the podcast header ---------- */
function shelf() {
  const W = 168,
    H = 44,
    cv = new Canvas(W, H);
  const cols = [[C.r3, C.r4], [C.lav2, C.lav3], [C.p2, C.p3], [C.blue2, C.blue3], [C.m2, C.m3], [C.r2, C.r4], [C.lav1, C.lav3]];
  let x = 4,
    n = 0;
  while (x < W - 30) {
    const [a, b] = cols[n % cols.length],
      h = 26 + ((n * 5) % 7);
    cv.rect(x, H - 8 - h, 7, h, C.m0);
    cv.rect(x + 1, H - 7 - h, 5, h - 2, a);
    cv.rect(x + 1, H - 7 - h, 1, h - 2, b);
    cv.rect(x + 2, H - 3 - h + 6, 3, 9, C.p4);
    x += 8;
    n++;
  }
  // a tape lying down and a deck
  cv.box(x + 2, H - 16, 26, 8, C.m0, 1);
  cv.rect(x + 3, H - 15, 24, 6, C.r3);
  cv.rect(x + 6, H - 14, 18, 3, C.p3);
  cv.rect(0, H - 8, W, 2, C.wood5);
  cv.rect(0, H - 6, W, 4, C.wood3);
  cv.rect(0, H - 2, W, 2, C.wood1);
  save("shelf", W, H, cv.paths());
}

/* ---------- lit ON AIR sign, laid over the dark one in studio.svg ---------- */
function onair() {
  const cv = new Canvas(62, 14);
  cv.rect(0, 0, 62, 14, C.red1);
  cv.rect(0, 0, 62, 1, C.red);
  cv.dither(1, 1, 60, 12, C.red1, C.red, 1);
  cv.rect(3, 2, 56, 10, C.red);
  cv.text(19, 4, "ON AIR", C.r5);
  save("onair", 62, 14, cv.paths());
}

/* ---------- radio waves leaving the tower while on air ---------- */
function waves() {
  const frames = [];
  for (let f = 0; f < 6; f++) {
    const cv = new Canvas(48, 26);
    for (let k = 0; k < 3; k++) {
      const r = 4 + ((k * 7 + f * 2.4) % 21);
      const col = r < 10 ? C.red : r < 17 ? C.red1 : C.red0;
      for (let a = 0; a < 48; a++) {
        const t = Math.PI * (1.12 + (a / 47) * 0.76);
        if (a % 3 !== 1) cv.px(24 + Math.round(Math.cos(t) * r * 1.1), 25 + Math.round(Math.sin(t) * r), col);
      }
    }
    frames.push(cv);
  }
  sheet("waves", frames);
}

/* ---------- record sleeves, one colourway per frame ---------- */
function sleeves() {
  const ways = [[C.r3, C.r4, C.r1], [C.lav2, C.lav3, C.lav0], [C.blue2, C.blue3, C.blue0], [C.p2, C.p3, C.p0]];
  sheet(
    "sleeves",
    ways.map(([a, b, d], i) => {
      const cv = new Canvas(24, 24);
      cv.disc(15, 10, 9, C.vinyl1);
      for (let r = 3; r < 9; r += 2) for (let t = 0; t < 40; t++) cv.px(15 + Math.round(Math.cos(t / 6.4) * r), 10 + Math.round(Math.sin(t / 6.4) * r), C.vinyl0);
      cv.disc(15, 10, 2, b);
      cv.rect(0, 4, 17, 20, d);
      cv.rect(1, 5, 15, 18, a);
      cv.rect(1, 5, 15, 1, b);
      cv.rect(1, 5, 1, 18, b);
      if (i % 2) for (let k = 0; k < 4; k++) cv.rect(3, 9 + k * 3, 11, 1, b);
      else cv.disc(8, 14, 4, b), cv.disc(8, 14, 2, a);
      return cv;
    }),
  );
}

/* ---------- small logo ---------- */
function logo() {
  const cv = new Canvas(16, 16);
  cv.line(9, 1, 13, 5, C.m3);
  cv.box(1, 5, 14, 9, C.r0, 1);
  cv.rect(2, 6, 12, 7, C.r3);
  cv.rect(2, 6, 12, 1, C.r4);
  cv.disc(5, 9, 2, C.p0);
  cv.px(5, 9, C.p2);
  cv.rect(9, 8, 4, 2, C.glass);
  cv.px(11, 8, C.red);
  cv.rect(9, 11, 1, 1, C.p4);
  cv.rect(11, 11, 2, 1, C.p4);
  cv.rect(3, 14, 2, 1, C.r0);
  cv.rect(11, 14, 2, 1, C.r0);
  save("logo", 16, 16, cv.paths());
}

/* ---------- 9x9 interface glyphs drawn in currentColor ---------- */
function icons() {
  const draw = {
    play: (c) => { for (let i = 0; i < 4; i++) c.rect(2 + i, 1 + i, 1, 7 - i * 2, 1); c.rect(2, 1, 1, 7, 1); },
    pause: (c) => { c.rect(2, 1, 2, 7, 1); c.rect(5, 1, 2, 7, 1); },
    stop: (c) => c.rect(2, 2, 5, 5, 1),
    close: (c) => { for (let i = 0; i < 6; i++) c.px(1 + i, 1 + i, 1), c.px(2 + i, 1 + i, 1), c.px(7 - i, 1 + i, 1), c.px(6 - i, 1 + i, 1); },
    record: (c) => c.disc(4, 4, 3, 1),
    mic: (c) => { c.box(3, 0, 3, 5, 1, 0); c.px(1, 3, 1); c.px(7, 3, 1); c.rect(1, 4, 1, 1, 1); c.rect(7, 4, 1, 1, 1); c.rect(2, 5, 5, 1, 1); c.rect(4, 6, 1, 2, 1); c.rect(2, 8, 5, 1, 1); },
    upload: (c) => { c.rect(4, 1, 1, 5, 1); c.rect(3, 2, 3, 1, 1); c.rect(2, 3, 1, 1, 1); c.rect(6, 3, 1, 1, 1); c.rect(1, 7, 7, 1, 1); c.rect(1, 6, 1, 1, 1); c.rect(7, 6, 1, 1, 1); },
    letter: (c) => { c.rect(0, 1, 9, 7, 1); c.rect(1, 2, 7, 5, null); c.px(1, 2, 1); c.px(2, 3, 1); c.px(3, 4, 1); c.px(4, 5, 1); c.px(5, 4, 1); c.px(6, 3, 1); c.px(7, 2, 1); },
    vol: (c) => { c.rect(0, 3, 2, 3, 1); c.rect(2, 2, 1, 5, 1); c.rect(3, 1, 1, 7, 1); c.rect(5, 3, 1, 3, 1); c.rect(7, 2, 1, 5, 1); },
    plus: (c) => { c.rect(4, 1, 1, 7, 1); c.rect(1, 4, 7, 1, 1); },
    pin: (c) => { c.rect(2, 0, 5, 1, 1); c.rect(3, 1, 3, 3, 1); c.rect(1, 4, 7, 1, 1); c.rect(4, 5, 1, 4, 1); },
    reply: (c) => { c.rect(3, 1, 1, 5, 1); c.rect(2, 2, 1, 3, 1); c.px(1, 3, 1); c.rect(4, 3, 3, 1, 1); c.rect(7, 4, 1, 3, 1); },
    wave: (c) => { c.rect(4, 4, 1, 1, 1); for (const r of [2, 4]) for (let a = -2; a <= 2; a++) c.px(4 + r, 4 + Math.round((a * r) / 3), 1), c.px(4 - r, 4 + Math.round((a * r) / 3), 1); },
  };
  let body = "";
  for (const [name, fn] of Object.entries(draw)) {
    const c = new Canvas(9, 9);
    fn(c);
    body += `<symbol id="${name}" viewBox="0 0 9 9">${c.paths(0, "currentColor")}</symbol>`;
  }
  writeFileSync("public/art/icons.svg", `<svg xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">${body}</svg>\n`);
}

await room();
radio();
studio();
phono();
mailbox();
envelope();
reels();
cover();
shelf();
onair();
waves();
sleeves();
logo();
icons();
console.log("art drawn");
