// Draws the desktop's listening corner: a little isometric room at night with a
// tape recorder, a cat in headphones asleep on a cushion, moonlight through the
// window. Two 12-frame sprite sheets: public/art/corner-idle.png and corner-play.png.
// Run: node scripts/draw-corner.mjs
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 160,
  H = 148,
  F = 12,
  OX = 80,
  OY = 68,
  N = 36;
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => {
  const A = hex(a),
    B = hex(b);
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
};
const proj = (x, y, z) => [Math.floor(OX + 2 * (x - y)), Math.floor(OY + (x + y) - z)];

function frame(f, playing) {
  const px = Array.from({ length: H }, () => Array(W).fill(null));
  const set = (x, y, c) => {
    if (c && x >= 0 && x < W && y >= 0 && y < H) px[y][x] = c;
  };
  const get = (x, y) => (x >= 0 && x < W && y >= 0 && y < H ? px[y][x] : null);
  // a flat face: point(u, v) = p0 + u * du + v * dv, painted by colour(u, v)
  function face(p0, du, dv, U, V, colour) {
    for (let u = 0; u < U; u += 0.25)
      for (let v = 0; v < V; v += 0.25) {
        const [sx, sy] = proj(p0[0] + u * du[0] + v * dv[0], p0[1] + u * du[1] + v * dv[1], p0[2] + u * du[2] + v * dv[2]);
        set(sx, sy, colour(u, v));
      }
  }
  // a box seen from the front: its y+ face, x+ face and top
  function box(x0, y0, z0, dx, dy, dz, c) {
    face([x0, y0 + dy, z0], [1, 0, 0], [0, 0, 1], dx, dz, typeof c.left === "function" ? c.left : () => c.left);
    face([x0 + dx, y0, z0], [0, 1, 0], [0, 0, 1], dy, dz, typeof c.right === "function" ? c.right : () => c.right);
    face([x0, y0, z0 + dz], [1, 0, 0], [0, 1, 0], dx, dy, typeof c.top === "function" ? c.top : () => c.top);
  }
  function sprite(rows, x, y, pal) {
    rows.forEach((row, j) => [...row].forEach((ch, i) => set(x + i, y + j, pal[ch])));
  }
  const flicker = 0.16 + 0.05 * Math.sin((f / F) * Math.PI * 2 * 2);

  // left wall, with the window and a string of lights
  const lights = ["#ffe58a", "#ff8fb8", "#9fe3cf", "#a796d6"];
  face([0, 0, 0], [0, 1, 0], [0, 0, 1], N, 64, (y, z) => {
    if (z > 62) return "#6a5ab0";
    if (z < 3) return "#1d1740";
    if (Math.abs(z - 57 + 0.12 * ((y % 6) - 3) ** 2) < 0.5) return "#151230";
    if (z >= 22 && z < 50 && y >= 8 && y < 26) {
      if (z < 23.5 || z >= 48.5 || y < 9.5 || y >= 24.5 || Math.abs(y - 17) < 0.6 || Math.abs(z - 36) < 0.6) return "#8f80d0";
      const moon = Math.hypot((y - 21) * 1.6, z - 43);
      if (moon < 3.2) return moon > 2.4 ? "#f2c9a8" : "#fbe6cf";
      const star = (Math.floor(y * 3) * 7 + Math.floor(z * 3) * 13) % 61;
      if (star === 0) return (f + Math.floor(y)) % 4 === 0 ? "#a796d6" : "#ece5f5";
      return mix("#141130", "#2a1f52", (48 - z) / 26);
    }
    return mix("#2c2456", "#3a2f70", z / 64);
  });
  // right wall: a shelf of tapes, a poster, the lamp's glow
  face([0, 0, 0], [1, 0, 0], [0, 0, 1], N, 64, (x, z) => {
    if (z > 62) return "#7d6cc4";
    if (z < 3) return "#241c4c";
    if (Math.abs(z - 57 + 0.12 * ((x % 6) - 3) ** 2) < 0.5) return "#151230";
    if (x >= 3 && x < 15 && z >= 33 && z < 34.5) return "#6a4152";
    if (x >= 4 && x < 14 && z >= 34.5 && z < 39) {
      const k = Math.floor((x - 4) / 2);
      return ["#e9a6c0", "#9fe3cf", "#ffe58a", "#a796d6", "#ff8fb8"][k] && (x - 4) % 2 < 1.5
        ? ["#e9a6c0", "#9fe3cf", "#ffe58a", "#a796d6", "#ff8fb8"][k]
        : null;
    }
    if (x >= 17 && x < 27 && z >= 28 && z < 46) {
      if (x < 17.75 || x >= 26.25 || z < 28.75 || z >= 45.25) return "#e9a6c0";
      if (z > 39 && z < 42 && x > 19 && x < 25) return "#3b2c45";
      if (Math.hypot(x - 22, z - 34) < 2.6) return Math.hypot(x - 22, z - 34) < 1 ? "#3b2c45" : "#ff8fb8";
      return "#f1e4d3";
    }
    const glow = Math.max(0, 1 - Math.hypot(x - 32, z - 34) / 14);
    return mix(mix("#352b68", "#463a86", z / 64), "#ffcf8a", glow * glow * flicker * 2.2);
  });
  // the bulbs, drawn on top so they read as little dots
  for (let i = 2; i < N; i += 4) {
    const on = (i / 4 + f) % 3 !== 0;
    const c = on ? lights[(i / 4) % 4] : "#4a3a80";
    for (const [x, y] of [proj(0, i, 56), proj(i, 0, 56)]) {
      set(x, y, c);
      set(x + 1, y, c);
    }
  }
  // floor: planks, a round rug, moonlight falling in from the window
  face([0, 0, 0], [1, 0, 0], [0, 1, 0], N, N, (x, y) => {
    let c = Math.floor(y) % 6 === 0 ? "#3a2945" : (Math.floor(x + (Math.floor(y / 6) % 2) * 9) % 18 === 0 ? "#3a2945" : "#4a3456");
    const r = Math.hypot((x - 22.5) / 1.1, y - 24.5);
    if (r < 10) c = r > 9 ? "#8a5f9a" : Math.floor(r) % 3 === 0 ? "#6e4b82" : "#5e406f";
    if (x < 24 && y >= 8 + 0.45 * x && y < 26 + 0.45 * x) c = mix(c, "#c8b8ff", 0.32 * (1 - x / 26));
    const lamp = Math.max(0, 1 - Math.hypot(x - 31, y - 6) / 9);
    return mix(c, "#ffcf8a", lamp * flicker * 1.6);
  });
  // the diorama's base
  face([0, N, -6], [1, 0, 0], [0, 0, 1], N, 6, (x, z) => (z > 5 ? "#5b4d9c" : "#1d1838"));
  face([N, 0, -6], [0, 1, 0], [0, 0, 1], N, 6, (y, z) => (z > 5 ? "#7d6cc4" : "#2a2150"));

  // cabinet against the back wall
  box(3, 0, 0, 18, 8, 15, {
    left: (x, z) => (Math.abs(z - 7.5) < 0.4 ? "#3e2533" : Math.hypot(x - 9, z - 11) < 0.7 || Math.hypot(x - 9, z - 4) < 0.7 ? "#ffe58a" : "#6a4152"),
    right: "#55323f",
    top: "#8a5a6a",
  });
  // the tape recorder: reels turn and the meters dance while something plays
  const rot = playing ? (f / F) * Math.PI * 2 * 1.5 : 0.4;
  const reel = (x, z, cx) => {
    const d = Math.hypot(x - cx, z - 21.5);
    if (d > 3) return null;
    if (d > 2.4) return "#2a1f3a";
    if (d < 0.7) return "#f1e4d3";
    const a = (Math.atan2(z - 21.5, x - cx) - rot + Math.PI * 8) % ((Math.PI * 2) / 3);
    return a < 0.55 ? "#f1e4d3" : "#3b2c45";
  };
  box(5, 1, 15, 15, 5, 12, {
    left: (x, z) => {
      const r = reel(x, z + 15, 3.5 + 5) || reel(x, z + 15, 11.5 + 5);
      if (r) return r;
      const X = x + 5,
        Z = z + 15;
      if (X > 10.5 && X < 14.5 && Z > 19.5 && Z < 23.5) return Z > 21 && Z < 22 ? "#a85d80" : "#3a2a4a";
      if (Z < 17) return "#c27a98";
      if (Z > 25.5) return "#f3c4d6";
      return "#e9a6c0";
    },
    right: "#b86f8e",
    top: (x, y) => {
      if (y > 1 && y < 4 && x > 1 && x < 6) return Math.floor(x * 2) % 2 ? "#3b2c45" : "#a85d80";
      if (y > 1.5 && y < 3.5 && x > 11 && x < 14) {
        const lvl = playing ? [3, 1, 2, 3, 2, 1][f % 6] : 0;
        return x - 11 < lvl ? (x - 11 > 2 ? "#ff6f86" : "#9fe3cf") : "#3b2c45";
      }
      return "#f6cfe0";
    },
  });
  // carry handle and aerial
  box(8, 3, 27, 9, 1, 1, { left: "#3b2c45", right: "#2a1f3a", top: "#5a4b8f" });
  {
    const [ax, ay] = proj(19, 2, 27);
    for (let i = 0; i < 12; i++) set(ax + Math.floor(i / 2), ay - i, i > 10 ? "#ffe58a" : "#a796d6");
  }
  // floor lamp in the back corner
  box(31.5, 4.5, 0, 3, 3, 1, { left: "#2c2456", right: "#221c48", top: "#3b2f6e" });
  box(32.5, 5.5, 1, 1, 1, 32, { left: "#5a4b8f", right: "#3b2f6e", top: "#5a4b8f" });
  box(30.5, 3.5, 33, 5, 5, 5, {
    left: (x, z) => (z < 0.75 ? "#fff3c4" : mix("#f6cf5a", "#ffe58a", flicker * 3)),
    right: (y, z) => (z < 0.75 ? "#fff3c4" : "#d9a94a"),
    top: "#b88a3a",
  });
  // plant by the window
  box(2, 28, 0, 5, 5, 6, { left: "#b9658a", right: "#8f4a6a", top: "#3a2945" });
  sprite(
    [
      "..g.....",
      ".gGg..g.",
      ".gGGgGG.",
      "..gGGg..",
      ".GGgGGg.",
      "gG.gG.Gg",
      "...gg...",
    ],
    ...(() => {
      const [x, y] = proj(4.5, 30.5, 6);
      return [x - 4, y - 7];
    })(),
    { g: "#3fae8f", G: "#9fe3cf" },
  );
  // cushion, then the cat curled up on it, headphones on
  box(18, 20, 0, 9, 9, 3, { left: "#7d6cb8", right: "#6a5aa6", top: "#b9a8ea" });
  const [cx, cy] = proj(22.5, 24.5, 3);
  const breath = Math.floor((f / F) * 2) % 2;
  const cat = [
    ".RRRRRRRR.............",
    "RKPK..KPKR............",
    "RKCCKKCCKR............",
    "RKCCCCCCKR............",
    "RKCKCCKCKR..KKKKKK....",
    "RKCCCPCCKRKKCCCCCCK...",
    ".KSCCCCSK.KCCCCCCCCK..",
    "..KSSSSKKKCCCCCCCCCCK.",
    "..KCCCCCCCCCSCCCCCCCK.",
    "...KCCCCCCCSSCCCCCCK..",
    "....KSSSSSSSSSSSSKK...",
    ".....KKKKKKKKKKKK.....",
  ];
  const pal = { K: "#1a1430", C: "#f1e4d3", S: "#cdb9a2", P: "#ff8fb8", R: "#ff6f86" };
  const ox = cx - 11,
    oy = cy - 11;
  sprite(cat, ox, oy, pal);
  if (breath)
    // the back rises a pixel on every breath
    for (let i = 11; i < 21; i++) {
      for (let j = 0; j < 12; j++) {
        const c = pal[cat[j][i]];
        if (c) set(ox + i, oy + j - 1, c);
      }
    }
  // the tail: swishes slowly while asleep, taps along when the music plays
  const tails = [
    [[20, 9], [21, 9], [22, 8], [22, 7]],
    [[20, 9], [21, 9], [22, 9], [23, 8]],
    [[20, 9], [21, 10], [22, 10], [23, 10]],
  ];
  const t = playing ? tails[[0, 1, 2, 1][f % 4]] : tails[[0, 0, 1, 1, 2, 2, 2, 2, 1, 1, 0, 0][f]];
  for (const [i, j] of t) {
    set(ox + i, oy + j, "#f1e4d3");
    set(ox + i, oy + j + 1, "#1a1430");
  }
  set(ox + t[3][0], oy + t[3][1], "#cdb9a2");

  // dust drifting in the moonbeam
  for (let k = 0; k < 5; k++) {
    const p = ((f + k * 2.4) % F) / F;
    const [x, y] = proj(3 + k * 4 + p * 3, 13 + k * 2 + p * 4, 18 - k * 2 + p * 6);
    if ((k + f) % 3) set(x, y, "#d8ccff");
  }
  // rising notes when playing, sleepy z's when not
  const note = [
    "...KKKK",
    "...KXXXK",
    "...KXKKK",
    "...KXK.",
    ".KKKXK.",
    "KXXXXK.",
    "KXXXXK.",
    ".KKKK..",
  ];
  const zed = ["XXXX", "..X.", ".X..", "XXXX"];
  for (let k = 0; k < 2; k++) {
    const p = ((f + k * (F / 2)) % F) / F;
    if (playing) {
      const [x0, y0] = proj(12, 3, 30);
      const x = x0 - 6 + k * 10 + Math.round(Math.sin(p * Math.PI * 2) * 2),
        y = y0 - 10 - Math.round(p * 30);
      if (p < 0.92) sprite(note, x, y, { X: k ? "#ffe58a" : "#ff8fb8", K: "#1a1430" });
    } else {
      const x = ox + 2 + Math.round(p * 6) + k * 3,
        y = oy - 6 - Math.round(p * 16);
      if (p < 0.85) sprite(zed, x, y, { X: p > 0.6 ? "#7d6cc4" : "#c8b8ff" });
    }
  }
  return px;
}

// write an RGBA PNG holding all frames side by side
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
function sheet(file, playing) {
  const frames = Array.from({ length: F }, (_, f) => frame(f, playing));
  const SW = W * F,
    raw = Buffer.alloc(H * (SW * 4 + 1));
  for (let y = 0; y < H; y++)
    for (let f = 0; f < F; f++)
      for (let x = 0; x < W; x++) {
        const c = frames[f][y][x],
          o = y * (SW * 4 + 1) + 1 + (f * W + x) * 4;
        if (!c) continue;
        const [r, g, b] = hex(c);
        raw[o] = r;
        raw[o + 1] = g;
        raw[o + 2] = b;
        raw[o + 3] = 255;
      }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(SW, 0);
  head.writeUInt32BE(H, 4);
  head[8] = 8;
  head[9] = 6;
  writeFileSync(
    file,
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", head),
      chunk("IDAT", deflateSync(raw, { level: 9 })),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
}
sheet("public/art/corner-idle.png", false);
sheet("public/art/corner-play.png", true);
console.log("drew corner-idle.png, corner-play.png");
