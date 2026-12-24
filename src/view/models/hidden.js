// 10 张隐藏卡的模型。每张都把融合进去的两张红卡的特征合在一起，精细度按盗神来。
// 人物脚底在 y=0、面朝 +z；底座在 sculptUnit 里统一加。
import { cloth, flowGold, flowLight, furry, glossy, gold, ice, leather, light, satin, scaly, skin, steel, stone, wood } from './sculpt.js';
import { face, hair, hat, item, pauldron, person } from './people.js';
import { bolt, crystal, dragon, dragonHead, flower, leaf, magma, orbit, ring, rune, shroom, sides, wing } from './parts.js';

const FROST = ice(0x4fb4f0, 0xe6fbff);
const SPARK = 0x9fdcff;
export const star = (b, r, p, paint, o = {}) => b.plate(Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / 5; const q = i % 2 ? r * 0.44 : r; return [Math.cos(a) * q, Math.sin(a) * q]; }), r * 0.16, paint, p, { bevel: r * 0.12, ...o }); // 五角星
// 斜着转的光环，像浑天仪
const gyro = (b, r, y, tilt, speed, paint, tube = 0.012, fn) => b.group({ p: [0, y, 0], swing: ['spin', speed] }, () => b.group({ r: [Math.PI / 2 - tilt, 0, 0] }, () => { b.torus(r, tube, paint, [0, 0, 0], { seg: 48 }); fn?.(); }));
const blaze = (b, n, r, y, size, inner, outer) => ring(n, (x, z, i) => b.group({ p: [x * r, y, z * r] }, () => item.flame(b, size * (1 - (i % 2) * 0.25), inner, outer)));
// 鹿角：q 把 (横, 高, 前后) 换成位置，枝头 tip 自己画
function antler(b, s, { p, size, paint, tip }) {
  const q = ([x, y, z]) => [p[0] + s * x * size, p[1] + y * size, p[2] + z * size];
  b.limb([[0, 0, 0], [0.13, 0.13, -0.05], [0.22, 0.32, -0.05], [0.17, 0.56, 0.04]].map(q), [0.042 * size, 0.038 * size, 0.028 * size, 0.006], paint, { sides: 8, rings: 12 });
  b.limb([[0.1, 0.1, -0.04], [0.2, 0.12, 0.06], [0.24, 0.22, 0.13]].map(q), [0.028 * size, 0.022 * size, 0.005], paint, { sides: 7, rings: 7 });
  b.limb([[0.2, 0.25, -0.05], [0.34, 0.31, -0.02], [0.4, 0.45, 0.02]].map(q), [0.027 * size, 0.021 * size, 0.005], paint, { sides: 7, rings: 7 });
  b.limb([[0.215, 0.38, -0.03], [0.32, 0.5, -0.02], [0.34, 0.62, 0.0]].map(q), [0.021 * size, 0.016 * size, 0.004], paint, { sides: 6, rings: 6 });
  b.limb([[0.2, 0.42, -0.02], [0.1, 0.52, -0.02], [0.06, 0.63, 0.02]].map(q), [0.02 * size, 0.015 * size, 0.004], paint, { sides: 6, rings: 6 });
  [[0.24, 0.22, 0.13], [0.4, 0.45, 0.02], [0.17, 0.56, 0.04], [0.34, 0.62, 0], [0.06, 0.63, 0.02]].forEach((t, i) => tip?.(q(t), i, s));
}

// 四条腿着地的龙，给霜龙骑士当坐骑。背在 y 0.6 左右
function drake(b, { hide, belly, spike, web, eye }) {
  b.limb([[0, 0.38, -0.34], [0, 0.45, -0.08], [0, 0.44, 0.18]], [0.14, 0.195, 0.16], hide, { sides: 16, rings: 11 });
  b.limb([[0, 0.44, 0.12], [0, 0.6, 0.3], [0, 0.74, 0.35]], [0.15, 0.115, 0.1], hide, { sides: 14, rings: 9 });
  for (let i = 0; i < 5; i++) b.limb([[-0.085 + i * 0.006, 0.4 + i * 0.066, 0.27 + i * 0.034], [0, 0.385 + i * 0.066, 0.315 + i * 0.034], [0.085 - i * 0.006, 0.4 + i * 0.066, 0.27 + i * 0.034]], [0.024, 0.038, 0.024], belly, { sides: 7, rings: 6 });
  b.group({ p: [0, 0.8, 0.42], r: [0.2, 0, 0], s: 0.86 }, () => b.group({ p: [0, -1.0, -0.15] }, () => dragonHead(b, { age: 0.9, hide, belly, horn: spike, eye })));
  sides((s) => {
    b.limb([[s * 0.13, 0.42, 0.16], [s * 0.22, 0.24, 0.24], [s * 0.2, 0.06, 0.22]], [0.095, 0.066, 0.046], hide, { rings: 8 });
    b.limb([[s * 0.13, 0.4, -0.24], [s * 0.25, 0.25, -0.16], [s * 0.21, 0.06, -0.26]], [0.115, 0.08, 0.046], hide, { rings: 8 });
    for (const z of [0.26, -0.22]) {
      b.ball(0.066, hide, [s * 0.2, 0.045, z], { s: [1, 0.62, 1.35] });
      for (const x of [-0.036, 0, 0.036]) b.cone(0.016, 0.062, spike, [s * 0.2 + x, 0.03, z + 0.07], { r: [Math.PI / 2 + 0.2, 0, 0], seg: 6 });
    }
    wing(b, s, web, { p: [0.13, 0.52, 0.0], size: 1.2, amp: 0.34, tilt: 0.34, spar: hide });
    b.limb([[s * 0.08, 0.93, 0.34], [s * 0.1, 0.99, 0.26]], [0.02, 0.004], spike, { sides: 6 });
  });
  b.limb([[0, 0.36, -0.36], [0.06, 0.22, -0.54], [0.27, 0.13, -0.54], [0.42, 0.2, -0.36]], [0.125, 0.085, 0.052, 0.014], hide, { rings: 14, sides: 11 });
  b.gem(0.06, spike, [0.44, 0.23, -0.31], { s: [0.6, 1.4, 1.1] });
  for (const [y, z, h] of [[0.79, 0.24, 0.12], [0.68, 0.2, 0.13], [0.59, 0.1, 0.12], [0.55, -0.34, 0.15], [0.44, -0.46, 0.12]]) b.cone(0.034, h, spike, [0, y, z], { r: [-0.7, 0, 0], seg: 6 });
}

// 狮子头：头心在 y=0.81，套进 atHead 里用。mane：几圈鬃毛 [根数, 往外多远, 前后, 粗细, 颜色]
function lionHead(b, { fur, muzzle, eye, mane }) {
  for (const [n, q, z, w, paint] of mane) ring(n, (x, y) => b.limb([[x * 0.13, 0.82 + y * 0.13, z + 0.07], [x * q * 0.78, 0.82 + y * q * 0.78, z + 0.05], [x * q * 1.06, 0.79 + y * q * 1.06, z - 0.07]], [w, w, 0.005], paint, { sides: 7, rings: 6 }), z * 3);
  b.ball(0.185, fur, [0, 0.83, 0.02], { s: [1, 0.95, 0.95] });
  b.limb([[-0.07, 0.885, 0.165], [0, 0.9, 0.18], [0.07, 0.885, 0.165]], [0.03, 0.045, 0.03], fur, { sides: 8, rings: 6 }); // 眉骨
  b.limb([[0, 0.89, 0.17], [0, 0.835, 0.215], [0, 0.805, 0.25]], [0.036, 0.04, 0.045], fur, { sides: 8 });
  b.group({ swing: ['hit', 0.3, [0, 0.74, 0.08]] }, () => { b.ball(0.07, muzzle, [0, 0.705, 0.16], { s: [1.05, 0.65, 1] }); b.limb([[0, 0.695, 0.17], [0, 0.62, 0.2], [0, 0.56, 0.17]], [0.05, 0.04, 0.005], mane[0][4], { sides: 7 }); });
  sides((s) => {
    b.ball(0.066, muzzle, [s * 0.044, 0.758, 0.215], { s: [1.05, 0.82, 0.95] });
    b.ball(0.055, fur, [s * 0.14, 0.99, 0.02], { s: [1, 1, 0.55] });
    b.ball(0.032, muzzle, [s * 0.14, 0.985, 0.045], { s: [1, 1, 0.45] });
    for (const y of [0.77, 0.745]) b.limb([[s * 0.07, y, 0.26], [s * 0.18, y + 0.012, 0.23]], [0.005, 0.002], cloth(0xffffff), { sides: 4 });
  });
  b.ball(0.031, glossy(0x2a1418, 0x5a2c34), [0, 0.8, 0.285], { s: [1.25, 0.8, 0.8] });
  face(b, { glow: eye, angry: true, y: 0.845, z: 0.185, gap: 0.078, r: 0.038, brow: null });
}

// 半透明的小灵兽：圣林兽王身边跟着两只
const spirit = (b, p, turn, size, paint, eye) => b.group({ p, r: [0, turn, 0], s: size, swing: ['bob', 0.02] }, () => {
  b.limb([[0, 0.24, -0.18], [0, 0.27, 0.0], [0, 0.29, 0.14]], [0.075, 0.09, 0.085], paint, { sides: 10, rings: 7 });
  b.limb([[0, 0.31, 0.12], [0, 0.4, 0.2], [0, 0.44, 0.24]], [0.08, 0.07, 0.07], paint, { sides: 9 });
  b.limb([[0, 0.45, 0.24], [0, 0.42, 0.35], [0, 0.41, 0.39]], [0.07, 0.042, 0.024], paint, { sides: 8 });
  sides((s) => {
    b.cone(0.032, 0.1, paint, [s * 0.042, 0.49, 0.21], { r: [-0.15, 0, -s * 0.2], seg: 5 });
    b.ball(0.013, light(eye, 0xffffff), [s * 0.036, 0.462, 0.292]);
    b.limb([[s * 0.05, 0.25, 0.12], [s * 0.06, 0.13, 0.14], [s * 0.055, 0.01, 0.13]], [0.038, 0.025, 0.02], paint, { sides: 6 });
    b.limb([[s * 0.05, 0.23, -0.16], [s * 0.065, 0.13, -0.12], [s * 0.055, 0.01, -0.17]], [0.044, 0.028, 0.02], paint, { sides: 6 });
  });
  b.group({ swing: ['sway', 0.4, [0, 0.27, -0.2]] }, () => b.limb([[0, 0.26, -0.22], [0, 0.3, -0.36], [0, 0.4, -0.42]], [0.03, 0.058, 0.005], paint, { sides: 7, rings: 6 }));
});

export const HIDDEN_MODELS = {
  // 狮心王 + 冰霜巨龙：金甲骑士骑着霜龙，端一杆冰枪
  frostknight(b) {
    const plate = steel(0x7a9ad0, 0xf4faff);
    const under = steel(0x2c4a94, 0x7aa8f0);
    const royal = satin(0x1c3aa8, 0x6ab8ff);
    const wool = furry(0xd8e8f8, 0xffffff);
    b.group({ s: 0.94 }, () => {
      drake(b, { hide: scaly(0x2350b4, 0x7ad0ff), belly: glossy(0xa8d4f4, 0xf4fcff), spike: FROST, web: { ...glossy(0x2f62ee, 0xd0f6ff), glow: 0.3 }, eye: 0xd8ffff });
      // 龙身上的金甲：胸圈、额甲、鞍垫
      b.torus(0.155, 0.026, gold(), [0, 0.52, 0.21], { r: [0.75, 0, 0] });
      b.gem(0.052, light(0x8ff0ff, 0xffffff), [0, 0.47, 0.375], { s: [0.8, 1.4, 0.7] });
      sides((s) => { b.plate([[0, 0], [0.09, -0.02], [0.08, -0.13], [0.02, -0.19], [-0.05, -0.12]], 0.012, plate, [s * 0.1, 0.53, 0.29], { r: [-0.4, s * 0.6, 0], s: [s, 1, 1] }); b.plate([[-0.12, 0], [0.12, 0], [0.13, -0.17], [0, -0.23], [-0.13, -0.17]], 0.014, royal, [s * 0.19, 0.6, -0.1], { r: [0, s * Math.PI / 2, 0] }); b.limb([[s * 0.2, 0.44, -0.23], [s * 0.21, 0.37, -0.1], [s * 0.2, 0.44, 0.03]], [0.012, 0.013, 0.012], gold(), { sides: 6 }); });
      b.lathe([[0.17, 0], [0.18, 0.03], [0.12, 0.075], [0, 0.08]], royal, [0, 0.585, -0.09], { seg: 16, s: [0.95, 1, 1.15] });
      b.torus(0.165, 0.014, gold(), [0, 0.6, -0.09], { r: [Math.PI / 2, 0, 0], s: [0.98, 1.18, 1] });
      // 骑手：下半身坐在鞍里，腿搭在两边
      sides((s) => {
        b.limb([[s * 0.08, 0.66, -0.07], [s * 0.21, 0.63, 0.05], [s * 0.245, 0.45, 0.05]], [0.075, 0.066, 0.05], under, { sides: 9, rings: 7 });
        b.ball(0.055, plate, [s * 0.225, 0.625, 0.075], { s: [1, 1, 0.9] });
        b.limb([[s * 0.25, 0.53, 0.06], [s * 0.255, 0.38, 0.045]], [0.058, 0.05], plate, { sides: 9 });
        b.limb([[s * 0.255, 0.355, 0.03], [s * 0.26, 0.345, 0.13]], [0.046, 0.034], plate, { sides: 8 });
        b.torus(0.05, 0.01, gold(), [s * 0.257, 0.325, 0.07], { r: [0, Math.PI / 2, 0] });
      });
      b.group({ p: [0, 0.42, -0.1], s: 0.78 }, () => person(b, {
        build: 'broad', top: under, legs: under, boots: under, chest: plate, pads: plate, padStyle: { size: 1.2, layers: 3 }, trim: gold(), sleeve: under, bracer: plate, glove: under, pouch: false, face: null, mouth: null, cape: royal, capeStyle: { edge: wool, len: 0.4, width: 1.1, amp: 0.4 },
        R: { at: [0.4, 0.5, 0.14], swing: 0.5, turn: [0.72, 0, -0.42], hold() { // 冰枪，枪尖朝前
          b.cyl(0.026, 0.026, 0.52, gold(0xb87a20, 0xf0b848), [0, -0.12, 0]);
          b.lathe([[0.02, 0], [0.12, 0.03], [0.1, 0.09], [0.04, 0.13]], gold(), [0, 0.08, 0], { seg: 14, double: true });
          b.lathe([[0.05, 0], [0.058, 0.08], [0.036, 0.5], [0, 0.86]], ice(0x4aa8f4, 0xf4feff), [0, 0.18, 0], { sharp: true, seg: 6 });
          for (const [y, a] of [[0.3, 0], [0.44, 2.1], [0.58, 4.2]]) crystal(b, [Math.sin(a) * 0.03, y, Math.cos(a) * 0.03], 0.15, 0.026, { r: [Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6] }, FROST);
          for (const y of [0.24, 0.52]) b.torus(0.062 - y * 0.03, 0.009, light(0x9ff0ff), [0, y, 0], { r: [Math.PI / 2, 0, 0] });
        } },
        L: { at: [-0.34, 0.5, 0.16], swing: 0.1, turn: [0, -0.35, 0], hold: () => b.group({ p: [0, 0, 0.06], s: 1.05 }, () => { item.shield(b, { face: ice(0x3a8af0, 0xc8f4ff), mark: gold(), rim: gold(), gem: 0xe8ffff }); sides((s) => crystal(b, [s * 0.17, 0.2, 0], 0.15, 0.028, { r: [0, 0, -s * 0.5] }, FROST)); }) },
        head() {
          hat.helm(b, plate, gold(), cloth(0x2a6af0, 0xe8faff), { glow: 0x9ff4ff });
          sides((s) => wing(b, s, FROST, { p: [0.2, 0.9, -0.02], size: 0.66, feather: true, amp: 0.05, tilt: 0.5, tip: gold() }));
          hat.crown(b, 0.2, 0.99, gold(), 0x8ff0ff);
        },
      }));
    });
    for (const [x, z, h] of [[0.41, 0.2, 0.2], [-0.42, 0.14, 0.26], [-0.34, -0.32, 0.22], [0.36, -0.12, 0.16]]) crystal(b, [x, 0, z], h, 0.05, { r: [z * 0.5, 0, -x * 0.7] }, FROST);
    orbit(b, 6, 0.64, 0.5, 1, () => crystal(b, [0, -0.08, 0], 0.18, 0.034, {}, FROST));
    rune(b, 0.34, 0.01, 0x8ff0ff);
  },

  // 狮心王 + 陨星法王：背后一轮烈日的火狮王
  sunking(b) {
    const plate = gold(0xe88a18, 0xffe490);
    const dark = glossy(0x2c0c10, 0x7a1c1a);
    const cloak = satin(0x8a0c08, 0xff7a1c);
    const rock = stone(0x2c1c1a, 0x7a3c2c);
    const ember = light(0xff7a1a, 0xffe07a);
    person(b, {
      build: 'broad', top: dark, legs: dark, boots: dark, greaves: plate, chest: plate, pads: rock, padStyle: { size: 1.3, layers: 3, spike: 3 }, skirt: cloak, tassets: plate, trim: gold(), cape: cloak, capeStyle: { edge: ember, len: 0.62, width: 1.16, amp: 0.3 }, sleeve: dark, bracer: plate, glove: dark, pouch: false, skin: 0xe8a878, face: { glow: 0xfff0a0, brow: 0xffb03a, angry: true }, mouth: null,
      R: { at: [0.37, 0.52, 0.17], turn: [0.28, 0, -0.32], hold() { // 烈焰巨剑
        item.sword(b, { len: 0.96, w: 0.09, blade: { ...light(0xff7a14, 0xfff0a0), glow: 0.7 }, hilt: gold(), gem: 0xffffff, rune: 0xfffbe0, wings: 1.7 });
        for (const [y, s, k] of [[0.3, 1, 0.5], [0.48, -1, 0.55], [0.66, 1, 0.5], [0.84, -1, 0.42]]) b.group({ p: [s * 0.07, y, 0], r: [0, 0, -s * 0.5] }, () => item.flame(b, k, 0xffe27a, 0xff5a12));
      } },
      L: { at: [-0.36, 0.64, 0.17], swing: 0.5, hold: () => b.group({ p: [-0.02, 0.2, 0], swing: ['bob', 0.04] }, () => { // 掌心的小太阳
        b.ball(0.105, light(0xffb02a, 0xfff6c0)); ring(10, (x, y, i, a) => b.cone(0.03, i % 2 ? 0.1 : 0.15, light(0xff7a1a, 0xffd84a), [x * 0.1, y * 0.1, 0], { r: [0, 0, a - Math.PI / 2], seg: 5 })); b.torus(0.16, 0.011, gold(), [0, 0, 0], { r: [1.25, 0.3, 0] });
      }) },
      head() {
        for (const [n, q, z, w] of [[17, 0.37, -0.1, 0.07], [13, 0.29, -0.02, 0.06]]) ring(n, (x, y, i) => { if (y > -0.86) b.limb([[x * 0.14, 0.82 + y * 0.14, z + 0.05], [x * q * 0.8, 0.82 + y * q * 0.8, z + 0.03], [x * q * 1.1, 0.8 + y * q * 1.1, z - 0.05]], [w, w, 0.005], i % 2 ? furry(0xb8300c, 0xff8a1e) : { ...furry(0xe85a10, 0xffe27a), glow: 0.35 }, { sides: 7, rings: 6 }); }, z * 2);
        hat.beard(b, 0xffa83a, 0.85);
        hat.crown(b, 0.21, 0.955, gold(), 0xffffff);
        b.lathe([[0.2, 0], [0.19, 0.07], [0.1, 0.13], [0, 0.14]], cloak, [0, 0.96, 0], { seg: 16 });
        for (const [x, k, r] of [[0, 1.15, 0], [-0.1, 0.8, 0.4], [0.1, 0.8, -0.4]]) b.group({ p: [x, 1.04, 0], r: [-0.1, 0, r] }, () => item.flame(b, k, 0xfff0a0, 0xff6a12));
      },
    });
    sides((s) => { b.group({ p: [s * 0.29, 0.72, 0.02] }, () => item.flame(b, 0.8)); magma(b, 0.075, [s * 0.27, 0.6, 0.1]); }); // 肩上的火
    b.lathe([[0.235, -0.06], [0.2, 0.0], [0.13, 0.045]], furry(0xffd08a, 0xfff6dc), [0, 0.645, -0.005], { seg: 26, folds: [9, 0.06], double: true });
    // 背后的烈日
    b.torus(0.44, 0.03, flowGold(0xd87a10, 0xffd04a), [0, 0.9, -0.3], { seg: 44 });
    b.torus(0.36, 0.013, light(0xffe27a), [0, 0.9, -0.3], { seg: 40 });
    ring(16, (x, y, i, a) => { if (y > -0.75) b.plate([[-0.036, 0], [0.036, 0], [0, i % 2 ? 0.15 : 0.27]], 0.012, i % 2 ? light(0xff7a1a, 0xffd04a) : flowLight(0xffa01e, 0xfff0a0), [x * 0.46, 0.9 + y * 0.46, -0.3], { r: [0, 0, a - Math.PI / 2], bevel: 0.008 }); }, Math.PI / 2);
    orbit(b, 4, 0.6, 0.5, 1.2, () => magma(b, 0.072, [0, 0, 0]));
    ring(7, (x, z, i) => { b.rock(0.07 + (i % 2) * 0.03, rock, [x * 0.38, 0.03, z * 0.38]); b.group({ p: [x * 0.34, 0.03, z * 0.34] }, () => item.flame(b, 0.6)); });
    rune(b, 0.3, 0.01, 0xffb03a);
  },

  // 狮心王 + 雷神：狮头武神，双手雷刀
  stormlion(b) {
    const plate = gold(0xe8a428, 0xfff0a8);
    const under = steel(0x1c2c8a, 0x5a7af0);
    const cloak = satin(0x1a2494, 0x5ab0ff);
    const volt = { ...light(0x5ab8ff, 0xf4fcff), glow: 0.85 };
    const blade = (s) => () => { // 雷刀：刀身是一道光，外面缠着小闪电
      item.sabre(b, { len: 0.66, blade: volt, hilt: gold(), rune: 0xffffff });
      for (const [x, y, r] of [[0.06, 0.24, -0.5], [-0.05, 0.42, 0.6], [0.04, 0.6, -0.3]]) bolt(b, [s * x, y, 0.01], 0.5, { r: [0, 0, r * s] }, 0xffe95a);
    };
    person(b, {
      build: 'broad', top: under, legs: under, boots: under, greaves: plate, chest: plate, pads: plate, padStyle: { size: 1.3, layers: 3 }, skirt: cloak, tassets: plate, trim: gold(), cape: cloak, capeStyle: { edge: gold(), len: 0.5, width: 1.08, amp: 0.42 }, sleeve: under, bracer: plate, glove: furry(0xd89a3a, 0xffdc8a), pouch: false, face: null, mouth: null, ears: null, skin: 0xe8b45a, neck: furry(0x2a5ae0, 0xa8e0ff),
      R: { at: [0.4, 0.56, 0.18], swing: 1.3, turn: [0.35, 0, -0.5], hold: blade(1) },
      L: { at: [-0.4, 0.56, 0.18], swing: 0.9, turn: [0.35, 0, 0.5], hold: blade(-1) },
      head() {
        lionHead(b, { fur: furry(0xd88a2a, 0xffd078), muzzle: furry(0xf0d8a8, 0xffffff), eye: 0x9ff0ff, mane: [
          [17, 0.39, -0.12, 0.074, furry(0x1a3ab8, 0x5ab0ff)], [15, 0.33, -0.05, 0.066, furry(0x2f6af0, 0xb8f0ff)], [12, 0.26, 0.02, 0.054, { ...furry(0x6ab8ff, 0xffffff), glow: 0.3 }],
        ] });
        hat.crown(b, 0.17, 1.02, gold(), 0x8ff0ff);
        bolt(b, [0, 1.12, 0.12], 0.62, {}, 0xffe95a);
      },
    });
    sides((s) => b.group({ p: [s * 0.29, 0.67, 0.07], r: [0, s * 0.5, 0] }, () => { b.ball(0.07, gold(), [0, 0, 0], { s: [1, 1, 0.6] }); bolt(b, [0, -0.05, 0.05], 0.42, {}, SPARK); }));
    b.torus(0.075, 0.014, gold(), [0, 0.43, 0.2]);
    bolt(b, [0, 0.38, 0.215], 0.44, {}, 0xffe95a);
    b.group({ swing: ['sway', 0.5, [0, 0.36, -0.16]] }, () => { // 尾巴，尾尖带电
      b.limb([[0, 0.34, -0.16], [0.14, 0.22, -0.36], [0.34, 0.3, -0.4], [0.42, 0.46, -0.34]], [0.03, 0.026, 0.024, 0.02], furry(0xd88a2a, 0xffd078), { sides: 7, rings: 11 });
      ring(6, (x, y) => b.limb([[0.42, 0.46, -0.34], [0.43 + x * 0.045, 0.53 + y * 0.03, -0.33], [0.44 + x * 0.02, 0.62 + y * 0.02, -0.32]], [0.02, 0.03, 0.004], { ...furry(0x4a9cff, 0xffffff), glow: 0.4 }, { sides: 5, rings: 4 }));
    });
    // 背后的雷轮
    b.torus(0.43, 0.02, light(SPARK), [0, 0.86, -0.3], { seg: 44 });
    b.torus(0.35, 0.012, gold(), [0, 0.86, -0.3], { seg: 40 });
    ring(12, (x, y, i, a) => { if (y > -0.8) bolt(b, [x * 0.45, 0.86 + y * 0.45, -0.3], i % 2 ? 0.75 : 1.08, { r: [0, 0, a - Math.PI / 2] }, i % 2 ? 0xffe95a : SPARK); }, Math.PI / 2);
    orbit(b, 5, 0.62, 0.35, 2.2, () => bolt(b, [0, 0, 0], 0.85, {}, SPARK));
    rune(b, 0.33, 0.01, SPARK);
  },

  // 狮心王 + 森林之王：长鹿角的兽王，身边跟着两只灵兽
  beastlord(b) {
    const bark = { ...wood(0x5a3a20, 0xb88a54), gloss: 0.35 };
    const plate = gold(0xd8941e, 0xffe08a);
    const robe = satin(0x0f5a34, 0x5ad86a);
    const pelt = furry(0xa8662a, 0xf4c878);
    const green = cloth(0x2f8a34, 0xa0ec6a);
    const bloom = cloth(0xff8a3a, 0xffe08a);
    const jade = 0x8affa0;
    person(b, {
      build: 'broad', top: bark, legs: leather(0x4a3420, 0x7a5a38), boots: pelt, greaves: plate, chest: bark, pads: pelt, padStyle: { size: 1.3, layers: 2 }, skirt: robe, tassets: bark, trim: gold(), cape: pelt, capeStyle: { edge: green, len: 0.58, width: 1.18, amp: 0.26 }, skin: 0xd89a6a, bare: true, bracer: bark, pouch: false, belt: gold(), face: { glow: jade, brow: 0x8a5a24, angry: true }, mouth: null,
      R: { at: [0.39, 0.56, 0.16], swing: 1.2, turn: [0.1, 0, -0.22], hold: () => item.staff(b, { len: 1.06, paint: bark, top() { // 翡翠双刃斧
        sides((s) => { b.plate([[0.02, -0.06], [0.12, -0.15], [0.25, -0.17], [0.3, 0], [0.25, 0.17], [0.12, 0.15], [0.02, 0.06]], 0.02, { ...ice(0x1f9a5a, 0xc8ffd0), glow: 0.35 }, [0, 0.02, 0], { s: [s, 1, 1], bevel: 0.02 }); b.limb([[s * 0.04, 0.02, 0], [s * 0.16, 0.02, 0]], [0.034, 0.012], gold(), { sides: 7 }); });
        b.ball(0.055, gold(), [0, 0.02, 0]); b.ball(0.03, light(jade, 0xffffff), [0, 0.02, 0.045]); b.cone(0.034, 0.17, gold(), [0, 0.06, 0], { seg: 6 });
        for (const [y, a] of [[-0.12, 1.1], [-0.16, -1.1]]) leaf(b, [0, y, 0.02], 0.14, 0.08, green, { r: [0, 0, a] });
      } }) },
      L: { at: [-0.35, 0.48, 0.17], swing: 0.15, turn: [0, -0.3, 0], hold: () => b.group({ p: [0, 0, 0.06], s: 1.22 }, () => { item.shield(b, { kind: 'round', face: bark, rim: gold(), mark: plate, gem: jade }); ring(8, (x, y, i, a) => leaf(b, [x * 0.19, y * 0.19, 0], 0.11, 0.07, green, { r: [0, 0, a - Math.PI / 2] })); }) },
      head() {
        for (const [n, q, z, w] of [[17, 0.37, -0.1, 0.07], [13, 0.29, -0.02, 0.06]]) ring(n, (x, y, i) => { if (y > -0.86) b.limb([[x * 0.14, 0.82 + y * 0.14, z + 0.05], [x * q * 0.8, 0.82 + y * q * 0.8, z + 0.03], [x * q * 1.08, 0.79 + y * q * 1.06, z - 0.05]], [w, w, 0.005], furry(i % 2 ? 0x8a4a1a : 0xc87a2a, i % 3 ? 0xffc868 : 0xb8e86a), { sides: 7, rings: 6 }); }, z * 2);
        hat.beard(b, 0xf0b85a, 0.95);
        b.torus(0.205, 0.022, gold(), [0, 0.95, -0.005], { r: [Math.PI / 2 - 0.12, 0, 0] });
        for (const a of [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35]) b.group({ p: [Math.sin(a) * 0.206, 0.955 + Math.cos(a) * 0.02, Math.cos(a) * 0.204], r: [-0.12, a, -a * 0.4] }, () => leaf(b, [0, 0, 0], a === 0 ? 0.17 : 0.13, 0.08, a === 0 ? gold() : green));
        b.gem(0.036, light(jade, 0xffffff), [0, 0.965, 0.22], { s: [0.8, 1.3, 0.7] });
        sides((s) => antler(b, s, { p: [s * 0.1, 0.96, -0.02], size: 1.18, paint: gold(0xd8901e, 0xfff0a8), tip: (q, i) => { leaf(b, q, 0.13, 0.075, green, { r: [0.1, 0, s * (i % 2 ? -0.7 : 0.6)] }); if (i % 2 === 0) flower(b, [q[0], q[1] - 0.01, q[2] + 0.03], 0.052, bloom); } }));
      },
    });
    b.lathe([[0.26, -0.075], [0.21, 0.0], [0.13, 0.05]], pelt, [0, 0.645, -0.005], { seg: 28, folds: [11, 0.1], double: true });
    sides((s) => b.group({ p: [s * 0.3, 0.7, 0.03], r: [0, 0, -s * 0.3] }, () => { for (const a of [-0.8, 0, 0.8]) leaf(b, [0, 0, 0], 0.18, 0.1, green, { r: [0.25, 0, a - s * 0.4] }); shroom(b, [0.02 * s, 0.01, 0.06], 0.7, glossy(0xe86a2a, 0xffc06a)); }));
    // 灵兽
    const ghost = { ...light(0x2fc878, 0xe0ffb0), glow: 0.5 };
    spirit(b, [0.42, 0.0, 0.1], 0.35, 0.92, ghost, 0xffffff);
    spirit(b, [-0.43, 0.0, 0.08], -0.35, 0.92, ghost, 0xffffff);
    for (const a of [2.4, 3.1, 3.9]) { const [x, z] = [Math.sin(a), Math.cos(a)]; b.limb([[x * 0.33, 0, z * 0.33], [x * 0.41, 0.1, z * 0.41], [x * 0.37, 0.22, z * 0.37], [x * 0.3, 0.24, z * 0.33]], [0.024, 0.02, 0.013, 0.004], wood(0x3a7a34, 0x8ad05a), { sides: 6, rings: 8 }); flower(b, [x * 0.34, 0.26, z * 0.34], 0.05, bloom); }
    orbit(b, 8, 0.64, 0.5, -1, (i) => (i % 2 ? b.gem(0.034, light(jade, 0xffffff), [0, 0, 0], { s: [0.8, 1.4, 0.8] }) : leaf(b, [0, -0.06, 0], 0.16, 0.09, { ...light(0x4ac04a, 0xd8ff9a), glow: 0.5 }, { r: [0.4, 0, 0.6] })));
    rune(b, 0.32, 0.01, jade);
  },

  // 冰霜巨龙 + 陨星法王：一头喷冰、一头喷火
  twindragon(b) {
    const belly = glossy(0xe8c878, 0xfff4cc);
    const look = {
      [-1]: { hide: scaly(0x2358c8, 0x6acaff), web: { ...glossy(0x2a6af0, 0xb8f0ff), glow: 0.25 }, spike: FROST, eye: 0xd8ffff, bib: glossy(0xa8d8f8, 0xf4fcff) },
      1: { hide: scaly(0xa8200c, 0xff7a2a), web: { ...glossy(0xd83a10, 0xffc84a), glow: 0.25 }, spike: { ...light(0xff7a1a, 0xffe07a), glow: 0.7 }, eye: 0xffe95a, bib: glossy(0xf0b060, 0xfff0b8) },
    };
    b.group({ s: 0.98 }, () => {
      for (let i = 0; i < 7; i++) b.limb([[-0.13 + i * 0.008, 0.22 + i * 0.056, 0.135 + Math.sin(i * 0.5) * 0.035], [0, 0.2 + i * 0.056, 0.215 + Math.sin(i * 0.48) * 0.045], [0.13 - i * 0.008, 0.22 + i * 0.056, 0.135 + Math.sin(i * 0.5) * 0.035]], [0.026, 0.042, 0.026], belly, { sides: 7, rings: 6 });
      sides((s) => {
        const c = look[s];
        b.limb([[s * 0.055, 0.28, -0.18], [s * 0.07, 0.42, -0.02], [s * 0.1, 0.6, 0.05]], [0.185, 0.21, 0.135], c.hide, { sides: 14, rings: 10 });
        // 脖子往外分开再往前探
        b.limb([[s * 0.1, 0.56, 0.04], [s * 0.235, 0.74, -0.03], [s * 0.27, 0.92, 0.02], [s * 0.25, 1.0, 0.1]], [0.13, 0.1, 0.09, 0.09], c.hide, { sides: 13, rings: 11 });
        for (let i = 0; i < 4; i++) b.limb([[s * (0.115 + i * 0.045), 0.6 + i * 0.075, 0.12 - i * 0.008], [s * (0.17 + i * 0.033), 0.59 + i * 0.078, 0.135 - i * 0.012], [s * (0.23 + i * 0.022), 0.62 + i * 0.075, 0.075 - i * 0.008]], [0.018, 0.032, 0.018], c.bib, { sides: 6, rings: 6 });
        b.group({ p: [s * 0.27, 1.05, 0.13], r: [0.1, s * 0.16, 0], s: 0.86 }, () => {
          b.group({ p: [0, -1.0, -0.15] }, () => dragonHead(b, { age: 0.95, hide: c.hide, belly: c.bib, horn: c.spike, eye: c.eye }));
          b.group({ p: [0, -0.06, 0.42] }, () => { if (s < 0) for (const [x, y, z, r] of [[0, 0, 0, 0.036], [0.04, 0.02, 0.07, 0.028], [-0.03, -0.01, 0.11, 0.026], [0.01, 0.03, 0.17, 0.02]]) b.gem(r, { ...light(0xb8f0ff, 0xffffff), glow: 0.85 }, [x, y, z]); else b.group({ r: [Math.PI / 2, 0, 0] }, () => item.flame(b, 0.85, 0xfff0a0, 0xff6a12)); });
          for (const x of [-0.07, 0, 0.07]) if (s < 0) crystal(b, [x, 0.14 - Math.abs(x) * 0.4, -0.06], 0.22 - Math.abs(x), 0.032, { r: [-0.4, 0, -x * 5] }, FROST); else b.group({ p: [x, 0.12 - Math.abs(x) * 0.4, -0.05], r: [-0.3, 0, -x * 5] }, () => item.flame(b, 0.7 - Math.abs(x) * 2));
        });
        b.limb([[s * 0.17, 0.3, -0.12], [s * 0.29, 0.22, 0.02], [s * 0.26, 0.05, 0.03]], [0.125, 0.1, 0.062], c.hide, { rings: 8 });
        b.ball(0.085, c.hide, [s * 0.26, 0.045, 0.09], { s: [1, 0.6, 1.4] });
        for (const x of [-0.045, 0, 0.045]) b.cone(0.019, 0.075, c.spike, [s * 0.26 + x, 0.03, 0.18], { r: [Math.PI / 2 + 0.2, 0, 0], seg: 6 });
        b.limb([[s * 0.19, 0.53, 0.09], [s * 0.27, 0.43, 0.2], [s * 0.17, 0.39, 0.3]], [0.056, 0.044, 0.032], c.hide, { rings: 6 });
        for (const x of [-0.02, 0.005, 0.03]) b.cone(0.013, 0.05, c.spike, [s * (0.17 + x), 0.38, 0.32], { r: [Math.PI / 2 + 0.5, 0, 0], seg: 5 });
        wing(b, s, c.web, { p: [0.15, 0.6, -0.1], size: 1.3, amp: 0.3, tilt: 0.42, spar: c.hide });
        b.limb([[s * 0.05, 0.24, -0.24], [s * 0.2, 0.1, -0.42], [s * 0.42, 0.1, -0.36], [s * 0.5, 0.2, -0.2]], [0.13, 0.085, 0.05, 0.014], c.hide, { rings: 13, sides: 10 });
        b.gem(0.058, c.spike, [s * 0.51, 0.23, -0.16], { s: [0.6, 1.3, 1.1] });
        for (const [x, y, z, h] of [[0.09, 0.62, -0.1, 0.15], [0.07, 0.5, -0.19, 0.16], [0.06, 0.37, -0.29, 0.15], [0.25, 0.84, -0.09, 0.12], [0.2, 0.72, -0.11, 0.12]]) b.cone(0.036, h, c.spike, [s * x, y, z], { r: [-0.9, 0, 0], seg: 6 });
      });
      // 胸前的双色宝珠，外面套着金环
      b.torus(0.075, 0.016, gold(), [0, 0.57, 0.245], { r: [-0.25, 0, 0] });
      sides((s) => b.ball(0.056, light(s < 0 ? 0x5ac8ff : 0xff7a2a, 0xffffff), [s * 0.02, 0.57, 0.25], { s: [0.75, 1, 0.8] }));
      sides((s) => b.group({ p: [0, -0.02, 0.03] }, () => pauldron(b, s, 0.2, gold(0xd8901e, 0xffe08a), look[s].spike, { size: 0.95, layers: 2, spike: 1 })));
    });
    for (const [x, z, h] of [[-0.4, 0.24, 0.24], [-0.45, -0.08, 0.3], [-0.26, 0.4, 0.15]]) crystal(b, [x, 0, z], h, 0.055, { r: [z * 0.5, 0, -x * 0.7] }, FROST);
    for (const [x, z, r] of [[0.41, 0.22, 0.08], [0.45, -0.08, 0.1], [0.27, 0.4, 0.06]]) { b.rock(r, stone(0x2c1c1a, 0x6a3c2c), [x, 0.03, z]); b.group({ p: [x * 0.96, 0.04, z] }, () => item.flame(b, r * 8)); }
    orbit(b, 8, 0.66, 0.42, 1, (i) => (i % 2 ? crystal(b, [0, -0.08, 0], 0.18, 0.034, {}, FROST) : magma(b, 0.055, [0, 0, 0])));
    rune(b, 0.34, 0.01, 0xe8a8ff);
  },

  // 冰霜巨龙 + 雷神：踩着雷云的四翼冰龙
  stormdragon(b) {
    const volt = { ...light(0x6ac4ff, 0xffffff), glow: 0.75 };
    const web = { ...glossy(0x2438d8, 0x9ae8ff), glow: 0.35 };
    const hide = scaly(0x18246e, 0x4aa8ff);
    b.group({ p: [0, 0.08, 0], s: 0.96 }, () => {
      dragon(b, { age: 1, hide, belly: glossy(0x9ac8ff, 0xffffff), horn: volt, wing: web, eye: 0xffe95a, plate: gold(0xd8941e, 0xfff0a0) });
      sides((s) => {
        wing(b, s, web, { p: [0.12, 0.44, -0.16], size: 0.86, amp: 0.42, tilt: 0.75, spar: hide }); // 第二对翅膀
        bolt(b, [s * 0.21, 1.2, 0.02], 1.05, { r: [-0.2, 0, -s * 0.55] }, SPARK); // 闪电角
        bolt(b, [s * 0.12, 1.24, 0.06], 0.75, { r: [-0.1, 0, -s * 0.2] }, 0xffe95a);
        for (const [x, y, z, r] of [[0.13, 0.62, -0.13, 0.7], [0.15, 0.46, -0.24, 0.9]]) crystal(b, [s * x, y, z], 0.3, 0.044, { r: [-0.8, 0, -s * r] }, FROST);
        for (const [y, q] of [[0.36, 0.4], [0.5, 0.34]]) bolt(b, [s * 0.215, y, -0.02], q, { r: [0, s * 1.35, 0.3] }, SPARK); // 身上的雷纹
      });
      b.torus(0.145, 0.022, gold(), [0, 0.69, 0.055], { r: [Math.PI / 2 - 0.3, 0, 0] });
      b.gem(0.056, light(0xffe95a, 0xffffff), [0, 0.63, 0.215], { s: [0.8, 1.5, 0.7] });
      b.group({ p: [0, 0.94, 0.47] }, () => { b.ball(0.034, light(0xc8f4ff, 0xffffff)); bolt(b, [0, -0.02, 0.05], 0.34, { r: [0, 0, 0.5] }, 0xffe95a); bolt(b, [0.02, 0, 0.1], 0.26, { r: [0, 0, -0.9] }, SPARK); });
    });
    // 雷鼓轮
    b.torus(0.47, 0.018, light(SPARK), [0, 0.82, -0.36], { seg: 44 });
    ring(8, (x, y, i, a) => { if (y < -0.8) return; b.group({ p: [x * 0.47, 0.82 + y * 0.47, -0.36] }, () => { b.cyl(0.06, 0.06, 0.05, glossy(0x243a9a, 0x5a9af0), [0, 0, 0], { r: [Math.PI / 2, 0, 0], seg: 12 }); b.torus(0.06, 0.012, gold(), [0, 0, 0.026]); bolt(b, [0, -0.045, 0.03], 0.3, {}, 0xffe95a); }); if (i % 2) bolt(b, [x * 0.58, 0.82 + y * 0.58, -0.36], 0.75, { r: [0, 0, a - Math.PI / 2] }, SPARK); }, Math.PI / 2);
    // 脚下的雷云
    ring(9, (x, z, i) => { const r = 0.115 + (i % 3) * 0.022; b.ball(r, cloth(0x4a5aa8, 0xdce8ff), [x * 0.37, 0.05 + (i % 2) * 0.025, z * 0.37], { s: [1.15, 0.72, 1.15] }); if (i % 3 === 0) bolt(b, [x * 0.45, 0.03, z * 0.45], 0.55, { r: [0, -Math.atan2(z, x) + Math.PI / 2, 0.3] }, 0xffe95a); });
    b.ball(0.24, cloth(0x4a5aa8, 0xb8ccf8), [0, 0.04, 0], { s: [1.2, 0.5, 1.2] });
    gyro(b, 0.6, 0.62, 0.35, 1.6, { ...light(0x9fdcff, 0xffffff), glow: 0.8 }, 0.009, () => ring(3, (x, y) => b.gem(0.04, light(0xffffff), [x * 0.6, y * 0.6, 0])));
    orbit(b, 6, 0.67, 0.4, 1.8, (i) => (i % 2 ? bolt(b, [0, 0, 0], 0.8, {}, SPARK) : crystal(b, [0, -0.08, 0], 0.18, 0.034, {}, FROST)));
  },

  // 冰霜巨龙 + 森林之王：背上长着雪松的老龙，顶一对霜角
  grovedragon(b) {
    const hide = scaly(0x1f5a4c, 0x74d8b4);
    const bark = wood(0x6a4a2a, 0xd0b080);
    const pine = { ...cloth(0x1f7a4a, 0xa8f0c0), glow: 0.05 };
    const snow = { ...cloth(0xd8f0ff, 0xffffff), glow: 0.12 };
    const mint = 0x9affe0;
    const fir = (p, s, r = [0, 0, 0]) => b.group({ p, s, r }, () => { b.cyl(0.03, 0.024, 0.12, bark, [0, 0.04, 0], { seg: 7 }); for (const [y, q] of [[0.07, 0.13], [0.16, 0.105], [0.25, 0.075]]) { b.lathe([[q, 0], [q * 0.94, 0.02], [0.012, 0.13]], pine, [0, y, 0], { seg: 9, sharp: true, folds: [5, 0.14] }); b.lathe([[q * 0.62, 0.052], [q * 0.5, 0.066], [0.01, 0.137]], snow, [0, y, 0], { seg: 9, sharp: true }); } });
    b.group({ s: 0.99 }, () => {
      dragon(b, { age: 1, hide, belly: glossy(0xd8c890, 0xfffbe0), horn: { ...bark, gloss: 0.3 }, wing: { ...cloth(0x2a8a5a, 0xc0ffe4), glow: 0.12 }, eye: 0xc8ffe8, plate: null });
      sides((s) => {
        antler(b, s, { p: [s * 0.08, 1.08, 0.02], size: 1.0, paint: wood(0x8a6238, 0xf0e0c0), tip: (q, i) => { if (i % 2) leaf(b, q, 0.13, 0.075, pine, { r: [0.1, 0, -s * 0.6] }); crystal(b, q, 0.13, 0.026, { r: [0, 0, -s * 0.3] }, FROST); } });
        for (const [x, y, z, r] of [[0.7, 0.36, 0.02, -0.7], [0.58, 0.24, -0.02, -1.2], [0.66, -0.02, 0, -1.9]]) b.group({ p: [s * 0.12, 0.66, -0.06], r: [0, s * 0.4, 0], s: [s * 1.22, 1.22, 1.22], swing: ['flap', s * 0.3] }, () => leaf(b, [x * 0.74, y * 0.92, z + 0.02], 0.17, 0.1, pine, { r: [0, 0, r] })); // 翅膀边上的叶子
        leaf(b, [s * 0.15, 0.56, 0.1], 0.2, 0.11, pine, { r: [0.5, 0, -s * 1.5] }); leaf(b, [s * 0.14, 0.62, 0.08], 0.18, 0.1, snow, { r: [0.4, 0, -s * 1.0] });
        shroom(b, [s * 0.24, 0.27, 0.05], 0.75, glossy(0x5ab8e8, 0xd8f8ff));
        for (const [x, y, z] of [[0.045, 0.86, 0.36], [0.085, 0.86, 0.28], [0.1, 0.84, 0.2]]) b.limb([[s * x, y, z], [s * x * 1.15, y - 0.1, z + 0.02], [s * x * 0.9, y - 0.2, z - 0.01]], [0.03, 0.03, 0.004], furry(0xc8e8d8, 0xffffff), { sides: 6, rings: 6 }); // 白胡子
      });
      b.limb([[0, 0.85, 0.37], [0, 0.72, 0.4], [0, 0.58, 0.36]], [0.036, 0.04, 0.004], furry(0xc8e8d8, 0xffffff), { sides: 7, rings: 7 });
      fir([0.03, 0.66, -0.13], 0.95, [-0.5, 0, -0.1]); fir([-0.1, 0.5, -0.24], 0.78, [-0.7, 0, 0.5]); fir([0.13, 0.47, -0.26], 0.7, [-0.7, 0, -0.5]);
      b.gem(0.055, light(mint, 0xffffff), [0, 0.62, 0.2], { s: [0.8, 1.5, 0.7] }); b.torus(0.075, 0.013, bark, [0, 0.62, 0.195], { r: [-0.2, 0, 0], s: [0.9, 1.3, 1] });
    });
    for (const a of [0.5, 1.5, 2.6, 3.7, 4.8, 5.8]) {
      const [x, z] = [Math.sin(a), Math.cos(a)];
      b.limb([[x * 0.33, 0, z * 0.33], [x * 0.43, 0.09, z * 0.43], [x * 0.4, 0.2, z * 0.4], [x * 0.33, 0.22, z * 0.35]], [0.026, 0.021, 0.014, 0.004], bark, { sides: 6, rings: 8 });
      crystal(b, [x * 0.4, 0.04, z * 0.4], 0.17, 0.034, { r: [z * 0.7, 0, -x * 0.7] }, FROST);
      flower(b, [x * 0.35, 0.24, z * 0.37], 0.05, cloth(0x8ad8ff, 0xf4fcff), light(mint, 0xffffff));
    }
    orbit(b, 8, 0.65, 0.5, -0.9, (i) => (i % 2 ? crystal(b, [0, -0.07, 0], 0.16, 0.032, {}, FROST) : leaf(b, [0, -0.06, 0], 0.16, 0.09, { ...light(0x3ac890, 0xe0fff4), glow: 0.5 }, { r: [0.4, 0, 0.6] })));
    rune(b, 0.34, 0.01, mint);
  },

  // 陨星法王 + 雷神：披星空长袍的老法师，身边转着浑天仪
  starmage(b) {
    const night = satin(0x140e4a, 0x4a36d8);
    const lilac = light(0xb89aff, 0xffffff);
    const goldStar = light(0xffc83a, 0xfff6c8);
    person(b, {
      robe: night, trim: gold(), belt: gold(), panel: flowGold(0xb8701a, 0xffd05a), pouch: false, hem: 0.3, pads: glossy(0x1c1460, 0x6a4af0), padStyle: { size: 1.12, layers: 3, spike: 2 }, cape: satin(0x0c0a34, 0x7a4aff), capeStyle: { edge: gold(), len: 0.62, width: 1.14 }, skin: 0xe0b8a8, face: { glow: 0xc8e8ff, brow: 0xf4f0ff, angry: true }, mouth: null,
      R: { at: [0.36, 0.55, 0.17], swing: 0.8, hold: () => item.staff(b, { len: 1.2, paint: gold(0x9a6a2a, 0xf0c060), top() { // 星杖
        b.torus(0.15, 0.018, gold(), [0, 0.14, 0], { arc: 4.9, r: [0, 0, -0.88] });
        b.group({ p: [0, 0.14, 0], swing: ['spin', 1.4] }, () => { star(b, 0.115, [0, 0, 0], goldStar); b.torus(0.125, 0.008, lilac, [0, 0, 0], { r: [Math.PI / 2, 0, 0] }); });
        for (const [x, y, r] of [[-0.2, 0.2, 0.9], [0.2, 0.22, -0.9], [0, 0.32, 0]]) bolt(b, [x, y, 0], 0.5, { r: [0, 0, r] }, 0xffe95a);
        for (const a of [0.8, 2.4, 4]) crystal(b, [Math.cos(a) * 0.03, -0.03, Math.sin(a) * 0.03], 0.11, 0.022, { r: [Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8] }, ice(0x8a5aff, 0xf0e0ff));
      } }) },
      L: { at: [-0.37, 0.64, 0.17], swing: 0.5, hold: () => b.group({ p: [-0.02, 0.18, 0], swing: ['bob', 0.04] }, () => { // 掌心的小星系
        b.ball(0.06, light(0xffe0a0, 0xffffff)); for (let i = 0; i < 14; i++) { const a = i * 0.72; const r = 0.07 + i * 0.0085; b.gem(0.017 - i * 0.0006, i % 3 ? lilac : goldStar, [Math.cos(a) * r, Math.sin(a) * r * 0.35, Math.sin(a) * r]); } bolt(b, [0, 0.05, 0], 0.5, {}, SPARK);
      }) },
      head() {
        hat.beard(b, 0xf0ecff, 1.75);
        hair.long(b, 0xf0ecff, true, 0xb8a8ff, 0.44);
        hat.wizard(b, satin(0x1a1258, 0x5a42f0), gold(), 0.2);
        for (const [x, y, z, r] of [[0.12, 1.03, 0.13, 0.036], [-0.11, 1.07, 0.11, 0.028], [0.03, 1.17, 0.075, 0.03], [-0.02, 1.0, 0.19, 0.024]]) star(b, r, [x, y, z], goldStar, { r: [-0.35, x * 3, 0] });
        b.group({ p: [0.2, 1.36, -0.2], swing: ['bob', 0.02] }, () => { star(b, 0.075, [0, 0, 0], goldStar); });
      },
    });
    for (const [x, y, z] of [[0.13, 0.2, 0.235], [-0.15, 0.14, 0.24], [0.2, 0.1, 0.2], [-0.2, 0.26, 0.15]]) star(b, 0.026, [x, y, z], goldStar, { r: [-0.35, x * 2.6, 0] }); // 袍子上的星
    // 浑天仪：三道斜环，方向各不相同
    gyro(b, 0.56, 0.62, 0.42, 0.8, gold(0xd8941e, 0xffe490), 0.013, () => ring(4, (x, y) => star(b, 0.05, [x * 0.56, y * 0.56, 0], goldStar)));
    gyro(b, 0.62, 0.62, -0.55, -1.1, lilac, 0.009, () => ring(3, (x, y) => b.gem(0.042, light(0xffffff), [x * 0.62, y * 0.62, 0])));
    // 背后一弯七星
    b.torus(0.46, 0.012, flowLight(0x8a6aff, 0xffffff), [0, 0.9, -0.3], { arc: Math.PI * 1.1, r: [0, 0, -0.16], seg: 34 });
    for (let i = 0; i < 7; i++) { const a = -0.1 + (i / 6) * (Math.PI + 0.2); star(b, i === 3 ? 0.105 : 0.066, [Math.cos(a) * 0.46, 0.9 + Math.sin(a) * 0.46, -0.3], goldStar, { r: [0, 0, a - Math.PI / 2] }); }
    orbit(b, 5, 0.7, 0.35, 1.5, (i) => (i % 2 ? bolt(b, [0, 0, 0], 0.8, {}, SPARK) : magma(b, 0.068, [0, 0, 0])));
    for (const [x, z] of [[0.38, 0.12], [-0.38, 0.05], [0.12, 0.4], [-0.2, -0.36]]) crystal(b, [x, 0, z], 0.2, 0.045, { r: [z * 0.6, 0, -x * 0.8] }, ice(0x7a4aff, 0xf0e0ff));
    rune(b, 0.34, 0.01, 0xb89aff);
  },

  // 陨星法王 + 森林之王：胸口跳着岩浆的老树，满树火叶
  lavatree(b) {
    const char = wood(0x2a1a18, 0x7a4630);
    const lava = light(0xff5a10, 0xffd850);
    const fire = { ...light(0xff4a12, 0xffd04a), glow: 0.6 };
    const amber = { ...light(0xe87a10, 0xfff0a0), glow: 0.55 };
    b.group({ swing: ['sway', 0.03, [0, 0.2, 0]] }, () => {
      b.lathe([[0.33, 0], [0.25, 0.07], [0.195, 0.2], [0.2, 0.36], [0.235, 0.52], [0.225, 0.66], [0.19, 0.8], [0.15, 0.92]], char, [0, 0, 0], { seg: 26, folds: [9, 0.16] });
      // 树身上的岩浆裂纹
      for (const [a, y, h] of [[0.55, 0.08, 0.3], [-0.6, 0.1, 0.26], [1.5, 0.16, 0.42], [-1.55, 0.2, 0.36], [2.6, 0.1, 0.5], [-2.5, 0.14, 0.5], [0.95, 0.5, 0.26], [-1.0, 0.48, 0.28]]) {
        const at = (k, turn) => { const v = y + h * k; const r = 0.215 + Math.max(0, 0.2 - v) * 0.45 + (v > 0.4 && v < 0.7 ? 0.018 : 0) - Math.max(0, v - 0.7) * 0.2; return [Math.sin(a + turn) * r, v, Math.cos(a + turn) * r]; };
        b.limb([at(0, 0), at(0.3, 0.13), at(0.55, -0.08), at(0.8, 0.1), at(1, 0)], [0.006, 0.019, 0.016, 0.014, 0.004], lava, { sides: 5, rings: 8 });
      }
      // 树心
      b.ball(0.1, lava, [0, 0.4, 0.155], { s: [1, 1.15, 0.7] });
      b.rock(0.07, light(0xfff0a0), [0, 0.4, 0.2]);
      sides((s) => { b.limb([[s * 0.03, 0.27, 0.2], [s * 0.115, 0.34, 0.215], [s * 0.115, 0.47, 0.215], [s * 0.03, 0.54, 0.225]], [0.018, 0.034, 0.032, 0.014], char, { sides: 7, rings: 8 }); b.limb([[s * 0.1, 0.4, 0.23], [s * 0.03, 0.42, 0.255]], [0.018, 0.006], char, { sides: 6 }); });
      // 脸：树皮眉骨、发光的眼、根须胡子
      sides((s) => {
        b.ball(0.044, light(0xffe07a, 0xffffff), [s * 0.078, 0.735, 0.198], { s: [1.15, 0.72, 0.6], r: [0, s * 0.3, s * 0.3] });
        b.limb([[s * 0.01, 0.755, 0.24], [s * 0.09, 0.79, 0.225], [s * 0.18, 0.84, 0.14]], [0.026, 0.036, 0.012], char, { sides: 7, rings: 7 });
        for (const [x, l] of [[0.03, 0.17], [0.075, 0.14], [0.12, 0.1]]) b.limb([[s * x, 0.66, 0.225 - x * 0.4], [s * x * 1.2, 0.6, 0.27 - x * 0.4], [s * x * 0.9, 0.66 - l, 0.25 - x * 0.3]], [0.026, 0.024, 0.004], wood(0x5a3424, 0xb87048), { sides: 6, rings: 6 });
      });
      b.limb([[0, 0.75, 0.215], [0, 0.71, 0.27], [0, 0.68, 0.235]], [0.024, 0.036, 0.024], char, { sides: 7 });
      // 手臂
      for (const s of [1, -1]) b.group({ swing: ['hit', s > 0 ? 1.0 : 0.5, [s * 0.2, 0.62, 0]] }, () => {
        b.limb([[s * 0.17, 0.62, 0.0], [s * 0.36, 0.56, 0.05], [s * 0.44, 0.7, 0.16]], [0.085, 0.07, 0.052], char, { sides: 9, rings: 9 });
        b.limb([[s * 0.24, 0.6, 0.06], [s * 0.36, 0.585, 0.105], [s * 0.42, 0.68, 0.19]], [0.006, 0.015, 0.006], lava, { sides: 5, rings: 6 });
        for (const [x, z] of [[-0.05, 0.03], [0.0, 0.07], [0.05, 0.03], [0.02, -0.04]]) b.limb([[s * 0.44, 0.7, 0.16], [s * 0.44 + x, 0.76, 0.16 + z], [s * 0.44 + x * 1.3, 0.84, 0.16 + z * 1.2]], [0.028, 0.022, 0.006], char, { sides: 6, rings: 5 });
        b.group({ p: [s * 0.44, 0.88, 0.17], swing: ['bob', 0.03] }, () => magma(b, s > 0 ? 0.085 : 0.065, [0, 0, 0]));
        leaf(b, [s * 0.33, 0.6, 0.02], 0.17, 0.09, fire, { r: [0.2, 0, -s * 0.8] });
      });
      // 树冠：几根枝，枝头满是火叶
      for (const [a, out, h] of [[0, 0.05, 0.42], [1.2, 0.26, 0.34], [-1.2, 0.26, 0.34], [2.4, 0.22, 0.4], [-2.4, 0.22, 0.4], [0.55, 0.2, 0.36], [-0.55, 0.2, 0.36]]) {
        const [x, z] = [Math.sin(a), Math.cos(a)];
        const end = [x * (out + 0.08), 0.88 + h, z * (out + 0.02) - 0.02];
        b.limb([[x * 0.08, 0.84, z * 0.08], [x * out * 0.8, 0.9 + h * 0.4, z * out * 0.6], end], [0.055, 0.036, 0.01], char, { sides: 7, rings: 8 });
        ring(6, (u, v, i) => leaf(b, [end[0] + u * 0.035, end[1] - 0.07 + (i % 2) * 0.05, end[2] + v * 0.035], 0.2, 0.11, i % 2 ? fire : amber, { r: [v * 1.0, 0, -u * 1.0] }));
        ring(4, (u, v) => leaf(b, [end[0] * 0.78 + u * 0.03, end[1] - 0.17, end[2] * 0.78 + v * 0.03], 0.17, 0.1, fire, { r: [v * 1.4, 0, -u * 1.4] }), 0.5);
        b.group({ p: [end[0], end[1], end[2]] }, () => item.flame(b, 0.62));
      }
      b.torus(0.172, 0.024, gold(), [0, 0.88, 0], { r: [Math.PI / 2, 0, 0] });
      ring(8, (x, z, i, a) => b.cone(0.034, i % 2 ? 0.1 : 0.15, gold(), [x * 0.175, 0.88, z * 0.175], { r: [z * 0.25, 0, -x * 0.25], seg: 5 }), Math.PI / 2);
      b.gem(0.036, light(0xff5a2a, 0xffffff), [0, 0.92, 0.195], { s: [0.8, 1.4, 0.7] });
    });
    // 盘在地上的根
    for (const a of [0.3, 1.1, 2.0, 2.9, 3.8, 4.7, 5.6]) { const [x, z] = [Math.sin(a), Math.cos(a)]; const [u, v] = [Math.sin(a + 0.35), Math.cos(a + 0.35)]; b.limb([[x * 0.2, 0.12, z * 0.2], [x * 0.36, 0.05, z * 0.36], [u * 0.45, 0.03, v * 0.45]], [0.075, 0.05, 0.012], char, { sides: 8, rings: 7 }); b.limb([[x * 0.24, 0.13, z * 0.24], [x * 0.36, 0.095, z * 0.36], [u * 0.42, 0.055, v * 0.42]], [0.004, 0.014, 0.004], lava, { sides: 5, rings: 5 }); }
    for (const [x, z, r] of [[0.36, 0.26, 0.07], [-0.38, 0.22, 0.085], [0.05, 0.44, 0.05]]) { b.rock(r, stone(0x2c1c1a, 0x6a3c2c), [x, 0.03, z]); b.group({ p: [x, 0.05, z] }, () => item.flame(b, r * 7)); }
    orbit(b, 8, 0.68, 0.45, 1.1, (i) => (i % 2 ? magma(b, 0.055, [0, 0, 0]) : leaf(b, [0, -0.06, 0], 0.17, 0.095, fire, { r: [0.4, 0, 0.6] })));
    rune(b, 0.36, 0.01, 0xff9a3a);
  },

  // 雷神 + 森林之王：顶着闪电长角的神鹿
  thunderstag(b) {
    const coat = skin(0xe2c07a, 0xfffcf0);
    const mane = furry(0x3a9a5a, 0xd0ff9a);
    const hoof = gold(0xb87a1e, 0xffd86a);
    const green = cloth(0x2f8a34, 0xa0ec6a);
    const amberBolt = 0xffe95a;
    b.group({ s: 1.2 }, () => {
      b.limb([[0, 0.5, -0.3], [0, 0.55, -0.06], [0, 0.54, 0.16]], [0.165, 0.18, 0.185], coat, { sides: 16, rings: 10 });
      b.limb([[0, 0.56, 0.12], [0, 0.75, 0.24], [0, 0.92, 0.26]], [0.17, 0.12, 0.1], coat, { sides: 13, rings: 9 });
      // 头
      b.group({ p: [0, -0.34, -0.09], s: 1.34, swing: ['hit', -0.35, [0, 0.8, 0.22]] }, () => {
        b.ball(0.092, coat, [0, 0.985, 0.29], { s: [0.95, 0.95, 1.05] });
        b.limb([[0, 0.975, 0.33], [0, 0.935, 0.43], [0, 0.915, 0.485]], [0.075, 0.052, 0.042], coat, { sides: 11, rings: 7 });
        b.ball(0.025, glossy(0x2a1a1c, 0x5a3a3c), [0, 0.925, 0.522], { s: [1.2, 0.8, 0.7] });
        b.limb([[0, 0.895, 0.4], [0, 0.878, 0.47]], [0.034, 0.022], furry(0xf0e0c0, 0xffffff), { sides: 8 });
        sides((s) => {
          b.ball(0.023, light(0x8af0ff, 0xffffff), [s * 0.072, 0.995, 0.345], { s: [0.6, 1.05, 1.15] });
          b.limb([[s * 0.045, 1.035, 0.36], [s * 0.085, 1.035, 0.31]], [0.012, 0.008], coat, { sides: 6 });
          b.limb([[s * 0.075, 1.03, 0.24], [s * 0.17, 1.07, 0.2], [s * 0.22, 1.045, 0.18]], [0.03, 0.036, 0.004], coat, { sides: 7, rings: 6, s: [1, 1, 1] });
          antler(b, s, { p: [s * 0.045, 1.06, 0.25], size: 0.66, paint: { ...light(0x2f94ff, 0xd8f8ff), glow: 0.8 }, tip: (q, i) => { bolt(b, [q[0], q[1] - 0.02, q[2]], i % 2 ? 0.34 : 0.44, { r: [0, 0, -s * (0.25 + i * 0.12)] }, i % 2 ? amberBolt : SPARK); if (i === 0 || i === 4) leaf(b, q, 0.11, 0.065, green, { r: [0.3, 0, s * 0.8] }); } });
        });
        b.torus(0.088, 0.013, gold(), [0, 1.045, 0.27], { r: [Math.PI / 2 - 0.5, 0, 0] });
        b.gem(0.034, light(amberBolt, 0xffffff), [0, 1.06, 0.365], { s: [0.8, 1.5, 0.7] });
      });
      // 颈上的叶鬃和花环
      for (let i = 0; i < 6; i++) { const [y, z] = [0.6 + i * 0.072, 0.02 + i * 0.026]; sides((s) => b.limb([[s * 0.04, y + 0.03, z + 0.03], [s * 0.13, y + 0.02, z + 0.02], [s * 0.18, y - 0.1, z + 0.03]], [0.042, 0.046, 0.004], mane, { sides: 6, rings: 6 })); b.limb([[0, y + 0.04, z + 0.05], [0, y + 0.08, z - 0.05], [0, y + 0.02, z - 0.13]], [0.04, 0.034, 0.004], mane, { sides: 6, rings: 6 }); }
      ring(11, (x, z, i) => { const p = [x * 0.178, 0.65 + z * -0.055, 0.17 + z * 0.165]; if (i % 2) flower(b, [p[0], p[1], p[2] + 0.02], 0.045, i % 4 === 1 ? cloth(0xffe07a, 0xfffbe0) : cloth(0x6ac8ff, 0xf0fcff), light(amberBolt, 0xffffff), { r: [0, x * 1.2, 0] }); else leaf(b, p, 0.12, 0.08, green, { r: [0.8, 0, -x * 1.6] }); });
      // 胸前的雷纹金牌
      b.cyl(0.085, 0.085, 0.026, gold(), [0, 0.52, 0.345], { r: [Math.PI / 2 - 0.2, 0, 0], seg: 14 }); bolt(b, [0, 0.475, 0.366], 0.44, {}, SPARK);
      // 金肩甲和发光的雷纹
      sides((s) => {
        b.group({ p: [s * 0.03, -0.02, 0.13] }, () => pauldron(b, s, 0.13, gold(0xd8941e, 0xffe08a), light(SPARK), { size: 1.05, layers: 3, spike: 2 }));
        b.limb([[s * 0.16, 0.62, 0.02], [s * 0.185, 0.54, -0.2], [s * 0.15, 0.46, -0.36]], [0.006, 0.013, 0.005], light(SPARK), { sides: 5, rings: 7 });
        b.limb([[s * 0.17, 0.47, 0.06], [s * 0.19, 0.44, -0.12], [s * 0.17, 0.5, -0.3]], [0.005, 0.01, 0.004], light(SPARK), { sides: 5, rings: 7 });
      });
      // 背上的披鞍
      b.lathe([[0.225, -0.13], [0.218, -0.04], [0.13, 0.05], [0, 0.065]], satin(0x1a6a4a, 0x5ae0a0), [0, 0.67, -0.1], { seg: 26, folds: [8, 0.08], s: [0.9, 1, 1.05], double: true });
      b.lathe([[0.233, -0.136], [0.227, -0.108]], gold(), [0, 0.67, -0.1], { seg: 26, folds: [8, 0.08], s: [0.9, 1, 1.05], double: true });
      sides((s) => {
        bolt(b, [s * 0.212, 0.54, -0.1], 0.55, { r: [0, s * Math.PI / 2, 0.15] }, amberBolt);
        for (const [z, root, knee, foot] of [[1, [0.09, 0.5, 0.15], [0.115, 0.29, 0.17], [0.11, 0.04, 0.14]], [-1, [0.095, 0.5, -0.27], [0.13, 0.31, -0.22], [0.115, 0.04, -0.31]]]) {
          b.limb([root, knee, foot].map(([x, y, q]) => [s * x, y, q]), [z > 0 ? 0.092 : 0.112, 0.056, 0.042], coat, { sides: 9, rings: 9 });
          b.cyl(0.06, 0.045, 0.07, hoof, [s * foot[0], 0.034, foot[2] + 0.006], { seg: 9 });
          b.torus(0.055, 0.016, gold(), [s * foot[0], 0.108, foot[2]], { r: [Math.PI / 2, 0, 0] });
          b.torus(0.075, 0.007, light(SPARK), [s * foot[0], 0.03, foot[2]], { r: [Math.PI / 2, 0, 0] });
          leaf(b, [s * (foot[0] + 0.03), 0.11, foot[2] - 0.02], 0.09, 0.055, green, { r: [-0.4, 0, -s * 0.9] });
        }
      });
      b.group({ swing: ['sway', 0.4, [0, 0.55, -0.38]] }, () => { b.limb([[0, 0.58, -0.4], [0, 0.63, -0.5], [0, 0.55, -0.6]], [0.04, 0.062, 0.005], mane, { sides: 8, rings: 7 }); bolt(b, [0, 0.62, -0.52], 0.5, { r: [0.9, 0, 0] }, SPARK); });
    });
    for (const a of [0.9, 2.2, 4.1, 5.4]) { const [x, z] = [Math.sin(a), Math.cos(a)]; b.limb([[x * 0.35, 0, z * 0.35], [x * 0.43, 0.1, z * 0.43], [x * 0.38, 0.22, z * 0.38], [x * 0.31, 0.22, z * 0.33]], [0.024, 0.02, 0.013, 0.004], wood(0x3a7a34, 0x8ad05a), { sides: 6, rings: 8 }); leaf(b, [x * 0.42, 0.1, z * 0.42], 0.13, 0.08, green, { r: [0.5, a, 0.6] }); b.gem(0.03, light(amberBolt, 0xffffff), [x * 0.32, 0.25, z * 0.34], { s: [0.8, 1.4, 0.8] }); }
    orbit(b, 6, 0.68, 0.45, 1.6, (i) => (i % 2 ? bolt(b, [0, 0, 0], 0.85, {}, SPARK) : b.group({}, () => { b.gem(0.05, light(0x9aff6a, 0xffffff), [0, 0, 0], { s: [0.8, 1.3, 0.8] }); b.torus(0.07, 0.006, light(amberBolt), [0, 0, 0], { r: [1.2, 0.3, 0] }); })));
    rune(b, 0.36, 0.01, 0x9affc8);
  },
};
