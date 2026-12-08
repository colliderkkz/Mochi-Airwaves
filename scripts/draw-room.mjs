// Draws the desktop wallpaper: the whole screen is one isometric pixel room at night,
// a listening corner with a tape deck on the desk, a speaker, a cat asleep in
// headphones, the city through the window. Two 12-frame sprite sheets, 320 x 180 each:
// public/art/room-idle.png and public/art/room-play.png.
// Run: node scripts/draw-room.mjs
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 320,
  H = 180,
  F = 12,
  OX = 160,
  OY = 62;
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => {
  t = Math.max(0, Math.min(1, t));
  const A = hex(a),
    B = hex(b);
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
};
// x runs along the right wall, y along the left wall, z is up
const proj = (x, y, z) => [Math.floor(OX + 2 * (x - y)), Math.floor(OY + (x + y) - z)];

// a 3 x 5 pixel font, enough for the sign
const glyphs = {
  O: ["111", "101", "101", "101", "111"],
  N: ["1001", "1101", "1011", "1001", "1001"],
  A: ["010", "101", "111", "101", "101"],
  I: ["111", "010", "010", "010", "111"],
  R: ["110", "101", "110", "101", "101"],
  " ": ["0", "0", "0", "0", "0"],
};

function frame(f, playing) {
  const px = Array.from({ length: H }, () => Array(W).fill("#0c0b1d"));
  const set = (x, y, c) => {
    if (c && x >= 0 && x < W && y >= 0 && y < H) px[y][x] = c;
  };
  // a flat face: point(u, v) = p0 + u * du + v * dv, painted by colour(u, v)
  function face(p0, du, dv, U, V, colour) {
    for (let u = 0; u < U; u += 0.25)
      for (let v = 0; v < V; v += 0.25) {
        const [sx, sy] = proj(p0[0] + u * du[0] + v * dv[0], p0[1] + u * du[1] + v * dv[1], p0[2] + u * du[2] + v * dv[2]);
        set(sx, sy, colour(u, v));
      }
  }
  const fn = (c) => (typeof c === "function" ? c : () => c);
  // a box seen from the front: its y+ face (left), x+ face (right) and top
  function box(x0, y0, z0, dx, dy, dz, c) {
    face([x0, y0 + dy, z0], [1, 0, 0], [0, 0, 1], dx, dz, fn(c.left));
    face([x0 + dx, y0, z0], [0, 1, 0], [0, 0, 1], dy, dz, fn(c.right));
    face([x0, y0, z0 + dz], [1, 0, 0], [0, 1, 0], dx, dy, fn(c.top));
  }
  function sprite(rows, x, y, pal, k = 1) {
    rows.forEach((row, j) => [...row].forEach((ch, i) => block(x + i * k, y + j * k, k, pal[ch])));
  }
  function block(x, y, k, c) {
    for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) set(x + a, y + b, c);
  }
  const at = (x, y, z) => proj(x, y, z);
  const wave = (k = 1, ph = 0) => Math.sin((f / F) * Math.PI * 2 * k + ph);
  const flicker = 0.85 + 0.15 * wave(2);
  const lampAt = [6, 6, 40];
  // warm light from the floor lamp and the desk, falling off with distance
  const warm = (x, y, z) => {
    const d = Math.hypot(x - lampAt[0], y - lampAt[1], (z - lampAt[2]) * 0.8);
    const d2 = Math.hypot(x - 30, y - 8, (z - 30) * 0.9);
    return Math.max(0, 1 - d / 46) ** 2 * flicker + Math.max(0, 1 - d2 / 22) ** 2 * (playing ? 0.5 : 0.25);
  };

  // ---- left wall: wainscot, the big window with the city in it, curtains ----
  const winY = [20, 52],
    winZ = [26, 66];
  const city = [];
  for (let y = winY[0], s = 3; y < winY[1]; ) {
    s = (s * 16807) % 2147483647;
    const w = 3 + (s % 5),
      h = 4 + ((s >> 3) % 12);
    city.push([y, y + w, winZ[0] + h, s]);
    y += w;
  }
  face([0, 0, 0], [0, 1, 0], [0, 0, 1], 100, 160, (y, z) => {
    const inWin = y >= winY[0] && y < winY[1] && z >= winZ[0] && z < winZ[1];
    if (inWin) {
      const frameW = 0.9;
      if (y < winY[0] + frameW || y >= winY[1] - frameW || z < winZ[0] + frameW || z >= winZ[1] - frameW) return "#a596e0";
      if (Math.abs(y - (winY[0] + winY[1]) / 2) < 0.5 || Math.abs(z - (winZ[0] + winZ[1]) / 2) < 0.5) return "#8f80d0";
      // the city skyline, lit windows blinking on and off
      for (const [a, b, top, s] of city)
        if (y >= a && y < b && z < top) {
          if (Math.floor(y * 2) % 2 === 0 && Math.floor(z) % 2 === 0 && z < top - 1 && y > a + 0.5 && y < b - 0.5) {
            const k = (Math.floor(y * 2) * 7 + Math.floor(z) * 3 + s) % 11;
            if (k < 3) return (k + f) % 7 === 0 ? "#3b2f6e" : k ? "#ffe58a" : "#ff8fb8";
          }
          return "#1a1538";
        }
      // a radio mast with its red light
      const mast = 46;
      if (Math.abs(y - mast) < 0.3 && z < winZ[0] + 22) return "#2a2350";
      if (Math.abs(y - mast) < 0.8 && Math.abs(z - (winZ[0] + 22.5)) < 0.6) return f % 4 < 2 ? "#ff6f86" : "#5a2a48";
      // moon and stars
      const moon = Math.hypot((y - 27) * 1.1, z - 58);
      if (moon < 4.2 && Math.hypot((y - 25.6) * 1.1, z - 59.4) > 3.6) return moon > 3.4 ? "#f2c9a8" : "#fbe6cf";
      const star = (Math.floor(y * 4) * 7 + Math.floor(z * 2) * 13) % 97;
      if (star === 0 && z > winZ[0] + 12) return (f + Math.floor(y)) % 4 === 0 ? "#6a5ab0" : "#ece5f5";
      // a shooting star crosses now and then
      const sh = f - 3;
      if (sh >= 0 && sh < 4) {
        const sy0 = 48 - sh * 5,
          sz0 = 63 - sh * 2.4;
        if (y > sy0 && y < sy0 + 3 && Math.abs(z - (sz0 + (y - sy0) * 0.45)) < 0.35) return sh === 3 ? "#a796d6" : "#ffffff";
      }
      // a dream sky: pink at the horizon, a faint rainbow, soft clouds drifting by
      const h = (z - winZ[0]) / (winZ[1] - winZ[0]);
      const arc = Math.hypot((y - 36) * 0.9, z - winZ[0] + 4);
      const bow = ["#ff8fb8", "#ffcf8a", "#ffe58a", "#9fe3cf", "#a796d6"];
      const bi = Math.floor((arc - 22) / 1.2);
      if (bi >= 0 && bi < bow.length) return mix(mix("#5a3f8f", "#ffb8d8", 1 - h), bow[bi], 0.45);
      const drift = Math.round(wave(1) * 1.5);
      for (const [cy, cz, r] of [[26, 46, 3.2], [30, 47, 4], [34, 46, 3], [41, 40, 2.6], [44, 41, 3.4], [47, 40, 2.4]]) {
        const d = Math.hypot((y - cy - drift) * 0.8, (z - cz) * 1.4);
        if (d < r) return z < cz - r / 2.2 ? "#e9c6ec" : "#fbe6ff";
      }
      return mix("#ffb8d8", "#4a3384", Math.min(1, h * 1.3));
    }
    // sill under the window
    if (y >= winY[0] - 2 && y < winY[1] + 2 && z >= winZ[0] - 2 && z < winZ[0]) return z < winZ[0] - 1 ? "#6a5ab0" : "#c8b8ff";
    // wainscot, rail, wallpaper with a faint diamond pattern
    let c;
    if (z < 2) c = "#1d1740";
    else if (z < 20) c = Math.floor(y) % 8 === 0 ? "#2a2150" : "#352b68";
    else if (z < 21.5) c = "#6a5ab0";
    else {
      const d = (Math.floor(y * 2) + Math.floor(z)) % 12 === 0 || (Math.floor(y * 2) - Math.floor(z) + 240) % 12 === 0;
      c = d ? "#3a3074" : mix("#2c2456", "#33296a", z / 100);
    }
    return mix(c, "#ffcf8a", warm(0, y, z) * 0.55);
  });
  // curtains on either side of the window, swaying a little
  for (const [y0, dir] of [
    [winY[0] - 5, 1],
    [winY[1] + 0.5, -1],
  ])
    face([0.3, y0, winZ[0] - 8], [0, 1, 0], [0, 0, 1], 4.5, winZ[1] - winZ[0] + 13, (u, v) => {
      const sway = v < 18 ? Math.round(wave(1, dir) * (18 - v) / 18) : 0;
      const k = Math.floor(u + sway + 4) % 3;
      if (v > winZ[1] - winZ[0] + 11) return "#6a4152";
      return ["#e9a6c0", "#d98fb0", "#c27a98"][k];
    });
  box(0, winY[0] - 6, winZ[1] + 4, 1, winY[1] - winY[0] + 12, 1, { left: "#6a4152", right: "#55323f", top: "#8a5a6a" });

  // ---- right wall: shelf of tapes, the ON AIR sign, a clock, a cake poster ----
  face([0, 0, 0], [1, 0, 0], [0, 0, 1], 100, 160, (x, z) => {
    let c;
    if (z < 2) c = "#241c4c";
    else if (z < 20) c = Math.floor(x) % 8 === 0 ? "#30275e" : "#3d3278";
    else if (z < 21.5) c = "#7d6cc4";
    else {
      const d = (Math.floor(x * 2) + Math.floor(z)) % 12 === 0 || (Math.floor(x * 2) - Math.floor(z) + 240) % 12 === 0;
      c = d ? "#463a86" : mix("#382d70", "#40347e", z / 100);
    }
    // the clock
    const r = Math.hypot(x - 46, (z - 74) * 0.95);
    if (r < 5.2) {
      if (r > 4.4) return "#ffe58a";
      const ang = Math.atan2(z - 74, x - 46);
      const hand = (a, len) => Math.abs(Math.sin(ang - a)) * r < 0.45 && Math.cos(ang - a) > 0 && r < len;
      if (hand(Math.PI / 2 - (f / F) * Math.PI * 2, 3.8)) return "#2b2140";
      if (hand(Math.PI / 2 - 2.2, 2.6)) return "#ff6f86";
      if (r < 0.6) return "#2b2140";
      return "#fbf7ff";
    }
    // the poster: a little cake under a moon
    if (x >= 62 && x < 76 && z >= 52 && z < 80) {
      if (x < 62.75 || x >= 75.25 || z < 52.75 || z >= 79.25) return "#9fe3cf";
      if (z > 70 && Math.hypot(x - 72, z - 75) < 2.4) return "#ffe58a";
      if (z >= 56 && z < 66 && x > 64 && x < 74) {
        if (z > 64) return x % 2 < 1 ? "#ffffff" : "#ff8fb8";
        if (z > 60.5 && z < 61.5) return "#ff8fb8";
        return z > 61 ? "#f3c4d6" : "#f6dcc0";
      }
      if (z >= 66 && z < 69 && x > 68.6 && x < 69.4) return z > 68 ? "#ffcf5a" : "#ffffff";
      return "#2a1f52";
    }
    return mix(c, "#ffcf8a", warm(x, 0, z) * 0.6);
  });
  // the ON AIR sign: lit while something plays, sleepy flicker otherwise
  const lit = playing ? f % 6 !== 5 : f === 2 || f === 7;
  box(18, 0, 44, 24, 1, 10, {
    left: (u, v) => (u < 0.75 || u > 23.25 || v < 0.75 || v > 9.25 ? (lit ? "#ff8fb8" : "#6a4152") : lit ? "#3a1430" : "#1d1430"),
    right: "#2a1f3a",
    top: "#6a4152",
  });
  {
    const [tx, ty] = at(20.5, 1, 51.5);
    let cx = tx;
    for (const ch of "ON AIR") {
      const g = glyphs[ch];
      g.forEach((row, j) =>
        [...row].forEach((b, i) => {
          if (b !== "1") return;
          const x = cx + i * 2,
            y = ty + j + Math.floor((cx - tx + i * 2) / 2);
          set(x, y, lit ? "#ffd6e6" : "#7a4060");
          set(x + 1, y, lit ? "#ff6f86" : "#5a2a48");
        }),
      );
      cx += (g[0].length + 1) * 2;
    }
  }
  // a shelf of tapes
  box(52, 0, 40, 26, 5, 1.2, { left: "#6a4152", right: "#55323f", top: "#8a5a6a" });
  const tapes = ["#e9a6c0", "#9fe3cf", "#ffe58a", "#a796d6", "#ff8fb8", "#f6dcc0", "#9fe3cf", "#e9a6c0"];
  tapes.forEach((c, i) => box(53 + i * 3, 0.5, 41.2, 2, 4, 6 - (i % 3), { left: c, right: mix(c, "#2b2140", 0.35), top: mix(c, "#ffffff", 0.3) }));

  // ---- floor: planks, a big round rug, moonlight from the window ----
  face([0, 0, 0], [1, 0, 0], [0, 1, 0], 130, 130, (x, y) => {
    // a checkerboard floor, the kind only found in dreams
    let c = (Math.floor(x / 7) + Math.floor(y / 7)) % 2 ? "#5d4a8e" : "#8a6fb0";
    const r = Math.hypot((x - 40) / 1.05, y - 44);
    if (r < 21) c = r > 20 ? "#8a5f9a" : r > 18.5 ? "#f3c4d6" : Math.floor(r) % 4 === 0 ? "#7e5a92" : Math.floor(r) % 4 === 2 ? "#5e406f" : "#6e4b82";
    // the moonbeam through the window: four panes of pale light on the floor
    const bx = x,
      by = y - 0.55 * x;
    if (bx < 42 && by >= winY[0] && by < winY[1] && Math.abs(by - (winY[0] + winY[1]) / 2) > 0.8 && Math.abs(bx - 16) > 0.8)
      c = mix(c, "#c8b8ff", 0.36 * (1 - bx / 46));
    const shade = Math.min(1, (x + y) / 150);
    return mix(mix(c, "#ffcf8a", warm(x, y, 0) * 0.7), "#120f2a", shade * 0.55);
  });

  // floor lamp in the back corner
  box(4.5, 4.5, 0, 4, 4, 1, { left: "#2c2456", right: "#221c48", top: "#3b2f6e" });
  box(6, 6, 1, 1, 1, 34, { left: "#5a4b8f", right: "#3b2f6e", top: "#5a4b8f" });
  box(3, 3, 35, 7, 7, 7, {
    left: (x, z) => (z < 0.75 ? "#fff3c4" : mix("#f6cf5a", "#fff0a8", flicker - 0.7)),
    right: (y, z) => (z < 0.75 ? "#fff3c4" : "#d9a94a"),
    top: "#b88a3a",
  });

  // the desk against the right wall, a drawer with a brass knob
  box(14, 0, 0, 32, 13, 20, {
    left: (x, z) => {
      if (z > 18.8) return "#8a5a6a";
      if (x > 20 && x < 21 && z < 18.8) return "#3e2533";
      if (Math.abs(z - 13) < 0.4 && x < 20) return "#3e2533";
      if (Math.hypot(x - 10, (z - 16) * 1.4) < 0.8) return "#ffe58a";
      return x < 20 ? "#6a4152" : "#5a3646";
    },
    right: "#55323f",
    top: (x, y) => mix("#9a6a7a", "#ffcf8a", warm(14 + x, y, 20) * 0.5),
  });
  // the tape deck: reels turn and meters dance while something plays
  const rot = playing ? (f / F) * Math.PI * 2 * 1.5 : 0.4;
  const reel = (x, z, cx, cz) => {
    const d = Math.hypot(x - cx, z - cz);
    if (d > 3.6) return null;
    if (d > 2.9) return "#2a1f3a";
    if (d < 0.8) return "#f1e4d3";
    const a = (Math.atan2(z - cz, x - cx) - rot + Math.PI * 8) % ((Math.PI * 2) / 3);
    return a < 0.6 ? "#f1e4d3" : "#3b2c45";
  };
  box(18, 2, 20, 20, 7, 14, {
    left: (x, z) => {
      const r = reel(x, z, 5, 7.5) || reel(x, z, 15, 7.5);
      if (r) return r;
      if (x > 8.5 && x < 11.5 && z > 5.5 && z < 9.5) return z > 7 && z < 8 ? "#a85d80" : "#3a2a4a";
      if (z < 2.5) return "#c27a98";
      if (z > 12) return "#f3c4d6";
      return "#e9a6c0";
    },
    right: "#b86f8e",
    top: (x, y) => {
      if (y > 1.5 && y < 5 && x > 2 && x < 8) return Math.floor(x * 2) % 2 ? "#3b2c45" : "#a85d80";
      if (y > 2 && y < 4.5 && x > 11 && x < 17) {
        const lvl = playing ? [5, 2, 4, 6, 3, 1, 4, 5, 2, 6, 3, 2][f] : 0;
        return x - 11 < lvl ? (x - 11 > 4 ? "#ff6f86" : "#9fe3cf") : "#3b2c45";
      }
      return "#f6cfe0";
    },
  });
  box(22, 4, 34, 12, 1.2, 1.2, { left: "#3b2c45", right: "#2a1f3a", top: "#5a4b8f" });
  {
    const [ax, ay] = at(36, 3, 34);
    for (let i = 0; i < 16; i++) set(ax + Math.floor(i / 2), ay - i, i > 14 ? "#ffe58a" : "#a796d6");
  }
  // a mug on the desk, steam curling up
  box(41, 6, 20, 3, 3, 4, { left: "#9fe3cf", right: "#6fbfa8", top: (x, y) => (x > 0.6 && x < 2.4 && y > 0.6 && y < 2.4 ? "#3a2945" : "#c8f2e4") });
  {
    const [mx, my] = at(42.5, 7.5, 25);
    for (let k = 0; k < 2; k++) {
      const p = ((f + k * 6) % F) / F;
      const y = my - Math.round(p * 10),
        x = mx + k * 2 + Math.round(Math.sin(p * Math.PI * 2 + k) * 1.5);
      if (p < 0.8) set(x, y, p < 0.4 ? "#ece5f5" : "#8f80d0");
    }
  }
  // the speaker beside the desk, cones pumping to the beat
  const pump = playing ? [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0][f] : 0;
  box(48, 1, 0, 11, 9, 26, {
    left: (x, z) => {
      for (const [cz, R] of [
        [18.5, 3.6],
        [7.5, 4.4],
      ]) {
        const d = Math.hypot(x - 5.5, z - cz);
        if (d < R + pump * 0.5) return d < 1 ? "#5a4b8f" : d > R - 0.7 + pump * 0.5 ? "#1a1430" : pump ? "#3b2f6e" : "#2c2456";
      }
      return z > 25 ? "#5a4b8f" : "#3b2f6e";
    },
    right: "#2c2456",
    top: "#6a5ab0",
  });

  // a crate of records under the window, a big plant beside it
  box(4, 58, 0, 10, 12, 8, {
    left: (x, z) => (Math.abs(z - 4) < 0.4 || x < 0.6 || x > 9.4 ? "#55323f" : "#8a5a6a"),
    right: (y, z) => (Math.abs(z - 4) < 0.4 ? "#3e2533" : "#6a4152"),
    top: "#2a1f3a",
  });
  ["#ff8fb8", "#ffe58a", "#9fe3cf", "#a796d6", "#e9a6c0"].forEach((c, i) =>
    box(5 + i * 1.8, 59, 8, 1.2, 10, 4 - (i % 2), { left: c, right: mix(c, "#1a1430", 0.4), top: mix(c, "#ffffff", 0.25) }),
  );
  box(3, 8, 0, 8, 8, 8, { left: "#b9658a", right: "#8f4a6a", top: "#3a2945" });
  {
    const [x, y] = at(7, 12, 8);
    const sway = wave(1) > 0.3 ? 1 : 0;
    sprite(
      [
        "....g.....g....",
        "...gGg...gGg...",
        "..gGGg..gGGg.g.",
        ".gGGg.g.gGg.gGg",
        "..gg.gGggg.gGGg",
        ".g..gGGGg.gGGg.",
        "gGg.gGGGGgGGg..",
        "gGGgGGgGGGGg...",
        ".gGGGgggGGg..g.",
        "..ggGGgGGgg.gGg",
        "...gGGGGGGgGGg.",
        "....gggGGgggg..",
        "......ggg......",
      ],
      x - 7 + sway,
      y - 13,
      { g: "#3fae8f", G: "#9fe3cf" },
    );
  }

  // a floor cushion with the cat curled up on it, headphones on
  box(32, 36, 0, 16, 16, 4, { left: "#7d6cb8", right: "#6a5aa6", top: (x, y) => (Math.abs(x - y) < 0.5 ? "#a796d6" : "#b9a8ea") });
  const [ccx, ccy] = at(40, 44, 4);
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
  // drawn at twice the pixel size so the cat reads from across the room
  const ox = ccx - 22,
    oy = ccy - 21;
  sprite(cat, ox, oy, pal, 2);
  if (Math.floor((f / F) * 2) % 2)
    for (let i = 11; i < 21; i++)
      for (let j = 0; j < 12; j++) {
        const c = pal[cat[j][i]];
        if (c) block(ox + i * 2, oy + j * 2 - 1, 2, c);
      }
  const tails = [
    [[20, 9], [21, 9], [22, 8], [22, 7]],
    [[20, 9], [21, 9], [22, 9], [23, 8]],
    [[20, 9], [21, 10], [22, 10], [23, 10]],
  ];
  const t = playing ? tails[[0, 1, 2, 1][f % 4]] : tails[[0, 0, 1, 1, 2, 2, 2, 2, 1, 1, 0, 0][f]];
  for (const [i, j] of t) {
    block(ox + i * 2, oy + j * 2, 2, "#f1e4d3");
    block(ox + i * 2, oy + j * 2 + 2, 2, "#1a1430");
  }
  block(ox + t[3][0] * 2, oy + t[3][1] * 2, 2, "#cdb9a2");

  // string lights sagging along both walls, twinkling in turn
  const lights = ["#ffe58a", "#ff8fb8", "#9fe3cf", "#a796d6"];
  for (const wall of [0, 1])
    for (let s = 4; s < 100; s += 0.5) {
      const z = 84 - 3 * Math.sin(((s % 16) / 16) * Math.PI);
      const p = wall ? at(s, 0.5, z) : at(0.5, s, z);
      set(p[0], p[1], "#151230");
      if (s % 4 === 0) {
        const k = s / 4;
        const on = (k + f) % 3 !== 0;
        const c = on ? lights[k % 4] : "#4a3a80";
        set(p[0], p[1] + 1, c);
        set(p[0] + 1, p[1] + 1, c);
        set(p[0], p[1] + 2, on ? mix(c, "#ffffff", 0.3) : c);
      }
    }

  // dust drifting in the moonbeam
  for (let k = 0; k < 9; k++) {
    const p = ((f + k * 1.7) % F) / F;
    const [x, y] = at(4 + k * 4 + p * 4, 24 + k * 3 + p * 5, 34 - k * 3 + p * 8);
    if ((k + f) % 3) set(x, y, "#d8ccff");
  }
  // rising notes when playing, sleepy z's when not
  const note = ["...KKKK", "...KXXXK", "...KXKKK", "...KXK.", ".KKKXK.", "KXXXXK.", "KXXXXK.", ".KKKK.."];
  const zed = ["XXXX", "..X.", ".X..", "XXXX"];
  for (let k = 0; k < 3; k++) {
    const p = ((f + k * (F / 3)) % F) / F;
    if (playing) {
      const [x0, y0] = k === 1 ? at(53, 5, 26) : at(26, 4, 36);
      const x = x0 - 4 + k * 4 + Math.round(Math.sin(p * Math.PI * 2) * 2),
        y = y0 - 6 - Math.round(p * 34);
      if (p < 0.9) sprite(note, x, y, { X: ["#ff8fb8", "#ffe58a", "#9fe3cf"][k], K: "#1a1430" });
    } else if (k < 2) {
      const x = ox + 6 + Math.round(p * 8) + k * 5,
        y = oy - 8 - Math.round(p * 22);
      if (p < 0.85) sprite(zed, x, y, { X: p > 0.6 ? "#7d6cc4" : "#c8b8ff" });
    }
  }
  // clouds drifting indoors, under the ceiling
  for (const [cx, cy, sc, ph] of [[60, 24, 1, 0], [236, 14, 1.1, 2], [138, 10, 0.8, 4], [22, 74, 0.85, 1]]) {
    const dx = Math.round(wave(1, ph) * 3),
      dy = Math.round(wave(2, ph));
    const puffs = [[0, 0, 7], [8, -3, 8], [17, 0, 6.5], [9, 3, 7], [-6, 3, 4.5], [23, 3, 4.5]];
    for (let Y = cy - 16; Y <= cy + 14; Y++)
      for (let X = cx - 14; X <= cx + 40; X++) {
        const u = (X - cx - dx) / sc,
          v = (Y - cy - dy) / sc;
        let inside = false,
          low = false;
        for (const [px2, py2, r] of puffs) {
          const d = Math.hypot(u - px2, (v - py2) * 1.6);
          if (d < r) {
            inside = true;
            low = low || v - py2 > r / 2.6;
          }
        }
        if (inside) set(X, Y, low && v > 2 ? "#d9c2f0" : "#fdf0ff");
      }
  }
  // things float: a tape, a heart, a star, a moon slice, each bobbing over its shadow
  const floaters = [
    [88, 20, 35, ["KKKKKKKK", "KPPPPPPK", "KPKPPKPK", "KPPPPPPK", "KKKKKKKK"], { K: "#2b2140", P: "#9fe3cf" }, 0],
    [22, 40, 44, [".HH.HH.", "HHHHHHH", "HHHHHHH", ".HHHHH.", "..HHH..", "...H..."], { H: "#ff8fb8" }, 2],
    [6, 70, 33, ["...Y...", "...Y...", "..YYY..", "YYYYYYY", "..YYY..", ".Y...Y."], { Y: "#ffe58a" }, 4],
    [40, 72, 34, ["KKKKKKKK", "KLLLLLLK", "KLKLLKLK", "KLLLLLLK", "KKKKKKKK"], { K: "#2b2140", L: "#ff8fb8" }, 3],
  ];
  for (const [x, y, z, rows, pal, ph] of floaters) {
    const [sx, sy] = at(x, y, 0);
    const bob = Math.round(wave(1, ph) * 3);
    for (let i = -5 + bob; i <= 5 - bob; i++) set(sx + i, sy, mix(px[sy]?.[sx + i] ?? "#000000", "#120f2a", 0.4));
    const [fx, fy] = at(x, y, z);
    sprite(rows, fx - rows[0].length, fy - rows.length * 2 + bob, pal, 2);
  }
  // sparkles blinking in and out across the room
  for (let k = 0; k < 14; k++) {
    const sx = (k * 97 + 31) % W,
      sy = (k * 53 + 17) % 130 + 6,
      on = (k + f) % 4;
    if (on === 0) continue;
    const c = on === 2 ? "#ffffff" : "#fbe6ff";
    set(sx, sy, c);
    if (on === 2) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(sx + a, sy + b, "#e9a6c0");
  }
  return dream(px);
}

// the dream filter: bright things bloom, everything drifts toward a pastel haze
function dream(px) {
  const rgb = px.map((row) => row.map(hex));
  const out = rgb.map((row) => row.map((c) => c.slice()));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [r, g, b] = rgb[y][x];
      const lum = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
      if (lum < 0.62) continue;
      for (let j = -3; j <= 3; j++)
        for (let i = -3; i <= 3; i++) {
          const X = x + i,
            Y = y + j,
            d = Math.hypot(i, j);
          if (X < 0 || X >= W || Y < 0 || Y >= H || d > 3 || d === 0) continue;
          const a = 0.05 * (1 - d / 3.5) * (lum - 0.5) * 2;
          const o = out[Y][X];
          for (let k = 0; k < 3; k++) o[k] += (rgb[y][x][k] - o[k]) * a;
        }
    }
  const haze = hex("#ffc8f0");
  return out.map((row, y) =>
    row.map((c, x) => {
      // a soft vignette of pink fog around the edges, strongest at the top
      const e = Math.max(Math.abs(x - W / 2) / (W / 2), Math.abs(y - H * 0.55) / (H * 0.55));
      const t = 0.08 + 0.16 * Math.max(0, e - 0.55) / 0.45 + 0.08 * (1 - y / H);
      return "#" + c.map((v, k) => Math.round(Math.min(255, v + (haze[k] - v) * t)).toString(16).padStart(2, "0")).join("");
    }),
  );
}

// write a plain RGB PNG holding all frames side by side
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
function png(file, frames, scale = 1) {
  const SW = W * frames.length * scale,
    SH = H * scale,
    raw = Buffer.alloc(SH * (SW * 3 + 1));
  for (let y = 0; y < SH; y++)
    for (let x = 0; x < SW; x++) {
      const fi = Math.floor(x / scale / W),
        c = frames[fi][Math.floor(y / scale)][Math.floor(x / scale) % W],
        o = y * (SW * 3 + 1) + 1 + x * 3;
      const [r, g, b] = hex(c);
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
    }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(SW, 0);
  head.writeUInt32BE(SH, 4);
  head[8] = 8;
  head[9] = 2;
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
const preview = process.argv[2];
if (preview) {
  // node scripts/draw-room.mjs <dir>: write frame 0 of each sheet at 4x for a look
  png(`${preview}/room-idle-0.png`, [frame(0, false)], 4);
  png(`${preview}/room-play-0.png`, [frame(0, true)], 4);
  console.log("wrote previews to", preview);
} else {
  png("public/art/room-idle.png", Array.from({ length: F }, (_, f) => frame(f, false)));
  png("public/art/room-play.png", Array.from({ length: F }, (_, f) => frame(f, true)));
  console.log("drew room-idle.png, room-play.png");
}
