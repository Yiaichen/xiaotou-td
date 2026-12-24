// 四张地图的样子：灯光、地面参数、摆什么景物。路线和石台在 src/core/maps.js，按同样的名字对应。
// 同一种景物只建一个模型，摆很多份，一次画完。
import { padDistance, roadDistance } from '../../core/maps.js';
import { GRAIN, cloth, glossy, gold, ice, light, satin, steel, stone, wood } from './sculpt.js';

const leaf = (c, c2) => ({ ...cloth(c, c2), grain: GRAIN.leather }); // 深浅不一的斑驳，像一簇簇叶子
const snowy = (c = 0xd6e4f4, c2 = 0xffffff) => ({ ...cloth(c, c2), grain: GRAIN.stone });
const TAU = Math.PI * 2;

// ---- 景物模型。r：脚下阴影的半径，tall：多高（会挡住后面多少） ----
function boulder(b, c, c2, cap) {
  b.rock(0.34, stone(c, c2), [0, 0.16, 0], { r: [0.3, 0.4, 0.1], s: [1.15, 0.9, 1] });
  b.rock(0.2, stone(c, c2), [0.32, 0.08, 0.14], { r: [1, 0.2, 0.6] });
  b.rock(0.13, stone(c, c2), [-0.3, 0.05, 0.2], { r: [0.4, 1.2, 0.2] });
  if (cap) b.ball(0.27, cap, [-0.02, 0.33, -0.02], { s: [1.1, 0.42, 0.95] });
}
function crag(b, c, c2, cap, spike = 0) { // 高高低低的一组岩壁
  for (const [x, z, r, h, t] of [[0, 0, 0.72, 1.35, 0.2], [0.85, 0.12, 0.56, 0.95, 1.1], [-0.8, 0.16, 0.52, 0.8, 2.3], [0.42, 0.52, 0.42, 0.5, 0.7], [-0.36, 0.55, 0.36, 0.38, 1.9]]) {
    const top = h * (1 + spike * 0.5);
    b.lathe([[0, 0], [r * 1.06, 0], [r, top * 0.3], [r * (0.9 - spike * 0.12), top * 0.62], [r * (0.8 - spike * 0.52), top * 0.94], [r * (0.62 - spike * 0.56), top], [0, top]], stone(c, c2), [x, 0, z], { sharp: true, seg: 7, r: [0, t, 0] });
    if (cap && spike) b.lathe([[r * 0.66, 0], [r * 0.5, top * 0.14], [r * 0.34, top * 0.3], [0, top * 0.46]], cap, [x, top * 0.66, z], { sharp: true, seg: 14, folds: [5, 0.24, t], r: [0, t, 0] });
    else if (cap) b.lathe([[0, 0], [r * 0.9, -0.07], [r * 0.93, 0.0], [r * 0.7, 0.05], [0, 0.07]], cap, [x, top - 0.01, z], { sharp: true, seg: 14, folds: [6, 0.12, t], r: [0, t, 0] });
  }
}
function pine(b, c, c2, snow) {
  b.limb([[0, 0, 0], [0, 0.3, 0]], [0.1, 0.075], wood(0x4a3020, 0x6e4a2e), { sides: 7 });
  for (let i = 0; i < 5; i++) {
    const [y, r, h] = [0.2 + i * 0.235, 0.47 - i * 0.085, 0.46 - i * 0.03];
    const skirt = { sharp: true, seg: 18, folds: [6, 0.2, i * 1.1], r: [0, i * 0.7, 0] };
    b.lathe([[r * 0.3, 0.07], [r, 0], [r * 0.62, h * 0.42], [0.02, h]], leaf(c, c2), [0, y, 0], skirt);
    if (snow) b.lathe([[r * 0.86, h * 0.1], [r * 0.6, h * 0.5], [0.02, h * 1.06]], snowy(), [0, y + 0.012, 0], skirt);
  }
}
function oak(b, c, c2, bloom) {
  b.limb([[0, 0, 0], [0.04, 0.28, 0.02], [0, 0.6, 0]], [0.13, 0.08, 0.06], wood(0x4e3322, 0x7d5636), { sides: 8 });
  for (const s of [-1, 1]) { b.limb([[0.02, 0.32, 0], [s * 0.2, 0.56, 0.04]], [0.05, 0.03], wood(0x4e3322, 0x7d5636)); b.limb([[0, 0.06, 0], [s * 0.17, 0, 0.09]], [0.05, 0.02], wood(0x4e3322)); }
  const puffs = [[0, 0.86, 0, 0.33], [0.28, 0.72, 0.06, 0.24], [-0.28, 0.73, 0.04, 0.25], [0.04, 0.7, 0.26, 0.23], [0.13, 1.08, -0.02, 0.23], [-0.16, 1.02, 0.08, 0.2], [0.02, 0.76, -0.24, 0.24]];
  for (const [x, y, z, r] of puffs) b.ball(r, leaf(c, c2), [x, y, z], { s: [1, 0.84, 1] });
  if (bloom) for (let i = 0; i < 14; i++) { const [x, y, z, r] = puffs[i % 7]; const a = i * 2.4; b.ball(0.035, cloth(bloom), [x + Math.cos(a) * r * 0.75, y + r * 0.6, z + Math.abs(Math.sin(a)) * r * 0.75]); }
}
function lamp(b, post, glow, cap) {
  b.cyl(0.08, 0.06, 0.07, stone(0x7a808c, 0xa8aeba), [0, 0.035, 0]);
  b.limb([[0, 0.05, 0], [0, 0.6, 0]], [0.028, 0.022], post, { sides: 6 });
  b.block(0.13, 0.17, 0.13, light(glow), [0, 0.69, 0], { round: 0.03 });
  for (const s of [-1, 1]) b.block(0.02, 0.18, 0.15, steel(0x3a3a48), [s * 0.065, 0.69, 0]);
  b.cone(0.13, 0.11, cap || steel(0x4a4a58), [0, 0.775, 0], { seg: 4, r: [0, Math.PI / 4, 0] });
}
function fence(b, cap) {
  for (const q of [-0.32, 0, 0.32]) { b.cyl(0.036, 0.032, 0.36, wood(0x6e4a2c, 0xa8794a), [q, 0.18, 0], { seg: 6 }); b.cone(0.036, 0.055, cap || wood(0xa8794a), [q, 0.36, 0], { seg: 6 }); }
  for (const y of [0.13, 0.26]) b.block(0.8, 0.045, 0.026, wood(0x7c5432, 0xb0824e), [0, y, 0.032], { round: 0.008 });
}
function bridge(b) { // 顺着 x 方向走人，溪水从下面穿过
  for (let i = 0; i < 9; i++) b.block(0.155, 0.05, 1.2 + (i % 2) * 0.05, wood(i % 3 ? 0x8a5f38 : 0x7a5230, i % 3 ? 0xb98a55 : 0xa87a48), [(i - 4) * 0.168, 0.012 + 0.03 * Math.cos((i - 4) * 0.33), 0], { round: 0.014 });
  for (const s of [-1, 1]) {
    for (const x of [-0.7, 0, 0.7]) { b.cyl(0.048, 0.042, 0.42, wood(0x5e3e24, 0x8a5f38), [x, 0.17, s * 0.64], { seg: 7 }); b.ball(0.05, wood(0x9a6e42), [x, 0.39, s * 0.64]); }
    b.limb([[-0.7, 0.32, s * 0.64], [-0.35, 0.27, s * 0.64], [0, 0.32, s * 0.64], [0.35, 0.27, s * 0.64], [0.7, 0.32, s * 0.64]], [0.02, 0.02], wood(0xc9a468, 0xdcbc84), { sides: 5 });
    b.block(1.5, 0.07, 0.07, wood(0x5e3e24, 0x7a5230), [0, -0.01, s * 0.58], { round: 0.015 });
  }
}
function house(b, { wall, beam, roof, roof2, glow, snow, door = 0x6b4020 }) {
  b.block(1.02, 0.12, 0.86, stone(0x6a6e7c, 0x8f94a2), [0, 0.05, 0], { round: 0.03 });
  b.block(0.94, 0.6, 0.78, wall, [0, 0.4, 0], { round: 0.03 });
  for (const x of [-0.45, 0, 0.45]) b.block(0.06, 0.6, 0.05, beam, [x, 0.4, 0.385]);
  for (const y of [0.13, 0.68]) b.block(0.96, 0.06, 0.05, beam, [0, y, 0.39]);
  b.plate([[-0.42, 0], [0.42, 0], [0, 0.5]], 0.86, wall, [0, 0.7, 0], { bevel: 0.01 });
  b.block(0.05, 0.4, 0.05, beam, [0, 0.86, 0.44]);
  for (const s of [-1, 1]) {
    b.block(0.78, 0.07, 1.04, { ...cloth(roof, roof2), grain: GRAIN.scale }, [s * 0.3, 0.94, 0], { r: [0, 0, -s * 0.86], round: 0.02 });
    if (snow) b.block(0.74, 0.08, 1.06, snowy(), [s * 0.31, 1.0, 0], { r: [0, 0, -s * 0.86], round: 0.035 });
    b.block(0.15, 0.19, 0.03, light(glow), [s * 0.24, 0.45, 0.4], { round: 0.015 });
    b.block(0.02, 0.2, 0.04, beam, [s * 0.24, 0.45, 0.41]); b.block(0.16, 0.02, 0.04, beam, [s * 0.24, 0.45, 0.41]);
  }
  b.block(0.2, 0.36, 0.04, wood(door, 0x9a6638), [0, 0.28, 0.41], { round: 0.02 });
  b.ball(0.018, gold(), [0.06, 0.28, 0.44]);
  b.block(0.15, 0.36, 0.15, stone(0x7a6a68, 0xa08a84), [0.26, 1.2, -0.2], { round: 0.02 });
  if (snow) b.ball(0.1, snowy(), [0.26, 1.39, -0.2], { s: [1, 0.5, 1] });
}
function tower(b, h, r, wall, roof, roof2, glow) {
  b.lathe([[0, 0], [r * 1.18, 0], [r * 1.12, 0.12], [r, 0.2], [r * 0.94, h * 0.8], [r * 1.12, h * 0.86], [r * 1.12, h], [0, h]], wall, [0, 0, 0], { sharp: true, seg: 14 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; b.block(r * 0.36, 0.13, 0.08, wall, [Math.sin(a) * r * 1.06, h + 0.05, Math.cos(a) * r * 1.06], { r: [0, a, 0], round: 0.015 }); }
  b.lathe([[r * 1.02, 0], [r * 0.98, 0.05], [r * 0.42, h * 0.34], [0.01, h * 0.62]], { ...glossy(roof, roof2), grain: GRAIN.scale, double: true }, [0, h + 0.06, 0], { seg: 14 });
  b.ball(0.045, gold(), [0, h * 1.62 + 0.08, 0]);
  for (const [a, y] of [[0, h * 0.62], [0.9, h * 0.42], [-0.9, h * 0.42]]) b.block(0.09, 0.2, 0.04, light(glow), [Math.sin(a) * r * 0.97, y, Math.cos(a) * r * 0.97], { r: [0, a, 0], round: 0.03 });
}

const KITS = {
  // 林地
  pine: { r: 0.62, tall: 1.4, make: (b) => pine(b, 0x1f5a38, 0x58a45a) },
  oak: { r: 0.66, tall: 1.25, make: (b) => oak(b, 0x2f7a38, 0x9ed65a) },
  blossom: { r: 0.66, tall: 1.25, make: (b) => oak(b, 0xd8709a, 0xffd0dc, 0xffffff) },
  amber: { r: 0.66, tall: 1.25, make: (b) => oak(b, 0xc2662a, 0xffc85a) },
  bush: { r: 0.36, tall: 0.35, make(b) { for (const [x, z, r] of [[0, 0, 0.22], [0.2, 0.05, 0.16], [-0.19, 0.06, 0.17], [0.03, 0.15, 0.15]]) b.ball(r, leaf(0x2f7236, 0x8cc854), [x, r * 0.72, z], { s: [1, 0.86, 1] }); for (let i = 0; i < 6; i++) b.ball(0.028, glossy(0xe8404a, 0xff8a7a), [Math.cos(i * 2.2) * 0.2, 0.24 + (i % 3) * 0.05, 0.08 + Math.sin(i * 2.2) * 0.12]); } },
  mossy: { r: 0.48, tall: 0.45, make: (b) => boulder(b, 0x6e757c, 0xaab0b2, leaf(0x4a7a34, 0x92c052)) },
  cliff: { r: 1.25, tall: 1.5, make: (b) => crag(b, 0x5c5a5e, 0xa09a90, leaf(0x3f7a34, 0x86bc4c)) },
  stump: { r: 0.3, tall: 0.25, make(b) { b.lathe([[0, 0], [0.24, 0], [0.18, 0.08], [0.165, 0.24], [0, 0.24]], wood(0x5a3a24, 0x86603c), [0, 0, 0], { sharp: true, seg: 12, folds: [6, 0.14] }); b.cyl(0.15, 0.15, 0.02, wood(0xcaa06a, 0xe6c48c), [0, 0.245, 0]); b.torus(0.08, 0.008, wood(0x9a6e42), [0, 0.257, 0], { r: [Math.PI / 2, 0, 0] }); for (const [x, z, k] of [[0.24, 0.1, 1], [0.3, 0.02, 0.7]]) b.group({ p: [x, 0, z], s: k }, () => { b.cyl(0.028, 0.022, 0.12, cloth(0xf4ead2), [0, 0.06, 0], { seg: 6 }); b.ball(0.075, glossy(0xc83a34, 0xf0604a), [0, 0.12, 0], { s: [1, 0.66, 1] }); }); } },
  shrooms: { r: 0.2, tall: 0.25, make(b) { for (const [x, z, k] of [[0, 0, 1.3], [0.15, 0.06, 0.9], [-0.11, 0.09, 0.7]]) b.group({ p: [x, 0, z], s: k }, () => { b.cyl(0.036, 0.026, 0.14, cloth(0xf4ead2, 0xfffaec), [0, 0.07, 0], { seg: 7 }); b.lathe([[0.03, 0.12], [0.1, 0.12], [0.085, 0.18], [0.04, 0.215], [0, 0.22]], glossy(0xc83a34, 0xf4604a), [0, 0, 0], { seg: 9 }); for (let i = 0; i < 4; i++) b.ball(0.017, cloth(0xfff6e4), [Math.cos(i * 1.7) * 0.058, 0.195, Math.sin(i * 1.7) * 0.058]); }); } },
  log: { r: 0.42, tall: 0.25, make(b) { b.group({ r: [0, 0.3, Math.PI / 2] }, () => { b.cyl(0.13, 0.12, 0.86, wood(0x5e4028, 0x8a643e), [0.12, 0, 0], { seg: 10 }); for (const s of [-1, 1]) b.cyl(0.1, 0.1, 0.02, wood(0xd0a870), [0.12, s * 0.43, 0]); }); b.ball(0.1, leaf(0x4a7a34, 0x92c052), [-0.12, 0.23, 0.04], { s: [1.7, 0.34, 0.9] }); } },
  reeds: { r: 0.2, tall: 0.4, make(b) { for (let i = 0; i < 7; i++) { const a = i * 2.3; const [x, z, h] = [Math.cos(a) * 0.09, Math.sin(a) * 0.07, 0.26 + (i % 3) * 0.08]; b.limb([[x, 0, z], [x * 1.5, h, z * 1.3]], [0.014, 0.008], leaf(0x4c7a34, 0x9ac858), { sides: 4 }); if (i % 2) b.cyl(0.024, 0.024, 0.1, wood(0x6e4426, 0x8e5c34), [x * 1.5, h + 0.02, z * 1.3], { seg: 6 }); } } },
  sign: { r: 0.2, tall: 0.55, make(b) { b.limb([[0, 0, 0], [0.01, 0.56, 0]], [0.036, 0.03], wood(0x5e3e24, 0x8a5f38), { sides: 6 }); b.plate([[-0.2, -0.07], [0.16, -0.07], [0.26, 0], [0.16, 0.07], [-0.2, 0.07]], 0.035, wood(0x9a6e42, 0xc9975e), [0.04, 0.44, 0.03], { r: [0, 0, 0.06] }); b.plate([[0.2, -0.06], [-0.13, -0.06], [-0.22, 0], [-0.13, 0.06], [0.2, 0.06]], 0.035, wood(0x8a5f38, 0xb98a55), [-0.03, 0.28, 0.03], { r: [0, 0, -0.05] }); } },
  lamp: { r: 0.16, tall: 0.85, make: (b) => lamp(b, wood(0x5a3a22, 0x7a5232), 0xffd87a) },
  fence: { r: 0.34, tall: 0.35, make: (b) => fence(b) },
  bridge: { r: 0, tall: 0.4, make: (b) => bridge(b) },
  // 雪岭
  snowpine: { r: 0.62, tall: 1.4, make: (b) => pine(b, 0x1f4f4a, 0x3f7f70, true) },
  snowrock: { r: 0.48, tall: 0.45, make: (b) => boulder(b, 0x5f6b80, 0x9aa8bc, snowy()) },
  peak: { r: 1.25, tall: 2, make: (b) => crag(b, 0x55637c, 0x9fb0c8, snowy(), 1) },
  shard: { r: 0.36, tall: 0.75, make(b) { for (const [x, z, h, t, w] of [[0, 0, 0.8, 0.05, 0.13], [0.17, 0.05, 0.52, -0.35, 0.1], [-0.16, 0.06, 0.58, 0.32, 0.1], [0.05, 0.18, 0.34, -0.12, 0.08], [-0.08, -0.12, 0.44, 0.15, 0.09]]) b.lathe([[0, 0], [w * 0.8, 0], [w, h * 0.25], [w * 0.7, h * 0.72], [0, h]], ice(0x4fb4ec, 0xe4faff), [x, 0, z], { sharp: true, seg: 6, r: [0.1, x * 9, t] }); } },
  cabin: { r: 0.85, tall: 1.5, make: (b) => house(b, { wall: wood(0x6e4a30, 0x9a7048), beam: wood(0x4a3020, 0x6a4830), roof: 0x5a3a2a, roof2: 0x7a5238, glow: 0xffcf6a, snow: true }) },
  igloo: { r: 0.62, tall: 0.6, make(b) { b.lathe([[0, 0.56], [0.26, 0.5], [0.45, 0.33], [0.54, 0.1], [0.55, 0]], { ...ice(0xbcdcf0, 0xffffff), glow: 0 }, [0, 0, -0.08], { seg: 16 }); for (const [y, r] of [[0.16, 0.535], [0.33, 0.455], [0.46, 0.33]]) b.torus(r, 0.012, ice(0x8fbce0, 0xb4d8f0), [0, y, -0.08], { r: [Math.PI / 2, 0, 0] }); b.torus(0.2, 0.075, snowy(0xc4dcf0), [0, 0.1, 0.46], { arc: Math.PI }); b.ball(0.18, cloth(0x24364e), [0, 0.1, 0.43], { s: [1, 1.1, 0.2] }); b.ball(0.05, light(0xffcf6a), [0, 0.14, 0.47]); } },
  sled: { r: 0.36, tall: 0.25, make(b) { for (const s of [-1, 1]) b.limb([[-0.34, 0.03, s * 0.13], [0.26, 0.03, s * 0.13], [0.38, 0.14, s * 0.13]], [0.02, 0.02], wood(0x7a3a28, 0xa85a3a), { sides: 5 }); for (let i = 0; i < 4; i++) b.block(0.12, 0.03, 0.34, wood(0x9a6e42, 0xc9975e), [-0.25 + i * 0.15, 0.13, 0]); b.block(0.26, 0.17, 0.22, cloth(0xc83a34, 0xf0705a), [-0.1, 0.22, 0], { round: 0.05 }); b.block(0.05, 0.18, 0.23, gold(), [-0.1, 0.22, 0]); } },
  snowlamp: { r: 0.16, tall: 0.85, make: (b) => lamp(b, wood(0x4a3426, 0x6a4c36), 0xffc860, snowy()) },
  snowfence: { r: 0.34, tall: 0.35, make: (b) => fence(b, snowy()) },
  drift: { r: 0.5, tall: 0.2, make(b) { b.ball(0.4, snowy(), [0, -0.02, 0], { s: [1.3, 0.42, 0.8] }); b.ball(0.25, snowy(), [0.38, -0.02, 0.12], { s: [1.2, 0.46, 0.9] }); } },
  // 沙漠
  palm: { r: 0.6, tall: 1.5, make(b) {
    b.limb([[0, 0, 0], [0.05, 0.45, 0], [0.17, 0.9, 0.02], [0.3, 1.24, 0.03]], [0.1, 0.075, 0.062, 0.055], wood(0x7a5a38, 0xb08a58), { sides: 8, rings: 9 });
    for (let i = 0; i < 6; i++) b.torus(0.082 - i * 0.005, 0.014, wood(0x5e4228), [0.02 + i * 0.043 - (i < 2 ? 0.01 : 0), 0.2 + i * 0.17, 0.01], { r: [Math.PI / 2, 0.16, 0] });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; const k = 0.86 + (i % 2) * 0.22; b.group({ p: [0.3, 1.25, 0.03], r: [0, a, 0], s: k }, () => { b.plate([[0, 0], [0.16, 0.06], [0.36, 0.07], [0.55, 0], [0.36, -0.07], [0.16, -0.06]], 0.014, { ...leaf(0x3c7a34, 0x9cd05a), double: true }, [0, 0.03, 0], { r: [Math.PI / 2, 0.3, 0], bevel: 0.004 }); b.plate([[0, 0], [0.16, 0.05], [0.34, 0]], 0.014, leaf(0x347030, 0x86c04c), [0.46, -0.1, 0], { r: [Math.PI / 2, 0.95, 0], bevel: 0.004 }); }); }
    for (let i = 0; i < 3; i++) b.ball(0.062, wood(0x6a4426, 0x9a6a3c), [0.3 + Math.cos(i * 2.1) * 0.08, 1.17, 0.05 + Math.sin(i * 2.1) * 0.08]);
  } },
  cactus: { r: 0.3, tall: 0.75, make(b) { const g = { ...cloth(0x3a7a4a, 0x7cc070), grain: GRAIN.metal }; b.limb([[0, 0, 0], [0, 0.66, 0]], [0.12, 0.1], g, { sides: 9 }); b.limb([[0.08, 0.26, 0], [0.24, 0.28, 0], [0.25, 0.5, 0]], [0.06, 0.06, 0.055], g, { sides: 8 }); b.limb([[-0.08, 0.36, 0], [-0.21, 0.38, 0], [-0.22, 0.54, 0]], [0.05, 0.05, 0.045], g, { sides: 8 }); b.ball(0.05, cloth(0xff6a8a, 0xffc0d0), [0, 0.77, 0]); b.ball(0.032, cloth(0xff6a8a, 0xffc0d0), [0.25, 0.57, 0]); } },
  sandrock: { r: 0.48, tall: 0.45, make: (b) => boulder(b, 0xa8764a, 0xe0b47c) },
  mesa: { r: 1.25, tall: 1.5, make(b) { crag(b, 0xa05e3a, 0xe2aa70); for (const [x, z, r, h] of [[0, 0, 0.72, 1.35], [0.85, 0.12, 0.56, 0.95], [-0.8, 0.16, 0.52, 0.8]]) for (const k of [0.34, 0.66]) b.lathe([[r * 1.0, 0], [r * 1.03, 0.04], [r * 0.95, 0.1]], stone(0x8a4c30, 0xb06a44), [x, h * k, z], { sharp: true, seg: 7 }); } },
  column: { r: 0.32, tall: 1.2, make(b) { const s = stone(0xc2a27a, 0xf0dab0); b.block(0.44, 0.11, 0.44, s, [0, 0.055, 0], { round: 0.02 }); b.lathe([[0, 0], [0.17, 0], [0.15, 0.08], [0.135, 0.8], [0.15, 0.86], [0, 0.86]], s, [0, 0.11, 0], { seg: 20, folds: [8, 0.09], sharp: true }); b.block(0.36, 0.09, 0.36, s, [0, 1.01, 0], { round: 0.02 }); b.block(0.44, 0.06, 0.44, s, [0, 1.08, 0], { round: 0.02 }); } },
  ruin: { r: 0.55, tall: 0.6, make(b) { const s = stone(0xb8966c, 0xead2a6); b.block(0.42, 0.1, 0.42, s, [-0.2, 0.05, 0], { round: 0.02 }); b.lathe([[0, 0], [0.16, 0], [0.145, 0.08], [0.14, 0.36], [0.08, 0.44], [0, 0.4]], s, [-0.2, 0.1, 0], { seg: 18, folds: [8, 0.09], sharp: true }); b.group({ p: [0.3, 0.13, 0.12], r: [0, 0.5, Math.PI / 2] }, () => b.lathe([[0, -0.24], [0.14, -0.24], [0.14, 0.22], [0, 0.22]], s, [0, 0, 0], { seg: 18, folds: [8, 0.09], sharp: true })); b.block(0.17, 0.12, 0.2, s, [0.14, 0.05, 0.36], { r: [0.1, 0.5, 0.2], round: 0.02 }); } },
  arch: { r: 0.7, tall: 1.5, make(b) { const s = stone(0xb8966c, 0xf0dab0); for (const x of [-0.52, 0.52]) { b.block(0.34, 0.12, 0.38, s, [x, 0.06, 0], { round: 0.02 }); for (let i = 0; i < 4; i++) b.block(0.27 + (i % 2) * 0.02, 0.23, 0.3, s, [x, 0.23 + i * 0.235, 0], { round: 0.025 }); } b.block(1.44, 0.16, 0.4, s, [0, 1.13, 0], { round: 0.025 }); b.block(1.18, 0.14, 0.34, stone(0xa8764a, 0xd8a870), [0, 1.28, 0], { round: 0.025 }); b.torus(0.12, 0.022, gold(), [0, 1.13, 0.2]); b.ball(0.08, light(0x4ad8c8), [0, 1.13, 0.19], { s: [1, 1, 0.5] }); } },
  tent: { r: 0.72, tall: 1.1, make(b) { for (let i = 0; i < 8; i++) b.lathe([[0.62, 0], [0.56, 0.3], [0.34, 0.66], [0.02, 1.02]], { ...cloth(i % 2 ? 0xc8443a : 0xf0dcb4, i % 2 ? 0xf07a5a : 0xfff4dc), double: true }, [0, 0, 0], { from: (i / 8) * TAU + 0.39, arc: TAU / 8, seg: 5 }); b.lathe([[0.63, 0.32], [0.66, 0.24]], { ...gold(), double: true }, [0, 0, 0], { seg: 16, sharp: true }); b.ball(0.2, cloth(0x4a2a24), [0, 0.18, 0.5], { s: [0.85, 1.3, 0.5] }); b.ball(0.05, gold(), [0, 1.06, 0]); b.block(0.5, 0.02, 0.36, cloth(0x2f7a8a, 0x5ab4b8), [0, 0.02, 0.82]); b.block(0.4, 0.025, 0.26, cloth(0xe0a040, 0xf4c870), [0, 0.022, 0.82]); } },
  pots: { r: 0.3, tall: 0.35, make(b) { for (const [x, z, k, c, c2] of [[0, 0, 1, 0xa85a34, 0xe09060], [0.24, 0.08, 0.72, 0x2f7a8a, 0x6ac0c4], [-0.18, 0.13, 0.6, 0xc08a4a, 0xf0c080]]) b.lathe([[0, 0], [0.08, 0], [0.145, 0.12], [0.12, 0.24], [0.065, 0.3], [0.085, 0.35], [0, 0.33]], glossy(c, c2), [x, 0, z], { s: k, seg: 12 }); } },
  // 王城
  house: { r: 0.85, tall: 1.5, make: (b) => house(b, { wall: cloth(0xb8a890, 0xf0e2c4), beam: wood(0x4a3428, 0x6a4c38), roof: 0x7a3448, roof2: 0xb85a68, glow: 0xffd070 }) },
  house2: { r: 0.85, tall: 1.5, make: (b) => house(b, { wall: cloth(0x9aa4b8, 0xdce4f0), beam: wood(0x3e3440, 0x5e5060), roof: 0x2f4a8a, roof2: 0x5a80c8, glow: 0xffd070, door: 0x2f5a6a }) },
  keep: { r: 1.3, tall: 2.6, make(b) {
    const w = stone(0x767c94, 0xc0c6d8);
    b.block(1.7, 1.05, 0.6, w, [0, 0.52, -0.1], { round: 0.03 });
    for (let i = 0; i < 7; i++) b.block(0.16, 0.15, 0.62, w, [(i - 3) * 0.26, 1.11, -0.1], { round: 0.02 });
    for (const s of [-1, 1]) b.group({ p: [s * 0.95, 0, 0] }, () => tower(b, 1.45, 0.34, w, 0x4a2f86, 0x8a68d0, 0xffd070));
    b.torus(0.27, 0.055, stone(0x5e647a, 0x9aa0b4), [0, 0.42, 0.22], { arc: Math.PI });
    b.block(0.48, 0.44, 0.06, wood(0x4e3226, 0x7a523a), [0, 0.24, 0.2], { round: 0.02 }); b.ball(0.24, wood(0x7a523a), [0, 0.42, 0.195], { s: [1, 1, 0.14] });
    for (const x of [-0.45, 0.45]) { b.block(0.18, 0.44, 0.02, satin(0x5a3a9a, 0x9a78e0), [x, 0.66, 0.215]); b.ball(0.05, gold(), [x, 0.68, 0.23], { s: [1, 1, 0.4] }); }
  } },
  tower: { r: 0.5, tall: 2.2, make: (b) => tower(b, 1.25, 0.32, stone(0x767c94, 0xc0c6d8), 0x4a2f86, 0x8a68d0, 0xffd070) },
  hedge: { r: 0.42, tall: 0.35, make(b) { b.block(0.8, 0.3, 0.26, leaf(0x1f4f34, 0x4f9a58), [0, 0.15, 0], { round: 0.08 }); for (const s of [-1, 1]) b.ball(0.15, leaf(0x1f4f34, 0x5aa85e), [s * 0.38, 0.28, 0]); } },
  topiary: { r: 0.34, tall: 0.95, make(b) { b.lathe([[0, 0], [0.12, 0], [0.16, 0.16], [0.17, 0.19], [0, 0.19]], stone(0x9a92a4, 0xd4ccd8), [0, 0, 0], { sharp: true, seg: 10 }); b.cyl(0.03, 0.025, 0.3, wood(0x5a3a28), [0, 0.3, 0], { seg: 6 }); b.ball(0.21, leaf(0x1f5a38, 0x5cb060), [0, 0.5, 0]); b.ball(0.14, leaf(0x1f5a38, 0x68bc68), [0, 0.76, 0]); b.ball(0.08, leaf(0x1f5a38, 0x74c870), [0, 0.92, 0]); } },
  fountain: { r: 0.8, tall: 0.9, make(b) {
    const m = stone(0x9a98ac, 0xdedce8);
    b.lathe([[0, 0], [0.66, 0], [0.68, 0.06], [0.62, 0.1], [0.62, 0.21], [0.67, 0.25], [0.57, 0.25], [0.55, 0.13], [0, 0.13]], m, [0, 0, 0], { sharp: true, seg: 20 });
    b.cyl(0.56, 0.56, 0.02, { ...ice(0x2f8ac8, 0x6ad0f0), glow: 0.35 }, [0, 0.185, 0], { seg: 20 });
    b.lathe([[0, 0], [0.12, 0], [0.07, 0.1], [0.07, 0.3], [0.13, 0.36], [0, 0.36]], m, [0, 0.13, 0], { sharp: true, seg: 10 });
    b.lathe([[0, 0], [0.1, 0], [0.3, 0.1], [0.32, 0.14], [0.26, 0.13], [0, 0.09]], m, [0, 0.46, 0], { seg: 16 });
    b.cyl(0.25, 0.25, 0.015, { ...ice(0x3f9ad8, 0x8ae0f8), glow: 0.35 }, [0, 0.575, 0]);
    b.limb([[0, 0.56, 0], [0, 0.82, 0]], [0.045, 0.02], { ...ice(0x9ae4ff, 0xffffff), glow: 0.4 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const [s, c] = [Math.sin(a), Math.cos(a)]; b.limb([[s * 0.02, 0.8, c * 0.02], [s * 0.13, 0.84, c * 0.13], [s * 0.21, 0.6, c * 0.21]], [0.012, 0.016, 0.012], { ...ice(0x9ae4ff, 0xffffff), glow: 0.4 }, { sides: 4 }); b.limb([[s * 0.3, 0.58, c * 0.3], [s * 0.4, 0.5, c * 0.4], [s * 0.44, 0.2, c * 0.44]], [0.012, 0.018, 0.012], { ...ice(0x9ae4ff, 0xffffff), glow: 0.4 }, { sides: 4 }); }
  } },
  street: { r: 0.18, tall: 1, make(b) { const m = steel(0x3a4058, 0x6a7290); b.lathe([[0, 0], [0.09, 0], [0.09, 0.05], [0.04, 0.11], [0, 0.11]], m, [0, 0, 0], { sharp: true, seg: 8 }); b.limb([[0, 0.08, 0], [0, 0.76, 0]], [0.026, 0.02], m, { sides: 6 }); b.lathe([[0, 0], [0.05, 0], [0.085, 0.14], [0, 0.14]], light(0xffd27a), [0, 0.78, 0], { sharp: true, seg: 6 }); b.cone(0.11, 0.1, m, [0, 0.92, 0], { seg: 6 }); b.ball(0.022, gold(), [0, 1.03, 0]); } },
  stall: { r: 0.58, tall: 0.85, make(b) { b.block(0.8, 0.3, 0.36, wood(0x6e4a2c, 0xa0744a), [0, 0.15, 0], { round: 0.02 }); for (const s of [-1, 1]) b.cyl(0.025, 0.022, 0.74, wood(0x5e3e24), [s * 0.38, 0.37, 0.2], { seg: 6 }); for (let i = 0; i < 6; i++) b.block(0.15, 0.03, 0.58, cloth(i % 2 ? 0xf0e6d4 : 0xc83a4a, i % 2 ? 0xffffff : 0xf0707a), [(i - 2.5) * 0.15, 0.77, 0.06], { r: [0.32, 0, 0] }); for (let i = 0; i < 7; i++) b.ball(0.05, glossy([0xf08a2a, 0xe04a3a, 0x8ac04a][i % 3]), [(i - 3) * 0.105, 0.33, 0.05 + (i % 2) * 0.08]); } },
  barrels: { r: 0.32, tall: 0.4, make(b) { for (const [x, z, k] of [[0, 0, 1], [0.27, 0.1, 0.84]]) b.group({ p: [x, 0, z], s: k }, () => { b.lathe([[0, 0], [0.12, 0], [0.155, 0.17], [0.12, 0.34], [0, 0.34]], wood(0x6e4628, 0xa87a4a), [0, 0, 0], { seg: 12, sharp: true }); for (const y of [0.08, 0.26]) b.torus(0.143, 0.014, steel(0x5a6070), [0, y, 0], { r: [Math.PI / 2, 0, 0] }); }); b.block(0.24, 0.22, 0.24, wood(0x8a5f38, 0xc09060), [-0.24, 0.11, 0.09], { r: [0, 0.3, 0], round: 0.02 }); } },
};

// ---- 每张地图的灯光、地面和景物 ----
// hemi：天光、地面反光、强度；sun：阳光颜色和强度；air：空中飘的东西
// set：手工摆的景物 [模型, x, z, 大小, 转角]；wild：自动撒在空地上的 [模型, 比重]；low：矮的，能放在路和石台之间
export const LOOKS = {
  forest: {
    hemi: [0xdce8ff, 0x7d8a58, 1.6], sun: [0xffeccc, 2.65], air: 'leaf',
    ground: {
      style: 'forest', fade: 0x4a8038, water: true, shallow: 0x6fd6cf, deep: 0x1f86a8, drift: [-0.03, 0.12],
      flow: [[2.45, -8.6], [2.4, -5.4], [2.1, -3.9], [1.15, -2.5], [0.55, -1.3], [-0.6, 0], [-1.15, 1.3], [-2.2, 2.5], [-3.2, 2.75], [-6.8, 3]],
      pools: [[2.45, -6.1, 1.1, 0.75]],
    },
    fall: { x: 2.45, z: -7.35, w: 0.95, h: 1.75 },
    set: [
      ['cliff', 1.35, -7.9, 1.25, 0.2], ['cliff', 3.7, -7.7, 1.3, 1.5], ['cliff', 5.2, -6.7, 1.15, 0.6], ['cliff', 2.5, -8.9, 1.3, 0.9], ['mossy', 3.55, -5.75, 1, 1], ['mossy', 1.45, -6.7, 0.8, 2],
      ['bridge', 2.1, -3.9, 1, 0], ['bridge', 0.55, -1.3, 1, 0], ['bridge', -1.15, 1.3, 1, 0],
      ['reeds', 3.35, -6.35, 1, 0], ['reeds', 1.5, -5.75, 1, 1], ['reeds', -0.35, -0.65, 0.9, 2], ['reeds', -2.05, 0.62, 0.8, 1], ['reeds', -2.75, 2.15, 1, 0],
      ['log', -3.3, -3.8, 0.9, 0.6], ['stump', -4.05, -2.7, 1, 0], ['sign', -3.95, -7.35, 1, 0.1],
      ['lamp', 0.75, -7.05, 1, 0], ['lamp', 4.05, -4.55, 1, 0], ['lamp', -4.05, -1.95, 1, 0], ['lamp', 4.05, 0.7, 1, 0], ['lamp', -4.05, 4.55, 1, 0], ['lamp', 0.9, 7.2, 1, 0],
      ['fence', -1.9, 7.25, 1, 0], ['fence', -1.08, 7.25, 1, 0], ['shrooms', 3.95, 3.15, 1, 0], ['shrooms', -3.95, 5.3, 1, 1], ['bush', -4.15, 3.75, 0.8, 0],
    ],
    wild: [['pine', 5], ['oak', 4], ['blossom', 1.2], ['amber', 0.8], ['mossy', 1.4]], low: [['shrooms', 1], ['bush', 1.2], ['mossy', 0.7]],
  },
  snow: {
    hemi: [0xe6f0ff, 0x9db4d0, 1.5], sun: [0xffeedd, 2.25], air: 'snow',
    ground: { style: 'snow', shine: 0.35, fade: 0xb4c8de, cloud: 0.1, pools: [[2.1, 1.05, 0.62, 0.95], [2.6, -6.2, 1.7, 0.8]] },
    set: [
      ['peak', 1.2, -8.6, 1.3, 0.3], ['peak', 3.4, -8.7, 1.5, 1.4], ['peak', 5.4, -7.3, 1.3, 0.5], ['peak', -0.9, -8.7, 1.05, 2],
      ['igloo', 1.35, -7.05, 0.95, 0.3], ['shard', 3.95, -5.25, 1.1, 0.4], ['shard', 0.65, -6.35, 0.7, 1], ['shard', 2.52, -0.05, 0.45, 2], ['shard', 2.5, 2.05, 0.6, 1], ['sled', 4.05, 0.6, 0.85, 1.9],
      ['cabin', -5, -5.6, 1, 0.7], ['snowlamp', -2.45, -6.6, 1, 0], ['snowlamp', -0.75, -6.1, 1, 0], ['snowlamp', 4, -2.4, 1, 0], ['snowlamp', -4.02, 1, 1, 0], ['snowlamp', 4, 3.4, 1, 0], ['snowlamp', 2.6, 2.55, 0.9, 0],
      ['drift', -1.32, -6.25, 0.6, 1],
    ],
    wild: [['snowpine', 7], ['snowrock', 1.6], ['shard', 0.7], ['drift', 1.2]], low: [['drift', 1.4], ['snowrock', 0.8]],
  },
  desert: {
    hemi: [0xffeedd, 0xb8906a, 1.5], sun: [0xffdcae, 2.65], air: 'dust',
    ground: { style: 'desert', fade: 0xd2a468, cloud: 0.08, water: true, shallow: 0x74e0cc, deep: 0x1a90a4, drift: [0.03, 0.03], pools: [[-2.75, 1.15, 0.95, 0.72], [2.2, -6.5, 1.25, 0.6]] },
    set: [
      ['mesa', 1.2, -8.5, 1.35, 0.3], ['mesa', 3.5, -8.4, 1.5, 1.4], ['mesa', 5.5, -6.6, 1.2, 0.5], ['mesa', -1.3, -8.9, 1.1, 2],
      ['tent', 0.75, -5.35, 0.92, 0.1], ['palm', 3.55, -6.6, 1.1, 1], ['palm', 0.95, -7.2, 1, 3], ['palm', -3.95, 1.0, 1.05, 0.4], ['palm', -1.75, 1.95, 0.72, 2.6], ['palm', -3.55, 0.25, 0.8, 4],
      ['column', -4.1, -2.3, 1, 0.2], ['ruin', -4.2, -0.2, 0.9, 0.6], ['column', 0.5, -2.6, 0.72, 0.1], ['ruin', 0.05, -3.45, 0.62, 2.4], ['arch', 4.6, -1.0, 0.95, -0.5], ['pots', 0.3, -6.9, 0.8, 0], ['pots', 3.75, 0.6, 0.9, 1], ['ruin', 4.15, 5.2, 0.8, 1],
      ['column', 4.1, 2.8, 0.9, 0], ['pots', -4.0, 5.3, 0.8, 2],
    ],
    wild: [['palm', 2.2], ['cactus', 3], ['sandrock', 3], ['column', 0.7], ['ruin', 0.8]], low: [['cactus', 0.4], ['sandrock', 1], ['pots', 0.5]],
  },
  castle: {
    hemi: [0xa9b8f4, 0x5e5880, 1.5], sun: [0xc6d4ff, 1.75], air: 'firefly',
    ground: { style: 'castle', fade: 0x28405a, cloud: 0.12, heart: [-1.7, -0.25] },
    set: [
      ['keep', 2.7, -7.2, 1.18, -0.08], ['tower', 4.75, -6.1, 1.05, 0], ['house', 0.95, -7.7, 0.95, 0.15], ['house2', -1.6, -8.2, 1, -0.1], ['house', -3.2, -8.4, 0.95, 0.2], ['house2', -5.2, -4.9, 1, 0.7], ['house', 5.1, -2.2, 0.95, -0.7],
      ['fountain', -1.7, -0.25, 0.98, 0], ['stall', 1.7, -1.2, 0.62, 0], ['hedge', 1.7, 1.42, 0.8, 0], ['stall', 2.75, -5.15, 0.8, -0.1], ['barrels', 3.6, -5.0, 0.9, 1],
      ['street', -0.72, -5.65, 1, 0], ['street', 0.72, -4.55, 0.9, 0], ['street', 0.74, 1.3, 0.9, 0], ['street', -0.74, -1.3, 0.9, 0], ['street', -0.74, 0.8, 0.9, 0], ['street', 2.68, -1.25, 0.9, 0], ['street', 2.68, 1.3, 0.9, 0], ['street', -2.68, -1.35, 0.9, 0], ['street', -2.68, 0.85, 0.9, 0], ['street', -4.12, -1.6, 1, 0], ['street', 4.12, -1.0, 1, 0], ['street', -4.12, 3.4, 1, 0], ['street', 4.12, 3.2, 1, 0], ['street', 0.95, 7.2, 1, 0],
      ['topiary', 0.76, -7.05, 0.8, 0], ['hedge', -1.2, 7.25, 1, 0], ['hedge', -2.1, 7.25, 1, 0], ['topiary', 4.1, 1.1, 0.8, 0], ['topiary', -4.1, 1.0, 0.8, 0], ['barrels', -4.1, -5.6, 0.8, 2],
    ],
    wild: [['topiary', 2], ['hedge', 1.4], ['pinecourt', 2.5], ['tower', 0.4], ['house', 0.5], ['house2', 0.5]], low: [['hedge', 0.6], ['barrels', 0.7]],
  },
};
KITS.pinecourt = { r: 0.62, tall: 1.4, make: (b) => pine(b, 0x1c4640, 0x4a8a70) };
// 路灯脚下的暖光
for (const look of Object.values(LOOKS)) {
  const strong = { lamp: 0, snowlamp: 0.75, street: 1.05 };
  look.ground.glows = look.set.filter(([kit]) => strong[kit]).map(([kit, x, z]) => [x, z + 0.05, strong[kit]]);
}

function random(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

// 一张地图的全部景物：[{ kit, x, z, s, turn }]。手工摆的照放；自动撒的要避开路、石台、水，也不能挡住后面的路和石台
export function placePieces(map, look, seed = 41) {
  const rnd = random(seed);
  const pieces = look.set.map(([kit, x, z, s, turn]) => ({ kit, x, z, s, turn }));
  const pick = (list) => { let r = rnd() * list.reduce((n, [, w]) => n + w, 0); return list.find(([, w]) => (r -= w) < 0)[0]; };
  const { pools = [], flow = [] } = look.ground;
  const wet = (x, z) => pools.some(([px, pz, rx, rz]) => Math.hypot((x - px) / (rx + 0.35), (z - pz) / (rz + 0.35)) < 1)
    || flow.some(([bx, bz], i) => { if (!i) return false; const [ax, az] = flow[i - 1]; const k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))); return Math.hypot(x - ax - (bx - ax) * k, z - az - (bz - az) * k) < 0.85; });
  const gates = map.routes.map(([[ax, az], [bx, bz]]) => { const l = Math.hypot(bx - ax, bz - az); return [ax + (bx - ax) / l * 1.05, az + (bz - az) / l * 1.05]; });
  const free = (kit, x, z, s) => {
    const { r, tall } = KITS[kit];
    if (roadDistance(map, x, z) < 0.62 + r * s * 0.75 || padDistance(map, x, z) < 0.58 + r * s * 0.8 || wet(x, z)) return false;
    for (let q = 0.35; q < tall * s * 0.8; q += 0.3) if (roadDistance(map, x, z - q) < 0.5 || padDistance(map, x, z - q) < 0.52) return false;
    if (Math.hypot(x - map.vault[0], z - map.vault[1]) < 1.15 + r * s || Math.hypot(x - map.vault[0], (z - map.vault[1]) * 0.6) < 0.9) return false;
    if (gates.some(([gx, gz]) => Math.hypot(x - gx, z - gz) < 1.05 + r * s)) return false;
    return !pieces.some((o) => Math.hypot(o.x - x, o.z - z) < (KITS[o.kit].r * o.s + r * s) * 0.82);
  };
  const scatter = (tries, most, list, spot, size) => {
    for (let i = 0, n = 0; i < tries && n < most; i++) {
      const kit = pick(list);
      const [x, z] = spot();
      const s = size * (0.78 + rnd() * 0.42);
      if (free(kit, x, z, s)) { pieces.push({ kit, x, z, s, turn: rnd() * TAU }); n += 1; }
    }
  };
  scatter(700, 34, look.wild, () => [rnd() * 12 - 6, rnd() * 18.4 - 10.2], 1);
  scatter(500, 12, look.low, () => [rnd() * 9 - 4.5, rnd() * 15 - 7.2], 0.72);
  return pieces;
}
export const footprints = (pieces) => pieces.filter(({ kit }) => KITS[kit].r).slice(0, 72).map(({ kit, x, z, s }) => [x, z, KITS[kit].r * s * 1.12, KITS[kit].tall > 0.6 ? 0.42 : 0.3]);
export const kitOf = (name) => KITS[name];
