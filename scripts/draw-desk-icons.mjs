// Draws the 16 x 16 desktop icons into public/art/desk-*.svg.
// Run: node scripts/draw-desk-icons.mjs
import { writeFileSync } from "node:fs";

const X = "#07061a";
const colors = {
  X,
  P: "#e9a6c0", // rose
  D: "#a85d80", // rose shade
  W: "#f1e4d3", // paper
  L: "#dccab6", // paper shade
  O: "#3b2c45", // ink
  R: "#ff6f86", // red
  V: "#a796d6", // lavender
  B: "#5b4d9c", // lavender shade
  K: "#151230", // well
  M: "#9fe3cf", // mint
  Y: "#ffe58a", // lemon
  H: "#ffffff", // highlight
};

function svg(rows) {
  let rects = "";
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (colors[c]) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${colors[c]}"/>`;
    }),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges">${rects}</svg>\n`;
}

const icons = {
  tape: [
    "................",
    "................",
    "................",
    ".XXXXXXXXXXXXXX.",
    ".XPHPPPPPPPPPPX.",
    ".XPWWWWWWWWWWPX.",
    ".XPWXXWWWWXXWPX.",
    ".XPWXOXWWXOXWPX.",
    ".XPWXXWWWWXXWPX.",
    ".XPWWWWWWWWWWPX.",
    ".XPPPPPPPPPPPPX.",
    ".XPPDDDDDDDDPPX.",
    ".XDDDXXXXXXDDDX.",
    ".XXXXX....XXXXX.",
    "................",
    "................",
  ],
  letter: [
    "................",
    "................",
    "................",
    ".XXXXXXXXXXXXXX.",
    ".XHXWWWWWWWWXWX.",
    ".XWWXWWWWWWXWWX.",
    ".XWWWXWWWWXWWWX.",
    ".XWWWWXRRXWWWWX.",
    ".XWWWWRRRRWWWWX.",
    ".XWWWWWRRWWWWWX.",
    ".XWWWWWWWWWWWWX.",
    ".XLLLLLLLLLLLLX.",
    ".XXXXXXXXXXXXXX.",
    "................",
    "................",
    "................",
  ],
  tower: [
    ".......XX.......",
    "......XRRX......",
    ".......XX.......",
    ".......XX.......",
    "......XVVX......",
    "......XVBX......",
    ".....XVXXBX.....",
    ".....XVXXBX.....",
    "....XVX..XBX....",
    "....XVVXXVBX....",
    "...XVX....XBX...",
    "...XVX....XBX...",
    "..XVVXXXXXXVBX..",
    "..XVX......XBX..",
    ".XXXX......XXXX.",
    "................",
  ],
  chart: [
    "................",
    ".XXXXXXXXXXXXXX.",
    ".XKKKKKKKKKKKKX.",
    ".XKKKKKKKXXKKKX.",
    ".XKKKKKKXYYXKKX.",
    ".XKKKKKKXYYXKKX.",
    ".XKKXXKKXYYXKKX.",
    ".XKXPPXKXYYXKKX.",
    ".XKXPPXKXYYXXKX.",
    ".XKXPPXKXYYXMXX.",
    ".XKXPPXKXYYXMMX.",
    ".XKXPPXKXYYXMMX.",
    ".XXXXXXXXXXXXXX.",
    "................",
    "................",
    "................",
  ],
  // the station itself: a recycle bin that catches stray radio waves
  bin: [
    "...Y.......Y....",
    "..Y..Y...Y..Y...",
    "..Y.Y.....Y.Y...",
    "...Y.......Y....",
    "....XXXXXXXX....",
    "..XXVVVVVVVVXX..",
    "..XHVVVVVVVVBX..",
    "..XXXXXXXXXXXX..",
    "...XVVVVVVVBX...",
    "...XVBVVBVVBX...",
    "...XVBVVBVVBX...",
    "...XVBVVBVVBX...",
    "...XVBVVBVVBX...",
    "...XVVVVVVVBX...",
    "...XBBBBBBBBX...",
    "....XXXXXXXX....",
  ],
  lamp: [
    "................",
    ".....XXXXXX.....",
    "....XYYYYYYX....",
    "...XYHYYYYYYX...",
    "..XYYYYYYYYYYX..",
    "..XXXXXXXXXXXX..",
    ".......XX.......",
    "......XPX.......",
    "......XPX.......",
    ".....XPX........",
    ".....XPX........",
    "......XPX.......",
    ".......XPX......",
    ".....XXXXXX.....",
    "....XPPPPPDX....",
    "....XXXXXXXX....",
  ],
  rss: [
    "................",
    ".XXXXXXXXXXXXXX.",
    ".XRRRRRRRRRRRRX.",
    ".XRHHHHRRRRRRRX.",
    ".XRRRRRHHRRRRRX.",
    ".XRRRRRRRHRRRRX.",
    ".XRHHHRRRRHRRRX.",
    ".XRRRRHRRRHRRRX.",
    ".XRRRRRHRRRHRRX.",
    ".XRHHRRRHRRHRRX.",
    ".XRHHRRRHRRHRRX.",
    ".XRRRRRRRRRRRRX.",
    ".XDDDDDDDDDDDDX.",
    ".XXXXXXXXXXXXXX.",
    "................",
    "................",
  ],
};

// the record is drawn from its geometry
const disc = [];
for (let y = 0; y < 16; y++) {
  let row = "";
  for (let x = 0; x < 16; x++) {
    const d = Math.hypot(x - 7.5, y - 7.5);
    row +=
      d > 7.4 ? "." :
      d > 6.4 ? "X" :
      d < 1 ? "X" :
      d < 2.4 ? "P" :
      Math.abs(d - 3.8) < 0.45 || Math.abs(d - 5.4) < 0.45 ? "B" :
      x < 6 && y < 6 && d > 5 ? "V" : "K";
  }
  disc.push(row);
}
icons.disc = disc;

for (const [name, rows] of Object.entries(icons)) writeFileSync(`public/art/desk-${name}.svg`, svg(rows));
console.log("drew", Object.keys(icons).map((n) => "desk-" + n).join(", "));
