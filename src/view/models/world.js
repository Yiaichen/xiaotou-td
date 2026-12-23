// 地图：手绘风地面贴图 + 立体的树、石头、传送门、宝库、宝箱。
import { CanvasTexture, LinearMipmapLinearFilter, Mesh, MeshLambertMaterial, PlaneGeometry, SRGBColorSpace } from '../../../vendor/three/three.module.js';
import { PATH, PADS } from '../../core/config.js';
import { Sculpt, cloth, glossy, gold, light, stone, steel, wood } from './sculpt.js';
import { item } from './people.js';

const START = PATH[0];
const END = PATH[PATH.length - 1];
export const PORTAL = [START[0] + 1.05, START[1] - 0.12];
export const VAULT = [END[0] - 0.8, END[1] + 0.4];

function random(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}
function pathDistance(x, z) {
  let best = Infinity;
  PATH.slice(1).forEach(([bx, bz], i) => {
    const [ax, az] = PATH[i];
    const k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
    best = Math.min(best, Math.hypot(x - ax - (bx - ax) * k, z - az - (bz - az) * k));
  });
  return best;
}
const padDistance = (x, z) => Math.min(...PADS.map(([px, pz]) => Math.hypot(px - x, pz - z)));

// 地面贴图覆盖的世界范围
const AREA = { w: 13, d: 17 };

export function createGround(createCanvas) {
  const W = 1024;
  const H = Math.round((W * AREA.d) / AREA.w);
  const canvas = createCanvas(W, H);
  const g = canvas.getContext('2d');
  const k = W / AREA.w;
  const X = (x) => (x + AREA.w / 2) * k;
  const Z = (z) => (z + AREA.d / 2) * k;
  const rnd = random(77);
  const blot = (x, y, rx, ry, a, color) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2); g.fill(); };
  const rgba = (r, gg, b, a) => `rgba(${r},${gg},${b},${a})`;

  g.fillStyle = '#5d9a42';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { // 大块明暗
    const r = (0.4 + rnd() * 1.1) * k;
    const c = [[74, 134, 54], [118, 176, 74], [88, 150, 60], [58, 118, 58], [140, 188, 82]][Math.floor(rnd() * 5)];
    blot(rnd() * W, rnd() * H, r, r * (0.5 + rnd() * 0.4), rnd() * 3, rgba(...c, 0.13));
  }
  for (let i = 0; i < 5200; i++) { // 草叶
    const x = rnd() * W;
    const y = rnd() * H;
    const h = 5 + rnd() * 8;
    g.strokeStyle = rnd() > 0.5 ? rgba(150, 204, 92, 0.42) : rgba(48, 104, 46, 0.36);
    g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + rnd() * 4 - 2, y - h * 0.6, x + rnd() * 8 - 4, y - h); g.stroke();
  }

  const trace = () => { g.beginPath(); PATH.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x - 3), Z(z)))); };
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const wobble = (width, color, n, spread, size) => { // 毛糙的边缘
    g.fillStyle = color;
    PATH.slice(1).forEach(([bx, bz], i) => {
      const [ax, az] = i ? PATH[i] : [PATH[0][0] - 3, PATH[0][1]];
      const len = Math.hypot(bx - ax, bz - az);
      for (let j = 0; j < len * n; j++) {
        const q = rnd();
        const side = rnd() > 0.5 ? 1 : -1;
        const off = side * (width + (rnd() - 0.5) * spread);
        const nx = -(bz - az) / len;
        const nz = (bx - ax) / len;
        blot(X(ax + (bx - ax) * q + nx * off), Z(az + (bz - az) * q + nz * off), size * k * (0.5 + rnd()), size * k * (0.4 + rnd() * 0.6), rnd() * 3, color);
      }
    });
  };
  trace(); g.strokeStyle = 'rgba(38,66,24,0.35)'; g.lineWidth = 1.2 * k; g.stroke();
  wobble(0.55, 'rgba(66,78,34,0.5)', 26, 0.14, 0.08);
  trace(); g.strokeStyle = '#7a5835'; g.lineWidth = 1.04 * k; g.stroke();
  wobble(0.5, '#7a5835', 24, 0.1, 0.07);
  trace(); g.strokeStyle = '#b48a58'; g.lineWidth = 0.9 * k; g.stroke();
  wobble(0.42, '#b48a58', 22, 0.08, 0.06);
  trace(); g.strokeStyle = 'rgba(214,176,120,0.75)'; g.lineWidth = 0.56 * k; g.stroke();
  // 路面石板
  const slabs = [];
  for (let i = 0; i < 2600 && slabs.length < 330; i++) {
    const x = rnd() * 7.6 - 4.4;
    const z = rnd() * 9.4 - 4.7;
    const r = 0.09 + rnd() * 0.1;
    if (pathDistance(x, z) > 0.4 - r * 0.4 || slabs.some((o) => Math.hypot(o[0] - x, o[1] - z) < (o[2] + r) * 0.98)) continue;
    slabs.push([x, z, r]);
  }
  for (const [x, z, r] of slabs) {
    const n = 6 + Math.floor(rnd() * 2);
    const turn = rnd() * 3;
    const corner = Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * Math.PI * 2; const q = r * (0.8 + rnd() * 0.24); return [X(x) + Math.cos(a) * q * k, Z(z) + Math.sin(a) * q * k * 0.9]; });
    const shape = (dy, grow) => { g.beginPath(); corner.forEach(([px, py], i) => { const qx = X(x) + (px - X(x)) * grow; const qy = Z(z) + (py - Z(z)) * grow + dy; if (i) g.lineTo(qx, qy); else g.moveTo(qx, qy); }); g.closePath(); };
    const tone = 176 + rnd() * 40;
    shape(4, 1.05); g.fillStyle = 'rgba(92,62,34,0.55)'; g.fill();
    shape(0, 1); g.fillStyle = rgba(tone + 8, tone - 14, tone - 52, 1); g.fill();
    shape(-1.5, 0.82); g.fillStyle = rgba(tone + 30, tone + 10, tone - 26, 0.75); g.fill();
  }
  for (let i = 0; i < 420; i++) { // 路面碎石
    const x = rnd() * 7.6 - 4.4;
    const z = rnd() * 9.4 - 4.7;
    if (pathDistance(x, z) < 0.46) blot(X(x), Z(z), 2 + rnd() * 3, 1.5 + rnd() * 2, 0, rnd() > 0.5 ? 'rgba(96,66,38,0.5)' : 'rgba(240,214,166,0.5)');
  }
  for (const [x, z] of PADS) { // 石台周围踩秃的泥地
    for (let i = 0; i < 16; i++) blot(X(x + (rnd() - 0.5) * 0.9), Z(z + (rnd() - 0.5) * 0.8), 0.2 * k, 0.14 * k, rnd() * 3, 'rgba(120,104,60,0.16)');
    blot(X(x), Z(z + 0.05), 0.56 * k, 0.5 * k, 0, 'rgba(40,58,26,0.4)');
  }
  for (let i = 0; i < 150; i++) { // 小花
    const x = rnd() * AREA.w - AREA.w / 2;
    const z = rnd() * AREA.d - AREA.d / 2;
    if (pathDistance(x, z) < 0.65 || padDistance(x, z) < 0.6) continue;
    const c = ['#fff6d8', '#ffd84a', '#ff9ac0', '#c6b2ff'][Math.floor(rnd() * 4)];
    for (let j = 0; j < 5; j++) blot(X(x) + Math.cos(j * 1.257) * 4, Z(z) + Math.sin(j * 1.257) * 3.4, 2.7, 2.4, 0, c);
    blot(X(x), Z(z), 2.2, 2, 0, '#f0a020');
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.minFilter = LinearMipmapLinearFilter;
  map.anisotropy = 4;
  const ground = new Mesh(new PlaneGeometry(AREA.w, AREA.d).rotateX(-Math.PI / 2), new MeshLambertMaterial({ map }));
  ground.receiveShadow = true;
  return ground;
}

const rock = (b, x, z, r, turn = 0, c = 0x8a909c) => b.rock(r, stone(c - 0x202020, c + 0x181814), [x, r * 0.35, z], { r: [turn, turn * 2, turn * 0.5], s: [1.2, 0.85, 1] });

function tree(b, x, z, k, kind) {
  b.group({ p: [x, 0, z], s: k, r: [0, x * 7, 0] }, () => {
    if (kind === 'pine') {
      b.limb([[0, 0, 0], [0, 0.4, 0]], [0.1, 0.07], wood(0x5a3a22));
      for (const [y, r, h, c] of [[0.24, 0.42, 0.5, 0x2a6438], [0.5, 0.34, 0.46, 0x317440], [0.76, 0.25, 0.42, 0x3a864a], [1.0, 0.16, 0.34, 0x479a55]]) b.lathe([[0.02, 0.06], [r, 0], [r * 0.93, 0.05], [r * 0.45, h * 0.55], [0, h]], cloth(c, c + 0x182018), [0, y, 0], { seg: 9, sharp: true });
    } else {
      b.limb([[0, 0, 0], [0.03, 0.25, 0], [0, 0.5, 0.02]], [0.11, 0.075, 0.06], wood(0x5a3a22, 0x7a5030));
      const [dark, lit] = kind === 'autumn' ? [0xb8652a, 0xf0b84a] : [0x35803a, 0x93cc50];
      for (const [px, py, pz, r] of [[0, 0.78, 0, 0.3], [0.21, 0.66, 0.08, 0.21], [-0.21, 0.66, 0.05, 0.22], [0.03, 0.64, 0.2, 0.2], [0.05, 0.99, -0.03, 0.2]]) b.ball(r, cloth(dark, lit), [px, py, pz], { s: [1, 0.86, 1] });
    }
  });
}

export function buildProps() {
  const b = new Sculpt(0.5);
  const rnd = random(41);
  const placed = [];
  for (let i = 0; i < 900 && placed.length < 40; i++) {
    const x = rnd() * 11 - 5.5;
    const z = rnd() * 14.5 - 7.4;
    const near = Math.abs(x) < 3.9 && Math.abs(z) < 5.4;
    if (pathDistance(x, z) < 0.95 || padDistance(x, z) < 1.05 || near && rnd() > 0.12 || placed.some((o) => Math.hypot(o[0] - x, o[1] - z) < 0.72)) continue;
    if (Math.hypot(x - VAULT[0], z - VAULT[1]) < 1.7 || Math.hypot(x - PORTAL[0], z - PORTAL[1]) < 1.3) continue;
    placed.push([x, z]);
    const kind = rnd();
    if (kind < 0.42) tree(b, x, z, 0.85 + rnd() * 0.5, 'pine');
    else if (kind < 0.72) tree(b, x, z, 0.85 + rnd() * 0.45, 'round');
    else if (kind < 0.8) tree(b, x, z, 0.8 + rnd() * 0.4, 'autumn');
    else { rock(b, x, z, 0.24 + rnd() * 0.14, rnd() * 3); rock(b, x + 0.28, z + 0.12, 0.13, rnd() * 3); }
  }
  for (let i = 0; i < 200; i++) { // 路边的小石头和草丛
    const x = rnd() * 7.4 - 3.9;
    const z = rnd() * 9.8 - 4.9;
    const d = pathDistance(x, z);
    if (d < 0.54 || d > 0.72 || padDistance(x, z) < 0.66) continue;
    if (rnd() > 0.5) rock(b, x, z, 0.05 + rnd() * 0.045, rnd() * 3, 0x9a9ea6);
    else for (let j = 0; j < 4; j++) b.cone(0.022, 0.13 + rnd() * 0.08, cloth(0x3f8a38, 0xa4d65c), [x + (j - 1.5) * 0.035, 0, z + (j % 2) * 0.03], { r: [0.2 - rnd() * 0.4, 0, (1.5 - j) * 0.22], seg: 4 });
  }
  const lamp = (x, z) => b.group({ p: [x, 0, z] }, () => { // 路灯
    b.cyl(0.075, 0.055, 0.07, stone(), [0, 0.035, 0]);
    b.limb([[0, 0.05, 0], [0, 0.6, 0]], [0.026, 0.02], wood(0x5a3a22), { sides: 6 });
    b.block(0.12, 0.15, 0.12, light(0xffd87a), [0, 0.68, 0], { round: 0.03 });
    b.cone(0.11, 0.1, steel(0x4a4a58), [0, 0.755, 0], { seg: 4, r: [0, Math.PI / 4, 0] });
  });
  lamp(3.05, -4.85); lamp(-3.05, -0.7); lamp(3.05, 0.7); lamp(3.05, 4.85);
  const plank = (x, z, turn) => b.group({ p: [x, 0, z], r: [0, turn, 0] }, () => { // 木栅栏
    for (const q of [-0.3, 0, 0.3]) { b.cyl(0.035, 0.03, 0.34, wood(0x7a5030, 0xa8794a), [q, 0.17, 0], { seg: 6 }); b.cone(0.034, 0.05, wood(0xa8794a), [q, 0.34, 0], { seg: 6 }); }
    for (const y of [0.12, 0.24]) b.block(0.74, 0.04, 0.024, wood(0x8a5c36, 0xb0824e), [0, y, 0.03], { round: 0.008 });
  });
  plank(0.4, 5.05, 0); plank(1.35, 5.05, 0); plank(-1, -5.05, 0); plank(0.1, -5.05, 0);
  return b.build();
}

export function buildPad() { // 空石台
  const b = new Sculpt();
  b.lathe([[0, 0], [0.5, 0], [0.51, 0.035], [0.46, 0.07], [0.44, 0.09], [0, 0.09]], stone(0x858b98, 0xaeb4c0), [0, 0, 0], { sharp: true, seg: 12 });
  b.lathe([[0, 0], [0.33, 0], [0.32, 0.018], [0, 0.018]], stone(0x9aa0ac, 0xc4c9d2), [0, 0.09, 0], { sharp: true, seg: 12 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; b.block(0.09, 0.045, 0.07, stone(0x767c88), [Math.cos(a) * 0.43, 0.09, Math.sin(a) * 0.43], { r: [0, -a, 0] }); }
  return b.build();
}

export function buildVault() {
  const b = new Sculpt(0.9);
  const wall = stone(0x8b8fa0, 0xbcc2d0);
  const roof = glossy(0x2f5cb8, 0x5a8cf0);
  b.lathe([[0, 0], [0.86, 0], [0.88, 0.06], [0.78, 0.16], [0, 0.16]], stone(0x6a7080, 0x8f95a4), [0, 0, 0], { sharp: true, seg: 14 });
  b.block(1.0, 0.72, 0.78, wall, [0, 0.5, 0], { round: 0.05 });
  for (const s of [-1, 1]) {
    b.cyl(0.2, 0.17, 0.98, wall, [s * 0.5, 0.62, 0.32]);
    b.torus(0.185, 0.03, stone(0x7a8090), [s * 0.5, 1.08, 0.32], { r: [Math.PI / 2, 0, 0] });
    b.lathe([[0.27, 0], [0.26, 0.04], [0.12, 0.28], [0, 0.46]], { ...roof, double: true }, [s * 0.5, 1.1, 0.32], { seg: 12 });
    b.ball(0.034, gold(), [s * 0.5, 1.57, 0.32]);
    b.block(0.065, 0.15, 0.03, light(0xffd87a), [s * 0.5, 0.78, 0.5], { round: 0.02 });
    for (let i = 0; i < 4; i++) b.block(0.15, 0.09, 0.05, stone(0x9ca2b2), [s * 0.5 + (i - 1.5) * 0.02, 0.28 + i * 0.14, 0.49], { round: 0.015 });
  }
  b.plate([[-0.6, 0], [0.6, 0], [0.36, 0.42], [-0.36, 0.42]], 0.72, roof, [0, 0.86, -0.02], { bevel: 0.05 });
  b.block(0.8, 0.05, 0.08, gold(), [0, 1.3, -0.02]);
  b.torus(0.25, 0.05, stone(0x7a8090), [0, 0.46, 0.4], { arc: Math.PI });
  b.block(0.44, 0.46, 0.05, wood(0x6b4020, 0x9a6638), [0, 0.38, 0.39], { round: 0.02 });
  b.ball(0.22, wood(0x9a6638), [0, 0.5, 0.385], { s: [1, 1, 0.13] });
  for (const y of [0.28, 0.48]) b.block(0.46, 0.04, 0.02, steel(0x5a6070), [0, y, 0.425]);
  b.cyl(0.075, 0.075, 0.03, gold(), [0, 0.4, 0.435], { r: [Math.PI / 2, 0, 0] });
  const rnd = random(9);
  for (const [cx, cz, n, w] of [[0.62, 0.62, 30, 0.24], [-0.5, 0.72, 20, 0.19]]) { // 金币堆
    b.lathe([[0, 0], [w * 1.15, 0], [w * 0.7, w * 0.55], [0, w * 0.95]], gold(0xe8a82a), [cx, 0.02, cz], { seg: 12 });
    for (let i = 0; i < n; i++) { const a = rnd() * 6.28; const q = Math.sqrt(rnd()); b.cyl(0.048, 0.048, 0.017, gold(0xffcf4a), [cx + Math.cos(a) * q * w, 0.035 + (1 - q) * w * 0.95, cz + Math.sin(a) * q * w], { r: [rnd() * 0.9, rnd() * 3, rnd() * 0.9], seg: 9 }); }
  }
  b.gem(0.075, light(0xff4a6a), [0.6, 0.27, 0.66]); b.gem(0.06, light(0x4ad8ff), [-0.44, 0.2, 0.78]);
  b.cyl(0.013, 0.013, 0.5, wood(0x5a3a22), [0, 1.5, -0.02]);
  b.group({ p: [0, 1.66, -0.02], swing: ['flap', 0.12] }, () => b.plate([[0, 0.08], [0.34, 0.04], [0.26, -0.03], [0.34, -0.1], [0, -0.09]], 0.012, cloth(0xd8343a, 0xff6a5a), [0.01, 0, 0], { bevel: 0.006 }));
  return b.build();
}

export function buildPortal() {
  const b = new Sculpt(0.9);
  const dark = stone(0x3a3248, 0x6a5c86);
  b.group({ r: [0, Math.PI / 2, 0] }, () => {
    for (let i = 0; i < 11; i++) { // 拱门石块
      const a = -0.35 + (i / 10) * (Math.PI + 0.7);
      b.block(0.26, 0.3, 0.32, dark, [Math.cos(a) * 0.78, 0.74 + Math.sin(a) * 0.78, 0], { r: [i * 0.13 % 0.12, 0, a], round: 0.05 });
      if (i % 2) b.gem(0.055, light(0xc25aff), [Math.cos(a) * 0.78, 0.74 + Math.sin(a) * 0.78, 0.18]);
    }
    for (const s of [-1, 1]) {
      b.lathe([[0, 0], [0.09, 0.0], [0.11, 0.16], [0.075, 0.42], [0, 0.6]], { ...light(0x7a2ad8, 0xe0a0ff), glow: 0.8 }, [s * 1.0, 0, 0.16], { sharp: true, seg: 6, r: [0.1, 0, -s * 0.3] });
      b.lathe([[0, 0], [0.06, 0.0], [0.07, 0.1], [0.045, 0.26], [0, 0.36]], { ...light(0x7a2ad8, 0xe0a0ff), glow: 0.8 }, [s * 0.86, 0, 0.3], { sharp: true, seg: 6, r: [0.4, 0, -s * 0.1] });
      b.lathe([[0, 0], [0.07, 0.0], [0.085, 0.1], [0.05, 0.3], [0, 0.42]], { ...light(0x7a2ad8, 0xe0a0ff), glow: 0.8 }, [s * 0.36, 1.5, 0], { sharp: true, seg: 6, r: [0, 0, -s * 0.35] });
    }
    b.block(0.36, 0.3, 0.38, stone(0x5a4a78, 0x9a86c0), [0, 1.55, 0], { round: 0.06 }); // 拱顶石，嵌一颗大水晶
    b.torus(0.12, 0.024, gold(), [0, 1.56, 0.2]);
    b.gem(0.105, light(0xb04aff, 0xffffff), [0, 1.56, 0.21], { s: [0.9, 1.1, 0.7] });
    b.lathe([[0, 0], [0.1, 0.0], [0.12, 0.14], [0.07, 0.42], [0, 0.58]], { ...light(0x7a2ad8, 0xe0a0ff), glow: 0.8 }, [0, 1.66, 0], { sharp: true, seg: 6 });
  });
  return b.build();
}

export function buildChest() { // 开着的宝箱
  const b = new Sculpt();
  const box = wood(0x7a4422, 0xa8683a);
  b.block(0.92, 0.42, 0.62, box, [0, 0.24, 0], { round: 0.05 });
  b.lathe([[0, -0.46], [0.31, -0.46], [0.31, 0.46], [0, 0.46]], box, [0, 0.52, -0.2], { r: [0, 0, Math.PI / 2], sharp: true, seg: 16 });
  for (const x of [-0.32, 0.32]) { b.block(0.11, 0.46, 0.66, gold(), [x, 0.24, 0], { round: 0.02 }); b.torus(0.31, 0.03, gold(), [x, 0.52, -0.2], { r: [0, Math.PI / 2, 0] }); }
  b.block(0.96, 0.06, 0.66, gold(), [0, 0.44, 0], { round: 0.02 });
  b.ball(0.36, light(0xffe27a), [0, 0.44, 0.08], { s: [1.15, 0.35, 0.72] });
  for (let i = 0; i < 12; i++) b.cyl(0.07, 0.07, 0.022, gold(0xffcf4a), [Math.cos(i * 2.4) * 0.3, 0.53 + (i % 3) * 0.02, 0.1 + Math.sin(i * 2.4) * 0.16], { r: [i, i * 2, 0.6], seg: 10 });
  b.block(0.17, 0.2, 0.06, gold(), [0, 0.34, 0.33]);
  b.ball(0.036, light(0xff4a5a), [0, 0.34, 0.37]);
  return b.build();
}
