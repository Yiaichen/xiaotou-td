// 单位模型共用的零件：金币、水晶、闪电、翅膀、花叶、龙、鸟。units.js 和 hidden.js 用它们拼。
import { bone, cloth, gold, ice, light, stone } from './sculpt.js';
import { item, pauldron } from './people.js';

export const TAU = Math.PI * 2;
export const ring = (n, fn, off = 0) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + off; fn(Math.cos(a), Math.sin(a), i, a); } };
export const sides = (fn) => { fn(-1); fn(1); };
export const orbit = (b, n, r, y, speed, fn) => b.group({ swing: ['spin', speed] }, () => ring(n, (x, z, i, a) => b.group({ p: [x * r, y + (i % 2) * 0.09, z * r], r: [0, -a, 0] }, () => fn(i))));
// 金币：有外圈和中间的方印；小的只做一面，省面数
export const coin = (b, p, r = 0.05, o = {}) => b.group({ p, r: o.r }, () => {
  b.cyl(r, r, r * 0.34, gold(0xe8961e, 0xffc53a), [0, 0, 0], { seg: r > 0.055 ? 18 : 11 });
  if (r <= 0.055) { b.block(r * 0.6, r * 0.42, r * 0.6, gold(0xffd45a, 0xfff0a8), [0, 0, 0], { r: [0, 0.78, 0], round: 0.001 }); return; }
  sides((s) => { b.torus(r * 0.84, r * 0.09, gold(0xffd45a, 0xfff0a8), [0, s * r * 0.17, 0], { r: [Math.PI / 2, 0, 0] }); b.block(r * 0.5, r * 0.08, r * 0.5, gold(0xffd45a, 0xfff0a8), [0, s * r * 0.18, 0], { r: [0, 0.78, 0] }); });
});
export const pile = (b, at, n, r = 0.045) => { for (let i = 0; i < n; i++) coin(b, [at[0] + Math.cos(i * 2.4) * 0.028 * Math.sqrt(i), at[1] + i * 0.009, at[2] + Math.sin(i * 2.4) * 0.028 * Math.sqrt(i)], r, { r: [Math.sin(i * 3) * 0.3, 0, Math.cos(i * 5) * 0.3] }); };

// ---- 常用零件 ----
export const crystal = (b, p, h, r = 0.05, o = {}, paint = ice(0x4fb4f0, 0xe6fbff)) => b.lathe([[0, 0], [r * 0.8, 0], [r, h * 0.3], [r * 0.75, h * 0.72], [0, h]], paint, p, { sharp: true, seg: 6, ...o });
export const bolt = (b, p, s = 1, o = {}, c = 0xffe95a) => b.plate([[-0.02, 0.24], [0.075, 0.24], [0.03, 0.13], [0.085, 0.13], [-0.035, -0.06], [0.0, 0.08], [-0.055, 0.08]], 0.012, typeof c === 'object' ? c : { ...light(c, 0xfff8c8), glow: 0.92 }, p, { s, bevel: 0.006, ...o });
export const horn = (b, s, [x, y, z], w, paint, up = 1) => b.limb([[s * x, y, z], [s * (x + w * 0.62), y + w * 0.18, z - w * 0.05], [s * (x + w * 0.72), y + w * 0.9 * up, z + w * 0.12]], [w * 0.24, w * 0.2, w * 0.02], paint, { rings: 9, sides: 8 });
export const plume = (b, paint, pts, w = 0.05) => b.limb(pts, pts.map((_, i) => (i === 0 ? w * 0.35 : i === pts.length - 1 ? 0.005 : w)), paint, { s: [1, 1, 1], rings: 10, sides: 7 });
// 翅膀：feather 一层层羽毛，否则是蝠翼
export const wing = (b, side, paint, { p = [0.1, 0.55, -0.12], size = 1, feather = false, amp = 0.3, tilt = 0.4, tip, spar } = {}) => {
  b.group({ p: [side * p[0], p[1], p[2]], r: [0, side * tilt, 0], s: [side * size, size, size], swing: ['flap', side * amp] }, () => {
    if (feather) {
      b.limb([[0, 0, 0], [0.16, 0.17, 0], [0.34, 0.24, 0]], [0.035, 0.04, 0.02], tip ?? paint, { sides: 7, rings: 6 });
      for (let i = 0; i < 7; i++) { const k = i / 6; b.limb([[0.32 - k * 0.27, 0.23 - k * 0.19, 0], [0.47 - k * 0.3, 0.2 - k * 0.24, -0.02], [0.62 - k * 0.42, 0.22 - k * 0.52, -0.04]], [0.03, 0.05, 0.006], paint, { sides: 6, rings: 6 }); }
      for (let i = 0; i < 5; i++) { const k = i / 4; b.limb([[0.27 - k * 0.22, 0.22 - k * 0.16, 0.022], [0.38 - k * 0.24, 0.11 - k * 0.16, 0.026]], [0.038, 0.012], tip ?? paint, { sides: 6, rings: 4 }); }
    } else {
      b.plate([[0, 0.02], [0.2, 0.25], [0.56, 0.36], [0.46, 0.14], [0.53, -0.06], [0.35, -0.03], [0.28, -0.22], [0.15, -0.09], [0, -0.14]], 0.01, paint, [0, 0, 0], { bevel: 0.007 });
      const rib = spar ?? paint;
      b.limb([[0, 0, 0], [0.1, 0.16, 0.014], [0.2, 0.25, 0.014], [0.57, 0.37, 0.014]], [0.034, 0.03, 0.03, 0.007], rib, { sides: 7, rings: 9 });
      for (const q of [[0.46, 0.14], [0.53, -0.06], [0.28, -0.22]]) b.limb([[0.2, 0.24, 0.014], [(0.2 + q[0]) / 2 + 0.03, (0.24 + q[1]) / 2 + 0.03, 0.018], [q[0], q[1], 0.014]], [0.018, 0.014, 0.005], rib, { sides: 6, rings: 6 });
      b.cone(0.022, 0.08, bone(), [0.2, 0.25, 0.01], { r: [0, 0, 0.35], seg: 6 });
    }
  });
};
export const magma = (b, r, p) => { // 裂开的熔岩石，拖着火尾
  b.rock(r, stone(0x2c1c1a, 0x6a3c2c), p);
  b.rock(r * 0.94, light(0xff6a1a, 0xffc43a), p, { r: [0.5, 0.6, 0.2] });
  b.group({ p: [p[0], p[1] + r * 0.45, p[2]], s: r * 7.5 }, () => item.flame(b, 1, 0xffe27a, 0xff5a12));
};
export const hoop = (b, r = 0.13, n = 6) => { b.torus(r, 0.017, gold(), [0, r, 0]); ring(n, (x, y) => b.group({ p: [x * r, r + y * r, 0] }, () => item.flame(b, 0.4))); };
export const rune = (b, r, y, c) => { b.torus(r, 0.009, light(c), [0, y, 0], { r: [Math.PI / 2, 0, 0] }); ring(6, (x, z) => b.gem(0.02, light(c), [x * r, y + 0.012, z * r], { s: [1, 1.6, 1] })); };

// ---- 森林阵营的零件 ----
// 叶子、花瓣：中间一道棱的薄片
export const leaf = (b, p, len, w, paint, o = {}) => b.lathe([[0, 0], [w * 0.5, len * 0.36], [w * 0.36, len * 0.72], [0, len]], paint, p, { sharp: true, seg: 4, r: o.r, s: [1, 1, 0.2] });
export const flower = (b, p, r, petal, core = light(0xffd84a, 0xfff6c0), o = {}) => b.group({ p, r: o.r, s: o.s }, () => { // 花心朝 +z
  ring(o.n ?? 5, (x, y, i, a) => (r > 0.06 ? b.ball(r * 0.52, petal, [x * r * 0.68, y * r * 0.68, 0], { s: [1, 1, 0.42] }) : b.gem(r * 0.66, petal, [x * r * 0.66, y * r * 0.66, 0], { s: [1.1, 0.92, 0.42], r: [0, 0, a] })), 0.3);
  if (r > 0.06) b.ball(r * 0.36, core, [0, 0, r * 0.16], { s: [1, 1, 0.7] }); else b.gem(r * 0.44, core, [0, 0, r * 0.16], { s: [1, 1, 0.7] });
});
export const shroom = (b, p, s, paint, dot = cloth(0xfff6e4, 0xffffff)) => b.group({ p, s }, () => { // 小蘑菇
  b.lathe([[0.03, 0], [0.024, 0.05], [0.028, 0.1]], cloth(0xe8d8b8, 0xfff6e0), [0, 0, 0], { seg: 8 });
  b.lathe([[0, 0.08], [0.06, 0.085], [0.085, 0.1], [0.075, 0.14], [0.04, 0.17], [0, 0.178]], paint, [0, 0, 0], { seg: 12 });
  for (const [a, y, q] of [[0.5, 0.145, 0.062], [2.4, 0.15, 0.058], [4.3, 0.14, 0.066]]) b.ball(0.015, dot, [Math.sin(a) * q, y, Math.cos(a) * q], { s: [1, 0.7, 1] });
});
// 蝴蝶翅膀：上下两片，里面一层浅色花纹
export const flutter = (b, side, outer, inner, { p = [0.05, 0.56, -0.1], size = 1, amp = 0.45, tilt = 0.45, gem } = {}) => b.group({ p: [side * p[0], p[1], p[2]], r: [0, side * tilt, 0], s: [side * size, size, size], swing: ['flap', side * amp] }, () => {
  const up = [[0, 0], [0.07, 0.17], [0.22, 0.36], [0.42, 0.42], [0.52, 0.33], [0.48, 0.16], [0.32, 0.03], [0.12, -0.03]];
  const down = [[0, -0.02], [0.14, -0.03], [0.32, -0.07], [0.38, -0.19], [0.3, -0.33], [0.17, -0.34], [0.06, -0.19]];
  const small = (pts, cx, cy) => pts.map(([x, y]) => [cx + (x - cx) * 0.62, cy + (y - cy) * 0.62]);
  b.plate(up, 0.008, outer, [0, 0, 0], { bevel: 0.007 }); b.plate(small(up, 0.28, 0.19), 0.02, inner, [0, 0, 0], { bevel: 0.006 });
  b.plate(down, 0.008, outer, [0, 0, -0.012], { bevel: 0.007 }); b.plate(small(down, 0.21, -0.17), 0.02, inner, [0, 0, -0.012], { bevel: 0.006 });
  b.limb([[0, 0, 0.012], [0.2, 0.2, 0.014], [0.43, 0.34, 0.012]], [0.016, 0.01, 0.003], outer, { sides: 5, rings: 6 });
  for (const [x, y, r] of [[0.43, 0.29, 0.026], [0.45, 0.21, 0.018], [0.31, -0.24, 0.02]]) b.ball(r, gem ?? inner, [x, y, 0.008], { s: [1, 1, 0.5] });
});

// 龙头：头心在 (0, 1, 0.15)，朝 +z
export function dragonHead(b, { age = 1, hide, belly, horn: spike, eye }) {
  b.ball(0.165, hide, [0, 1.0, 0.15], { s: [1, 0.9, 1.05] });
  b.limb([[0, 0.975, 0.24], [0, 0.955, 0.37], [0, 0.945, 0.44]], [0.12, 0.088, 0.066], hide, { sides: 12, s: [1.08, 1, 1] });
  b.group({ swing: ['hit', 0.32, [0, 0.91, 0.18]] }, () => { b.limb([[0, 0.885, 0.2], [0, 0.862, 0.4]], [0.085, 0.052], belly, { sides: 10 }); b.limb([[0, 0.9, 0.24], [0, 0.888, 0.41]], [0.05, 0.03], cloth(0xc8383a), { sides: 6, rings: 3 }); });
  for (let i = 0; i < 4; i++) sides((s) => b.cone(0.012, 0.036, bone(0xffffff, 0xffffff), [s * (0.075 - i * 0.012), 0.918 - i * 0.004, 0.3 + i * 0.045], { r: [Math.PI, 0, 0], seg: 5 }));
  sides((s) => {
    b.ball(0.014, cloth(0x1a1014), [s * 0.036, 0.997, 0.488]);
    b.ball(0.047, { ...light(eye), glow: 0.9 }, [s * 0.1, 1.035, 0.264], { s: [0.7, 1, 1] });
    b.ball(0.019, { c: 0x120e14, metal: 0, gloss: 1, glow: 0 }, [s * 0.124, 1.035, 0.294], { s: [0.6, 1.7, 1] });
    b.limb([[s * 0.05, 1.075, 0.33], [s * 0.115, 1.105, 0.27], [s * 0.155, 1.085, 0.17]], [0.02, 0.034, 0.016], hide, { sides: 7, rings: 7 });
    b.limb([[s * 0.07, 1.09, 0.12], [s * (0.15 + age * 0.03), 1.17 + age * 0.06, 0.0], [s * (0.15 + age * 0.08), 1.2 + age * 0.17, -0.06 - age * 0.12]], [0.04, 0.034, 0.005], spike, { rings: 9 });
    b.limb([[s * 0.14, 1.0, 0.08], [s * 0.25, 1.03, -0.02]], [0.036, 0.005], spike, { sides: 7 });
    if (age > 0.4) b.limb([[s * 0.13, 0.93, 0.12], [s * 0.21, 0.9, 0.02]], [0.03, 0.005], spike, { sides: 6 });
  });
}
// 龙。age 0 幼龙 … 1 成年
export function dragon(b, o) {
  const { age = 1, hide, belly, horn: spike, plate } = o;
  const h = 1.16 - age * 0.16; // 小时候头大
  b.limb([[0, 0.3, -0.18], [0, 0.42, -0.02], [0, 0.6, 0.08]], [0.2, 0.235, 0.15], hide, { sides: 16, rings: 11 });
  for (let i = 0; i < 6; i++) b.limb([[-0.1 + i * 0.006, 0.25 + i * 0.062, 0.135 + Math.sin(i * 0.6) * 0.03], [0, 0.235 + i * 0.062, 0.2 + Math.sin(i * 0.55) * 0.045], [0.1 - i * 0.006, 0.25 + i * 0.062, 0.135 + Math.sin(i * 0.6) * 0.03]], [0.026, 0.04, 0.026], belly, { sides: 7, rings: 6 });
  b.limb([[0, 0.58, 0.06], [0, 0.78, 0.04], [0, 0.95, 0.12]], [0.14, 0.105, 0.11], hide, { sides: 14 });
  for (let i = 0; i < 3; i++) b.limb([[-0.07, 0.66 + i * 0.075, 0.1], [0, 0.65 + i * 0.075, 0.155 - i * 0.012], [0.07, 0.66 + i * 0.075, 0.1]], [0.02, 0.034, 0.02], belly, { sides: 6, rings: 6 });
  b.group({ p: [0, 1.0 - h, 0.15 - 0.15 * h], s: h }, () => dragonHead(b, o));
  sides((s) => {
    b.limb([[s * 0.15, 0.3, -0.12], [s * 0.25, 0.22, 0.02], [s * 0.22, 0.05, 0.03]], [0.115, 0.095, 0.058], hide, { rings: 8 });
    b.ball(0.08, hide, [s * 0.22, 0.045, 0.09], { s: [1, 0.6, 1.4] });
    for (const x of [-0.045, 0, 0.045]) b.cone(0.018, 0.07, spike, [s * 0.22 + x, 0.03, 0.18], { r: [Math.PI / 2 + 0.2, 0, 0], seg: 6 });
    b.limb([[s * 0.15, 0.55, 0.1], [s * 0.25, 0.46, 0.2], [s * 0.18, 0.42, 0.3]], [0.052, 0.042, 0.03], hide, { rings: 6 });
    for (const x of [-0.02, 0.005, 0.03]) b.cone(0.012, 0.045, spike, [s * (0.18 + x), 0.41, 0.32], { r: [Math.PI / 2 + 0.5, 0, 0], seg: 5 });
    wing(b, s, o.wing, { p: [0.12, 0.66, -0.06], size: 0.72 + age * 0.5, amp: 0.3, tilt: 0.4, spar: hide });
    if (plate) b.group({ p: [0, -0.02, 0.05] }, () => pauldron(b, s, 0.16, plate, gold(), { size: 0.95, layers: 2, spike: 1 }));
  });
  b.limb([[0, 0.25, -0.24], [0.12, 0.12, -0.42], [0.34, 0.09, -0.4], [0.46, 0.14, -0.22]], [0.14, 0.09, 0.055, 0.015], hide, { rings: 14, sides: 11 });
  b.gem(0.06, spike, [0.47, 0.16, -0.18], { s: [0.6, 1.3, 1.1] });
  for (const [y, z, q] of [[1.13, 0.05, 0.1], [0.99, -0.06, 0.12], [0.86, -0.075, 0.13], [0.73, -0.085, 0.14], [0.6, -0.11, 0.15], [0.48, -0.19, 0.14], [0.36, -0.3, 0.12]]) b.cone(0.036, q * (0.7 + age * 0.55), spike, [0, y, z], { r: [-0.9, 0, 0], seg: 6 });
}
export const bird = (b, p, paint, beak, eye, s = 1) => b.group({ p, s }, () => { // 停在肩上的鸟
  b.limb([[0, 0, -0.07], [0, 0.05, 0.0], [0, 0.12, 0.02]], [0.03, 0.055, 0.04], paint, { sides: 9, rings: 7 });
  b.ball(0.043, paint, [0, 0.145, 0.03]);
  b.cone(0.016, 0.05, beak, [0, 0.14, 0.06], { r: [Math.PI / 2 + 0.3, 0, 0], seg: 6 });
  sides((q) => { b.ball(0.012, light(eye), [q * 0.026, 0.155, 0.056]); b.limb([[q * 0.045, 0.09, 0.0], [q * 0.06, 0.04, -0.05], [q * 0.03, -0.02, -0.13]], [0.02, 0.034, 0.006], paint, { sides: 6, rings: 5 }); });
  b.limb([[0, 0.0, -0.06], [0, -0.03, -0.17]], [0.03, 0.022], paint, { sides: 6, rings: 3 });
});
