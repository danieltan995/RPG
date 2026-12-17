import { barrierRadius, bridgeY, clearing, cloaks, gates, guardianCore, guardianAttacks, isSpecies, meleeRange, mossprout, props, river, rootPrison, shareRadius, shockwave, threatened, waveRadius, weapons, type Appearance, type Cloak, type Hero, type Point, type Prop, type Region, type Weapon } from "./world.ts";
import type { EncounterState, Fighter } from "./encounter.ts";
import type { Item, Profile } from "./rewards.ts";

// Paint at native pixel resolution. Cache the terrain and each depth-sorted prop.
function surface(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext("2d")!;
}
const terrain = surface(1800, 1200);
let pen = terrain;
let seed = 42;
function roll(n: number) {
  seed = (1664525 * seed + 1013904223) >>> 0;
  return Math.floor(seed / 4294967296 * n);
}
const wood = "#784532", ink = "#432e32", beam = "#a85a37", sun = "#ffc563";
function rect(x: number, y: number, w: number, h: number, color: string) {
  pen.fillStyle = color;
  pen.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function oval(x: number, y: number, rx: number, ry: number, color: string) {
  for (let j = -ry; j <= ry; j++) {
    const r = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.25)) ** 2));
    rect(x - r, y + j, r * 2 + 1, 1, color);
  }
}
function flower(x: number, y: number, color: string) {
  rect(x, y, 1, 4, "#458344");
  rect(x - 2, y + 2, 2, 1, "#428a51");
  rect(x - 1, y - 2, 3, 5, color);
  rect(x - 2, y - 1, 5, 3, color);
  rect(x, y, 2, 2, "#ffb435");
}
function flowers(x: number, y: number, count: number) {
  for (let i = 0; i < count; i++) {
    flower(x + roll(32) - 16, y + roll(13) - 6, ["#fff6be", "#ff8b79", "#fff5d7", "#ffd042"][roll(4)]!);
  }
}
function paintGround() {
  terrain.translate(900, 600);
  rect(-900, -600, 1800, 1200, "#92c850");
  for (let i = 0; i < 6500; i++) {
    oval(roll(1400) - 700, roll(900) - 450, 6 + roll(26), 3 + roll(11),
      ["#8dc54f", "#9bce55", "#a1d155", "#93c94d", "#86be4d"][roll(5)]!);
  }
  for (let i = 0; i < 23500; i++) {
    const x = roll(1380) - 690, y = roll(850) - 425;
    const color = roll(3) ? "#77af49" : "#c2df65";
    rect(x, y, roll(4) + 1, 1, color);
    if (!roll(3)) {
      rect(x - 1, y - 1, 1, 2, color);
      rect(x + 1, y - 2, 1, 2, color);
      rect(x + 3, y - 1, 1, 1, color);
    }
    if (!roll(60)) flower(x, y, roll(2) ? "#fffabf" : "#ffcb48");
  }
  // Overlapping worn lanes, with a wide plaza at the wellspring.
  for (let layer = 0; layer < 3; layer++) {
    const color = ["#bbb357", "#dea957", "#efc77a"][layer]!;
    const extra = (2 - layer) * 2;
    const lane = (x: number, y: number, radius: number) =>
      oval(x, y, radius + extra + roll(3), radius + extra + roll(3), color);
    for (let x = -395; x < 404; x += 4) lane(x, x > 165 ? bridgeY : 12 + Math.sin(x / 59) * 7, 15);
    for (let y = -268; y < 290; y += 4) lane(Math.sin(y / 32) * 5, y, 17);
    for (const [x, end] of [[-156,-51], [128,-60], [124,97], [-336,105], [358,157], [-300,-150], [-123,242]] as const) {
      for (let y = 8; Math.abs(y - end) > 2; y += Math.sign(end - y) * 4) lane(x, y, 10);
    }
    oval(0, -20, 70 + extra, 72 + extra, color);
  }
  const pixels = terrain.getImageData(0, 0, 1800, 1200).data;
  for (let i = 0; i < 70000; i++) {
    const x = roll(850) - 425, y = roll(550) - 270;
    if (pixels[((y + 600) * 1800 + x + 900) * 4] !== 239) continue;
    if (!roll(5)) {
      const w = 4 + roll(8);
      rect(x, y, w, 4, "#dca962");
      rect(x - 1, y, w + 2, 2, "#f5d492");
      rect(x, y - 1, w, 1, "#ffe2a1");
    } else rect(x, y, 1 + roll(3), 1, roll(2) ? "#dfb36a" : "#ffe19a");
  }
  for (let y = -550; y < 550; y++) {
    const c = river(y);
    rect(c - 37, y, 75, 1, "#67834f");
    rect(c - 35, y, 71, 1, roll(3) ? "#a27748" : "#ba8f52");
    rect(c - 32, y, 65, 1, "#64cfb4");
    rect(c - 29, y, 59, 1, "#39bbbc");
    rect(c - 23 + roll(4), y, 45, 1, "#2caabb");
    rect(c - 30 + roll(54), y, 2 + roll(7), 1, roll(2) ? "#65d4ca" : "#349fb4");
    if (!roll(4)) {
      const x = c + (roll(2) ? -1 : 1) * (31 + roll(6));
      oval(x, y, 4, 2, "#448a73");
      oval(x, y - 2, 3, 2, "#9cb38a");
      rect(x - 1, y - 4, 3, 1, "#d3d1a1");
    }
    if (!roll(17)) {
      const x = c + (roll(2) ? -25 : 25);
      oval(x, y, 5, 3, "#21897e");
      oval(x, y - 1, 4, 2, "#86c957");
      if (!roll(2)) flower(x, y - 4, "#ffbaca");
    }
  }
  const c = river(bridgeY);
  rect(c - 44, bridgeY - 18, 88, 43, wood);
  for (let i = -44; i < 44; i += 8) {
    rect(c + i, bridgeY - 18, 7, 38, "#ca8049");
    rect(c + i, bridgeY - 18, 2, 37, "#efa55a");
    rect(c + i + 4, bridgeY - 13 + roll(14), 1, 13, "#b36a40");
  }
  for (const y of [bridgeY - 23, bridgeY + 15]) {
    rect(c - 46, y, 92, 5, wood);
    rect(c - 46, y, 92, 2, "#ffbf6e");
    for (let x = c - 45; x <= c + 45; x += 22) {
      rect(x, y - 4, 5, 12, ink);
      rect(x + 1, y - 2, 3, 9, beam);
      rect(x, y - 4, 5, 3, "#e8a665");
    }
  }
  for (const [x, y] of [[-95, -30], [-184, 40], [-63, 94], [80, 62], [176,-24],
    [-212,-30], [97, -35], [54, -95], [-294, 98], [300, 51], [145, 131]] as const) flowers(x, y, 16);
  // Woodland extends beyond the playable edge, even on wide monitors.
  for (let y = -400; y < 480; y += 28) {
    for (let x = -680; x < 700; x += 34) {
      if (x > -452 && x < 459 && y > -260 && y < 310) continue;
      if (Math.abs(x - river(y)) < 48) continue;
      pen.save();
      pen.translate(x + roll(12), y + roll(9));
      oak();
      pen.restore();
    }
  }
}

function leaves(x: number, y: number, r: number) {
  oval(x, y, r + 1, r, "#265849");
  oval(x, y - 2, r, r - 1, "#36824b");
  oval(x - 2, y - 5, r - 2, r - 4, "#58a739");
  for (let i = 0; i < r * 2; i++) {
    const dx = roll(r * 2 - 4) - r + 2;
    const dy = roll(r) - r;
    if (dx * dx + dy * dy > r * r) continue;
    const color = dy < -r * .5 ? "#a1cc40" : "#74b938";
    rect(x + dx, y + dy - 3, 4, 2, color);
    rect(x + dx - 1, y + dy - 2, 2, 2, color);
  }
}
function oak() {
  rect(-8, -34, 16, 32, ink);
  rect(-6, -29, 11, 27, wood);
  rect(-5, -20, 3, 16, "#af6338");
  rect(-11, -5, 21, 4, wood);
  rect(-3, -9, 2, 7, "#613933");
  leaves(0, -39, 23);
  leaves(15, -28, 14);
  leaves(-15, -30, 15);
  leaves(-4, -28, 14);
  leaves(10, -43, 14);
  leaves(-10, -46, 15);
  leaves(0, -56, 12);
}
function pine() {
  rect(-5, -19, 10, 19, wood);
  for (let k = 0; k < 3; k++) {
    const bottom = -10 - k * 16;
    const size = 25 - 5 * k;
    for (let i = 0; i < 30; i++) {
      const r = Math.floor((30 - i) * size / 30);
      rect(-r, bottom - i, 2 * r + 1, 1, i < 4 ? "#224c41" : "#297356");
      if (i > 6) rect(-r, bottom - i, r + 3, 1, "#4b9a55");
      if (i > 11) rect(-r, bottom - i, 3, 1, "#82bc50");
    }
  }
}
function windowBox(x: number, y: number) {
  rect(x - 11, y - 14, 22, 24, wood);
  rect(x - 8, y - 11, 16, 18, "#ff952e");
  rect(x - 7, y - 9, 14, 15, "#ffdc69");
  rect(x - 6, y - 9, 3, 12, "#fff5a3");
  rect(x - 1, y - 11, 2, 18, beam);
  rect(x - 8, y - 4, 16, 2, beam);
  rect(x - 14, y + 8, 28, 5, ink);
  rect(x - 13, y + 8, 26, 2, "#bd754b");
  for (let i = -10; i <= 10; i += 5) flower(x + i, y + 6 - roll(4), roll(2) ? "#ff7081" : "#fff4ba");
}
function building(inn: boolean) {
  const w = inn ? 60 : 46;
  const palette = inn ? ["#843138", "#bc4232", "#dc5933", "#f37a3b"] : ["#224653", "#246265", "#338182", "#57aca0"];
  rect(-w, -65, w * 2, 65, ink);
  rect(-w + 2, -56, w * 2 - 4, 51, "#f9d698");
  rect(-w + 2, -57, w * 2 - 4, 20, "#d79961");
  for (let i = -w + 2; i < w - 6; i += 10) {
    rect(i, -8, 9, 7, "#91756a");
    rect(i, -8, 8, 2, "#be9e83");
  }
  for (const x of [-w + 2, -17, 12, w - 7]) {
    rect(x, -52, 6, 48, wood);
    rect(x + 1, -46, 2, 41, "#be7545");
  }
  for (const side of [-1, 1]) windowBox(side * Math.round(w * .66), -24);
  oval(0, -27, 13, 13, ink);
  rect(-13, -27, 27, 27, ink);
  oval(0, -26, 10, 10, "#b26137");
  rect(-10, -26, 21, 24, "#aa5530");
  for (let x = -9; x < 10; x += 5) rect(x, -28, 1, 25, "#77392d");
  rect(-6, -29, 13, 10, ink);
  rect(-5, -28, 11, 8, sun);
  rect(0, -28, 1, 8, wood);
  rect(6, -14, 3, 3, "#ffdf67");
  rect(-17, -3, 35, 6, "#866455");
  rect(-16, -3, 33, 3, "#e9be88");
  rect(w - 25, -112, 16, 45, "#776061");
  for (let i = 0; i < 7; i++) rect(w - 24 + (i % 2) * 6, -110 + i * 5, 8, 4, "#b48669");
  rect(w - 28, -114, 22, 6, ink);
  rect(w - 28, -114, 22, 2, "#e3b899");
  rect(-w - 6, -55, w * 2 + 12, 9, ink);
  for (let row = 0; row < 8; row++) {
    const y = -98 + row * 6, r = w - 6 + row * 2;
    rect(-r - 2, y - 1, 2 * r + 4, 9, ink);
    for (let x = -r; x < r; x += 10) {
      const width = Math.min(10, r - x);
      rect(x, y, width, 7, palette[0]!);
      rect(x, y, width - 1, 6, palette[1 + roll(2)]!);
      rect(x, y, width - 2, 2, palette[3]!);
    }
  }
  rect(-w + 2, -101, 2 * w - 4, 5, palette[0]!);
  rect(-w + 2, -101, 2 * w - 4, 2, palette[3]!);
  for (let i = 0; i < 41; i++) {
    const r = Math.round(i * .74);
    rect(-r - 4, -95 + i, r * 2 + 8, 2, ink);
    rect(-r - 2, -96 + i, r * 2 + 4, 2, palette[3]!);
    if (i > 6) rect(-r + 4, -96 + i, r * 2 - 8, 2, wood);
    if (i > 12) rect(-r + 8, -96 + i, r * 2 - 16, 2, "#ffd790");
  }
  rect(-2, -82, 4, 26, wood);
  oval(0, -67, 9, 9, ink);
  oval(0, -67, 6, 6, "#ffdd63");
  rect(-1, -73, 2, 13, wood);
  rect(-6, -68, 13, 2, wood);
  if (inn) {
    rect(-19, -54, 38, 16, ink);
    rect(-17, -52, 34, 12, "#95512d");
    pen.textAlign = "center";
    pen.fillStyle = "#ffed9d";
    pen.font = "bold 11px Georgia";
    pen.fillText("INN", 0, -42);
  }
}
function produce(x: number, y: number, color: string) {
  rect(x - 11, y, 22, 12, wood);
  rect(x - 10, y + 1, 20, 9, "#cb8646");
  rect(x - 8, y + 4, 16, 2, beam);
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 4; i++) {
      const a = x - 8 + i * 5, b = y - 6 + j * 4 - roll(2);
      oval(a, b, 2, 3, color);
      rect(a - 1, b - 1, 2, 1, "#ffe78e");
    }
  }
}
function paintProp(p: Prop) {
  const context = surface(174, 144);
  pen = context;
  pen.translate(87, 130);
  switch (p.kind) {
    case "inn": case "cottage": building(p.kind === "inn"); break;
    case "tree": oak(); break;
    case "pine": pine(); break;
    case "stall": {
      for (const side of [-1, 1]) rect(side * 36 - 2, -48, 5, 48, wood);
      rect(-40, -17, 80, 16, ink);
      for (let i = -39; i < 38; i += 8) rect(i, -15, 7, 13, beam);
      produce(-24, -16, "#ce3936");
      produce(0, -16, "#77ba42");
      produce(24, -16, "#ff9f26");
      for (let i = -4; i <= 4; i++) {
        const color = i % 2 ? "#ffeec1" : "#e34d40";
        rect(i * 10 - 5, -57, 10, 20, color);
        rect(i * 10 - 5, -39, 10, 6, i % 2 ? "#dca569" : "#a22f38");
        oval(i * 10, -33, 5, 4, ink);
        oval(i * 10, -35, 5, 4, color);
      }
      rect(-45, -59, 90, 3, wood);
      break;
    }
    case "garden":
      rect(-55, -63, 110, 63, "#b87340");
      for (let j = -52; j <= -7; j += 13) {
        rect(-53, j - 5, 106, 10, "#8b5238");
        for (let x = -47; x < 54; x += 12) {
          oval(x, j, 4, 3, j < -30 ? "#ff8031" : "#be4f7a");
          oval(x - 2, j - 5, 3, 3, "#508936");
          oval(x + 2, j - 6, 3, 2, "#87c63c");
        }
      }
      for (const y of [-63, 1]) {
        rect(-57, y - 9, 114, 6, wood);
        rect(-57, y - 9, 114, 2, "#f9bf70");
        for (let x = -57; x <= 55; x += 14) {
          rect(x, y - 15, 6, 16, wood);
          rect(x, y - 14, 4, 13, "#d69250");
          rect(x, y - 15, 6, 2, "#ffdda1");
        }
      }
      break;
    case "well": case "fountain": {
      const r = p.kind === "well" ? 19 : 33;
      oval(0, -13, r, r / 2.2 | 0, "#5b6171");
      oval(0, -17, r, r / 2.2 | 0, "#8f94a0");
      for (let i = -r + 3; i < r; i += 8) rect(i, -15 + Math.cos(i / r * 1.57) * r * .4, 1, 5, "#626472");
      oval(0, -21, r, r / 2.2 | 0, "#fff0c1");
      oval(0, -20, r - 2, r / 2.3 | 0, "#cdc5ad");
      oval(0, -21, r - 5, r / 3 | 0, "#367c92");
      oval(0, -19, r - 6, r / 3 - 2 | 0, "#45d3dc");
      if (p.kind === "fountain") {
        oval(0, -20, 11, 4, "#f6e3bd");
        rect(-6, -38, 12, 18, "#8b97a9");
        rect(-5, -38, 4, 18, "#dad3bc");
        oval(0, -36, 14, 7, "#7b8291");
        oval(0, -40, 15, 6, "#ffecc0");
        oval(0, -40, 12, 4, "#44c9e8");
      }
      break;
    }
    case "lamp":
      rect(-2, -39, 5, 39, ink);
      rect(-1, -33, 2, 30, beam);
      rect(-5, -6, 11, 6, wood);
      rect(-6, -42, 13, 16, ink);
      rect(-4, -40, 9, 11, "#ffa729");
      rect(-3, -39, 6, 8, "#fff998");
      rect(-8, -44, 17, 3, "#355157");
      rect(-5, -47, 11, 3, "#407371");
      rect(-1, -50, 3, 3, sun);
      break;
    case "sign":
      rect(-2, -29, 5, 29, wood);
      for (const side of [-1, 1]) {
        const y = side === 1 ? -23 : -13;
        rect(-11, y, 23, 8, wood);
        rect(-11, y, 23, 5, "#de9953");
        for (let j = 0; j < 7; j++) rect(side * (11 - Math.abs(j - 3)), y + j, 3, 1, "#e9aa5d");
        rect(-7, y + 2, 14, 1, wood);
      }
  }
  return context.canvas;
}

paintGround();
const scenery = props.map(p => {
  const r = p.kind === "tree" || p.kind === "pine" ? 28 : Math.round(p.width * .58);
  terrain.fillStyle = "#243a3540";
  terrain.beginPath();
  terrain.ellipse(p.x + 3, p.y - 2, r, Math.max(4, r / 4), 0, 0, Math.PI * 2);
  terrain.fill();
  return { ...p, image: paintProp(p) };
});

function whisperwood() {
  const forest = surface(1100, 970);
  pen = forest;
  forest.translate(550, 830);
  rect(-550, -830, 1100, 970, "#163c38");
  for (let y = -750; y < 135; y += 26) {
    for (let x = -520; x <= 520; x += 36) {
      if (y >= clearing.north && y < gates.forest.y + 40 && Math.abs(x) < (y > clearing.entrance ? 78 : clearing.width + 34)) continue;
      forest.save();
      forest.translate(x + roll(13), y);
      if (roll(4)) oak(); else pine();
      forest.restore();
    }
  }
  rect(-550, -830, 1100, 970, "#08344092");
  const w = clearing.width;
  for (let y = clearing.north - 8; y <= gates.forest.y + 8; y++) {
    const lane = y > clearing.entrance + 5;
    const r = (lane ? 61 : w) + roll(8);
    rect(-r, y, 2 * r, 1, "#28624e");
    rect(-r + 6, y, 2 * r - 12, 1, "#438464");
    if (lane) rect(-16 - roll(5), y, 33 + roll(6), 1, "#b79860");
  }
  const center = (clearing.north + clearing.entrance) / 2;
  const depth = (clearing.entrance - clearing.north) / 2;
  oval(0, center, w - 9, depth - 4, "#55965f");
  oval(0, center - 2, w - 36, depth - 18, "#609f64");
  for (let i = 0; i < 350; i++) {
    const x = roll(110) - 55, y = gates.forest.y - roll(145);
    const path = Math.abs(x) < 15;
    rect(x, y, path ? 5 : 2, 1, path ? "#e4bd7c" : "#82b46c");
  }
  for (let x = -w; x <= w; x += 20) {
    if (Math.abs(x) > 74) leaves(x, clearing.entrance + 11 + roll(8), 13);
  }
  for (let i = 0; i < 3200; i++) {
    const x = roll(2 * w) - w, y = clearing.north + roll(2 * depth);
    rect(x, y, 2 + roll(4), 1, roll(2) ? "#a3cc724d" : "#23634d4f");
    if (!roll(70)) flower(x, y, "#b8e6ed");
  }
  for (let i = 0; i < 40; i++) {
    const a = Math.PI * i / 20;
    const x = Math.round((w - 60) * Math.cos(a)), y = Math.round(center + (depth - 40) * Math.sin(a));
    oval(x, y, 8, 5, "#43775e");
    oval(x, y - 2, 7, 4, "#94ae7a");
    rect(x - 3, y - 5, 6, 1, "#c7d58c");
  }
  for (const side of [-1, 1]) {
    for (let y = -268; y < -145; y += 33) {
      leaves(side * 74, y, 15);
      flowers(side * 45, y, 8);
    }
    for (const [x, y] of [[182,-440],[182,-345],[49,-279]] as const) {
      forest.save();
      forest.translate(x * side, y);
      rect(-11, -5, 22, 6, "#233d43");
      rect(-8, -32, 16, 28, "#647c72");
      rect(-7, -33, 4, 27, "#94a880");
      rect(-10, -35, 20, 6, "#345961");
      rect(-11, -36, 22, 4, "#8bb85d");
      rect(-2, -25, 4, 14, "#94ffec");
      rect(-5, -21, 10, 3, "#94ffec");
      oval(0, -42, 5, 6, "#47caad");
      oval(0, -43, 3, 4, "#d0ffbe");
      forest.restore();
    }
    for (const y of [-473, -394, -304]) flowers(side * 151, y, 10);
  }
  return forest.canvas;
}
const forest = whisperwood();

export function ground(ctx: CanvasRenderingContext2D, time: number, map: Region) {
  if (map === "forest") ctx.drawImage(forest, -550, -830);
  else ctx.drawImage(terrain.canvas, -900, -600);
  pen = ctx;
  ctx.save();
  ctx.translate(0, gates[map].y);
  const dir = map === "town" ? -1 : 1;
  for (const side of [-1, 1]) {
    const x = side * 26;
    rect(x - 5, -24, 11, 26, "#2d3c42");
    rect(x - 3, -22, 6, 22, "#728784");
    rect(x - 6, -26, 13, 4, "#efbb69");
    oval(x, -32, 4, 5, "#58e7bf");
    oval(x, -32, 2, 3, "#fffbc3");
  }
  for (let j = 0; j < 2; j++) {
    for (let i = -7; i <= 7; i++) {
      rect(i, -dir * (Math.abs(i) + j * 6 + Math.floor(time / 120) % 5), 2, 3, "#fff4a4");
    }
  }
  ctx.restore();
  if (map === "forest") return;
  for (let i = 0; i < 65; i++) {
    const y = Math.floor((i * 83 + time / 68) % 800) - 400;
    if (y > -220 && Math.abs(y - bridgeY) > 26) rect(river(y) + (i * 17 % 45) - 24, y, 2 + i % 6, 1, "#a7f6dc");
  }
}

function sprout(time: number) {
  pen.save();
  pen.translate(mossprout.x, mossprout.y);
  oval(0, -1, 11, 3, "#214e41");
  pen.translate(0, Math.round(Math.sin(time / 350) * 2));
  oval(0, -11, 12, 11, "#153a34");
  oval(0, -12, 10, 10, "#86cc41");
  oval(0, -9, 9, 7, "#fff4ab");
  for (const d of [-1, 1]) {
    oval(d * 5, -25, 6, 3, "#277a48");
    oval(d * 6, -26, 4, 2, "#bcf15d");
    rect(d * 4 - 1, -12, 2, 4, ink);
    rect(d * 6 - 1, -8, 3, 2, "#f49a62");
    oval(d * 5, -2, 3, 2, "#558638");
  }
  rect(-1, -8, 3, 1, ink);
  rect(-1, -26, 3, 6, "#4b803c");
  flower(5, -20, "#ff9488");
  pen.restore();
}

const guardianSprite = surface(160, 208);
function golem(s: EncounterState, time: number, obscuring: boolean) {
  const { guardian } = s;
  const scene = pen;
  pen = guardianSprite;
  pen.clearRect(0, 0, pen.canvas.width, pen.canvas.height);
  pen.save();
  pen.translate(80, 112);
  const resting = s.phase === "idle" || s.phase === "rest" || s.phase === "stagger";
  const charging = s.phase === "warning" || s.phase === "windup";
  const swing = s.attack === "strike" && (s.phase === "swing" || s.phase === "impact") ? s.targets[0] : undefined;
  const stride = s.phase === "chase" ? Math.sin(time / 70) : 0;
  const glow = s.phase === "stagger" ? "#ffe87b" : s.rage ? "#ff382e" : charging ? "#ff6231" : swing ? "#ffb231" : "#78ffe2";
  const stone = s.hit ? "#ffe7c0" : s.eclipse ? "#75429c" : s.rage ? "#b04e43" : "#678687";
  oval(0, 0, 42, 9, "#17383f66");
  for (const side of [-1, 1]) {
    const lift = Math.max(0, side * stride * 7);
    oval(side * 14, -7 - lift, 12, 9, "#203945");
    oval(side * 14, -9 - lift, 10, 6, stone);
  }
  pen.translate(0, resting ? 7 : Math.round(2 * Math.sin(time / 260)));
  oval(0, -30, 30, 25, "#203946");
  oval(0, -32, 26, 22, stone);
  oval(0, -30, 19, 16, "#304e53");
  for (const side of [-1, 1]) {
    pen.save();
    pen.scale(side, 1);
    // Branching antlers frame the glowing eyes.
    for (let i = 0; i < 20; i++) {
      rect(15 + i, -53 - i, 7, 9, "#573c34");
      rect(16 + i, -53 - i, 4, 5, "#dba366");
    }
    rect(23, -78, 5, 20, "#c28b56");
    oval(28, -74, 6, 3, "#a6d444");
    oval(37, -71, 5, 3, "#89b637");
    let fistX = 36, fistY = -17;
    if (charging) {
      const progress = 1 - s.remaining / (s.phase === "windup" ? shockwave.warningTicks : guardianAttacks.slam.warningTicks);
      pen.translate(9, -Math.round(progress * 42));
    } else if (s.phase === "wave") {
      fistY = -3;
    } else if (swing && side === (swing.x < guardian.x ? -1 : 1)) {
      const t = s.phase === "impact" ? 1 : 1 - s.remaining / guardianAttacks.strike.swingTicks;
      fistX += (Math.abs(swing.x - guardian.x) - 36) * t;
      fistY += (swing.y - guardian.y + 12) * t * t - Math.sin(t * Math.PI) * 9;
      for (let i = 1; i < 6; i++) {
        const x = 30 + (fistX - 30) * i / 6, y = -34 + (fistY + 34) * i / 6;
        oval(x, y, 10, 10, "#203946");
        oval(x, y - 1, 8, 7, stone);
      }
    } else {
      pen.translate(0, Math.round(side * stride * 5));
    }
    oval(30, -34, 15, 15, "#233b44");
    oval(30, -36, 13, 12, stone);
    oval(31, -43, 14, 6, "#39764c");
    oval(28, -46, 12, 5, "#93bd3f");
    oval(fistX, fistY, 13, 12, "#203946");
    oval(fistX, fistY - 2, 11, 9, stone);
    rect(fistX - 7, fistY - 4, 14, 3, glow);
    pen.restore();
  }
  for (let i = -10; i <= 10; i++) {
    const r = 10 - Math.abs(i);
    rect(-r, -29 + i, r * 2 + 1, 1, glow);
    if (r > 3) rect(-r + 3, -29 + i, r * 2 - 5, 1, "#fff7ca");
  }
  oval(0, -54, 23, 17, "#193b43");
  oval(0, -56, 20, 14, stone);
  rect(-16, -58, 32, 10, "#183839");
  for (const d of [-1, 1]) rect(d * 9 - 4, -55, 8, resting ? 1 : 5, glow);
  oval(0, -65, 23, 8, "#33804a");
  oval(-5, -68, 16, 7, s.rage ? "#f45526" : "#88ba38");
  oval(12, -66, 11, 5, s.rage ? "#ffac39" : "#b3d548");
  flower(8, -71, "#fff2bc");
  flower(-8, -74, "#ff9992");
  pen.restore();
  pen = scene;
  // Fade the whole sprite together so a fox behind the Guardian stays visible.
  pen.save();
  if (obscuring) pen.globalAlpha = .55;
  pen.drawImage(guardianSprite.canvas, Math.round(guardian.x) - 80, Math.round(guardian.y) - 112);
  pen.restore();
}

function drawWave(ctx: CanvasRenderingContext2D, s: EncounterState) {
  const { x, y } = s.guardian;
  const { safeAngle, halfWidth } = shockwave;
  const radius = s.phase === "wave" ? waveRadius(s.remaining) : 0;
  ctx.save();
  ctx.beginPath();
  ctx.rect(-clearing.width, clearing.north, 2 * clearing.width, clearing.entrance - clearing.north);
  ctx.clip();
  ctx.translate(x, y);
  if (s.eclipse) ctx.rotate(Math.PI / 4);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, waveRadius(0), -safeAngle, safeAngle);
    ctx.closePath();
    ctx.fillStyle = "#39ef9366";
    ctx.fill();
    ctx.strokeStyle = "#aaffce";
    ctx.lineWidth = 1;
    ctx.stroke();
    const end = Math.PI / 2 - safeAngle;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, waveRadius(0), safeAngle, end);
    ctx.arc(0, 0, radius, end, safeAngle, true);
    ctx.fillStyle = "#ed382f50";
    ctx.fill();
    if (radius) {
      ctx.beginPath();
      ctx.arc(0, 0, radius, safeAngle, end);
      ctx.lineWidth = halfWidth * 2;
      ctx.strokeStyle = "#ff4921";
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#fff59c";
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function creatures(ctx: CanvasRenderingContext2D, s: EncounterState, time: number, melee: boolean, obscuring: boolean, local?: Fighter, reducedMotion = false) {
  pen = ctx;
  for (let i = 1; i <= 52; i++) {
    const t = time / 900 + i * 42;
    rect(i * 137 % 450 - 225 + 7 * Math.cos(t), -267 - i * 83 % 244 + 6 * Math.sin(t), 2, 2, "#dffd76aa");
  }
  const impact = s.phase === "impact";
  const { guardian } = s;
  const { radius, warningTicks } = guardianAttacks.slam;
  if (s.phase !== "idle") {
    ctx.save();
    ctx.strokeStyle = "#80ffed";
    ctx.shadowColor = "#37ccdc";
    ctx.shadowBlur = 8;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-clearing.width, clearing.entrance);
    ctx.lineTo(clearing.width, clearing.entrance);
    ctx.stroke();
    ctx.setLineDash([5, 6]);
    ctx.lineDashOffset = -time / 80;
    ctx.strokeStyle = "#d5fff2";
    ctx.beginPath();
    ctx.moveTo(-clearing.width, clearing.entrance - 5);
    ctx.lineTo(clearing.width, clearing.entrance - 5);
    ctx.stroke();
    ctx.restore();
  }
  if (s.phase === "windup" || s.phase === "wave") drawWave(ctx, s);
  if (melee) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "#a4fff5d9";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(guardian.x, guardian.y, meleeRange, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  for (const t of s.targets) {
    if (s.phase === "prison") continue;
    if (s.phase === "snare") {
      ctx.save();
      ctx.fillStyle = "#edbe3066";
      ctx.strokeStyle = "#fff3a0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(t.x, t.y, rootPrison.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#ff951c";
      ctx.beginPath();
      ctx.arc(t.x, t.y, rootPrison.radius - 3, -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * (1 - s.remaining / rootPrison.warningTicks));
      ctx.stroke();
      ctx.restore();
      continue;
    }
    if (s.phase === "share") {
      ctx.save();
      ctx.beginPath();
      ctx.arc(t.x, t.y, shareRadius, 0, Math.PI * 2);
      ctx.fillStyle = "#a23bff88";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#eccaff";
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(i * Math.PI / 2);
        ctx.translate(0, -45 + Math.sin(time / 160) * 5);
        ctx.beginPath();
        ctx.moveTo(-6, -4);
        ctx.lineTo(0, 3);
        ctx.lineTo(6, -4);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      continue;
    }
    if (s.attack === "strike") {
      if (!impact) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(t.x, t.y, guardianAttacks.strike.radius, 0, Math.PI * 2);
        ctx.fillStyle = "#ff342a66";
        ctx.fill();
        ctx.strokeStyle = "#ffdf94";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.strokeStyle = "#fff9d6";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(t.x, t.y, guardianAttacks.strike.radius - 3, -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * (1 - s.remaining / guardianAttacks.strike.swingTicks));
        ctx.stroke();
        ctx.restore();
      }
      if (impact) {
        const r = guardianAttacks.strike.radius;
        oval(t.x, t.y, r, 8, "#ffd7829c");
        for (let i = -2; i <= 2; i++) rect(t.x + i * 10, t.y - 15 + i * i * 2, 4, 4, sun);
      }
      continue;
    }
    ctx.fillStyle = impact ? "#ffbc60bd" : "#ff761c70";
    ctx.strokeStyle = "#ffed9f";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(t.x, t.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = impact ? "#fff79a" : "#ff8b17";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(t.x, t.y, radius - 4, -Math.PI / 2, Math.PI * (1.5 - 2 * s.remaining / warningTicks));
    ctx.stroke();
    const roots = 18;
    if (impact) for (let i = 0; i < roots; i++) {
      const angle = i * 2 * Math.PI / roots;
      const x = t.x + Math.cos(angle) * (radius - 10), y = t.y + Math.sin(angle) * (radius - 10);
      const height = 34;
      rect(x, y - height, 8, height + 1, "#9f4531");
      rect(x + 1, y - height - 4, 3, height - 2, "#ffcf60");
    }
  }
  if (local?.hp && local.map === "forest" && local.y <= clearing.entrance) {
    ctx.save();
    if (threatened(s, local)) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#fff4cf";
      ctx.setLineDash([6, 3]);
      for (const t of s.targets) {
        const r = s.phase === "snare" ? rootPrison.radius : guardianAttacks[s.attack].radius;
        if (Math.hypot(t.x - local.x, t.y - local.y) > r) continue;
        ctx.beginPath();
        ctx.arc(t.x, t.y, r + 3, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (s.prey === local.name && ["chase", "swing", "snare"].includes(s.phase)) {
      const angle = Math.atan2(guardian.y - local.y, guardian.x - local.x);
      ctx.translate(local.x, local.y - 12);
      ctx.rotate(angle);
      ctx.fillStyle = "#ffe07b";
      ctx.strokeStyle = "#102a28";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(30, 0);
      ctx.lineTo(20, -6);
      ctx.lineTo(20, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  if (s.phase === "stagger" && s.remaining > 72) {
    ctx.save();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#fff1a0";
    ctx.beginPath();
    ctx.arc(guardian.x, guardian.y - 25, reducedMotion ? 49 : 35 + (90 - s.remaining) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  return [
    { y: mossprout.y, paint: () => sprout(time) },
    { y: guardian.y, paint: () => golem(s, time, obscuring) }
  ];
}

function leaf(x: number, y: number, side: number) {
  rect(x - 3, y - 2, 7, 5, "#106749");
  rect(x - 3, y - 1, 6, 3, "#58ed8b");
  rect(x, y + side * 2 - 1, 5, 3, "#afff76");
  rect(x - 2, y, 4, 1, "#efffb0");
}

function arrow(b: EncounterState["bolts"][number], reduced: boolean) {
  if (b.strong) {
    // Long forked gold lance, not a recolored basic arrow.
    rect(-37, -3, 39, 7, "#ac471b");
    rect(-44, -2, 46, 5, "#ffb832");
    rect(-31, -1, 35, 3, "#fffadb");
    for (const side of [-1, 1]) {
      rect(-34, side * 6, 19, 2, "#fff497");
      for (let i = 0; i < 6; i++) {
        rect(4 - i * 3, side * i * 2 - 2, 5, 5, "#ff8e23");
        rect(5 - i * 3, side * i * 2 - 1, 4, 3, "#ffffcb");
      }
    }
  } else if (b.siphon) {
    const phase = reduced ? 0 : b.life * .65;
    for (let i = 1; i <= 5; i++) {
      const side = i % 2 ? -1 : 1;
      leaf(-i * 7, side * (5 + 4 * Math.sin(phase + i)), side);
    }
    oval(0, 0, 8, 8, "#135d48");
    oval(0, 0, 6, 6, "#65f6a6");
    rect(-4, -1, 9, 3, "#fffed9");
    rect(-1, -4, 3, 9, "#fffed9");
  } else {
    rect(-16, -1, 17, 2, "#ffedbd");
    rect(-15, -3, 5, 6, "#34b89b");
    for (let i = 0; i < 5; i++) rect(i, i - 4, 1, 9 - 2 * i, "#e6ffff");
  }
}

export function bolts(ctx: CanvasRenderingContext2D, s: EncounterState, owner?: Hero, reduced = false) {
  pen = ctx;
  const core = guardianCore(s.guardian);
  if (s.explosion) {
    const radius = (13 - s.explosion) * 4;
    for (let i = 0; i < 20; i++) {
      const a = i * Math.PI / 10;
      rect(core.x + radius * Math.cos(a), core.y + radius * Math.sin(a), 4, 4, i % 2 ? "#ffc25e" : "#fff6ae");
    }
  }
  for (const b of s.bolts) {
    if (owner && b.owner !== owner) continue;
    if (b.weapon === "bow") {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(Math.atan2(b.dy, b.dx));
      arrow(b, reduced);
      ctx.restore();
      continue;
    }
    const r = b.strong ? 7 : 4;
    for (let i = 4; i >= 0; i--) {
      oval(b.x - i * b.dx / 3, b.y - i * b.dy / 3, r - i + 1, r - i + 1, b.strong ? "#ffa82ec4" : "#58d9ffe0");
    }
    oval(b.x, b.y, r - 1, r - 1, "#fffadb");
  }
  if (s.hit) for (let i = 0; i < 8; i++) {
    const r = (6 - s.hit) * 6;
    rect(core.x + Math.cos(i * .785) * r, core.y + Math.sin(i * .785) * r, 4, 4, "#fff9bd");
  }
}
export function objects(ctx: CanvasRenderingContext2D, focus: Point, time: number) {
  return scenery.filter(p => Math.abs(focus.x - p.x) < 560 && Math.abs(focus.y - p.y) < 410).map(p => ({
    y: p.y,
    paint() {
      const height = p.kind === "inn" || p.kind === "cottage" ? 110 : p.kind === "sign" ? 30 : 65;
      const behind = focus.y < p.y && focus.y > p.y - height && Math.abs(focus.x - p.x) < Math.max(25, p.width * .6);
      ctx.globalAlpha = behind ? .55 : 1;
      ctx.drawImage(p.image, p.x - 87, p.y - 130);
      pen = ctx;
      if (p.kind === "fountain") {
        for (const side of [-1, 1]) {
          for (let i = 0; i < 22; i++) {
            const color = (i - Math.floor(time / 85)) % 5 ? "#7ef2fa" : "#fff";
            rect(p.x + side * (12 + Math.sqrt(i) * 1.5), p.y - 40 + i, 2, 1, color);
            rect(p.x + side * (1 + Math.sin(i / 7) * 4), p.y - 56 + i * .7, 2, 1, color);
          }
          oval(p.x + side * 19, p.y - 19, 3 + Math.floor(time / 175) % 3, 1, "#fff");
        }
        rect(p.x - 2, p.y - 60 + Math.sin(time / 150) * 2, 4, 18, "#b7ffff");
      }
      ctx.globalAlpha = 1;
    }
  }));
}

// The same sprite supplies the portrait and both in-world adventurers.
const foxHead = [
  "..kk...........kk..",
  "..kdk.........kdk..",
  "..koOk.......kOok..",
  "..kopokkkkkkkopok..",
  "..kopOoyyyyyoOpok..",
  "..koOoyyoooyyoOok..",
  ".koOOOoooYoooOOOok.",
  ".koOOOooooooooOOok.",
  ".kooyyyoooooyyyook.",
  "kooOkWkooooOkWkOook",
  "kwwWkkkooooOkkkWwwk",
  ".kwWkkkWWWWWkkkWwk.",
  "..kwWWWWkkkWWWWwk..",
  "...kkwWWWkWWWwkk...",
  ".....kkwwwwwkk.....",
  ".......kkkkk......."
];
const palette: Record<string, string> = {
  k: "#392434", d: "#58404a", O: "#c94e26", o: "#fa7929", y: "#ffac37", Y: "#ffdf71",
  W: "#fff9da", w: "#ffd49d", p: "#ffac82"
};
const headShapes = {
  Human: [
    ".......kkkkk.......", "....kkkooyookk.....", "...koyyyyyyyookk...", "..koyyyoooooyyook..",
    "..kooyoooyooooOOk..", ".kOoooooOoooooOOk..", ".kOooOOPPOooOPoOk..", "..kOOPPPPPPOPPPOk..",
    ".kpOPPddPPPddPPOpk.", ".kpOPPkkPPPkkPPOpk.", "..kOPPWkPPPkWPPOk..", "...kPppPPPPPppPk...",
    "...kPPPPPpPPPPPk...", "....kpPPdddPPpk....", ".....kkpppppkk.....", ".......kkkkk......."
  ],
  Elf: [
    ".......kkkkk.......", ".....kkoyyyokk.....", "...kkoyyWWWyyokk...", "..koyyyWWyyyyyyok..",
    "..koyyooyyyoyyyok..", "..koyoooyyOPooOok..", "k.koyOPOoOPPPPOok.k", "kpkOoPPPOPPPPPookpk",
    "kPPoPPddPPPddPPoPPk", ".kpoPPkkPPPkkPPopk.", "..koPPWkPPPkWPPok..", "..koPppPPPPPppPok..",
    "..koPPPPPwPPPPPok..", "..kykpPPdddPPpkyk..", "..kyykkpppppkkyyk..", "...kk..kkkkk..kk..."
  ],
  Dwarf: [
    "......kkkkkkk......", "....kkOoooooOkk....", "...kOoyyyyyyyoOk...", "..kOoyooOOOooyoOk..",
    ".kOOOOOPPPPPOOOOOk.", ".kOoPPPPPPPPPPPoOk.", ".kOoyyyPPPPPyyyoOk.", ".kOOPPkkPPPkkPPOOk.",
    "kpOoPPWkpppkWPPoOpk", "kpOoooypPPPpyoooOpk", ".kOoyyypppppyyyoOk.", ".kOyywooyyyoowyyOk.",
    "..kOOyyoOkOoyyOOk..", "...kOooyyyyyooOk...", "....kkOoyyyoOkk....", "......kkkkkkk......"
  ],
  Fox: foxHead,
  Cat: [
    ".kk.............kk.", ".kok...........kok.", ".kpok.........kopk.", ".kppokkkkkkkkkoppk.",
    ".koppooOkOkOoooppk.", ".koooooOkOkOoooook.", ".kooooooOOOooooook.", ".kooooooooooooookk.",
    "koooWkkoooookkWoook", "koooYkkoooookkYoook", "ddooooowwwwwooooodd", ".koowwwwpppwwwwook.",
    "ddkwWWWWkkkWWWWkkdd", "..kkwwwwwkwwwwwkk..", "....kkwwwwwwwkk....", "......kkkkkkk......"
  ],
  Rabbit: [
    "...kk.........kk...", "..kWWk.......kWWk..", "..kWpk.......kpWk..", "..kWpk.......kpWk..",
    "..kWpk.......kpWk..", "..kWpk.kkkkk.kpWk..", "...kWkkWWWWWkkWk...", "...kkWWWWWWWWWkk...",
    "..kWWWWWWWWWWWWWk..", ".kWWWkkWWWWWkkWWWk.", ".kWWWkkWWWWWkkWWWk.", ".kWppWWWpppWWWppWk.",
    ".kWWWWWWWkWWWWWWWk.", "..kwwwWWkWkWWwwwk..", "...kkwwwwwwwwwkk...", ".....kkkkkkkkk....."
  ],
  Bear: [
    "...................", "..kkkk.......kkkk..", ".kOooOk.....kOooOk.", "kOoppOokkkkkOoppoOk",
    "kOoppOoooooooOppoOk", ".kOoooooooooooooOk.", "..koooooooooooook..", ".koooooooooooooook.",
    ".koookkoooookkoook.", "kOoookkoooookkoooOk", "kOooooowwwwwoooooOk", "kOooowwwkkkwwwoooOk",
    ".kOoowwwwkwwwwooOk.", "..kOOwwwkwkwwwOOk..", "....kkOOOwwOOkk....", "......kkkkkkk......"
  ]
};
const fur = { Fox: palette.o!, Cat: "#98aaca", Rabbit: "#fff5e6", Bear: "#ba794c" };
function head(style: Appearance, back: boolean) {
  const ctx = surface(19, 16);
  const animal = isSpecies(style);
  const colors: Record<string, string> = { ...palette, P: "#ffdaab", o: animal ? fur[style] : "#a35233" };
  if (style === "Human") Object.assign(colors, { O: "#60333a", y: "#e49446" });
  if (style === "Elf") Object.assign(colors, { O: "#907338", o: "#dbad4e", y: "#ffe68b", P: "#ffe0be", W: "#e7ffce" });
  if (style === "Dwarf") Object.assign(colors, { O: "#783027", o: "#c45522", y: "#f78732", P: "#ffc394" });
  if (style === "Cat") Object.assign(colors, { O: "#4d5b7a", w: "#d7e1ef", Y: "#97ffe1" });
  if (style === "Bear") colors.O = "#87482e";
  if (style === "Rabbit") Object.assign(colors, { W: fur.Rabbit, w: "#decbd2", O: "#decbd2" });
  headShapes[style].forEach((line, y) => {
    for (let x = 0; x < line.length; x++) {
      const c = line[x]!;
      if (c === ".") continue;
      const inside = animal ? y >= 8 && x > 2 && x < 16 && y <= 13 :
        y >= 4 && x >= 4 && x <= 14 && (c !== "k" || (y < 13 && x >= 6 && x <= 12));
      ctx.fillStyle = colors[back && inside ? (y < 12 ? "o" : "O") : c]!;
      ctx.fillRect(x, y, 1, 1);
    }
  });
  return ctx.canvas;
}
function faces(style: Appearance) {
  return { front: head(style, false), back: head(style, true) };
}
const heads = {
  Human: faces("Human"), Elf: faces("Elf"), Dwarf: faces("Dwarf"),
  Fox: faces("Fox"), Cat: faces("Cat"), Rabbit: faces("Rabbit"), Bear: faces("Bear")
};
export function portrait(canvas: HTMLCanvasElement, style: Appearance = "Fox") {
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(heads[style].front, 0, 0);
}
export function heroSprite(cloak: Cloak, weapon: Weapon, worn: Profile["equipped"] = {}, style: Appearance = "Fox") {
  const sprite = surface(40, 42);
  sprite.imageSmoothingEnabled = false;
  if (worn.cape) {
    pen = sprite;
    rect(9, 24, 23, 12, "#28665d");
    rect(9, 35, 23, 1, sun);
  }
  person(sprite, 20, 38, cloak, 0, false, { x: 0, y: 1 }, weapon, style);
  if (worn.head) {
    rect(12, 11, 17, 2, sun);
    for (const x of [13, 19, 25]) rect(x, 8, 3, 4, "#b3e75e");
  }
  if (worn.chest) {
    rect(15, 26, 11, 7, "#986039");
    rect(15, 30, 11, 2, sun);
  }
  for (const x of [11, 26]) {
    if (worn.gloves) rect(x, 27, 4, 4, "#cd7842");
    if (worn.boots) rect(x === 11 ? 14 : 22, 35, 5, 3, "#87bc6c");
  }
  if (worn.ring) rect(27, 28, 2, 2, sun);
  return sprite.canvas;
}
export function itemIcon(item: Item) {
  const icon = surface(19, 19);
  pen = icon;
  if (item.slot === "focus") {
    for (let y = -7; y <= 7; y++) {
      const w = Math.round((7 - Math.abs(y)) * .75);
      rect(9 - w, 9 + y, 2 * w + 1, 1, "#5472cf");
      rect(9 - w, 9 + y, w + 1, 1, "#70dbfa");
    }
    rect(8, 6, 2, 7, "#f2fffc");
    rect(6, 8, 6, 2, "#f2fffc");
    rect(14, 2, 1, 5, sun);
    rect(12, 4, 5, 1, sun);
  } else if (item.slot === "head") {
    rect(2, 10, 15, 5, sun);
    for (const x of [2, 8, 14]) {
      rect(x, 5, 3, 6, "#86c766");
      rect(x + 1, 3, 1, 5, "#d2fa8f");
    }
    rect(8, 11, 3, 3, "#46aa9e");
  } else if (item.slot === "chest" || item.slot === "cape") {
    const cape = item.slot === "cape";
    const shade = cape ? "#32816b" : "#aa6542";
    rect(4, 3, 11, 13, shade);
    rect(2, 5, 15, cape ? 11 : 4, shade);
    rect(7, 3, 5, 3, ink);
    rect(8, 6, 3, 3, sun);
    rect(cape ? 2 : 4, cape ? 15 : 12, cape ? 15 : 11, 2, sun);
    if (cape) rect(5, 6, 2, 9, "#70c998");
  } else if (item.slot === "gloves" || item.slot === "boots") {
    const boots = item.slot === "boots";
    for (const x of [2, 11]) {
      rect(x, 4, 6, 11, boots ? "#609354" : "#c16b38");
      rect(x, boots ? 4 : 13, 6, 2, sun);
      rect(x - 1, boots ? 12 : 7, 3, 5, boots ? "#aADB7b" : "#f6a563");
      if (boots) rect(x - 1, 15, 7, 2, wood);
    }
  } else if (item.slot === "ring") {
    oval(9, 11, 6, 6, sun);
    icon.clearRect(6, 8, 7, 7);
    oval(9, 5, 4, 3, "#ef5b38");
    rect(8, 3, 2, 2, "#fff4ce");
  } else {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) rect(8 + side * i, 6 - i, 2, 2, sun);
    }
    oval(9, 11, 6, 6, sun);
    oval(9, 11, 5, 5, item.health ? "#9e3948" : "#287461");
    if (item.health) {
      rect(5, 9, 9, 2, "#ff877b");
      rect(8, 8, 3, 1, "#9e3948");
      for (let i = 0; i < 4; i++) rect(6 + i, 11 + i, 7 - 2 * i, 1, "#ff877b");
      rect(6, 9, 2, 1, "#fff7d8");
    } else {
      rect(8, 9, 2, 6, "#b5ec78");
      rect(5, 9, 4, 2, "#b5ec78");
      rect(10, 11, 4, 2, "#b5ec78");
      rect(12, 9, 2, 2, "#b5ec78");
    }
  }
  return icon.canvas;
}
type Stab = EncounterState["slashes"][number];
const stabReach = [-2, 13, 9, 3];

function thrust(stab: Stab, sleeve: string) {
  const reach = stabReach[stab.age - 1]!;
  const blade = stab.siphon ? "#6dff9a" : stab.strong ? "#ffc563" : "#8ae8fa";
  pen.rotate(Math.atan2(stab.dy, stab.dx));
  if (reach > 0) {
    rect(-2, -3, reach + 2, 6, ink);
    rect(-2, -2, reach + 2, 4, sleeve);
  }
  pen.translate(reach, 0);
  rect(-4, -1, 7, 3, wood);
  rect(-2, -2, 5, 5, "#ffac37");
  rect(2, -4, 2, 9, sun);
  rect(4, -2, 9, 5, "#32546b");
  rect(4, -1, 10, 3, blade);
  rect(4, -1, 9, 1, "#fff");
  rect(12, 0, 4, 1, "#fff");
  if (stab.age === 2) {
    rect(16, -3, 1, 7, blade);
    rect(14, 0, 6, 1, "#fff");
  }
}

function castMagic(cast: NonNullable<Fighter["casting"]>, sleeve: string) {
  const { dx, dy, age, strong } = cast;
  const extension = Math.min(1, age / 2, ((strong ? 11 : 8) - age) / 5);
  const glow = cast.bloom ? "#6dff9a" : strong ? "#ffb635" : "#58d9ff";
  for (const side of [-1, 1]) {
    if (!strong && side !== (dx < 0 ? -1 : 1)) continue;
    const x = side * 8, y = -10;
    const reach = 4 + extension * (strong ? 10 : 7);
    const handX = x + dx * reach, handY = y + dy * reach - 4 * extension;
    for (const r of [3, 2]) {
      for (let i = 0; i < 5; i++) {
        rect(x + (handX - x) * i / 5 - r, y + (handY - y) * i / 5 - r, r * 2 + 1, r * 2 + 1, r === 3 ? ink : sleeve);
      }
    }
    oval(handX, handY, 3, 3, "#ffac37");
    const fx = handX + dx * 5, fy = handY + dy * 5;
    const size = Math.round(2 + extension * (strong ? 4 : 2));
    oval(fx, fy, size, size, glow);
    rect(fx - size, fy - 1, size * 2 + 1, 2, "#fffada");
    rect(fx - 1, fy - size, 2, size * 2 + 1, "#fffada");
    for (let i = 0; i < 4; i++) {
      const a = age * .45 + i * Math.PI / 2;
      rect(fx + Math.cos(a) * (size + 4), fy + Math.sin(a) * (size + 4), 2, 2, glow);
    }
  }
}

function shield(x: number, y: number, trim: string) {
  for (let i = 0; i < 12; i++) {
    const r = Math.min(5, 12 - i);
    rect(x - r, y - 5 + i, 2 * r + 1, 1, trim);
    if (i > 0 && i < 11) rect(x + 1 - r, y - 5 + i, 2 * r - 1, 1, "#34688a");
  }
  rect(x - 1, y - 2, 3, 5, "#ffefa0");
}

export function aura(ctx: CanvasRenderingContext2D, pos: Point, p: Fighter, time: number, face: Point) {
  ctx.save();
  if (p.barrier) {
    const guard = p.weapon === "sword";
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, barrierRadius, 0, Math.PI * 2);
    ctx.fillStyle = guard ? "#ffd2621c" : "#37c9ff30";
    ctx.strokeStyle = guard ? "#ffe48b" : "#91efff";
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
    if (guard) {
      pen = ctx;
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3;
        const x = pos.x + Math.cos(angle) * barrierRadius, y = pos.y + Math.sin(angle) * barrierRadius;
        shield(x, y, "#ffdf80");
      }
    }
  }
  if (p.shadow || p.dodge) {
    const from = p.shadow ?? { x: pos.x - 28 * p.dash.x, y: pos.y - 28 * p.dash.y };
    for (let i = 1; i <= 3; i++) {
      ctx.globalAlpha = (4 - i) * .18;
      person(ctx, pos.x + (from.x - pos.x) * i / 3, pos.y + (from.y - pos.y) * i / 3,
        p.shadow ? "Violet" : "Gold", time, true, face, p.weapon, p.appearance);
    }
    if (p.dodge) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = p.perfect ? "#ffe878" : "#b5fff6";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y - 14, 17, 22, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function bowPose(cast: Fighter["casting"], volleyAge: number, sleeve: string, reduced: boolean) {
  const t = cast ? (reduced ? .4 : cast.age / (cast.strong ? 10 : 7)) : 1;
  const pierce = cast?.strong && !cast.focus;
  const pull = cast?.focus ? 0 : volleyAge ? Math.sin(volleyAge * Math.PI / weapons.bow.ultimate.interval) ** 2 : 1 - t;
  const aim = cast ? Math.atan2(cast.dy, Math.abs(cast.dx)) : 0;
  pen.translate(volleyAge ? 8 : 0, volleyAge ? -19 : -12);
  if (cast?.focus) {
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      rect(side * (13 + 8 * t) - 3, -5 - i * 5 - t * 8, 7, 3, "#99ffe6");
      rect(side * (17 + 8 * t) - 2, -7 - i * 5 - t * 8, 5, 3, "#f4ffe2");
    }
  }
  pen.rotate(cast?.focus ? -.4 : volleyAge ? -1.2 : aim - (cast?.drain ? .85 * t : 0));
  const extension = pierce ? 8 * Math.sin(t * Math.PI) : 3 * pull;
  rect(4, -2, 9 + extension, 5, sleeve);
  pen.translate(11 + extension, 0);
  const size = pierce ? 15 : volleyAge ? 13 : 10;
  for (let i = -size; i <= size; i++) {
    const bend = Math.round(5 * (1 - (i / size) ** 2));
    const color = cast?.drain ? "#75ffb0" : pierce ? "#ffd34e" : cast?.focus ? "#9bffa5" : Math.abs(i) < 3 ? sun : "#ca8440";
    rect(bend, i, 3, 1, color);
    rect(-(size - Math.abs(i)) * (.15 + .6 * pull), i, 1, 1, "#f6ecc4");
  }
  if (cast?.drain) {
    for (const side of [-1, 1]) {
      leaf(3, side * 10, side);
      leaf(10 + t * 8, side * (4 + t * 12), side);
    }
    oval(5, 0, 4, 4, "#efffb0");
  } else if (pierce) {
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
      rect(9 + t * 15 - i * 2, side * (i * 2 + 2), 4, 2, "#fff3a1");
    }
    rect(-9 * pull, -1, 16 + 9 * pull, 3, "#fffbd1");
  } else if (volleyAge) {
    for (const y of [-5, 0, 5]) rect(-2 - pull * 6, y, 15 + pull * 6, 2, "#fff6bc");
  } else if (!cast?.focus) rect(-3 - pull * 6, -1, 12 + pull * 6, 2, "#beffd7");
}

function swordPose(stab: Stab | undefined, cast: Fighter["casting"], spinAge: number, reduced: boolean, guarding: boolean) {
  const lift = cast ? (reduced ? 1 : Math.sin((cast.age + 1) * Math.PI / 12)) : 0;
  const guard = cast?.bloom || stab ? 0 : Math.max(lift, guarding ? .7 : 0);
  const rally = cast?.bloom ? lift : 0;
  const bash = stab?.strong ? (reduced ? 12 : stabReach[stab.age - 1]!) : 0;
  const swing = spinAge ? Math.sin(spinAge * Math.PI / 5) : 0;
  pen.save();
  pen.translate(10, -10 - 12 * rally);
  pen.rotate(stab && !stab.strong && !rally ? Math.atan2(stab.dy, Math.abs(stab.dx)) + stab.age * .65 : .35 + swing - guard - .35 * rally);
  rect(-1, -16, 3, 14, rally ? "#ffe376" : "#a2d6ec");
  rect(0, -17, 1, 14, "#ffffff");
  rect(-4, -4, 9, 2, sun);
  rect(-1, -2, 3, 5, wood);
  if (rally) {
    rect(-6, -19, 13, 3, "#fff398");
    rect(-1, -24, 3, 13, "#fffed3");
  }
  pen.restore();
  pen.translate(guard * 8, -guard * 5);
  if (stab?.strong) {
    pen.translate(0, -12);
    pen.rotate(Math.atan2(stab.dy, Math.abs(stab.dx)));
    pen.translate(10 + bash, 0);
    for (let i = -6; i <= 6; i++) {
      const x = 5 - Math.round(i * i * .45);
      rect(x, i * 3, 6, 3, "#57bfff");
      rect(x + 4, i * 3, 3, 3, "#e0ffff");
    }
    pen.translate(3, 10);
  }
  pen.translate(-8, -10);
  if (guard || bash) pen.scale(1.5, 1.5);
  shield(0, 0, bash ? "#b6ffff" : sun);
}

export function person(ctx: CanvasRenderingContext2D, x: number, y: number, who: Cloak | "Maribel", time: number, moving: boolean, face: Point, weapon?: Weapon, style: Appearance = "Fox", stabs: Stab[] = [], casting: Fighter["casting"] = null, actor?: Fighter, spinAge = 0, reduced = false) {
  pen = ctx;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  oval(0, -1, 11, 3, "#513c374f");
  const gait = moving ? Math.sin(time / 63) : 0;
  const bob = moving ? Math.round(Math.abs(gait) * 2) : Math.round(Math.sin(time / 480) * .7);
  const stab = weapon === "sword" ? stabs.find(s => s.strong) ?? stabs[0] : stabs[0];
  const reach = stab ? stabReach[stab.age - 1]! : 0;
  if (stab) ctx.translate(Math.round(stab.dx * reach / 3), Math.round(stab.dy * reach / 3));
  const action = stab ?? casting;
  const facing = (action?.dx ?? face.x) < 0 ? -1 : 1;
  ctx.scale(facing, 1);
  const npc = who === "Maribel";
  if (actor?.shadow) ctx.rotate(-actor.shadow.ticks * .06);
  const dark = npc ? "#85364a" : cloaks[who].dark;
  const light = npc ? "#e26b52" : cloaks[who].light;
  if (!npc && style === "Fox") {
    const wag = Math.round(Math.sin(time / 330) * 1.5);
    oval(-9, -6, 6, 4, ink);
    oval(-12, -9 + wag, 5, 5, ink);
    oval(-9, -6, 5, 3, palette.o!);
    oval(-12, -9 + wag, 4, 4, palette.o!);
    rect(-16, -13 + wag, 6, 5, "#fff3c9");
    rect(-17, -14 + wag, 4, 3, "#fff3c9");
  } else if (!npc && style === "Cat") {
    for (let i = 0; i < 12; i++) {
      const offset = -9 - Math.round(Math.sin(i / 5) * 5 + Math.sin(time / 300));
      rect(offset - 1, -6 - i, 5, 3, ink);
      rect(offset, -5 - i, 3, 2, i % 5 < 2 ? "#526380" : fur.Cat);
    }
  } else if (!npc && (style === "Rabbit" || style === "Bear")) {
    oval(-9, -6, 4, 4, ink);
    oval(-9, -6, 3, 3, fur[style]);
  }
  for (const s of [-1, 1]) {
    rect(s * 4 - 2, -6 + gait * s * 2, 5, 6, ink);
    rect(s * 4 - 1, -4 + gait * s * 2, 3, 2, beam);
  }
  ctx.translate(0, -bob);
  oval(0, -10, 9, 7, ink);
  rect(-7, -13, 15, 9, dark);
  rect(-8, -13, 17, 5, light);
  const back = action ? action.dy < -.5 : face.y < 0;
  if (!back) {
    rect(-3, -11, 7, 7, "#ffdf9a");
    rect(-4, -7, 9, 2, npc ? "#fff3ce" : wood);
    rect(-1, -12, 3, 3, "#ffb52b");
  }
  if (npc) {
    oval(0, -22, 10, 10, ink);
    oval(0, -22, 9, 9, "#863a2d");
    oval(0, -20, 7, 6, "#ffcb91");
    oval(-4, -25, 5, 3, beam);
    oval(5, -25, 4, 4, wood);
    rect(-10, -29, 20, 3, "#fff3d0");
    oval(0, -31, 7, 3, "#fff5d6");
    for (const side of [-1, 1]) rect(side * 4 - 1, -21, 2, 3, ink);
    rect(-1, -16, 3, 1, "#b75542");
    oval(0, -43, 6, 7, "#62402d");
    oval(0, -44, 5, 6, "#ffca39");
    rect(-1, -48, 2, 5, ink);
    rect(-1, -42, 2, 2, ink);
  } else {
    const dwarf = style === "Dwarf";
    ctx.drawImage(back ? heads[style].back : heads[style].front,
      (dwarf ? -12 : -11) + (face.x ? 2 : 0), dwarf ? -30 : -32, dwarf ? 25 : 23, 19);
    if (actor?.crown) {
      rect(-6, -34, 13, 3, "#853fd6");
      for (const x of [-6, -1, 4]) rect(x, -37, 3, 4, "#c6a0ff");
      rect(0, -36, 1, 3, "#fff7ac");
    }
    if (actor?.halo || actor?.link || actor?.perfect) {
      for (let i = 0; i < 7; i++) {
        const angle = time / 350 + i * Math.PI * 2 / 7;
        rect(10 * Math.cos(angle), -35 + 3 * Math.sin(angle), 2, 2, actor.link ? "#78ffdf" : "#ffde73");
      }
    }
    if (actor?.root) {
      for (let i = -2; i <= 2; i++) {
        const h = 11 + Math.abs(i) * 5;
        rect(i * 6 - 2, -h, 5, h + 2, "#572c2a");
        rect(i * 6 - 1, -h, 2, h, "#cf7c42");
        rect(i * 6, -h - 3, 4, 4, "#cbff7c");
      }
    }
    // Unmirror the arms so aiming left never reverses the attack sequence.
    ctx.scale(facing, 1);
    if (casting && weapon === "magic") castMagic(casting, light);
    if (weapon === "bow" || weapon === "sword") {
      ctx.save();
      ctx.scale(facing, 1);
      if (weapon === "bow") bowPose(casting, actor?.ultimate && !casting ? spinAge : 0, light, reduced);
      else swordPose(stab, casting, spinAge, reduced, !!actor?.barrier);
      ctx.restore();
    }
    if (weapon === "daggers") for (const side of [-1, 1]) {
      ctx.save();
      const swing = stabs.find(s => s.hand === side);
      if (swing) {
        const across = Math.abs(swing.dx);
        ctx.translate(side * (9 - 5 * across) + swing.dx * 5, -10 + side * across * 4);
        thrust(swing, light);
        ctx.restore();
        continue;
      }
      if (spinAge) {
        ctx.translate(0, -10);
        ctx.rotate(spinAge * Math.PI / weapons.daggers.ultimate.interval);
        ctx.translate(0, 10);
      }
      ctx.scale(side, 1);
      rect(9, -11, 2, 5, wood);
      rect(8, -12, 6, 2, sun);
      for (let i = 0; i < 7; i++) {
        rect(10 + i, -13 - i, 2, 3, "#72baca");
        rect(10 + i, -14 - i, 2, 1, "#efffff");
      }
      ctx.restore();
    }
  }
  ctx.restore();
}
