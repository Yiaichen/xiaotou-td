// 石台、宝库、传送门、宝箱。前三样跟着地图换材料和颜色。
import { Sculpt, cloth, glossy, gold, light, satin, steel, stone, wood } from './sculpt.js';

// pad：石台 [暗, 亮]、台面 [暗, 亮]、镶边；wall、roof：宝库的墙和屋顶；cap：积雪；gate：拱门石头；gem：拱门水晶
const SKINS = {
  forest: { pad: [0x7c838e, 0xb4bac4], top: [0x969ca8, 0xccd1d8], trim: 0x5f8a3c, wall: [0x8b8fa0, 0xc4cad8], roof: [0x2f5cb8, 0x6a9cf4], gate: [0x3a3248, 0x74668f], gem: [0x7a2ad8, 0xe0a0ff] },
  snow: { pad: [0x6e809c, 0xaebfd6], top: [0x9fb4cc, 0xdfeaf6], trim: 0xf2f8ff, wall: [0x7c8aa4, 0xc6d4e8], roof: [0x2a4a86, 0x5a86cc], cap: true, gate: [0x33405c, 0x6d80a4], gem: [0x2a7ad8, 0xa8ecff] },
  desert: { pad: [0xa07c58, 0xdcbc90], top: [0xc09a70, 0xf0d6aa], trim: 0x2f8f94, wall: [0xb08a60, 0xf0d6a8], roof: [0x1f7f8c, 0x5ad0c8], dome: true, gate: [0x5a3a3a, 0xa87a64], gem: [0xd8502a, 0xffc88a] },
  castle: { pad: [0x5f6480, 0x9ea4c0], top: [0x868ca8, 0xc8cce0], trim: 0xe0b04a, wall: [0x6c7290, 0xb4bad2], roof: [0x4a2f86, 0x9a74e0], gate: [0x2c2648, 0x665c94], gem: [0x9a2ad8, 0xf0a0ff] },
};
const skinOf = (map) => SKINS[map] || SKINS.forest;
export const gemOf = (map) => skinOf(map).gem;

function random(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

export function buildPad(map) { // 空石台：八角底座，一圈镶边，台面拼花
  const { pad, top, trim } = skinOf(map);
  const b = new Sculpt();
  b.lathe([[0, 0], [0.54, 0], [0.55, 0.03], [0.5, 0.055], [0.49, 0.085], [0.465, 0.1], [0, 0.1]], stone(...pad), [0, 0, 0], { sharp: true, seg: 16 });
  b.torus(0.4, 0.014, map === 'castle' ? gold(trim) : cloth(trim), [0, 0.1, 0], { r: [Math.PI / 2, 0, 0] });
  b.lathe([[0, 0], [0.36, 0], [0.345, 0.02], [0, 0.02]], stone(...top), [0, 0.1, 0], { sharp: true, seg: 12 });
  b.lathe([[0, 0], [0.13, 0], [0.12, 0.014], [0, 0.014]], stone(...pad), [0, 0.12, 0], { sharp: true, seg: 8 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; if (i % 2) b.block(0.1, 0.05, 0.08, stone(...pad), [Math.cos(a) * 0.46, 0.1, Math.sin(a) * 0.46], { r: [0, -a, 0] }); else b.block(0.14, 0.008, 0.02, stone(...pad), [Math.cos(a) * 0.24, 0.121, Math.sin(a) * 0.24], { r: [0, -a, 0] }); }
  if (map === 'forest') for (const [a, r] of [[0.6, 0.07], [2.5, 0.055], [4.1, 0.08], [5.3, 0.05]]) b.ball(r, cloth(0x4a7a34, 0x92c052), [Math.cos(a) * 0.5, 0.05, Math.sin(a) * 0.5], { s: [1.4, 0.5, 1] });
  if (map === 'snow') for (const [a, r] of [[0.4, 0.09], [2.2, 0.075], [3.6, 0.1], [5.1, 0.07]]) b.ball(r, cloth(0xd6e4f4, 0xffffff), [Math.cos(a) * 0.5, 0.045, Math.sin(a) * 0.5], { s: [1.6, 0.6, 1] });
  return b.build();
}

export function buildVault(map) {
  const { wall: w, roof: r, cap, dome } = skinOf(map);
  const b = new Sculpt(0.9);
  const wall = stone(...w);
  const roof = glossy(...r);
  const snow = cloth(0xd6e4f4, 0xffffff);
  b.lathe([[0, 0], [0.92, 0], [0.94, 0.05], [0.84, 0.13], [0.82, 0.17], [0, 0.17]], stone(w[0] - 0x181818, w[0] + 0x101010), [0, 0, 0], { sharp: true, seg: 16 });
  for (let i = 0; i < 3; i++) b.block(0.62 - i * 0.05, 0.06, 0.14, wall, [0, 0.03 + i * 0.05, 0.86 - i * 0.1], { round: 0.015 }); // 台阶
  b.block(1.0, 0.72, 0.78, wall, [0, 0.5, 0], { round: 0.05 });
  for (let i = 0; i < 5; i++) b.block(0.13, 0.11, 0.1, wall, [(i - 2) * 0.21, 0.9, 0.36], { round: 0.02 }); // 城垛
  for (const s of [-1, 1]) {
    b.cyl(0.21, 0.18, 1.0, wall, [s * 0.5, 0.63, 0.32]);
    b.torus(0.195, 0.032, stone(w[0], w[1]), [s * 0.5, 1.09, 0.32], { r: [Math.PI / 2, 0, 0] });
    if (dome) b.lathe([[0.2, 0], [0.26, 0.1], [0.24, 0.22], [0.1, 0.36], [0.02, 0.48], [0, 0.5]], { ...roof, double: true }, [s * 0.5, 1.1, 0.32], { seg: 14 });
    else b.lathe([[0.28, 0], [0.27, 0.04], [0.12, 0.3], [0, 0.5]], { ...roof, double: true }, [s * 0.5, 1.11, 0.32], { seg: 12 });
    if (cap) b.lathe([[0.25, 0], [0.2, 0.13], [0.1, 0.33], [0, 0.46]], snow, [s * 0.5, 1.17, 0.32], { seg: 12 });
    b.ball(0.038, gold(), [s * 0.5, 1.62, 0.32]);
    b.block(0.07, 0.16, 0.03, light(0xffd87a), [s * 0.5, 0.8, 0.51], { round: 0.02 });
    b.plate([[-0.075, 0], [0.075, 0], [0.075, -0.3], [0, -0.38], [-0.075, -0.3]], 0.012, satin(r[0], r[1]), [s * 0.31, 0.78, 0.41], { bevel: 0.004 });
    b.ball(0.028, gold(), [s * 0.31, 0.63, 0.425], { s: [1, 1, 0.4] });
  }
  if (dome) { b.lathe([[0.36, 0], [0.44, 0.13], [0.38, 0.33], [0.16, 0.5], [0.03, 0.62], [0, 0.63]], roof, [0, 0.86, -0.04], { seg: 18 }); b.torus(0.37, 0.035, gold(), [0, 0.88, -0.04], { r: [Math.PI / 2, 0, 0] }); } else {
    b.plate([[-0.6, 0], [0.6, 0], [0.36, 0.42], [-0.36, 0.42]], 0.72, roof, [0, 0.86, -0.06], { bevel: 0.05 });
    b.block(0.8, 0.05, 0.08, gold(), [0, 1.3, -0.06]);
    if (cap) b.plate([[-0.5, 0], [0.5, 0], [0.36, 0.26], [-0.36, 0.26]], 0.62, snow, [0, 1.06, -0.06], { bevel: 0.07 });
  }
  b.torus(0.25, 0.05, stone(w[0], w[1]), [0, 0.46, 0.4], { arc: Math.PI });
  b.block(0.44, 0.46, 0.05, wood(0x6b4020, 0x9a6638), [0, 0.38, 0.39], { round: 0.02 });
  b.ball(0.22, wood(0x9a6638), [0, 0.5, 0.385], { s: [1, 1, 0.13] });
  for (const y of [0.28, 0.48]) b.block(0.46, 0.04, 0.02, steel(0x5a6070), [0, y, 0.425]);
  b.torus(0.07, 0.016, gold(), [0, 0.4, 0.44]);
  b.cyl(0.05, 0.05, 0.03, gold(), [0, 0.4, 0.435], { r: [Math.PI / 2, 0, 0] });
  const rnd = random(9);
  for (const [cx, cz, n, q0] of [[0.64, 0.64, 26, 0.24], [-0.56, 0.72, 18, 0.19]]) { // 金币堆
    b.lathe([[0, 0], [q0 * 1.15, 0], [q0 * 0.7, q0 * 0.55], [0, q0 * 0.95]], gold(0xe8a82a), [cx, 0.02, cz], { seg: 12 });
    for (let i = 0; i < n; i++) { const a = rnd() * 6.28; const q = Math.sqrt(rnd()); b.cyl(0.048, 0.048, 0.017, gold(0xffcf4a), [cx + Math.cos(a) * q * q0, 0.035 + (1 - q) * q0 * 0.95, cz + Math.sin(a) * q * q0], { r: [rnd() * 0.9, rnd() * 3, rnd() * 0.9], seg: 9 }); }
  }
  b.gem(0.075, light(0xff4a6a), [0.62, 0.27, 0.68]); b.gem(0.06, light(0x4ad8ff), [-0.5, 0.2, 0.78]);
  const mast = dome ? 1.62 : 1.5;
  b.cyl(0.013, 0.013, 0.5, wood(0x5a3a22), [0, mast, -0.05]);
  b.group({ p: [0, mast + 0.16, -0.05], swing: ['flap', 0.12] }, () => b.plate([[0, 0.08], [0.34, 0.04], [0.26, -0.03], [0.34, -0.1], [0, -0.09]], 0.012, cloth(0xd8343a, 0xff6a5a), [0.01, 0, 0], { bevel: 0.006 }));
  return b.build();
}

export function buildPortal(map) {
  const { gate, gem: [deep, pale] } = skinOf(map);
  const b = new Sculpt(0.9);
  const dark = stone(...gate);
  b.group({ r: [0, Math.PI / 2, 0] }, () => {
    for (let i = 0; i < 11; i++) { // 拱门石块
      const a = -0.35 + (i / 10) * (Math.PI + 0.7);
      b.block(0.26, 0.3, 0.32, dark, [Math.cos(a) * 0.78, 0.74 + Math.sin(a) * 0.78, 0], { r: [i * 0.13 % 0.12, 0, a], round: 0.05 });
      if (i % 2) b.gem(0.055, light(pale), [Math.cos(a) * 0.78, 0.74 + Math.sin(a) * 0.78, 0.18]);
    }
    for (const s of [-1, 1]) {
      b.lathe([[0, 0], [0.09, 0.0], [0.11, 0.16], [0.075, 0.42], [0, 0.6]], { ...light(deep, pale), glow: 0.8 }, [s * 1.0, 0, 0.16], { sharp: true, seg: 6, r: [0.1, 0, -s * 0.3] });
      b.lathe([[0, 0], [0.06, 0.0], [0.07, 0.1], [0.045, 0.26], [0, 0.36]], { ...light(deep, pale), glow: 0.8 }, [s * 0.86, 0, 0.3], { sharp: true, seg: 6, r: [0.4, 0, -s * 0.1] });
      b.lathe([[0, 0], [0.07, 0.0], [0.085, 0.1], [0.05, 0.3], [0, 0.42]], { ...light(deep, pale), glow: 0.8 }, [s * 0.36, 1.5, 0], { sharp: true, seg: 6, r: [0, 0, -s * 0.35] });
    }
    b.block(0.36, 0.3, 0.38, stone(gate[1] - 0x141414, gate[1] + 0x262630), [0, 1.55, 0], { round: 0.06 }); // 拱顶石，嵌一颗大水晶
    b.torus(0.12, 0.024, gold(), [0, 1.56, 0.2]);
    b.gem(0.105, light(deep, 0xffffff), [0, 1.56, 0.21], { s: [0.9, 1.1, 0.7] });
    b.lathe([[0, 0], [0.1, 0.0], [0.12, 0.14], [0.07, 0.42], [0, 0.58]], { ...light(deep, pale), glow: 0.8 }, [0, 1.66, 0], { sharp: true, seg: 6 });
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
