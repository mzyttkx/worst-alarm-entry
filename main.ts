import * as fs from "node:fs";
import * as path from "node:path";
import { deflateSync } from "node:zlib";

// World's Worst Alarm Clock: Wake the Cat.
// One caption-free 1024x1024 picture: a tiny twin-bell alarm clock
// has climbed onto a stool beside the bed and is ringing itself
// half to death - bells blurred, body leaning, sweat flying, one
// foot slipping - while an enormous orange cat sleeps through all
// of it in total bliss, belly up, paws curled, one ear flopped
// over the noise. No text, no numerals, no letters anywhere:
// the joke is effort versus indifference, readable at a glance.
//
// Everything is drawn with plain shapes on a pixel canvas: no
// assets, no fonts, no randomness, so every run is identical.

const S = 1024;
type C = readonly [number, number, number];
const px = new Uint8Array(S * S * 3);

const INK: C = [43, 36, 52];
const WALL_T: C = [38, 44, 84];
const WALL_B: C = [58, 62, 110];
const FLOOR: C = [84, 58, 74];
const MOON: C = [250, 232, 170];
const STAR: C = [240, 240, 210];
const BED_FRAME: C = [104, 66, 52];
const BLANKET: C = [64, 132, 150];
const BLANKET_D: C = [48, 106, 124];
const PILLOW: C = [244, 238, 226];
const CAT: C = [244, 146, 52];
const CAT_D: C = [214, 110, 34];
const CAT_CREAM: C = [252, 222, 178];
const PINK: C = [248, 164, 164];
const CLOCK_RED: C = [214, 52, 60];
const CLOCK_D: C = [168, 34, 44];
const FACE: C = [252, 246, 230];
const BELL: C = [250, 196, 72];
const BELL_D: C = [222, 158, 44];
const SWEAT: C = [140, 210, 240];
const RING: C = [250, 214, 110];
const STOOL: C = [128, 84, 58];
const RUG: C = [150, 74, 96];

function set(x: number, y: number, c: C) {
  if (x < 0 || y < 0 || x >= S || y >= S) return;
  const i = (y * S + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}
function blend(x: number, y: number, c: C, a: number) {
  if (x < 0 || y < 0 || x >= S || y >= S) return;
  const i = (y * S + x) * 3;
  px[i] = Math.round(px[i] * (1 - a) + c[0] * a);
  px[i + 1] = Math.round(px[i + 1] * (1 - a) + c[1] * a);
  px[i + 2] = Math.round(px[i + 2] * (1 - a) + c[2] * a);
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: C, rot = 0) {
  const cs = Math.cos(rot), sn = Math.sin(rot);
  const R = Math.max(rx, ry) + 2;
  for (let y = Math.floor(cy - R); y <= cy + R; y++)
    for (let x = Math.floor(cx - R); x <= cx + R; x++) {
      const dx = x - cx, dy = y - cy;
      const u = (dx * cs + dy * sn) / rx, v = (-dx * sn + dy * cs) / ry;
      if (u * u + v * v <= 1) set(x, y, c);
    }
}
function circle(cx: number, cy: number, r: number, c: C) { ellipse(cx, cy, r, r, c); }
function rect(x0: number, y0: number, x1: number, y1: number, c: C) {
  for (let y = Math.round(y0); y < y1; y++)
    for (let x = Math.round(x0); x < x1; x++) set(x, y, c);
}
function rrect(x0: number, y0: number, x1: number, y1: number, r: number, c: C) {
  rect(x0 + r, y0, x1 - r, y1, c);
  rect(x0, y0 + r, x1, y1 - r, c);
  circle(x0 + r, y0 + r, r, c); circle(x1 - r, y0 + r, r, c);
  circle(x0 + r, y1 - r, r, c); circle(x1 - r, y1 - r, r, c);
}
function line(x0: number, y0: number, x1: number, y1: number, w: number, c: C) {
  const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let i = 0; i <= n; i++)
    circle(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, w / 2, c);
}
function poly(pts: [number, number][], c: C) {
  const ys = pts.map(p => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
      if ((ay <= y && by > y) || (by <= y && ay > y))
        xs.push(ax + (y - ay) * (bx - ax) / (by - ay));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) rect(xs[i], y, xs[i + 1], y + 1, c);
  }
}
function arc(cx: number, cy: number, r: number, a0: number, a1: number, w: number, c: C, alpha = 1) {
  const n = Math.ceil(Math.abs(a1 - a0) * r);
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * i / n;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (alpha >= 1) circle(x, y, w / 2, c);
    else for (let dy = -w / 2; dy <= w / 2; dy++)
      for (let dx = -w / 2; dx <= w / 2; dx++)
        if (dx * dx + dy * dy <= (w / 2) ** 2) blend(Math.round(x + dx), Math.round(y + dy), c, alpha);
  }
}
function drop(x: number, y: number, s: number, c: C) {
  poly([[x, y - s * 1.5], [x - s * 0.7, y + s * 0.4], [x + s * 0.7, y + s * 0.4]], c);
  circle(x, y + s * 0.35, s * 0.72, c);
}

// ---- room: deep night wall, window with moon, floor -------------
for (let y = 0; y < S; y++) {
  const t = y / S;
  const c: C = y < 760
    ? [Math.round(WALL_T[0] + (WALL_B[0] - WALL_T[0]) * t),
       Math.round(WALL_T[1] + (WALL_B[1] - WALL_T[1]) * t),
       Math.round(WALL_T[2] + (WALL_B[2] - WALL_T[2]) * t)]
    : FLOOR;
  rect(0, y, S, y + 1, c);
}
// window, top right
rrect(716, 64, 956, 320, 18, [24, 30, 64]);
rrect(716, 64, 956, 320, 18, [24, 30, 64]);
rect(728, 76, 944, 308, [30, 38, 82]);
circle(864, 150, 44, MOON);
circle(844, 138, 40, [30, 38, 82]); // crescent bite
for (const [sx, sy, sr] of [[764, 116, 5], [806, 196, 4], [756, 256, 5], [906, 244, 4], [828, 96, 3], [920, 110, 3]] as const) {
  circle(sx, sy, sr, STAR);
  line(sx - sr * 2.4, sy, sx + sr * 2.4, sy, 3, STAR);
  line(sx, sy - sr * 2.4, sx, sy + sr * 2.4, 3, STAR);
}
rect(828, 76, 842, 308, [24, 30, 64]);
rect(728, 184, 944, 198, [24, 30, 64]);
rrect(704, 52, 968, 76, 10, BED_FRAME);
rrect(704, 306, 968, 330, 10, BED_FRAME);
// scattered wall stars, left
for (const [sx, sy] of [[96, 110], [210, 76], [330, 130], [150, 210], [440, 84]] as const) {
  circle(sx, sy, 4, STAR);
  line(sx - 11, sy, sx + 11, sy, 3, STAR);
  line(sx, sy - 11, sx, sy + 11, 3, STAR);
}
// rug
ellipse(512, 946, 470, 66, RUG);
ellipse(512, 946, 400, 50, [168, 92, 112]);

// ---- bed (right, big) -------------------------------------------
rrect(430, 470, 520, 820, 26, BED_FRAME);          // headboard
circle(475, 462, 30, BED_FRAME);
rrect(452, 640, 990, 800, 30, BLANKET);            // mattress + blanket
rrect(452, 640, 990, 716, 30, BLANKET_D);
for (let i = 0; i < 5; i++)                        // blanket stripes
  arc(560 + i * 100, 742, 44, Math.PI * 0.15, Math.PI * 0.85, 10, BLANKET_D);
rrect(446, 546, 712, 688, 44, PILLOW);             // pillow
ellipse(583, 620, 104, 46, [232, 222, 204]);
rect(486, 796, 522, 880, BED_FRAME);               // legs
rect(918, 796, 954, 880, BED_FRAME);
rrect(940, 600, 996, 820, 22, BED_FRAME);          // footboard
circle(968, 592, 26, BED_FRAME);

// ---- the cat: enormous, orange, utterly asleep -----------------
// tail draped off the bed edge, tip twitching at nothing
line(930, 700, 968, 800, 44, CAT);
line(968, 800, 946, 884, 40, CAT);
circle(946, 884, 22, CAT_CREAM);
line(952, 760, 984, 772, 16, CAT_D);
// body sprawled belly-up across the blanket
ellipse(742, 636, 238, 118, CAT, -0.06);
ellipse(730, 652, 150, 84, CAT_CREAM, -0.06);     // cream belly
for (const [sx, sy] of [[640, 600], [700, 576], [770, 570], [836, 588]] as const)
  arc(sx, sy, 30, Math.PI * 1.1, Math.PI * 1.7, 13, CAT_D); // tabby arcs
// hind leg kicked out, toes spread in surrender to sleep
ellipse(908, 664, 74, 42, CAT, 0.5);
ellipse(962, 700, 40, 30, CAT_CREAM, 0.5);
for (let i = -1; i <= 1; i++) circle(986 + i * 4, 686 + i * 22, 11, CAT_CREAM);
// front paws curled on the belly
ellipse(660, 640, 54, 32, CAT_D, 0.7);
ellipse(660, 638, 48, 27, CAT, 0.7);
circle(634, 668, 25, CAT_D);
circle(634, 668, 21, CAT_CREAM);
ellipse(806, 636, 54, 32, CAT_D, -0.7);
ellipse(806, 634, 48, 27, CAT, -0.7);
circle(832, 664, 25, CAT_D);
circle(832, 664, 21, CAT_CREAM);
// head sunk into the pillow, upside-down-ish, chin up
circle(566, 580, 108, CAT);
// ears: one up, one flopped flat over the noise
poly([[492, 512], [470, 420], [552, 470]], CAT);
poly([[500, 496], [488, 448], [532, 476]], PINK);
ellipse(656, 512, 58, 26, CAT_D, 0.65);            // flopped ear
ellipse(660, 518, 38, 15, PINK, 0.65);
// forehead stripes
for (const dx of [-38, 0, 38]) line(566 + dx, 478, 566 + dx, 512, 12, CAT_D);
// closed blissful eyes (happy arcs), tiny nose, open snore mouth
arc(516, 572, 26, Math.PI * 1.12, Math.PI * 1.88, 9, INK);
arc(618, 572, 26, Math.PI * 1.12, Math.PI * 1.88, 9, INK);
ellipse(567, 606, 17, 12, PINK);
ellipse(567, 644, 26, 20, [120, 52, 60]);          // open mouth
ellipse(567, 654, 16, 10, PINK);                   // tongue
// whiskers, relaxed and drooping
for (const s of [-1, 1]) for (let i = 0; i < 3; i++)
  line(567 + s * 44, 600 + i * 14, 567 + s * 138, 592 + i * 26, 5, [250, 240, 220]);
// cheek blush
ellipse(492, 620, 26, 15, PINK);
ellipse(644, 620, 26, 15, PINK);
// dream bubbles drifting up from the snore (no letters, just bubbles)
for (const [bx, by, br] of [[612, 470, 14], [648, 416, 20], [696, 350, 27]] as const) {
  arc(bx, by, br, 0, Math.PI * 2, 6, SWEAT, 0.85);
  circle(bx - br * 0.35, by - br * 0.35, br * 0.22, [230, 248, 255]);
}

// ---- stool + the world's worst alarm clock (left) ---------------
rrect(116, 700, 368, 738, 14, STOOL);
rect(142, 738, 172, 892, STOOL);
rect(312, 738, 342, 892, STOOL);
rect(142, 820, 342, 842, [104, 66, 44]);
// clock body, leaning hard toward the cat, mid-ring
const CX = 242, CY = 540;
ellipse(CX + 6, 712, 118, 20, [40, 30, 48]);       // shadow on stool
// legs: one planted, one slipping off the stool edge
line(CX - 62, CY + 118, CX - 84, CY + 168, 20, INK);
ellipse(CX - 92, CY + 174, 30, 13, INK);
line(CX + 62, CY + 118, CX + 128, CY + 150, 20, INK);
ellipse(CX + 142, CY + 152, 30, 13, INK);
// arms: one flailing up, one pointing at the cat in disbelief
line(CX - 118, CY + 30, CX - 178, CY - 66, 22, CLOCK_D);
circle(CX - 182, CY - 74, 20, FACE);
line(CX + 118, CY + 16, CX + 196, CY - 30, 22, CLOCK_D);
circle(CX + 202, CY - 34, 20, FACE);
line(CX + 216, CY - 40, CX + 252, CY - 52, 12, FACE); // pointing finger
// body shell + face
circle(CX, CY, 138, CLOCK_RED);
circle(CX, CY, 138, CLOCK_RED);
arc(CX, CY, 132, Math.PI * 0.7, Math.PI * 1.45, 12, CLOCK_D);
circle(CX, CY, 112, FACE);
// hour ticks only - no numerals, nothing to read
for (let i = 0; i < 12; i++) {
  const a = i * Math.PI / 6;
  const big = i % 3 === 0;
  line(CX + Math.cos(a) * (big ? 84 : 92), CY + Math.sin(a) * (big ? 84 : 92),
       CX + Math.cos(a) * 102, CY + Math.sin(a) * 102, big ? 11 : 7, INK);
}
// hands both pointing straight up: it IS time, allegedly
line(CX, CY, CX, CY - 88, 15, INK);
line(CX, CY, CX + 10, CY - 66, 11, CLOCK_RED);
circle(CX, CY, 13, INK);
// face of the clock: squeezed-shut eyes, wide shouting mouth
line(CX - 68, CY + 20, CX - 30, CY + 38, 10, INK);
line(CX - 68, CY + 56, CX - 30, CY + 38, 10, INK);
line(CX + 68, CY + 20, CX + 30, CY + 38, 10, INK);
line(CX + 68, CY + 56, CX + 30, CY + 38, 10, INK);
ellipse(CX, CY + 78, 30, 24, [120, 40, 48]);
ellipse(CX, CY + 90, 17, 11, PINK);
ellipse(CX - 76, CY + 62, 20, 12, PINK);
ellipse(CX + 76, CY + 62, 20, 12, PINK);
// bells on stalks, hammer between them, all blurred with motion
line(CX - 84, CY - 104, CX - 128, CY - 162, 16, INK);
line(CX + 84, CY - 104, CX + 128, CY - 162, 16, INK);
ellipse(CX - 140, CY - 176, 56, 40, BELL, -0.6);
ellipse(CX - 140, CY - 176, 56, 40, BELL, -0.6);
arc(CX - 140, CY - 176, 44, Math.PI * 0.9, Math.PI * 1.7, 10, BELL_D);
ellipse(CX + 140, CY - 176, 56, 40, BELL, 0.6);
arc(CX + 140, CY - 176, 44, Math.PI * 1.3, Math.PI * 2.1, 10, BELL_D);
line(CX, CY - 128, CX - 26, CY - 196, 13, INK);    // hammer flung left
circle(CX - 30, CY - 202, 17, INK);
// wind-up key on its back side, spinning loose
line(CX - 132, CY - 30, CX - 172, CY - 30, 14, BELL_D);
ellipse(CX - 196, CY - 52, 24, 34, BELL);
ellipse(CX - 196, CY - 8, 24, 34, BELL);
// sound rings blasting toward the cat, dying before they arrive
for (const [r, a] of [[196, 0.95], [252, 0.7], [308, 0.45]] as const)
  arc(CX, CY - 40, r, -0.62, 0.5, 13, RING, a);
// motion arcs around the bells
arc(CX - 140, CY - 176, 76, Math.PI * 0.7, Math.PI * 1.5, 9, RING, 0.8);
arc(CX + 140, CY - 176, 76, Math.PI * 1.5, Math.PI * 2.3, 9, RING, 0.8);
// sweat flying off in every direction
drop(CX - 168, CY - 96, 15, SWEAT);
drop(CX + 176, CY - 120, 13, SWEAT);
drop(CX - 120, CY + 96, 12, SWEAT);
drop(CX + 60, CY - 238, 12, SWEAT);
// a loose spring has popped out and given up on the floor
arc(392, 884, 26, 0, Math.PI * 2, 8, BELL_D);
arc(392, 884, 14, 0, Math.PI * 2, 7, BELL_D);
line(414, 872, 452, 852, 7, BELL_D);

// ---- PNG encode --------------------------------------------------
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const raw = Buffer.alloc(S * (S * 3 + 1));
for (let y = 0; y < S; y++) {
  raw[y * (S * 3 + 1)] = 0;
  Buffer.from(px.buffer, y * S * 3, S * 3).copy(raw, y * (S * 3 + 1) + 1);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
const outDir = process.env.OUTPUT_DIR || "/output";
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "entry.png"), png);
console.log(`wrote entry.png ${png.length} bytes`);
