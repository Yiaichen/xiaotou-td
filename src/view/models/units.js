// 26 个单位的模型。每个单位一个函数，lv 是等级（0 起），每级形态都不同：衣甲、武器、头饰逐级变华丽。
// 人物脚底在 y=0、面朝 +z；底座在 sculptUnit 里统一加。
import { UNITS, maxLevel } from '../../core/units.js';
import { Sculpt, bone, cloth, flowGold, flowLight, furry, glossy, gold, ice, leather, light, satin, scaly, skin, steel, stone, wood } from './sculpt.js';
import { atHead, cape, face, hair, hat, item, pauldron, person } from './people.js';

const TAU = Math.PI * 2;
const ring = (n, fn, off = 0) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + off; fn(Math.cos(a), Math.sin(a), i, a); } };
const sides = (fn) => { fn(-1); fn(1); };
const orbit = (b, n, r, y, speed, fn) => b.group({ swing: ['spin', speed] }, () => ring(n, (x, z, i, a) => b.group({ p: [x * r, y + (i % 2) * 0.09, z * r], r: [0, -a, 0] }, () => fn(i))));
// 金币：有外圈和中间的方印；小的只做一面，省面数
const coin = (b, p, r = 0.05, o = {}) => b.group({ p, r: o.r }, () => {
  b.cyl(r, r, r * 0.34, gold(0xe8961e, 0xffc53a), [0, 0, 0], { seg: r > 0.055 ? 18 : 11 });
  if (r <= 0.055) { b.block(r * 0.6, r * 0.42, r * 0.6, gold(0xffd45a, 0xfff0a8), [0, 0, 0], { r: [0, 0.78, 0], round: 0.001 }); return; }
  sides((s) => { b.torus(r * 0.84, r * 0.09, gold(0xffd45a, 0xfff0a8), [0, s * r * 0.17, 0], { r: [Math.PI / 2, 0, 0] }); b.block(r * 0.5, r * 0.08, r * 0.5, gold(0xffd45a, 0xfff0a8), [0, s * r * 0.18, 0], { r: [0, 0.78, 0] }); });
});
const pile = (b, at, n, r = 0.045) => { for (let i = 0; i < n; i++) coin(b, [at[0] + Math.cos(i * 2.4) * 0.028 * Math.sqrt(i), at[1] + i * 0.009, at[2] + Math.sin(i * 2.4) * 0.028 * Math.sqrt(i)], r, { r: [Math.sin(i * 3) * 0.3, 0, Math.cos(i * 5) * 0.3] }); };

// ---- 常用零件 ----
const crystal = (b, p, h, r = 0.05, o = {}, paint = ice(0x4fb4f0, 0xe6fbff)) => b.lathe([[0, 0], [r * 0.8, 0], [r, h * 0.3], [r * 0.75, h * 0.72], [0, h]], paint, p, { sharp: true, seg: 6, ...o });
const bolt = (b, p, s = 1, o = {}, c = 0xffe95a) => b.plate([[-0.02, 0.24], [0.075, 0.24], [0.03, 0.13], [0.085, 0.13], [-0.035, -0.06], [0.0, 0.08], [-0.055, 0.08]], 0.012, typeof c === 'object' ? c : { ...light(c, 0xfff8c8), glow: 0.92 }, p, { s, bevel: 0.006, ...o });
const horn = (b, s, [x, y, z], w, paint, up = 1) => b.limb([[s * x, y, z], [s * (x + w * 0.62), y + w * 0.18, z - w * 0.05], [s * (x + w * 0.72), y + w * 0.9 * up, z + w * 0.12]], [w * 0.24, w * 0.2, w * 0.02], paint, { rings: 9, sides: 8 });
const plume = (b, paint, pts, w = 0.05) => b.limb(pts, pts.map((_, i) => (i === 0 ? w * 0.35 : i === pts.length - 1 ? 0.005 : w)), paint, { s: [1, 1, 1], rings: 10, sides: 7 });
// 翅膀：feather 一层层羽毛，否则是蝠翼
const wing = (b, side, paint, { p = [0.1, 0.55, -0.12], size = 1, feather = false, amp = 0.3, tilt = 0.4, tip, spar } = {}) => {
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
const magma = (b, r, p) => { // 裂开的熔岩石，拖着火尾
  b.rock(r, stone(0x2c1c1a, 0x6a3c2c), p);
  b.rock(r * 0.94, light(0xff6a1a, 0xffc43a), p, { r: [0.5, 0.6, 0.2] });
  b.group({ p: [p[0], p[1] + r * 0.45, p[2]], s: r * 7.5 }, () => item.flame(b, 1, 0xffe27a, 0xff5a12));
};
const hoop = (b, r = 0.13, n = 6) => { b.torus(r, 0.017, gold(), [0, r, 0]); ring(n, (x, y) => b.group({ p: [x * r, r + y * r, 0] }, () => item.flame(b, 0.4))); };
const rune = (b, r, y, c) => { b.torus(r, 0.009, light(c), [0, y, 0], { r: [Math.PI / 2, 0, 0] }); ring(6, (x, z) => b.gem(0.02, light(c), [x * r, y + 0.012, z * r], { s: [1, 1.6, 1] })); };

// ---- 森林阵营的零件 ----
// 叶子、花瓣：中间一道棱的薄片
const leaf = (b, p, len, w, paint, o = {}) => b.lathe([[0, 0], [w * 0.5, len * 0.36], [w * 0.36, len * 0.72], [0, len]], paint, p, { sharp: true, seg: 4, r: o.r, s: [1, 1, 0.2] });
const flower = (b, p, r, petal, core = light(0xffd84a, 0xfff6c0), o = {}) => b.group({ p, r: o.r, s: o.s }, () => { // 花心朝 +z
  ring(o.n ?? 5, (x, y, i, a) => (r > 0.06 ? b.ball(r * 0.52, petal, [x * r * 0.68, y * r * 0.68, 0], { s: [1, 1, 0.42] }) : b.gem(r * 0.66, petal, [x * r * 0.66, y * r * 0.66, 0], { s: [1.1, 0.92, 0.42], r: [0, 0, a] })), 0.3);
  if (r > 0.06) b.ball(r * 0.36, core, [0, 0, r * 0.16], { s: [1, 1, 0.7] }); else b.gem(r * 0.44, core, [0, 0, r * 0.16], { s: [1, 1, 0.7] });
});
const shroom = (b, p, s, paint, dot = cloth(0xfff6e4, 0xffffff)) => b.group({ p, s }, () => { // 小蘑菇
  b.lathe([[0.03, 0], [0.024, 0.05], [0.028, 0.1]], cloth(0xe8d8b8, 0xfff6e0), [0, 0, 0], { seg: 8 });
  b.lathe([[0, 0.08], [0.06, 0.085], [0.085, 0.1], [0.075, 0.14], [0.04, 0.17], [0, 0.178]], paint, [0, 0, 0], { seg: 12 });
  for (const [a, y, q] of [[0.5, 0.145, 0.062], [2.4, 0.15, 0.058], [4.3, 0.14, 0.066]]) b.ball(0.015, dot, [Math.sin(a) * q, y, Math.cos(a) * q], { s: [1, 0.7, 1] });
});
// 蝴蝶翅膀：上下两片，里面一层浅色花纹
const flutter = (b, side, outer, inner, { p = [0.05, 0.56, -0.1], size = 1, amp = 0.45, tilt = 0.45, gem } = {}) => b.group({ p: [side * p[0], p[1], p[2]], r: [0, side * tilt, 0], s: [side * size, size, size], swing: ['flap', side * amp] }, () => {
  const up = [[0, 0], [0.07, 0.17], [0.22, 0.36], [0.42, 0.42], [0.52, 0.33], [0.48, 0.16], [0.32, 0.03], [0.12, -0.03]];
  const down = [[0, -0.02], [0.14, -0.03], [0.32, -0.07], [0.38, -0.19], [0.3, -0.33], [0.17, -0.34], [0.06, -0.19]];
  const small = (pts, cx, cy) => pts.map(([x, y]) => [cx + (x - cx) * 0.62, cy + (y - cy) * 0.62]);
  b.plate(up, 0.008, outer, [0, 0, 0], { bevel: 0.007 }); b.plate(small(up, 0.28, 0.19), 0.02, inner, [0, 0, 0], { bevel: 0.006 });
  b.plate(down, 0.008, outer, [0, 0, -0.012], { bevel: 0.007 }); b.plate(small(down, 0.21, -0.17), 0.02, inner, [0, 0, -0.012], { bevel: 0.006 });
  b.limb([[0, 0, 0.012], [0.2, 0.2, 0.014], [0.43, 0.34, 0.012]], [0.016, 0.01, 0.003], outer, { sides: 5, rings: 6 });
  for (const [x, y, r] of [[0.43, 0.29, 0.026], [0.45, 0.21, 0.018], [0.31, -0.24, 0.02]]) b.ball(r, gem ?? inner, [x, y, 0.008], { s: [1, 1, 0.5] });
});

// 龙。age 0 幼龙 … 1 成年
function dragon(b, o) {
  const { age = 1, hide, belly, horn: spike, eye, plate } = o;
  const h = 1.16 - age * 0.16; // 小时候头大
  b.limb([[0, 0.3, -0.18], [0, 0.42, -0.02], [0, 0.6, 0.08]], [0.2, 0.235, 0.15], hide, { sides: 16, rings: 11 });
  for (let i = 0; i < 6; i++) b.limb([[-0.1 + i * 0.006, 0.25 + i * 0.062, 0.135 + Math.sin(i * 0.6) * 0.03], [0, 0.235 + i * 0.062, 0.2 + Math.sin(i * 0.55) * 0.045], [0.1 - i * 0.006, 0.25 + i * 0.062, 0.135 + Math.sin(i * 0.6) * 0.03]], [0.026, 0.04, 0.026], belly, { sides: 7, rings: 6 });
  b.limb([[0, 0.58, 0.06], [0, 0.78, 0.04], [0, 0.95, 0.12]], [0.14, 0.105, 0.11], hide, { sides: 14 });
  for (let i = 0; i < 3; i++) b.limb([[-0.07, 0.66 + i * 0.075, 0.1], [0, 0.65 + i * 0.075, 0.155 - i * 0.012], [0.07, 0.66 + i * 0.075, 0.1]], [0.02, 0.034, 0.02], belly, { sides: 6, rings: 6 });
  b.group({ p: [0, 1.0 - h, 0.15 - 0.15 * h], s: h }, () => {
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
  });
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
const bird = (b, p, paint, beak, eye, s = 1) => b.group({ p, s }, () => { // 停在肩上的鸟
  b.limb([[0, 0, -0.07], [0, 0.05, 0.0], [0, 0.12, 0.02]], [0.03, 0.055, 0.04], paint, { sides: 9, rings: 7 });
  b.ball(0.043, paint, [0, 0.145, 0.03]);
  b.cone(0.016, 0.05, beak, [0, 0.14, 0.06], { r: [Math.PI / 2 + 0.3, 0, 0], seg: 6 });
  sides((q) => { b.ball(0.012, light(eye), [q * 0.026, 0.155, 0.056]); b.limb([[q * 0.045, 0.09, 0.0], [q * 0.06, 0.04, -0.05], [q * 0.03, -0.02, -0.13]], [0.02, 0.034, 0.006], paint, { sides: 6, rings: 5 }); });
  b.limb([[0, 0.0, -0.06], [0, -0.03, -0.17]], [0.03, 0.022], paint, { sides: 6, rings: 3 });
});

// 盗神的翅膀：位置和动作也给特效用，光带要跟着翅膀走
export const GOD_WING = { p: [0.1, 0.64, -0.2], size: 1.34, amp: 0.2, tilt: 0.26 };

export const UNIT_MODELS = {
  // ---- 侠盗团 ----
  // 小偷 → 飞侠 → 侠盗 → 神偷 → 盗圣 → 盗神（三个盗圣合成）
  thief(b, level) {
    const god = level > 4;
    const lv = Math.min(level, 4); // 盗神沿用盗圣的骨架，再换金甲、金翅和光轮
    const saint = lv === 4;
    const dark = [cloth(0x4a4038, 0x6e6050), cloth(0x352a4e, 0x54467e), cloth(0x3a1f2c, 0x6e2f42), cloth(0x1a1c30, 0x3a3f6a), god ? satin(0x2a1048, 0x6a34a8) : satin(0xe8e0ff, 0xffffff)][lv];
    const hood = [cloth(0x5a4a3a, 0x86705a), cloth(0x41286e, 0x7149b8), cloth(0x2a2430, 0x4a4256), cloth(0x14162a, 0x343a6e), null][lv];
    const cloak = [null, cloth(0x34205e, 0x6640ac), cloth(0x7a1a22, 0xc23434), cloth(0x12142a, 0x3d3a86), god ? satin(0x8a1030, 0xf04858) : satin(0x5a1a8a, 0xa04ae8)][lv];
    const trim = lv < 2 ? leather(0x9a6a34, 0xc8924e) : lv === 2 ? steel(0x9aa4b8, 0xdfe7f4) : gold();
    person(b, {
      build: lv > 1 ? 'norm' : 'slim', top: dark, legs: saint ? cloth(0x2f2050, 0x4c3480) : cloth(0x2a2430, 0x44394c), trim,
      vest: lv === 0 ? null : [0, leather(0x4a2f22, 0x7a5238), leather(0x2a1c1c, 0x5a3630), leather(0x20203a, 0x46467a), 0][lv] || null,
      chest: saint ? gold(0xd8941e, 0xffd66a) : null, tassets: saint ? satin(0x5a1a8a, 0x9a4ae0) : null,
      belt: saint ? satin(0x8a1a3a, 0xe04060) : leather(0x6a4020, 0x96623a), boots: saint ? leather(0x3a1a5a, 0x7a3ac0) : leather(0x2e2018, 0x5a4030),
      cape: cloak, capeStyle: { edge: lv > 1 ? trim : null, len: [0, 0.42, 0.5, 0.56, 0.58][lv], width: god ? 1.16 : lv > 2 ? 1.08 : 0.92, amp: 0.34 },
      scarf: lv === 0 ? cloth(0x9a3a2a, 0xc85a3a) : lv === 1 ? cloth(0x2a1a48, 0x5a3a94) : null, bracer: lv ? trim === gold ? trim : (saint ? gold() : leather(0x3a2820, 0x6a4a34)) : null, cuff: trim,
      glove: saint ? null ?? satin(0x3a2060, 0x6a3aa8) : lv > 1 ? leather(0x241a20, 0x46343e) : undefined,
      pads: lv > 2 ? (saint ? gold(0xd8941e, 0xffd66a) : leather(0x20203a, 0x46467a)) : lv === 2 ? leather(0x3a2424, 0x6e4438) : null, padStyle: { size: god ? 1.2 : saint ? 0.98 : 0.8, layers: saint ? 3 : 1, spike: lv === 2 ? 2 : god ? 3 : 0 },
      skin: 0xeeb88c, face: { glow: lv > 2 ? (saint ? 0xfff0a0 : 0xffd84a) : undefined, eye: 0x5a3a1c, brow: saint ? 0xd8d0f0 : 0x33241c, angry: lv === 2 }, smile: 0.022,
      R: { at: [0.27, 0.62, 0.24], swing: -0.9, turn: [0.5, 0, -0.35], hold: () => { coin(b, [0, god ? 0.13 : 0.062, 0.018], god ? 0.135 : saint ? 0.088 : 0.06 + lv * 0.004, { r: [1.25, 0, 0.2] }); if (god) b.group({ p: [0, 0.13, 0.018], r: [1.25, 0, 0.2] }, () => ring(10, (x, z, i, a) => b.cone(0.024, 0.085, light(0xffc83a, 0xfff6c0), [x * 0.122, 0, z * 0.122], { r: [0, -a, -Math.PI / 2], seg: 5 }))); } },
      L: lv < 3
        ? { at: [-0.2, 0.67, 0.1], turn: [0.3, 0, 0.6], hold: () => b.limb([[0, -0.03, 0], [-0.02, 0.06, -0.06], [-0.05, 0.09, -0.14]], [0.022, 0.026, 0.04], leather(0x8a5c30, 0xb07c46)) }
        : { at: [-0.33, 0.47, 0.17], turn: [0.7, 0, 0.45], hold: () => item.sabre(b, { len: god ? 0.56 : saint ? 0.44 : 0.34, blade: saint ? gold(0xf0a828, 0xfff0b0) : steel(), rune: god ? 0xff5a7a : saint ? 0xffffff : 0x8a9cff }) },
      head() {
        const mask = [cloth(0x2a211c), cloth(0x15101f), cloth(0x6a1218, 0x9a2028), cloth(0x0c0d1a), gold(0xe8a82a, 0xffe08a)][lv];
        b.lathe([[0.186, -0.052], [0.205, -0.01], [0.203, 0.05]], mask, [0, 0.8, 0.0], { from: -1.45, arc: 2.9, seg: 20 }); // 眼罩
        sides((s) => b.ball(0.047, skin(0xeeb88c, 0xf8d3ac), [s * 0.074, 0.8, 0.168], { s: [1.15, 1, 0.42], r: [0, s * 0.35, 0] }));
        face(b, { z: 0.183, glow: lv > 2 ? (saint ? 0xfff0a0 : 0xffd84a) : undefined, eye: 0x5a3a1c, brow: null, r: 0.033 });
        if (lv === 0) { // 毛线帽
          b.lathe([[0.206, -0.02], [0.216, 0.02], [0.206, 0.05]], cloth(0x3a2a22, 0x5a4434), [0, 0.885, -0.008], { r: [-0.14, 0, 0], seg: 22, folds: [22, 0.03] });
          b.lathe([[0.2, 0], [0.19, 0.08], [0.12, 0.165], [0, 0.195]], hood, [0, 0.93, -0.014], { r: [-0.14, 0, 0], seg: 20, folds: [11, 0.04] });
          b.ball(0.044, furry(0x9a3a2a, 0xc85a3a), [0, 1.12, -0.045]);
        } else if (lv < 4) hat.hood(b, hood, { rim: lv > 1 ? trim : undefined, tip: lv !== 2 });
        if (lv === 2) { // 大盗：斗笠压着兜帽
          b.lathe([[0.36, -0.03], [0.365, -0.012], [0.22, 0.07], [0.08, 0.15], [0, 0.175]], { ...leather(0x3a241c, 0x7a4c34), double: true }, [0, 0.98, -0.02], { seg: 28, r: [-0.12, 0, 0] });
          b.torus(0.362, 0.012, trim, [0, 0.96, -0.018], { r: [Math.PI / 2 - 0.12, 0, 0] });
          b.torus(0.2, 0.016, cloth(0x8a1a22, 0xc83a3a), [0, 1.055, -0.028], { r: [Math.PI / 2 - 0.12, 0, 0] });
        }
        if (saint) {
          hair.long(b, god ? 0xfff0c0 : 0xf4f0ff, false, god ? 0xffb83a : 0xb8a8ec, god ? 0.6 : 0.5);
          hat.crown(b, 0.215, 0.955, gold(), god ? 0xff3a5a : 0xa04aff);
          if (god) { // 高一层的皇冠，脑后一圈金币光轮
            ring(5, (x, z) => b.cone(0.03, 0.2, gold(0xf0a828, 0xfff0b0), [x * 0.2, 0.985, z * 0.2], { seg: 6 }), Math.PI / 2);
            b.gem(0.05, light(0xff3a5a, 0xffd0d8), [0, 1.03, 0.215], { s: [0.8, 1.3, 0.7] });
            b.group({ p: [0, 0.98, -0.2] }, () => {
              b.torus(0.34, 0.016, light(0xffc83a, 0xfff6c0), [0, 0, 0]);
              b.torus(0.27, 0.008, light(0xffe27a, 0xffffff), [0, 0, 0]);
              ring(12, (x, y, i, a) => (i % 2 ? b.cone(0.03, 0.15, light(0xffc83a, 0xfff6c0), [x * 0.335, y * 0.335, 0], { r: [0, 0, a - Math.PI / 2], seg: 5 }) : coin(b, [x * 0.34, y * 0.34, 0.01], 0.05, { r: [Math.PI / 2, 0, 0] })));
            });
          }
          sides((s) => b.limb([[s * 0.19, 0.83, 0.05], [s * 0.27, 0.93, 0.0], [s * 0.3, 1.06, -0.07]], [0.02, 0.03, 0.004], gold(), { rings: 6, sides: 7 }));
        }
      },
    });
    if (lv < 3) { // 背上的钱袋，越来越满
      const k = [0.12, 0.145, 0.17][lv];
      b.group({ p: [-0.16, 0.5 + k * 0.4, -0.2], r: [0.12, 0, 0.12] }, () => {
        b.lathe([[0.02, -k], [k * 0.86, -k * 0.8], [k * 1.04, -k * 0.15], [k * 0.8, k * 0.6], [k * 0.34, k * 0.98], [k * 0.52, k * 1.2]], leather(0x7a4c26, 0xc08c4c), [0, 0, 0], { seg: 22, folds: [8, -0.03] });
        b.torus(k * 0.37, 0.016, leather(0x4a2c18), [0, k * 0.98, 0], { r: [Math.PI / 2, 0, 0] });
        for (let i = 0; i < 3 + lv * 2; i++) coin(b, [Math.cos(i * 2.2) * k * 0.28, k * (1.12 + (i % 3) * 0.1), Math.sin(i * 2.2) * k * 0.28], 0.042, { r: [i, i * 0.7, 0.5] });
        b.block(k * 0.6, k * 0.6, 0.012, cloth(0x9a6a3a), [k * 0.4, -k * 0.2, -k * 0.95], { r: [0.1, 0.4, 0.2] });
      });
    } else {
      sides((s) => { b.lathe([[0.012, -0.05], [0.042, -0.035], [0.045, 0.005], [0.018, 0.04], [0.026, 0.055]], leather(0x9a6a34, 0xd8a458), [s * 0.155, 0.37, 0.075], { seg: 10 }); coin(b, [s * 0.155, 0.43, 0.075], 0.022, { r: [0.9, 0, 0.3] }); });
      sides((s) => b.group({ swing: ['sway', 0.45, [0, 0.68, 0]] }, () => b.limb([[s * 0.06, 0.68, -0.1], [s * 0.2, 0.62, -0.24], [s * 0.3, 0.52, -0.3], [s * 0.44, 0.46, -0.36]], [0.032, 0.046, 0.04, 0.006], saint ? satin(0xc01a4a, 0xff6a8a) : cloth(0x2a2a5a, 0x5a5ac0), { s: [1, 1, 0.8], rings: 10 })));
    }
    if (lv === 2) pile(b, [0.32, 0.02, 0.2], 5);
    if (lv === 3) { pile(b, [0.33, 0.02, 0.18], 9); pile(b, [-0.34, 0.02, 0.1], 5); }
    if (saint) { pile(b, [0.35, 0.02, 0.16], 10); pile(b, [-0.36, 0.02, 0.12], 8); orbit(b, god ? 9 : 6, god ? 0.56 : 0.5, 0.42, 1.2, () => coin(b, [0, 0, 0], 0.062, { r: [Math.PI / 2, 0, 0] })); }
    if (god) {
      sides((s) => wing(b, s, flowGold(0xb4640a, 0xf6b030), { ...GOD_WING, feather: true, tip: flowLight(0xd8820e, 0xffc242) }));
      pile(b, [0.12, 0.02, 0.36], 7); pile(b, [-0.16, 0.02, 0.35], 6);
      rune(b, 0.36, 0.014, 0xffc83a);
      for (const [x, z, c] of [[0.24, 0.31, 0xff3a5a], [-0.27, 0.28, 0x3ac8ff], [0.39, 0.02, 0x4affa0]]) b.gem(0.038, light(c, 0xffffff), [x, 0.05, z], { s: [0.8, 1.2, 0.8] });
    }
  },

  // 哨探 → 游侠 → 鹰眼统领（带猎鹰）
  scout(b, lv) {
    const trim = lv === 2 ? gold() : leather(0x8a5c34, 0xb07c46);
    const green = [cloth(0x5a6e3c, 0x7d9355), cloth(0x35602f, 0x5c9446), cloth(0x174a3a, 0x2f8a60)][lv];
    person(b, {
      build: 'slim', top: green, skirt: green, legs: cloth(0x5a4630, 0x7a6244), trim, scarf: lv < 2 ? cloth(0xb8432f, 0xe06a48) : null,
      vest: lv ? leather(0x5a3a22, 0x8a5c36) : null, pads: lv ? leather(0x5a3a22, 0x8a5c36) : null, padStyle: { size: 0.78, layers: lv, spike: 0 }, bracer: lv ? leather(0x5a3a22, 0x8a5c36) : null,
      cape: lv ? [0, cloth(0x4a5a2c, 0x748a44), cloth(0x0f3a30, 0x2a7a58)][lv] : null, capeStyle: { edge: lv === 2 ? gold() : null, len: 0.36 + lv * 0.1 }, glove: lv ? leather(0x4a3020, 0x6a4a30) : undefined, face: { eye: 0x3a6a2a, brow: 0x5a3018 },
      R: { at: [0.13, 0.78, 0.28], swing: 0.12, turn: [Math.PI / 2, 0, 0], hold() { b.cyl(0.034, 0.05, 0.18, gold(0xc98f3a), [-0.05, 0.06, 0]); b.cyl(0.028, 0.034, 0.14, leather(0x5a3520), [-0.05, -0.08, 0]); b.torus(0.05, 0.01, gold(), [-0.05, 0.15, 0], { r: [Math.PI / 2, 0, 0] }); b.ball(0.044, lv === 2 ? light(0x6affc8) : ice(), [-0.05, 0.152, 0], { s: [1, 0.3, 1] }); } },
      L: { at: [-0.31, 0.42, 0.14], turn: [0.2, 0, 0.2], hold: () => item.bow(b, { size: 0.29 + lv * 0.03, tier: lv, paint: [wood(0x7a5230, 0xa87844), wood(0x5a3a1c, 0x9a6a34), wood(0x1f5a44, 0x4ab080)][lv], tip: trim, gem: 0x6affc8 }) },
      head() {
        hair.short(b, 0x8a4c26, lv === 0);
        if (lv === 0) {
          b.lathe([[0.214, 0], [0.228, 0.024], [0.182, 0.12], [0.05, 0.165], [0, 0.165]], cloth(0x46602e, 0x6d8c44), [0, 0.89, -0.01], { r: [-0.1, 0, 0], seg: 20, folds: [9, 0.03] });
          b.plate([[-0.17, 0], [0.17, 0], [0.09, 0.15], [-0.09, 0.15]], 0.01, cloth(0x46602e), [0, 0.905, 0.13], { r: [1.4, 0, 0], bevel: 0.008 });
        } else hat.hood(b, [0, cloth(0x4a5a2c, 0x748a44), cloth(0x0f3a30, 0x2a7a58)][lv], { rim: trim, tip: lv === 1 });
        if (lv === 2) { b.torus(0.197, 0.016, gold(), [0, 0.92, 0.012], { r: [Math.PI / 2 - 0.2, 0, 0] }); b.gem(0.036, light(0x6affc8), [0, 0.945, 0.205], { s: [0.8, 1.3, 0.6] }); }
        plume(b, cloth(0xe8e2d0, 0xd8442f), [[0.17, 0.97, -0.02], [0.27, 1.12, -0.08], [0.24, 1.28 + lv * 0.05, -0.2]], 0.036);
        if (lv) plume(b, cloth(0xf4eeda, 0x2f8a60), [[0.17, 0.95, -0.05], [0.31, 1.05, -0.12], [0.33, 1.18, -0.26]], 0.032);
      },
    });
    if (lv) item.quiver(b, { rim: trim, fin: cloth(0xd8442f) });
    if (lv === 2) bird(b, [0.22, 0.72, -0.02], cloth(0x6a4a30, 0xf0e4cc), gold(), 0xffd23f, 1.15);
  },

  // 弓箭手 → 神射手 → 金羽箭神
  archer(b, lv) {
    const trim = lv === 2 ? gold() : lv ? steel() : leather(0xc8a060);
    const blue = [cloth(0x4a6296, 0x7a96cc), cloth(0x2a4fa8, 0x5486e6), cloth(0xe4e2f0, 0xffffff)][lv];
    person(b, {
      build: 'slim', top: lv < 2 ? cloth(0xd9d2bf, 0xfbf6ea) : cloth(0x2a4fa8, 0x5486e6), skirt: blue, legs: cloth(0x5a4a3c, 0x7a6854), trim, scarf: lv === 0 ? blue : null, boots: leather(0x5a3a22, 0x8a5c36),
      vest: lv === 0 ? leather(0x8a5c34, 0xb07c46) : null, chest: lv === 1 ? leather(0x7a4c2a, 0xb07844) : lv === 2 ? gold(0xd8941e, 0xffd66a) : null, pads: lv ? (lv === 2 ? gold(0xd8941e, 0xffd66a) : leather(0x7a4c2a, 0xb07844)) : null, padStyle: { size: 0.76, layers: lv },
      cape: lv ? cloth(0x24489c, 0x4a7ce0) : null, capeStyle: { edge: trim, len: 0.3 + lv * 0.13 }, bracer: leather(0x5a3a22, 0x8a5c36), face: { eye: 0x2a5ab0, brow: 0x9a6428 },
      R: { at: [0.13, 0.63, 0.1], swing: -0.4 },
      L: { at: [-0.27, 0.6, 0.27], swing: 0, turn: [0, -0.95, 0], hold: () => item.bow(b, { size: 0.38 + lv * 0.05, tier: lv, paint: [wood(0x8a5426, 0xc88a4a), wood(0x5a3018, 0xa8622c), gold(0xe0a02a, 0xffe08a)][lv], tip: trim, gem: 0x7fe0ff, string: lv === 2 ? 0xbff0ff : 0xf4ead2 }) },
      head() {
        hair.short(b, 0xd8983e, lv === 0, 0xb87a2c);
        if (lv === 0) b.lathe([[0.214, 0], [0.228, 0.024], [0.182, 0.12], [0.05, 0.165], [0, 0.165]], blue, [0, 0.89, -0.01], { r: [-0.1, 0, 0], seg: 20, folds: [9, 0.03] });
        else if (lv === 1) hat.hood(b, blue, { rim: trim });
        else { b.torus(0.2, 0.021, gold(), [0, 0.905, 0.005], { r: [Math.PI / 2 - 0.16, 0, 0] }); b.gem(0.042, light(0x7fe0ff), [0, 0.945, 0.2], { s: [0.8, 1.4, 0.6] }); sides((s) => wing(b, s, cloth(0xe8e4f4, 0xffffff), { p: [0.17, 0.9, 0], size: 0.5, feather: true, amp: 0.05, tilt: 0.75, tip: gold() })); }
        if (lv < 2) plume(b, cloth(0xffffff, 0xe0463a), [[-0.16, 0.97, 0], [-0.27, 1.12, -0.08], [-0.21, 1.27 + lv * 0.06, -0.22]], 0.04);
      },
    });
    item.arrow(b, [0.13, 0.632, 0.1], [-0.42, 0.607, 0.375], lv === 2 ? { glow: 0x9fe8ff } : {});
    item.quiver(b, { paint: lv === 2 ? cloth(0x2a4fa8, 0x5486e6) : leather(0x5a3a22, 0x8a5c36), rim: trim, fin: cloth(lv === 2 ? 0xffd23f : 0xf2f2f2) });
  },

  // 雪人 → 冰锥雪人 → 寒冬领主
  snowman(b, lv) {
    const snow = { ...skin(0xb4cde8, 0xffffff), gloss: 0.4 };
    const frost = ice(0x3f9ce6, 0xd8f6ff);
    b.ball(0.29, snow, [0, 0.25, 0], { s: [1 + lv * 0.05, 0.92, 1 + lv * 0.03] });
    ring(7, (x, z, i) => b.ball(0.07 + (i % 3) * 0.02, snow, [x * 0.27, 0.035, z * 0.27], { s: [1.2, 0.7, 1.2] }));
    b.ball(0.218 + lv * 0.012, snow, [0, 0.62, 0]);
    b.ball(0.18, snow, [0, 0.91, 0]);
    face(b, { y: 0.945, z: 0.152, brow: lv ? 0x2a2630 : null, angry: lv > 0, glow: lv === 2 ? 0x6ae0ff : undefined, eye: 0x1a1a22, r: 0.034 });
    b.limb([[0, 0.9, 0.16], [0.01, 0.895, 0.27], [0.03, 0.9, 0.39]], [0.036, 0.024, 0.004], lv === 2 ? frost : furry(0xe06a1a, 0xffa24a), { sides: 8, rings: 6 });
    for (const x of [-0.06, -0.03, 0, 0.03, 0.06]) b.ball(0.0135, cloth(0x2a2630), [x, 0.826 + x * x * 5, 0.168 - x * x * 2]);
    if (lv < 2) for (const y of [0.54, 0.62, 0.7]) b.ball(0.027, stone(0x2a2630, 0x4a4656), [0, y, 0.208 - Math.abs(y - 0.62) * 0.3]);
    const scarf = [cloth(0xb8433a, 0xe07a66), cloth(0xd02a36, 0xff6a5a), cloth(0x1f3f9a, 0x4a86f0)][lv];
    b.torus(0.158, 0.048, scarf, [0, 0.775, 0], { r: [Math.PI / 2, 0, 0] });
    b.torus(0.166, 0.036, scarf, [0, 0.738, 0.004], { r: [Math.PI / 2 - 0.1, 0.08, 0] });
    b.group({ swing: ['sway', 0.12, [0, 0.78, 0]] }, () => { b.plate([[-0.05, 0], [0.05, 0], [0.058, -0.26], [0.03, -0.24], [0, -0.27], [-0.03, -0.24], [-0.05, -0.26]], 0.018, scarf, [0.11, 0.75, 0.2], { r: [-0.12, 0.2, 0.15] }); });
    if (lv === 0) { // 旧铁桶当帽子
      b.group({ p: [0.02, 1.02, -0.01], r: [0.05, 0, -0.16] }, () => { b.cyl(0.165, 0.13, 0.2, steel(0x7a8290, 0xb4bcc8), [0, 0.1, 0], { seg: 16 }); for (const y of [0.01, 0.17]) b.torus(y > 0.1 ? 0.135 : 0.165, 0.012, steel(0x5a6270), [0, y, 0], { r: [Math.PI / 2, 0, 0] }); b.torus(0.15, 0.007, steel(0x4a5260), [0, 0.02, 0.02], { r: [0.7, 0, 0], arc: Math.PI }); });
    } else if (lv === 1) { // 礼帽
      b.group({ p: [0, 1.03, -0.01], r: [0.05, 0, 0.12] }, () => { b.lathe([[0.02, -0.012], [0.225, -0.012], [0.238, 0.004], [0.225, 0.016], [0.14, 0.02], [0.128, 0.2], [0.142, 0.235], [0, 0.24]], satin(0x1f1c28, 0x4a4460), [0, 0, 0], { seg: 22 }); b.torus(0.137, 0.022, scarf, [0, 0.045, 0], { r: [Math.PI / 2, 0, 0] }); b.gem(0.035, light(0x8fe8ff), [0, 0.05, 0.145]); });
    } else { // 冰冠
      b.torus(0.178, 0.026, steel(0x8ab4e8, 0xe8f6ff), [0, 1.0, -0.005], { r: [Math.PI / 2 - 0.08, 0, 0] });
      ring(9, (x, z, i) => crystal(b, [x * 0.17, 1.0, z * 0.17], 0.16 + (i % 2) * 0.1 + Math.max(0, z) * 0.08, 0.036, { r: [z * 0.3, 0, -x * 0.3] }, frost), Math.PI / 2);
      sides((s) => { pauldron(b, s, 0.2, frost, steel(0x8ab4e8, 0xe8f6ff), { size: 1.05, layers: 2 }); for (const q of [0.2, 0.7, 1.2]) crystal(b, [s * (0.24 + q * 0.04), 0.67 - q * 0.05, 0], 0.24 - q * 0.05, 0.042, { r: [0, 0, -s * q] }, frost); });
      cape(b, cloth(0x1f3f9a, 0x6aa8ff), { edge: furry(0xd8e8f8, 0xffffff), len: 0.6, y: 0.72, width: 0.95 });
      orbit(b, 6, 0.52, 0.45, 1.1, () => b.gem(0.045, frost, [0, 0, 0], { s: [0.7, 1.5, 0.7] }));
    }
    const twig = wood(0x5a3a20, 0x8a6038);
    b.group({ swing: ['hit', 1.3, [0.2, 0.65, 0]] }, () => {
      b.limb([[0.18, 0.64, 0], [0.32, 0.72, 0.05], [0.4, 0.86, 0.08]], [0.026, 0.022, 0.016], twig, { sides: 7 });
      if (lv < 2) { b.ball(0.095 + lv * 0.025, snow, [0.4, 0.95, 0.09]); if (lv) ring(6, (x, z) => crystal(b, [0.4 + x * 0.08, 0.95 + z * 0.08, 0.1], 0.1, 0.025, { r: [0, 0, Math.atan2(z, x) - Math.PI / 2] }, frost)); }
      else { b.ball(0.12, light(0x9fe8ff, 0xffffff), [0.4, 0.98, 0.09]); ring(8, (x, y) => crystal(b, [0.4 + x * 0.09, 0.98 + y * 0.09, 0.09], 0.14, 0.032, { r: [0, 0, Math.atan2(y, x) - Math.PI / 2] }, frost)); b.torus(0.2, 0.01, light(0xc8f4ff), [0.4, 0.98, 0.09], { r: [1.1, 0.4, 0] }); }
    });
    b.limb([[-0.18, 0.64, 0], [-0.32, 0.6, 0.07], [-0.42, 0.7, 0.1]], [0.026, 0.02, 0.01], twig, { sides: 7 });
    if (lv < 2) b.limb([[-0.35, 0.62, 0.08], [-0.44, 0.58, 0.13]], [0.014, 0.006], twig, { sides: 5 });
    else b.group({ p: [-0.42, 0.7, 0.1], r: [0.15, 0, 0.12] }, () => item.staff(b, { len: 0.98, paint: steel(0x8ab4e8, 0xe8f6ff), top() { crystal(b, [0, 0, 0], 0.26, 0.055, {}, frost); sides((s) => crystal(b, [s * 0.03, 0, 0], 0.17, 0.035, { r: [0, 0, -s * 0.7] }, frost)); } }));
    if (lv) for (const [x, z, h] of [[0.33, 0.1, 0.2], [-0.33, 0.12, 0.24], [0.24, -0.26, 0.26], [-0.25, -0.25, 0.2]]) crystal(b, [x, 0, z], h * (0.7 + lv * 0.25), 0.05, { r: [z * 0.6, 0, -x * 0.8] }, frost);
  },

  // 炼金学徒 → 炼金术士 → 烈焰炼金大师
  alchemist(b, lv) {
    const coat = [cloth(0x9a6a40, 0xc08c5a), cloth(0x7a3420, 0xb85a34), satin(0x8a1c1c, 0xe0442a)][lv];
    const trim = lv === 2 ? gold() : leather(0xc8a26a, 0xe0c08c);
    const flame = [0xffa03a, 0xff7a2a, 0xff5a1a][lv];
    person(b, {
      build: 'slim', top: lv ? coat : cloth(0xd8ccb4, 0xf4ecd8), skirt: coat, flare: 1.5 + lv * 0.1, vest: lv < 2 ? leather(0x6b4527, 0x9a6a40) : null, chest: lv === 2 ? leather(0x3a2018, 0x7a4830) : null, legs: cloth(0x4a4238, 0x6a5e50), trim,
      glove: lv ? leather(0x3a2820, 0x6a4a38) : 0, bracer: lv ? leather(0x5a3a22, 0x8a5c36) : null, pads: lv === 2 ? gold(0xd8841e, 0xffc65a) : null, padStyle: { size: 0.8, layers: 2 }, cape: null, skin: 0xf5c9a2, smile: 0.02, face: { eye: 0x7a4a1a, brow: 0xa8481a },
      ...(lv ? {} : { glove: undefined }),
      R: { at: [0.31, 0.6, 0.18], hold: () => b.group({ p: [0, 0.1, 0] }, () => { item.flask(b, flame, 1.2 + lv * 0.3); if (lv) b.group({ p: [0, 0.13 + lv * 0.04, 0] }, () => item.flame(b, 0.4 + lv * 0.22)); }) },
      L: { at: [-0.3, 0.42, 0.17], hold: () => b.group({ p: [0, 0.05, 0.03] }, () => item.flask(b, [0x4ad8ff, 0x8be04a, 0xffd23f][lv], 0.95 + lv * 0.12)) },
      head() {
        hair.spikes(b, [0xd86a2a, 0xe0521e, 0xff4a1a][lv], 0xffc45a, 0.75 + lv * 0.22);
        hat.goggles(b, 0.905, [0xffc04a, 0xffa02a, 0xff7a1a][lv]);
      },
    });
    b.block(0.3, 0.3, 0.15, leather(0x5a3a22, 0x8a5c36), [0, 0.52, -0.22]);
    if (lv < 2) {
      for (const [x, c] of [[-0.1, 0x8be04a], [0, 0xff5a9a], [0.1, 0xffd23f]].slice(0, 2 + lv)) { b.cyl(0.036, 0.036, 0.17, { ...light(c), glow: 0.75, gloss: 1 }, [x, 0.73, -0.22]); b.cyl(0.026, 0.026, 0.04, wood(0xa8794a), [x, 0.835, -0.22]); }
      b.block(0.31, 0.05, 0.17, leather(0x3a2418), [0, 0.6, -0.22]);
    } else { // 背着蒸馏锅炉
      b.lathe([[0.1, -0.2], [0.17, -0.14], [0.19, 0.02], [0.15, 0.16], [0.06, 0.22], [0.06, 0.28]], gold(0xb8642a, 0xf0a85a), [0, 0.62, -0.3], { seg: 18 });
      for (const y of [-0.12, 0.1]) b.torus(0.18 - Math.max(0, y) * 0.2, 0.016, steel(0x6a5a4a), [0, 0.62 + y, -0.3], { r: [Math.PI / 2, 0, 0] });
      sides((s) => { b.limb([[s * 0.14, 0.76, -0.3], [s * 0.27, 0.86, -0.3], [s * 0.25, 1.06, -0.28]], [0.032, 0.03, 0.034], gold(0xb8642a, 0xf0a85a), { sides: 8 }); b.torus(0.036, 0.012, steel(0x6a5a4a), [s * 0.25, 1.06, -0.28], { r: [Math.PI / 2, 0, 0] }); b.group({ p: [s * 0.25, 1.06, -0.28] }, () => item.flame(b, 0.75)); });
      orbit(b, 4, 0.52, 0.36, 1.2, (i) => item.flask(b, [0xff5a1a, 0xffd23f][i % 2], 0.7));
    }
    if (lv) b.limb([[-0.17, 0.62, 0.09], [0, 0.52, 0.17], [0.14, 0.42, 0.14]], [0.02, 0.022, 0.02], leather(0x3a2418), { sides: 7 });
    if (lv) for (const [x, y, z, c] of [[-0.1, 0.585, 0.16, 0xff7a2a], [-0.02, 0.535, 0.188, 0x8be04a], [0.06, 0.48, 0.185, 0x4ad8ff]]) b.cyl(0.016, 0.016, 0.075, { ...light(c), glow: 0.8 }, [x, y, z], { seg: 7 });
  },

  // 雷鼓手 → 战鼓师 → 八面雷鼓（背后一圈雷鼓）
  drummer(b, lv) {
    const main = [cloth(0x5a5488, 0x8078b8), cloth(0x44308e, 0x7a5cd8), satin(0x2a1a78, 0x6a4af0)][lv];
    const gild = lv ? gold() : leather(0xc89a4a);
    const stick = (s) => ({ at: [s * 0.28, 0.63, 0.24], swing: s > 0 ? 1 : 0.6, turn: [0.9, 0, s * 0.35], hold() { b.cyl(0.018, 0.015, 0.3, wood(0x9a6a34, 0xd0a060), [0, 0.12, 0]); if (lv === 2) { b.ball(0.05, light(0xfff3a0), [0, 0.28, 0]); bolt(b, [0, 0.28, 0], 0.4); } else b.ball(0.044, furry(0xe8e0d0, 0xffffff), [0, 0.27, 0]); } });
    person(b, {
      build: lv ? 'broad' : 'norm', top: lv < 2 ? main : skin(0xd89a68, 0xe8b484), vest: lv === 2 ? main : null, legs: cloth(0xd8cfb8, 0xf4ecd8), skirt: lv ? main : null, trim: gild, skin: 0xd89a68, belt: cloth(0xe0a81e, 0xffd85a), pouch: false,
      pads: lv ? (lv === 2 ? gold() : leather(0x6b4527, 0x9a6a40)) : null, padStyle: { size: 0.8, layers: lv, spike: lv === 2 ? 2 : 0 }, bracer: leather(0x5a3a22, 0x8a5c36), bare: lv > 0, face: { eye: 0x3a2a1a, brow: 0x1a1420, angry: lv > 0, glow: lv === 2 ? 0xffe95a : undefined },
      R: stick(1), L: stick(-1),
      head() {
        hair.short(b, 0x2a2036, false, 0x17121e);
        b.limb([[0, 0.98, -0.04], [0, 1.08, -0.05], [0, 1.17, -0.1]], [0.05, 0.085, 0.03], furry(0x17121e, 0x3a3048), { rings: 7 });
        b.torus(0.05, 0.02, gild, [0, 1.0, -0.04], { r: [Math.PI / 2, 0, 0] });
        b.torus(0.217, 0.026, cloth(0xe0a81e, 0xffd85a), [0, 0.9, -0.005], { r: [Math.PI / 2 - 0.12, 0, 0] });
        if (lv === 2) sides((s) => horn(b, s, [0.1, 0.98, 0.09], 0.2, gold(0xe8a82a, 0xfff0b0)));
        plume(b, cloth(0xe0a81e, 0xffd85a), [[-0.1, 0.92, -0.18], [-0.16, 0.86, -0.28], [-0.14, 0.7, -0.36]], 0.03);
      },
    });
    const drum = (r, h, detail) => {
      b.lathe([[0, -h], [r * 0.78, -h], [r * 0.96, -h * 0.4], [r, 0], [r * 0.96, h * 0.4], [r * 0.78, h], [0, h]], detail ? glossy(0x8a1a22, 0xe0463a) : wood(0x7a4826, 0xb07840), [0, 0, 0], { seg: 18, sharp: true });
      sides((s) => { b.torus(r * 0.79, r * 0.09, gild, [0, s * h * 0.96, 0], { r: [Math.PI / 2, 0, 0] }); b.cyl(r * 0.74, r * 0.74, 0.016, leather(0xe8d8b0, 0xfff6e0), [0, s * (h + 0.004), 0]); });
      if (r > 0.12) ring(8, (x, z) => { b.limb([[x * r * 0.8, -h * 0.9, z * r * 0.8], [x * r * 1.02, 0, z * r * 1.02], [x * r * 0.8, h * 0.9, z * r * 0.8]], [0.007, 0.007, 0.007], leather(0xd8c08a), { sides: 4, rings: 4 }); });
    };
    b.group({ p: [0, 0.27, 0.36], r: [0.42, 0, 0], s: 0.95 + lv * 0.08 }, () => { drum(0.235, 0.155, lv > 0); bolt(b, [0.01, 0.175, 0.07], 0.75, { r: [-Math.PI / 2, 0, 0] }, glossy(0xc8501a, 0xf0a030)); });
    if (lv === 1) sides((s) => b.group({ p: [s * 0.3, 0.32, -0.12], r: [0, 0, s * 1.2] }, () => drum(0.1, 0.07, true)));
    if (lv === 2) { // 背后的雷鼓环
      b.torus(0.44, 0.02, gold(), [0, 0.72, -0.24]);
      ring(8, (x, y) => { b.group({ p: [x * 0.44, 0.72 + y * 0.44, -0.23], r: [Math.PI / 2, 0, 0] }, () => drum(0.088, 0.045, true)); bolt(b, [x * 0.44 - 0.004, 0.71 + y * 0.44, -0.165], 0.3); }, Math.PI / 8);
      cape(b, cloth(0xd89a1a, 0xffe07a), { len: 0.4, width: 0.6, amp: 0.4 });
    }
  },

  // 蘑菇兵 → 蘑菇勇士 → 蘑菇将军
  mushroom(b, lv) {
    const cream = [cloth(0xe0cba4, 0xfff4dc), cloth(0xe4d2ae, 0xfff8e6), cloth(0xecdcbc, 0xfffdf2)][lv];
    const red = [glossy(0xb8321e, 0xf0603a), glossy(0xc02418, 0xff5a34), glossy(0xb0141e, 0xff4a3a)][lv];
    const dots = lv === 2 ? light(0xfff0b0, 0xffffff) : cloth(0xfff2da, 0xffffff);
    const trim = [leather(0x6b4527, 0x9a6b42), steel(0xa8b0bc, 0xf0f4fa), gold()][lv];
    const suit = [leather(0x6a4a2a, 0x9a7046), cloth(0x2f6a38, 0x5aa860), satin(0x1f6a3c, 0x4ac070)][lv];
    b.lathe([[0, 0.09], [0.13, 0.09], [0.182, 0.16], [0.186, 0.27], [0.164, 0.42], [0.158, 0.56], [0.17, 0.66], [0, 0.68]], cream, [0, 0, 0], { seg: 20 }); // 圆滚滚的菌柄
    b.lathe([[0.192, 0.15], [0.197, 0.23], [0.186, 0.34], [0.176, 0.4]], { ...suit, double: true }, [0, 0, 0], { seg: 20 });
    b.torus(0.184, 0.02, trim, [0, 0.4, 0], { r: [Math.PI / 2, 0, 0] });
    b.torus(0.197, 0.017, leather(0x3a2618, 0x6a4a30), [0, 0.215, 0], { r: [Math.PI / 2, 0, 0] });
    b.block(0.06, 0.052, 0.02, trim, [0, 0.215, 0.197]);
    if (lv) leaf(b, [0, 0.26, 0.196], 0.12, 0.085, lv === 2 ? gold() : cloth(0x8ad05a, 0xd0f0a0), { r: [-0.06, 0, 0] });
    sides((s) => { b.limb([[s * 0.075, 0.14, 0], [s * 0.09, 0.06, 0.01]], [0.058, 0.05], cream, { sides: 9 }); b.ball(0.062, leather(0x5a3a22, 0x8a5e3a), [s * 0.095, 0.04, 0.035], { s: [1, 0.66, 1.45] }); if (lv) b.torus(0.052, 0.012, trim, [s * 0.09, 0.09, 0.008], { r: [Math.PI / 2, 0, 0] }); });
    // 脸
    face(b, { y: 0.535, z: 0.15, gap: 0.066, r: 0.036, eye: 0x3a2412, brow: 0x7a4a2a, angry: lv > 0 });
    sides((s) => b.ball(0.024, skin(0xf0a08a, 0xffc0a8), [s * 0.115, 0.478, 0.12], { s: [1.1, 0.7, 0.4] }));
    b.limb([[-0.036, 0.472, 0.156], [0, 0.46, 0.164], [0.036, 0.472, 0.156]], [0.006, 0.012, 0.006], cloth(0x8a3a30), { sides: 5, rings: 5 });
    // 伞盖
    b.group({ p: [0, 0.655, -0.012], r: [-0.2, 0, 0], s: 1 + lv * 0.05, swing: ['sway', 0.03, [0, 0.66, 0]] }, () => {
      b.lathe([[0.13, 0.015], [0.24, -0.022], [0.335, -0.03]], { ...cloth(0xd8b890, 0xfff0d4), double: true }, [0, 0, 0], { seg: 30, folds: [15, 0.03] });
      b.lathe([[0.325, -0.036], [0.36, -0.012], [0.362, 0.035], [0.318, 0.14], [0.225, 0.238], [0.105, 0.292], [0, 0.302]], red, [0, 0, 0], { seg: 26 });
      for (const [a, el, r] of [[0, 0.62, 0.058], [0.85, 0.42, 0.042], [-0.9, 0.46, 0.048], [1.7, 0.7, 0.05], [-1.9, 0.75, 0.045], [3.0, 0.55, 0.055], [2.4, 0.3, 0.036], [-2.6, 0.28, 0.034], [0.45, 0.2, 0.032], [-0.42, 0.17, 0.028], [0.6, 1.15, 0.036]]) {
        const [q, y] = [Math.cos(el) ** 0.72 * 0.353, 0.015 + Math.sin(el) * 0.283];
        b.ball(r, dots, [Math.sin(a) * q, y, Math.cos(a) * q], { s: [1, 1, 0.42], r: [-el, a, 0] });
      }
      if (lv === 1) { b.torus(0.35, 0.018, trim, [0, 0.03, 0], { r: [Math.PI / 2, 0, 0] }); ring(8, (x, z) => b.ball(0.02, trim, [x * 0.366, 0.03, z * 0.366])); b.lathe([[0.1, 0.285], [0.07, 0.32], [0.026, 0.335], [0, 0.4]], trim, [0, 0, 0], { seg: 12 }); }
      if (lv === 2) { b.torus(0.355, 0.02, trim, [0, 0.025, 0], { r: [Math.PI / 2, 0, 0] }); ring(12, (x, z) => b.gem(0.022, light(0x9aff7a, 0xffffff), [x * 0.374, 0.026, z * 0.374])); b.torus(0.12, 0.018, trim, [0, 0.288, 0], { r: [Math.PI / 2, 0, 0] }); ring(6, (x, z, i) => b.cone(0.028, i === 1 ? 0.15 : 0.11, trim, [x * 0.12, 0.29, z * 0.12], { r: [z * 0.22, 0, -x * 0.22], seg: 6 }), 0.52); b.gem(0.034, light(0x9aff7a, 0xffffff), [0, 0.34, 0.12]); }
    });
    if (lv === 2) { // 大叶子披风
      b.group({ swing: ['sway', 0.24, [0, 0.62, 0]] }, () => { for (const [a, k] of [[0, 1], [0.5, 0.9], [-0.5, 0.9], [1.0, 0.76], [-1.0, 0.76]]) b.group({ p: [Math.sin(a) * -0.15, 0.6, Math.cos(a) * -0.15], r: [Math.PI + 0.34, -a, 0] }, () => leaf(b, [0, 0, 0], 0.56 * k, 0.27, cloth(0x2a7a3a, 0x8ad86a), { bevel: 0.01 })); });
      sides((s) => pauldron(b, s, 0.165, suit, trim, { size: 0.72, layers: 2 }));
    } else if (lv) sides((s) => pauldron(b, s, 0.165, steel(0x7a8694, 0xc8d2de), trim, { size: 0.62, layers: 1 }));
    // 手：右手剑，左手盾
    const limb = (s, at) => { b.limb([[s * 0.155, 0.43, 0], [s * 0.25, 0.375, 0.05], at], [0.044, 0.04, 0.036], cream, { rings: 6, sides: 8 }); b.ball(0.052, leather(0x6a4428, 0x9a6b42), at); if (lv) b.torus(0.044, 0.012, trim, [at[0], at[1], at[2] - 0.03]); };
    b.group({ swing: ['hit', 1.2, [0.155, 0.43, 0]] }, () => {
      limb(1, [0.31, 0.4, 0.17]);
      b.group({ p: [0.31, 0.4, 0.17], r: [0.35, 0, -0.22] }, () => { if (lv === 0) item.sword(b, { len: 0.4, w: 0.046, blade: wood(0xa87a48, 0xe0b880), hilt: wood(0x7a5230, 0xa87848) }); else item.sword(b, { len: 0.42 + lv * 0.06, w: 0.046 + lv * 0.008, blade: steel(0xb4c4b8, 0xf6fff4), hilt: trim, rune: lv === 2 ? 0x8aff6a : undefined, wings: lv - 1, gem: lv === 2 ? 0x8aff6a : undefined }); });
    });
    limb(-1, [-0.27, 0.38, 0.17]);
    b.group({ p: [-0.28, 0.38, 0.235], r: [0, -0.25, 0], s: 0.95 + lv * 0.08 }, () => {
      if (lv < 2) { item.shield(b, { kind: 'round', face: lv ? cloth(0x2f7a3c, 0x6ac068) : wood(0x8a5a33, 0xc89058), rim: lv ? trim : wood(0x5a3820, 0x8a5c36), mark: trim }); if (lv) leaf(b, [0, -0.09, 0.05], 0.2, 0.13, cloth(0xa8e06a, 0xe8ffb8)); }
      else item.shield(b, { face: glossy(0x1f7a3c, 0x5ad070), rim: trim, mark: trim, gem: 0xffe27a });
    });
    if (lv === 0) shroom(b, [0.3, 0, -0.2], 0.9, red);
    if (lv) for (const [x, z, k] of [[0.33, -0.16, 1], [-0.33, -0.12, 0.8], [0.12, -0.35, 0.75], ...(lv === 2 ? [[-0.2, 0.31, 0.7], [0.3, 0.22, 0.62], [-0.18, -0.33, 1.05]] : [])]) shroom(b, [x, 0, z], k * (1 + lv * 0.12), red, dots);
  },

  // 草药学徒 → 草药师 → 百草仙翁
  herbalist(b, lv) {
    const robe = [cloth(0xb09a6a, 0xe4d4a4), cloth(0x4a7a3e, 0x98cc74), satin(0x1f7050, 0x7ae0a0)][lv];
    const apron = [cloth(0x5a8a48, 0x98c870), cloth(0xd8c088, 0xfff0c4), satin(0xe8d8a0, 0xfffbe0)][lv];
    const trim = [leather(0x7a5632, 0xb08a58), leather(0x8a5e30, 0xd0a060), gold()][lv];
    const potion = [0x9ae04a, 0x8dff4a, 0xb0ff5a][lv];
    const straw = { ...cloth(0xb08a44, 0xf0d48a), grain: 6 };
    const green = cloth(0x3a8a3a, 0xa0e070);
    person(b, {
      robe, trim, belt: leather(0x6b4527, 0x9a6b42), panel: apron, hem: 0.255 + lv * 0.014, glove: lv ? leather(0x6a4a2c, 0xa07a4c) : undefined, skin: 0xf2c49a, scarf: lv ? green : null, pads: lv === 2 ? { ...green, gloss: 0.4 } : null, padStyle: { size: 0.84, layers: 3 }, cape: lv === 2 ? cloth(0x1a5a3a, 0x5ac080) : null, capeStyle: { edge: trim, len: 0.54 }, face: { eye: 0x3a6a2a, brow: lv === 2 ? 0xd8dcc8 : 0x6a4426, lash: lv < 2 }, smile: 0.02,
      R: { at: [0.32, 0.52, 0.18], hold: () => item.staff(b, { len: 0.96 + lv * 0.08, paint: wood(0x6b4424, 0xa87a48), top() {
        b.limb([[0, 0, 0], [0.07, 0.07, 0], [0.07, 0.17, 0], [-0.02, 0.21, 0], [-0.06, 0.13, 0]], [0.024, 0.023, 0.02, 0.016, 0.008], wood(0x6b4424, 0xa87a48), { sides: 7, rings: 12 });
        for (const [x, y, a, k] of [[0.08, 0.1, -1.0, 1], [0.06, 0.19, -0.4, 0.9], [-0.03, 0.21, 0.7, 0.8], ...(lv ? [[0.0, 0.0, 1.2, 0.8], [0.07, 0.04, -1.7, 0.7]] : [])]) leaf(b, [x, y, 0], 0.12 * k, 0.07 * k, green, { r: [0, 0, a] });
        if (lv) b.ball(0.032 + lv * 0.008, light(potion, 0xf6ffe0), [0.01, 0.12, 0]);
        if (lv === 2) flower(b, [0.07, 0.2, 0.02], 0.05, cloth(0xfff0f4, 0xffffff));
      } }) },
      L: { at: [-0.31, 0.5, 0.18], hold: () => b.group({ p: [0, 0.07, 0.02] }, () => item.flask(b, potion, 1.1 + lv * 0.16)) },
      head() {
        if (lv < 2) { hair.tail(b, 0x9a5a2c, true, 0x6a3a1c, 0.9); sides((s) => b.limb([[s * 0.17, 0.78, 0.07], [s * 0.2, 0.68, 0.11], [s * 0.18, 0.57, 0.13]], [0.038, 0.034, 0.006], furry(0x6a3a1c, 0x9a5a2c), { sides: 7, rings: 6 })); }
        else { hair.long(b, 0xf0f0e0, true, 0xc8ccb8, 0.36); hat.beard(b, 0xf4f4e8, 1.1); }
        // 斗笠：编一圈叶子和花
        const w = 0.36 + lv * 0.03;
        b.lathe([[w - 0.01, -0.014], [w, 0.008], [0.25, 0.066], [0.175, 0.12], [0.11, 0.2], [0, 0.225]], lv === 2 ? { ...green, double: true } : { ...straw, double: true }, [0, 0.915, -0.02], { seg: 26, r: [-0.16, 0, 0], folds: lv === 2 ? [13, 0.05] : undefined });
        b.group({ p: [0, 0.915, -0.02], r: [-0.16, 0, 0] }, () => {
          b.torus(0.196, 0.019, lv === 2 ? trim : green, [0, 0.108, 0], { r: [Math.PI / 2, 0, 0] });
          if (lv < 2) for (const q of [w - 0.02, 0.29]) b.torus(q, 0.007, cloth(0x8a6428), [0, q > 0.3 ? 0.014 : 0.05, 0], { r: [Math.PI / 2, 0, 0] });
          const bloom = [cloth(0xffe07a, 0xfff6c8), cloth(0xff8ab0, 0xffe0ec), light(0xffa0c8, 0xffffff)][lv];
          for (const a of [[0.5], [0.5, -0.4], [0.62, 0, -0.62]][lv]) flower(b, [Math.sin(a) * 0.21, 0.125, Math.cos(a) * 0.21], 0.05 + lv * 0.004, bloom, undefined, { r: [-0.5, a, 0] });
          for (const a of [0.95, 1.3, -0.95]) b.group({ p: [Math.sin(a) * 0.2, 0.12, Math.cos(a) * 0.2], r: [0.9, a, 0] }, () => leaf(b, [0, 0, 0], 0.11, 0.06, green));
          if (lv === 2) b.group({ p: [0, 0.21, 0] }, () => { b.limb([[0, 0, 0], [0.02, 0.07, 0], [0.06, 0.12, 0]], [0.016, 0.012, 0.004], wood(0x5a8a3a, 0x9ad060), { sides: 6 }); leaf(b, [0.02, 0.06, 0], 0.12, 0.07, green, { r: [0, 0, 0.9] }); leaf(b, [0.04, 0.09, 0], 0.13, 0.075, green, { r: [0, 0, -0.9] }); });
        });
      },
    });
    b.group({ p: [0, 0.5, -0.215], s: 0.94 + lv * 0.1 }, () => { // 背篓
      b.lathe([[0, -0.15], [0.092, -0.15], [0.11, -0.05], [0.128, 0.12], [0.112, 0.12], [0.1, 0.05]], { ...cloth(0x8a5c30, 0xd8a868), grain: 6, double: true }, [0, 0, 0], { seg: 16 });
      for (const y of [-0.1, 0.0, 0.11]) b.torus(0.106 + (y + 0.1) * 0.1, 0.011, cloth(0x6a4420, 0xa87840), [0, y, 0], { r: [Math.PI / 2, 0, 0] });
      for (const [x, z, a, k] of [[-0.05, 0.02, 0.4, 1], [0.05, 0, -0.35, 1.1], [0, -0.04, 0, 1.25], [0.08, 0.03, -0.8, 0.8], [-0.08, -0.01, 0.8, 0.85]]) leaf(b, [x, 0.08, z], 0.2 * k, 0.09, green, { r: [0, 0, a] });
      shroom(b, [0.045, 0.08, 0.06], 0.75, glossy(0xc84a30, 0xf08a5a)); flower(b, [-0.06, 0.2, 0.05], 0.045, cloth(0xb08aff, 0xf0e4ff)); if (lv) flower(b, [0.09, 0.24, 0], 0.045, cloth(0xffc04a, 0xfff0b0));
    });
    if (lv) bird(b, [lv === 1 ? 0.235 : -0.25, 0.7, -0.03], cloth(0x3a9a5a, 0xb8f08a), gold(0xe8901e, 0xffc85a), 0x2a1a10, 1.0);
    if (lv) for (const [x, z, k] of [[0.31, 0.2, 1], [-0.32, 0.15, 0.85], [-0.2, -0.29, 0.95]]) { for (const a of [-0.7, 0, 0.7]) b.group({ p: [x, 0, z], r: [0.25, a * 1.6, 0] }, () => leaf(b, [0, 0, 0], 0.15 * k, 0.07, green, { r: [0, 0, a] })); if (lv === 2) flower(b, [x, 0.13 * k, z + 0.03], 0.045, cloth(0xffa0c0, 0xffffff)); }
    if (lv === 2) orbit(b, 5, 0.52, 0.42, -0.9, (i) => { if (i % 2) { b.ball(0.045, { ...light(potion), glow: 0.75 }, [0, 0, 0]); b.ball(0.02, light(0xffffff), [0.02, 0.03, 0.025]); } else leaf(b, [0, -0.05, 0], 0.13, 0.075, { ...light(0x5ac04a, 0xd8ff9a), glow: 0.5 }, { r: [0.4, 0, 0.5] }); });
  },

  // ---- 蓝 ----
  // 珠宝商 → 珠宝大商 → 珠宝大亨（身边飘着宝石）
  jeweler(b, lv) {
    const robe = [cloth(0x3a6a62, 0x5c9488), cloth(0x14706c, 0x2fb0a0), satin(0x5a1f7a, 0xa848d8)][lv];
    const wrap = [cloth(0xd8c8a0, 0xf0e4c4), cloth(0xf0e2bd, 0xffffff), satin(0xf0b030, 0xffe48a)][lv];
    const jewel = [0xff5a6a, 0xff3f5c, 0x4affc8][lv];
    const box = [wood(0x6b4222, 0x946038), wood(0x7a3a1c, 0xb06a34), satin(0x3a1450, 0x7a34a0)][lv];
    person(b, {
      build: 'broad', robe, trim: lv ? gold() : leather(0xb08a4a, 0xd8b878), belt: cloth(0xc8901c, 0xf0c050), skin: 0xd9a06a, vest: [leather(0x5a4028, 0x8a6a44), satin(0x9a2a3a, 0xd84a54), satin(0x2a1450, 0x5a34a8)][lv], hem: 0.27, panel: lv ? gold() : robe,
      pads: lv === 2 ? gold() : null, padStyle: { size: 0.78, layers: 2 }, cape: lv === 2 ? satin(0x3a1050, 0x8a3ac0) : null, capeStyle: { edge: gold(), len: 0.58 }, face: { eye: 0x3a2a14, brow: 0x2a1a12 }, smile: 0.02,
      R: { at: [0.33, 0.5, 0.2], hold() { b.cyl(0.012, 0.012, 0.22, gold(), [0, 0.08, 0]); b.ball(0.022, gold(), [0, 0.2, 0]); b.limb([[-0.16, 0.16, 0], [0, 0.185, 0], [0.16, 0.16, 0]], [0.008, 0.014, 0.008], gold(), { sides: 6 }); sides((s) => { b.lathe([[0, 0], [0.05, 0.002], [0.08, 0.026], [0.072, 0.028], [0, 0.012]], gold(), [s * 0.155, 0.0, 0], { seg: 14 }); for (const x of [-0.06, 0.06]) b.limb([[s * 0.155 + x, 0.025, 0], [s * 0.155, 0.16, 0]], [0.003, 0.003], gold(), { sides: 4, rings: 2 }); }); b.gem(0.05, light(jewel), [0.155, 0.055, 0], { s: [1, 0.9, 1] }); coin(b, [-0.155, 0.03, 0], 0.042); } },
      L: { at: [-0.32, 0.42, 0.16], hold() { if (lv < 2) { b.lathe([[0.02, -0.12], [0.08, -0.1], [0.095, -0.03], [0.06, 0.03], [0.03, 0.045], [0.046, 0.07]], leather(0x8a5c30, 0xc8924e), [0, -0.04, 0.02], { seg: 16, folds: [7, -0.03] }); coin(b, [0, 0.04, 0.03], 0.04, { r: [1.2, 0, 0.3] }); } else { b.gem(0.11, light(jewel, 0xe8fff8), [0, 0.13, 0.04], { s: [0.9, 1.1, 0.9] }); b.torus(0.06, 0.016, gold(), [0, 0.03, 0.03], { r: [Math.PI / 2, 0, 0] }); } } },
      head() {
        for (let i = 0; i < 4; i++) b.limb([[-0.19 + i * 0.012, 0.91 + i * 0.045, 0.02], [0, 0.94 + i * 0.05, 0.2 - i * 0.03], [0.19 - i * 0.012, 0.93 + i * 0.045, 0.0], [0, 0.95 + i * 0.045, -0.2 + i * 0.03], [-0.19 + i * 0.012, 0.91 + i * 0.045, 0.02]], [0.046, 0.05, 0.046, 0.05, 0.046], wrap, { sides: 7, rings: 22 });
        b.ball(0.12, wrap, [0, 1.06, 0], { s: [1, 0.75, 1] });
        b.torus(0.042, 0.012, gold(), [0, 0.985, 0.215]); b.gem(0.04, light(jewel), [0, 0.985, 0.225], { s: [0.9, 1.2, 0.6] });
        hat.beard(b, 0x3a261a, 0.2 + lv * 0.25);
        if (lv) plume(b, cloth([0, 0xf4f0e0, 0x4ae0c0][lv], [0, 0x2fb0a0, 0xf0ffe8][lv]), [[0, 1.02, 0.2], [0.03, 1.2, 0.16], [0.08, 1.34 + lv * 0.05, 0.0]], 0.044);
        if (lv) sides((s) => b.torus(0.022, 0.006, gold(), [s * 0.2, 0.735, 0]));
      },
    });
    // 背上的货箱
    const w = 0.34 + lv * 0.05;
    b.block(w, 0.4 + lv * 0.05, 0.2, box, [0, 0.52, -0.28]);
    for (const y of [0.34, 0.52, 0.71 + lv * 0.02]) b.block(w + 0.02, 0.036, 0.22, lv ? gold(0xc98f3a) : leather(0x4a3020), [0, y, -0.28]);
    sides((s) => b.limb([[s * 0.12, 0.72, -0.2], [s * 0.15, 0.68, 0.02], [s * 0.13, 0.5, 0.15]], [0.02, 0.022, 0.02], leather(0x4a3020), { sides: 6 }));
    if (lv < 2) for (const [x, c] of [[-0.11, 0x5ec8ff], [0.02, 0xff5a7a], [0.13, 0x8be04a]].slice(0, 2 + lv)) b.group({ p: [x, 0.81 + lv * 0.03, -0.27] }, () => item.flask(b, c, 0.72));
    b.cyl(0.036, 0.036, 0.34, cloth(0xe8dcc0, 0xfff6e0), [0.02, 0.8 + lv * 0.03, -0.35], { r: [0, 0, 1.3], seg: 9 });
    if (lv === 2) { for (const [x, z, h, c] of [[-0.12, -0.26, 0.2, 0x4affc8], [0, -0.3, 0.26, 0xff5ac8], [0.12, -0.26, 0.2, 0x5ab4ff]]) crystal(b, [x, 0.76, z], h, 0.055, {}, { ...ice(c, 0xffffff), glow: 0.5 }); orbit(b, 6, 0.52, 0.46, 1, (i) => b.gem(0.06, light([0xff4a6a, 0x4affc8, 0x5ab4ff][i % 3], 0xffffff), [0, 0, 0], { s: [0.8, 1.2, 0.8] })); pile(b, [0.34, 0.02, 0.18], 7); }
    if (lv === 1) pile(b, [0.35, 0.02, 0.16], 4);
  },

  // 侍从骑士 → 骑士 → 皇家骑士
  knight(b, lv) {
    const plate = [steel(0x7e8898, 0xb4bece), steel(0xa4b0c6, 0xe2eaf6), steel(0xc8d0e4, 0xffffff)][lv];
    const under = steel(0x626c80, 0x8a94a8);
    const trim = lv === 0 ? steel(0x5a6478, 0x8a94a8) : gold();
    const cloak = [cloth(0x4a5f8a, 0x7088b8), cloth(0x2050b4, 0x4a86f4), cloth(0xa81c2c, 0xf0484a)][lv];
    person(b, {
      build: lv ? 'broad' : 'norm', top: under, legs: under, boots: plate, greaves: plate, chest: plate, pads: plate, padStyle: { size: 0.92 + lv * 0.08, layers: 1 + lv, spike: 0 }, skirt: cloak, tassets: lv ? plate : null, trim, cape: lv ? cloak : null, capeStyle: { edge: lv === 2 ? trim : null, len: 0.58 },
      sleeve: under, bracer: plate, glove: leather(0x3a3440, 0x6a6474), neck: under, head: null, skin: under, pouch: false,
      R: { at: [0.33, 0.5, 0.17], turn: [0.25, 0, -0.25], hold: () => item.sword(b, { len: 0.52 + lv * 0.1, w: 0.046 + lv * 0.007, hilt: trim, gem: lv ? 0x6ab8ff : undefined, rune: lv === 2 ? 0xfff0a0 : undefined, wings: lv }) },
      L: { at: [-0.3, 0.44, 0.17], swing: 0.15, turn: [0, -0.2, 0], hold: () => b.group({ p: [0, -0.02, 0.06], s: 1 + lv * 0.12 }, () => item.shield(b, { kind: lv ? 'kite' : 'round', face: [steel(0x5a6e98, 0x8aa0cc), glossy(0x1f4fb0, 0x4a86f4), glossy(0xb02030, 0xf0504a)][lv], rim: trim === gold ? trim : (lv ? gold() : plate), mark: trim, gem: lv === 2 ? 0xfff0a0 : undefined })) },
      head: undefined,
    });
    atHead(b, () => {
      hat.helm(b, plate, trim, lv ? [0, cloth(0xd02a34, 0xff6a5a), cloth(0xf4f0ff, 0xffffff)][lv] : undefined, { glow: lv === 2 ? 0xffe27a : undefined });
      if (lv === 2) sides((s) => wing(b, s, cloth(0xe8e4f4, 0xffffff), { p: [0.2, 0.86, 0], size: 0.62, feather: true, amp: 0.04, tilt: 0.7, tip: gold() }));
    });
  },

  // 见习使者 → 圣光使者 → 太阳使者（光翼）
  sunkeeper(b, lv) {
    const robe = [cloth(0xb8a888, 0xe0d4b8), cloth(0xe0d6c0, 0xffffff), satin(0xf0e8d8, 0xffffff)][lv];
    const accent = [cloth(0x8a6a3a, 0xb8945a), cloth(0xc8901c, 0xf4c850), cloth(0xb81e34, 0xf0484a)][lv];
    const trim = lv ? gold() : leather(0xb08a4a, 0xd8b878);
    person(b, {
      robe, trim, belt: accent, panel: accent, pouch: lv === 0, scarf: lv === 0 ? accent : null, pads: lv ? (lv === 2 ? gold() : accent) : null, padStyle: { size: 0.78, layers: lv }, cape: lv ? accent : null, capeStyle: { edge: trim, len: 0.46 + lv * 0.06 }, hem: 0.25 + lv * 0.014, face: { eye: lv === 2 ? undefined : 0x3a6ab0, glow: lv === 2 ? 0xffe27a : undefined, brow: 0xb8a88a },
      R: { at: [0.31, 0.5, 0.16], hold: () => item.staff(b, { len: 1.0 + lv * 0.08, paint: lv ? gold(0xd89c2c, 0xffe08a) : wood(0x7a5230, 0xb08050), top() {
        b.ball(0.06 + lv * 0.013, light(0xfff3b0, 0xffffff), [0, 0.08, 0]);
        b.torus(0.105 + lv * 0.018, 0.015, trim, [0, 0.08, 0]);
        if (lv) ring(4 + lv * 4, (x, y) => b.cone(0.02, 0.055 + lv * 0.025, gold(), [x * (0.11 + lv * 0.018), 0.08 + y * (0.11 + lv * 0.018), 0], { r: [0, 0, Math.atan2(y, x) - Math.PI / 2], seg: 5 }));
      } }) },
      L: { at: [-0.25, 0.5, 0.21], hold() { b.group({ p: [0, 0.04, 0.03], r: [0.5, 0.2, 0], swing: lv === 2 ? ['bob', 0.02] : undefined }, () => { const c = [leather(0x5a3a22, 0x8a5c36), leather(0x8a2a2a, 0xc04a3a), gold()][lv]; sides((s) => { b.block(0.1, 0.02, 0.15, c, [s * 0.05, 0.004, 0], { r: [0, 0, s * 0.18] }); b.block(0.09, 0.022, 0.135, lv === 2 ? light(0xfff6d0) : cloth(0xf4ecd8, 0xffffff), [s * 0.047, 0.022, 0], { r: [0, 0, s * 0.18] }); }); if (lv === 2) b.group({ p: [0, 0.08, 0] }, () => { b.ball(0.036, light(0xffe27a, 0xffffff), [0, 0.07, 0]); ring(8, (x, y, i, a) => b.cone(0.01, 0.035, light(0xffe27a), [x * 0.046, 0.07 + y * 0.046, 0], { r: [0, 0, a - Math.PI / 2], seg: 5 })); }); }); } },
      head() {
        if (lv === 0) { hair.short(b, 0xc8b898, true); hat.hood(b, robe, { rim: accent }); return; }
        hair.long(b, lv === 2 ? 0xfff4d8 : 0xd8d2c4, true, lv === 2 ? 0xf0c870 : 0xb0a898, 0.3 + lv * 0.08);
        b.lathe([[0.205, -0.02], [0.21, 0.03], [0.2, 0.07]], trim, [0, 0.9, 0], { seg: 20, r: [-0.1, 0, 0], double: true });
        // 太阳冠：额前一轮太阳，后面一圈光芒
        ring(11 + lv * 2, (x, y, i) => { if (y > -0.3) b.cone(0.026, (i % 2 ? 0.13 : 0.2) + lv * 0.02, gold(), [x * 0.15, 1.06 + y * 0.15, -0.01], { r: [0, 0, Math.atan2(y, x) - Math.PI / 2], seg: 5 }); }, Math.PI / 2);
        b.lathe([[0, -0.02], [0.15, -0.02], [0.165, 0], [0.15, 0.022], [0.1, 0.03], [0, 0.036]], gold(), [0, 1.06, 0.0], { seg: 22, r: [Math.PI / 2, 0, 0] });
        b.lathe([[0, 0], [0.105, 0], [0.09, 0.02], [0, 0.034]], robe, [0, 1.06, 0.022], { seg: 18, r: [Math.PI / 2, 0, 0] });
        b.ball(0.05 + lv * 0.006, light(lv === 2 ? 0xffd84a : 0xffb03a, 0xfff6c8), [0, 1.06, 0.05], { s: [1, 1, 0.6] });
      },
    });
    if (lv === 2) { sides((s) => wing(b, s, { ...light(0xffe9a0, 0xffffff), glow: 0.75 }, { p: [0.1, 0.62, -0.16], size: 1.0, feather: true, amp: 0.16, tilt: 0.35, tip: gold() })); rune(b, 0.31, 0.01, 0xffe27a); }
  },

  // 冰霜学徒 → 冰霜法师 → 冰雪女皇
  frostmage(b, lv) {
    const robe = [cloth(0x47639c, 0x90b4e4), cloth(0x20409c, 0x8fc4ff), satin(0x2a5ad8, 0xe0f4ff)][lv];
    const frost = ice(0x4fb4f0, 0xe6fbff);
    const locks = [0xa8c4e4, 0xd8ecff, 0xffffff][lv];
    person(b, {
      build: 'slim', robe, trim: lv ? frost : cloth(0xd8e8f8, 0xffffff), belt: frost, pouch: false, panel: lv ? cloth(0xd0e8ff, 0xffffff) : robe, scarf: lv < 2 ? furry(0xd8e8f8, 0xffffff) : null, skin: 0xf0dce8, hem: 0.255 + lv * 0.016, pads: lv ? frost : null, padStyle: { size: 0.7 + lv * 0.1, layers: lv, spike: lv }, cape: lv === 2 ? satin(0x3a7ae8, 0xe8f8ff) : null, capeStyle: { edge: furry(0xe0f0ff, 0xffffff), len: 0.62, width: 1.1 },
      face: { eye: 0x2a6ae0, brow: 0xb8d4f4, lash: true, glow: lv === 2 ? 0x8fe8ff : undefined }, mouth: 0x7a5a9a,
      R: { at: [0.33, 0.6, 0.17], hold() { b.group({ swing: ['spin', 1.6, [0, 0, 0]] }, () => { const q = 0.1 + lv * 0.035; ring(6, (x, z) => { b.limb([[0, 0.17, 0], [x * q, 0.17 + z * q, 0]], [0.014, 0.008], light(0xe6fbff), { sides: 5, rings: 2 }); for (const w of [-0.5, 0.5]) b.limb([[x * q * 0.62, 0.17 + z * q * 0.62, 0], [x * q * 0.8 - z * q * 0.3 * w * 2, 0.17 + z * q * 0.8 + x * q * 0.3 * w * 2, 0]], [0.009, 0.004], light(0xe6fbff), { sides: 4, rings: 2 }); b.gem(0.02, light(0x9fe8ff), [x * q * 1.1, 0.17 + z * q * 1.1, 0]); }); b.gem(0.05, light(0xffffff), [0, 0.17, 0]); }); } },
      L: { at: [-0.33, 0.5, 0.14], turn: [0.1, 0, 0.12], hold: () => item.staff(b, { len: 0.9 + lv * 0.14, paint: lv ? steel(0x6a9ad8, 0xd8ecff) : wood(0x5a4a5a, 0x8a7a8a), top() { crystal(b, [0, 0, 0], 0.18 + lv * 0.05, 0.05, {}, frost); if (lv) sides((s) => crystal(b, [s * 0.03, 0.0, 0], 0.13 + lv * 0.03, 0.032, { r: [0, 0, -s * 0.75] }, frost)); if (lv === 2) b.torus(0.12, 0.012, light(0xc8f4ff), [0, 0.12, 0], { r: [1.2, 0, 0] }); } }) },
      head() {
        hair.long(b, locks, lv < 2, [0x7a9ac8, 0x9ac0f0, 0xa8d4ff][lv], 0.4 + lv * 0.08);
        sides((s) => b.limb([[s * 0.12, 0.94, 0.13], [s * 0.19, 0.84, 0.12], [s * 0.175, 0.68, 0.13]], [0.03, 0.04, 0.006], furry([0x7a9ac8, 0x9ac0f0, 0xa8d4ff][lv], locks), { rings: 6, sides: 7 }));
        if (lv < 2) { hat.wizard(b, lv ? cloth(0x1a3488, 0x5a90f4) : cloth(0x3f588c, 0x7a9ad0), lv ? frost : cloth(0xd8e8f8, 0xffffff), -0.14); if (lv) for (const [x, r] of [[-0.09, 0.4], [0, 0], [0.09, -0.4]]) crystal(b, [x, 0.97, 0.18], 0.15 - Math.abs(x) * 0.5, 0.028, { r: [-0.1, 0, r] }, frost); }
        else { b.torus(0.206, 0.018, steel(0x8ab4e8, 0xffffff), [0, 0.94, 0], { r: [Math.PI / 2 - 0.14, 0, 0] }); ring(11, (x, z) => { if (z > -0.55) crystal(b, [x * 0.2, 0.95 + z * 0.02, z * 0.2], 0.16 + Math.max(0, z) * 0.22, 0.034, { r: [z * 0.25 - 0.1, 0, -x * 0.35] }, frost); }, Math.PI / 2); b.gem(0.04, light(0x6ae0ff), [0, 0.965, 0.225], { s: [0.8, 1.4, 0.6] }); }
      },
    });
    for (const [x, z, h] of [[0.29, 0.12, 0.2], [-0.3, 0.1, 0.24], [0.22, -0.24, 0.26], [-0.22, -0.23, 0.18], [-0.1, 0.31, 0.12]].slice(0, 1 + lv * 2)) crystal(b, [x, 0, z], h * (0.8 + lv * 0.25), 0.05, { r: [z * 0.6, 0, -x * 0.9] }, frost);
    if (lv === 2) { b.group({ p: [0, 0.66, -0.18] }, () => { for (const a of [-1.25, -0.8, -0.38, 0.38, 0.8, 1.25]) crystal(b, [Math.sin(a) * 0.06, 0, 0], 0.62 - Math.abs(Math.abs(a) - 0.8) * 0.4, 0.055, { r: [-0.25, 0, -a] }, { ...frost, glow: 0.35 }); }); orbit(b, 6, 0.53, 0.42, 1.3, () => crystal(b, [0, -0.06, 0], 0.15, 0.03, {}, frost)); }
  },

  // 火舞者 → 烈焰舞姬 → 凤凰舞姬
  flamedancer(b, lv) {
    const top = [cloth(0xa8483a, 0xd87a58), cloth(0xc01e2e, 0xff5a3a), satin(0xd8301a, 0xffa02a)][lv];
    const trim = lv ? gold() : leather(0xc8923a, 0xe8b860);
    const sk = skin(0xe0a47a, 0xf0c096);
    person(b, {
      build: 'slim', top, legs: lv === 2 ? satin(0x7a1420, 0xc83a2a) : sk, boots: lv ? gold(0xd89428, 0xffd76a) : leather(0x7a4c2a, 0xa87446), skirt: [cloth(0xc87a3a, 0xa83a2a), cloth(0xf08a2a, 0xd0202e), satin(0xffb02a, 0xe0301a)][lv], flare: 1.6 + lv * 0.12, trim, skin: 0xe8b488, sleeve: sk, bare: true, cuff: trim, bracer: lv ? gold() : null, belt: trim, pouch: false, collar: null, face: { eye: 0x9a3a10, brow: 0x5a1a14, lash: true, glow: lv === 2 ? 0xffc43a : undefined }, mouth: 0xb8282a,
      pads: lv === 2 ? gold() : null, padStyle: { size: 0.68, layers: 2, spike: 1 },
      R: { at: [0.37, 0.68, 0.1], swing: 0.5, hold: () => hoop(b, 0.12 + lv * 0.018, 5 + lv) },
      L: { at: [-0.37, 0.52, 0.14], swing: 0.5, hold() { if (lv) hoop(b, 0.12 + lv * 0.018, 5 + lv); else b.limb([[0, -0.02, 0], [0.02, 0.14, 0.02], [-0.04, 0.24, 0.04]], [0.012, 0.02, 0.005], cloth(0xc87a3a, 0xf0b060), { sides: 6 }); } },
      head() {
        if (lv < 2) hair.tail(b, [0x7a2a1e, 0x9a1c1e][lv], false, [0x5a1a14, 0xe0502a][lv], 0.9 + lv * 0.25);
        else { hair.short(b, 0xe0301a, false, 0xffb03a); b.group({ p: [0, 0.98, -0.08], r: [-0.5, 0, 0] }, () => { item.flame(b, 1.25); sides((s) => b.group({ p: [s * 0.08, -0.03, 0], r: [0, 0, -s * 0.5] }, () => item.flame(b, 0.9))); }); }
        b.torus(0.202, 0.015, trim, [0, 0.905, -0.005], { r: [Math.PI / 2 - 0.15, 0, 0] });
        b.gem(0.036, light(0xffb02a), [0, 0.92, 0.205], { s: [0.8, 1.3, 0.6] });
        sides((s) => { b.torus(0.026, 0.006, trim, [s * 0.2, 0.725, 0.01]); if (lv) plume(b, cloth(0xffc43a, 0xe0301a), [[s * 0.17, 0.92, -0.04], [s * 0.26, 0.94, -0.15], [s * 0.3, 0.88, -0.3]], 0.036); });
      },
    });
    for (const a of [-0.9, 0, 0.9]) b.group({ swing: ['sway', 0.4, [0, 0.4, 0]] }, () => b.limb([[Math.sin(a) * 0.12, 0.42, -Math.cos(a) * 0.12], [Math.sin(a) * 0.24, 0.3, -Math.cos(a) * 0.24], [Math.sin(a) * 0.28, 0.12, -Math.cos(a) * 0.32]], [0.03, 0.046, 0.008], cloth(lv ? 0xffb43a : 0xd8a060, 0xe0402a), { s: [1, 1, 1], rings: 7 }));
    if (lv) b.group({ swing: ['spin', 2.6] }, () => { const q = 0.42 + lv * 0.035; b.torus(q, 0.015, light(0xff8a2a), [0, 0.3, 0], { r: [Math.PI / 2, 0, 0] }); ring(4 + lv * 2, (x, z) => b.group({ p: [x * q, 0.3, z * q] }, () => item.flame(b, 0.5 + lv * 0.1))); });
    if (lv === 2) sides((s) => wing(b, s, { ...light(0xff7a1a, 0xffe27a), glow: 0.8 }, { p: [0.08, 0.6, -0.14], size: 0.98, feather: true, amp: 0.26, tilt: 0.35, tip: { ...light(0xe0301a, 0xffa02a), glow: 0.7 } }));
  },

  // 闪电学徒 → 闪电法师 → 风暴大法师
  lightning(b, lv) {
    const robe = [cloth(0x4a5590, 0x7486c8), cloth(0x2434a0, 0x5a8cff), satin(0x3a1c9a, 0x6a7aff)][lv];
    const trim = lv ? gold() : cloth(0xd8b04a, 0xf0d07a);
    person(b, {
      robe, trim, belt: lv ? gold() : leather(0x5a3a22), panel: lv ? cloth(0xe8c03a, 0xfff0a0) : robe, scarf: lv === 0 ? cloth(0xd8a82a, 0xffd85a) : null, hem: 0.25 + lv * 0.014, pads: lv ? (lv === 2 ? gold() : robe) : null, padStyle: { size: 0.76 + lv * 0.06, layers: lv, spike: lv === 2 ? 3 : 0 }, cape: lv === 2 ? satin(0x24107a, 0x7a5aff) : null, capeStyle: { edge: gold(), len: 0.58 },
      face: { glow: lv ? 0xbfe8ff : undefined, eye: 0x3a5ad0, brow: lv ? 0xf4f4ff : 0x4a3a2a, angry: lv === 2 }, mouth: lv ? null : undefined,
      R: { at: [0.31, 0.52, 0.17], hold: () => item.staff(b, { len: 1 + lv * 0.08, paint: lv ? wood(0x2a3066, 0x5a66b0) : wood(0x7a5230, 0xa87844), top() { if (lv) sides((s) => b.limb([[0, -0.02, 0], [s * 0.1, 0.06, 0], [s * 0.065, 0.2 + lv * 0.03, 0]], [0.022, 0.022, 0.005], gold(), { rings: 7 })); b.ball(0.05 + lv * 0.012, light(0xa8dcff, 0xffffff), [0, lv ? 0.11 : 0.02, 0]); if (lv) bolt(b, [0, 0.2, 0], 0.55 + lv * 0.2); if (lv === 2) b.torus(0.13, 0.009, light(0x9fdcff), [0, 0.11, 0], { r: [1.1, 0.4, 0] }); } }) },
      L: { at: [-0.32, 0.58, 0.18], hold: () => b.group({ swing: ['bob', 0.025] }, () => { b.ball(0.04 + lv * 0.016, light(0xc8ecff, 0xffffff), [0, 0.12, 0]); bolt(b, [0, 0.13, 0], 0.4 + lv * 0.16); if (lv) bolt(b, [0.02, 0.11, 0.02], 0.35 + lv * 0.1, { r: [0, 0, -1.4] }); }) },
      head() {
        if (lv === 0) { hair.spikes(b, 0xe8b83a, 0xfff0a0, 0.72); b.torus(0.202, 0.018, robe, [0, 0.9, 0], { r: [Math.PI / 2 - 0.12, 0, 0] }); return; }
        hair.long(b, 0xe8ecff, true, 0xb0bcec, 0.26);
        hat.beard(b, 0xf0f4ff, 1 + lv * 0.4);
        if (lv === 1) { hat.wizard(b, cloth(0x1c2a88, 0x5a80fa), gold(), 0.14); bolt(b, [0, 1.06, 0.14], 0.62, { r: [-0.2, 0, 0] }); }
        else { hair.short(b, 0xe8ecff, false, 0xb0bcec); hat.crown(b, 0.212, 0.945, gold(), 0x7fd8ff); for (const [x, r, k] of [[-0.13, 0.5, 0.75], [0, 0, 1.15], [0.13, -0.5, 0.75]]) bolt(b, [x, 1.1, 0.08], k, { r: [-0.1, 0, r] }); }
      },
    });
    if (lv === 2) { // 背后的雷环
      b.torus(0.36, 0.014, light(0x9fdcff), [0, 0.82, -0.24]);
      ring(8, (x, y, i, a) => bolt(b, [x * 0.38, 0.82 + y * 0.38, -0.24], 0.62, { r: [0, 0, a - Math.PI / 2] }));
      orbit(b, 4, 0.52, 0.35, 1.9, () => { b.ball(0.036, light(0xe8f8ff), [0, 0, 0]); bolt(b, [0, -0.04, 0], 0.55); });
    } else if (lv) orbit(b, 3, 0.47, 0.35, 1.7, () => bolt(b, [0, 0, 0], 0.5));
  },

  // 花苞精灵 → 花仙子 → 百花仙子
  fairy(b, lv) {
    const petal = [cloth(0xe86a96, 0xffd0de), cloth(0xe04a9a, 0xffc4e8), satin(0x9a4ae0, 0xffc0f4)][lv];
    const inner = [cloth(0xffb8cc, 0xfff0f4), cloth(0xffa8d8, 0xfff0fa), light(0xffc8f4, 0xffffff)][lv];
    const locks = [0xf0a04a, 0xff86b4, 0xffe08a][lv];
    const tip = [0xc8702a, 0xd84a88, 0xf09ad0][lv];
    const trim = lv ? gold() : cloth(0x4a9a3a, 0xa0e070);
    const green = cloth(0x3a9a4a, 0xa8e87a);
    const film = [{ c: 0xffb0cc, c2: 0xffe8f2, metal: 0, gloss: 0.7, glow: 0.35, grain: 0 }, { c: 0xff7ac0, c2: 0xffd0ec, metal: 0, gloss: 0.8, glow: 0.42, grain: 0 }, { c: 0x9a6aff, c2: 0xf4c8ff, metal: 0, gloss: 0.8, glow: 0.55, grain: 0 }][lv];
    const veil = [light(0xfff0f6, 0xffffff), light(0xfff0b8, 0xffffff), light(0xfff4c0, 0xffffff)][lv];
    b.group({ p: [0, 0.1, 0], swing: ['bob', 0.04] }, () => {
      sides((s) => flutter(b, s, film, veil, { size: 0.86 + lv * 0.17, amp: 0.42, gem: lv ? light(0xffe27a, 0xffffff) : undefined }));
      person(b, {
        build: 'slim', top: petal, legs: cloth(0xfff0e4, 0xffffff), boots: { ...green, gloss: 0.3 }, cuffs: trim, trim, belt: green, pouch: false, sleeve: inner, puff: true, cuff: trim, skin: 0xffd8bc, scarf: null, pads: lv === 2 ? { ...petal, double: true } : null, padStyle: { size: 0.7, layers: 2 }, face: { eye: [0x3a7a3a, 0x8a3a8a, 0x6a3ad0][lv], brow: tip, lash: true, gap: 0.076, r: 0.039 }, mouth: 0xd04a5a, smile: 0.024,
        R: { at: [0.31, 0.56, 0.17], hold: () => item.staff(b, { len: 0.72 + lv * 0.1, paint: lv === 2 ? gold() : wood(0x4a8a3a, 0x9ad070), top() { // 花杖
          b.group({ p: [0, 0.06, 0], r: [-0.25, 0, 0] }, () => { ring(6 + lv * 2, (x, y, i, a) => leaf(b, [x * 0.03, y * 0.03, 0], 0.1 + lv * 0.022, 0.06, inner, { r: [0, 0, a - Math.PI / 2] })); b.ball(0.04 + lv * 0.008, light(0xffd23a, 0xfff8c8), [0, 0, 0.012], { s: [1, 1, 0.7] }); });
          leaf(b, [0, -0.1, 0], 0.11, 0.06, green, { r: [0, 0, -1.0] }); leaf(b, [0, -0.14, 0], 0.11, 0.06, green, { r: [0, 0, 1.0] });
        } }) },
        L: { at: [-0.32, 0.58, 0.16], hold: () => b.group({ p: [0, 0.08, 0.03], swing: ['bob', 0.025] }, () => { b.ball(0.04 + lv * 0.012, light(0xffe89a, 0xffffff)); ring(3 + lv, (x, z) => b.ball(0.014, light(0xff9ad0, 0xffffff), [x * 0.09, 0.02 + x * 0.03, z * 0.09])); }) },
        head() {
          if (lv === 0) hair.short(b, locks, false, tip); else hair.long(b, locks, false, tip, 0.4 + lv * 0.09);
          if (lv === 0) { b.group({ p: [0, 1.0, -0.02] }, () => { for (const [a, k] of [[0.7, 1], [-0.7, 1], [0, 0.8]]) leaf(b, [0, 0, 0], 0.15 * k, 0.09, green, { r: [0.1, 0, a] }); flower(b, [0, 0.03, 0.05], 0.062, petal, undefined, { r: [-0.5, 0, 0] }); }); }
          else {
            b.torus(0.202, 0.016, lv === 2 ? gold() : green, [0, 0.925, -0.005], { r: [Math.PI / 2 - 0.16, 0, 0] });
            for (const [i, a] of [0, 0.62, -0.62, 1.25, -1.25, 1.95, -1.95].entries()) flower(b, [Math.sin(a) * 0.21, 0.935 + Math.cos(a) * 0.03, Math.cos(a) * 0.205], i ? 0.046 : 0.064, [petal, cloth(0xfff0b0, 0xffffff), cloth(0xffb0d0, 0xffffff)][i % 3], undefined, { r: [-0.25, a, 0] });
            for (const a of [0.32, -0.32, 0.95, -0.95, 1.6, -1.6]) b.group({ p: [Math.sin(a) * 0.205, 0.94, Math.cos(a) * 0.2], r: [0.35, a, 0] }, () => leaf(b, [0, 0, 0], 0.09, 0.055, green));
            if (lv === 2) ring(7, (x, z, i) => { if (z > -0.75) b.group({ p: [x * 0.17, 0.99, z * 0.17], r: [z * 0.3, 0, -x * 0.42] }, () => { b.cone(0.018, 0.16 + (i % 2) * 0.05, gold(), [0, 0, 0], { seg: 6 }); b.ball(0.022, light(0xff9af0, 0xffffff), [0, 0.17 + (i % 2) * 0.05, 0]); }); }, Math.PI / 2);
          }
          sides((s) => { b.limb([[s * 0.17, 0.81, 0.0], [s * 0.25, 0.87, -0.02], [s * 0.31, 0.95, -0.05]], [0.036, 0.026, 0.004], skin(0xffd8bc, 0xffe8d4), { sides: 7, rings: 5 }); b.limb([[s * 0.07, 1.0, 0.08], [s * 0.1, 1.13, 0.12], [s * 0.15, 1.2, 0.16]], [0.007, 0.006, 0.005], cloth(tip), { sides: 5 }); b.ball(0.019, light(0xffe27a, 0xffffff), [s * 0.15, 1.2, 0.16]); });
        },
      });
      for (const [n, r, y, len, tilt, paint, off] of [[8, 0.095, 0.425, 0.27 + lv * 0.02, 0.62, petal, 0], [8, 0.085, 0.43, 0.2, 0.9, inner, 0.39], ...(lv === 2 ? [[8, 0.09, 0.42, 0.33, 0.4, inner, 0.39]] : [])]) // 一层层花瓣裙
        ring(n, (x, z, i, a) => b.group({ p: [x * r, y, z * r], r: [0, Math.PI / 2 - a, 0], swing: ['sway', 0.14, [0, 0.4, 0]] }, () => b.group({ r: [Math.PI - tilt, 0, 0] }, () => leaf(b, [0, 0, 0], len, 0.15 + lv * 0.01, paint, { bevel: 0.01 }))), off);
      if (lv) sides((s) => b.group({ swing: ['sway', 0.32, [0, 0.42, 0]] }, () => b.limb([[s * 0.05, 0.42, -0.1], [s * 0.18, 0.3, -0.2], [s * 0.24, 0.12, -0.22], [s * 0.34, 0.0, -0.26]], [0.018, 0.034, 0.028, 0.004], inner, { sides: 6, rings: 9 })));
    });
    b.torus(0.23 + lv * 0.03, 0.012, light([0xffa8c8, 0xff8ad0, 0xd08aff][lv]), [0, 0.012, 0], { r: [Math.PI / 2, 0, 0] });
    for (const a of lv ? [0.6, 1.9, 3.3, 4.5, 5.6] : [0.9, 3.4]) { b.limb([[Math.sin(a) * 0.31, 0, Math.cos(a) * 0.31], [Math.sin(a) * 0.32, 0.09, Math.cos(a) * 0.32]], [0.009, 0.006], green, { sides: 5, rings: 2 }); flower(b, [Math.sin(a) * 0.32, 0.1, Math.cos(a) * 0.32], 0.045, a > 3 ? cloth(0xfff0b0, 0xffffff) : petal, undefined, { r: [-0.9, 0, 0] }); }
    if (lv) orbit(b, 3 + lv * 2, 0.52, 0.5, -1.2, (i) => (i % 2 ? b.ball(0.026, light(0xffe89a, 0xffffff)) : flower(b, [0, 0, 0], 0.05, { ...petal, glow: 0.35 }, undefined, { r: [-0.6, 0, 0] })));
  },

  // ---- 金 ----
  // 飞刀客 → 千刃 → 飞刀宗师
  knifer(b, lv) {
    const top = [cloth(0x6e3a2a, 0xa05c42), cloth(0x7a1e1e, 0xc03a30), cloth(0x1c1622, 0x4a3a52)][lv];
    const trim = lv === 2 ? gold() : leather(0x8a5c36, 0xb88450);
    const sash = [cloth(0xb8402c, 0xe0684a), cloth(0xd02a24, 0xff5a40), satin(0xc01428, 0xff4a4a)][lv];
    const blade = lv === 2 ? steel(0xe8c8d0, 0xffffff) : steel(0xaab4c4, 0xf0f4fa);
    const fan = (n) => () => { for (let i = 0; i < n; i++) b.group({ r: [0.9, (i - (n - 1) / 2) * 0.42, 0] }, () => item.dagger(b, { len: 0.21 + lv * 0.03, blade, hilt: trim, rune: lv === 2 ? 0xff4a5a : undefined })); };
    person(b, {
      build: lv ? 'norm' : 'slim', top, legs: cloth(0x3a322c, 0x5a4e44), skirt: lv ? top : null, flare: 1.4, vest: lv < 2 ? leather(0x5a3822, 0x8a5c36) : null, chest: lv === 2 ? leather(0x2a1c24, 0x6a3a44) : null, trim, belt: sash, bracer: leather(0x3a2820, 0x6a4a38), glove: lv ? leather(0x2a2020, 0x5a4440) : undefined, pads: lv ? leather(lv === 2 ? 0x2a1c24 : 0x5a3822, lv === 2 ? 0x7a3a48 : 0x8a5c36) : null, padStyle: { size: 0.8, layers: 1 + lv, spike: lv }, scarf: sash, face: { eye: 0x5a2a14, brow: 0x1a1210, angry: true, glow: lv === 2 ? 0xff5a4a : undefined }, mouth: null,
      R: { at: [0.34, 0.54, 0.2], hold: fan(2 + lv) }, L: { at: [-0.34, 0.52, 0.17], hold: fan(1 + lv) },
      head() {
        hair.tail(b, 0x3a2a26, lv === 1, 0x17100f, 1 + lv * 0.3);
        if (lv === 0) { b.torus(0.202, 0.026, sash, [0, 0.905, 0], { r: [Math.PI / 2 - 0.1, 0, 0] }); }
        if (lv === 1) {
          b.lathe([[0.4, -0.012], [0.41, 0.01], [0.24, 0.1], [0.09, 0.2], [0, 0.235]], { ...cloth(0xa87a38, 0xe8c277), grain: 6, double: true }, [0, 0.9, 0], { seg: 28, r: [-0.1, 0, 0] });
          for (const q of [0.4, 0.3, 0.2, 0.11]) b.torus(q, 0.008, cloth(0x7a5420), [0, 1.0 - q * 0.52 + 0.12 + (q > 0.35 ? -0.02 : 0), 0], { r: [Math.PI / 2 - 0.1, 0, 0] });
        }
        b.lathe([[0.182, -0.08], [0.206, -0.02], [0.206, 0.02]], sash, [0, 0.755, 0.004], { from: -1.4, arc: 2.8, seg: 14 });
        if (lv === 2) { // 金翎额冠
          for (const s of [-1, 1]) for (const [a, h] of [[0.35, 0.2], [0.75, 0.26], [1.15, 0.2]]) b.group({ p: [s * Math.sin(a) * 0.2, 0.93, Math.cos(a) * 0.2 - 0.02], r: [-0.2, s * a, -s * 0.45] }, () => leaf(b, [0, 0, 0], h, 0.06, gold()));
          b.gem(0.034, light(0xff4a4a, 0xffffff), [0, 0.95, 0.205], { s: [0.8, 1.4, 0.7] });
          b.torus(0.202, 0.02, gold(), [0, 0.92, 0], { r: [Math.PI / 2 - 0.12, 0, 0] });
        }
      },
    });
    for (const s of lv ? [-1, 1] : [1]) b.group({ swing: ['sway', 0.3, [0, 0.72, 0]] }, () => b.limb([[s * 0.05, 0.69, -0.1], [s * 0.22, 0.64, -0.25], [s * (0.38 + lv * 0.03), 0.62, -0.32], [s * (0.54 + lv * 0.05), 0.5 - lv * 0.04, -0.36]], [0.038, 0.052, 0.045, 0.006], sash, { s: [1, 1, 1], rings: 11 }));
    if (lv < 2) b.limb([[-0.16, 0.62, 0.09], [0, 0.52, 0.165], [0.13, 0.43, 0.13]], [0.018, 0.02, 0.018], leather(0x2a1c16), { sides: 6 });
    for (const [x, y, z] of [[-0.09, 0.575, 0.16], [-0.02, 0.53, 0.18], [0.06, 0.485, 0.17]]) b.group({ p: [x, y, z], r: [0, 0, 2.4], s: 0.42 }, () => item.dagger(b, { blade, hilt: trim }));
    if (lv) orbit(b, 2 + lv * 3, 0.5, 0.48, 1.6 + lv * 0.5, () => b.group({ r: [Math.PI / 2, 0, 0] }, () => item.dagger(b, { len: 0.18 + lv * 0.03, blade, hilt: trim, rune: lv === 2 ? 0xff4a5a : undefined })));
  },

  // 弩手 → 重弩手 → 攻城弩将
  crossbow(b, lv) {
    const plate = [steel(0x6a7282, 0x9aa4b4), steel(0x8490a6, 0xc4d0e4), steel(0x3a4460, 0x8a9ac0)][lv];
    const coat = [cloth(0x4a5a7a, 0x6c82aa), cloth(0x28488e, 0x4a78d8), cloth(0x8a1c28, 0xd83a3e)][lv];
    const trim = lv === 2 ? gold() : lv ? steel(0xb08a4a, 0xe0c080) : leather(0x6b4527, 0x9a6a40);
    const k = 1 + lv * 0.16;
    person(b, {
      build: 'broad', top: coat, legs: cloth(0x3a3f4e, 0x5a6070), greaves: lv ? plate : null, chest: plate, pads: plate, padStyle: { size: 0.86 + lv * 0.1, layers: 1 + lv, spike: 0 }, skirt: coat, tassets: lv === 2 ? plate : null, trim, bracer: leather(0x4a3020, 0x7a5236), glove: leather(0x3a2820, 0x6a4a38), cape: lv === 2 ? coat : null, capeStyle: { edge: gold(), len: 0.58 }, face: { eye: 0x4a3018, brow: 0x7a3c1c, angry: true }, mouth: null,
      R: { at: [0.17, 0.5, 0.24], swing: -0.12, hold() {
        b.group({ p: [-0.17, 0.06, 0.1], s: k }, () => {
          b.block(0.085, 0.08, 0.6, wood(0x6b3c1e, 0x9a6438), [0, 0, 0]); b.block(0.1, 0.13, 0.12, wood(0x5a3018, 0x8a5430), [0, -0.03, -0.26]);
          for (const z of [-0.12, 0.1]) b.block(0.1, 0.092, 0.036, trim, [0, 0, z]);
          b.limb([[-0.42, 0.02, 0.08], [-0.24, 0.02, 0.25], [0, 0.02, 0.3], [0.24, 0.02, 0.25], [0.42, 0.02, 0.08]], [0.014, 0.036, 0.046, 0.036, 0.014], lv === 2 ? gold(0xc88a28, 0xffe08a) : steel(0x5a6478, 0xa8b4c8), { sides: 8, rings: 16 });
          sides((s) => { b.limb([[s * 0.42, 0.02, 0.08], [0, 0.05, -0.1]], [0.006, 0.006], light(lv === 2 ? 0xffe27a : 0xf4ead2), { sides: 4, rings: 2 }); if (lv) b.torus(0.045, 0.014, trim, [s * 0.4, 0.02, 0.09], { r: [Math.PI / 2, 0, 0] }); });
          item.arrow(b, [0, 0.062, -0.1], [0, 0.062, 0.44], lv === 2 ? { glow: 0xffd84a } : { head: steel(0xdfe7f2, 0xffffff) });
          if (lv) b.cone(0.045, 0.15, lv === 2 ? light(0xffe27a) : steel(0xdfe7f2, 0xffffff), [0, 0.062, 0.42], { r: [Math.PI / 2, 0, 0], seg: 5 });
          b.torus(0.052, 0.014, trim, [0, 0, 0.3]);
          if (lv === 2) { b.group({ p: [0, 0.03, 0.36], s: 0.85 }, () => { sides((s) => horn(b, s, [0.04, 0.02, 0], 0.13, gold())); b.gem(0.04, light(0xff6a3a), [0, 0.0, 0.03]); }); }
        });
      } },
      L: { at: [-0.15, 0.5, 0.32 + lv * 0.03], swing: 0 },
      head() {
        hat.beard(b, 0xa85a2a, 0.25 + lv * 0.35);
        hair.short(b, 0xa85a2a, true, 0x7a3c1c);
        if (lv < 2) { hat.kettle(b, plate); b.torus(0.21, 0.014, trim, [0, 0.915, 0], { r: [Math.PI / 2, 0, 0] }); if (lv) plume(b, cloth(0x2a5ac0, 0x7ab0ff), [[0, 1.08, 0.02], [0, 1.24, -0.05], [0.02, 1.2, -0.24]], 0.055); }
        else {
          b.lathe([[0.214, -0.04], [0.226, 0.03], [0.186, 0.14], [0.06, 0.2], [0, 0.205]], { ...plate, double: true }, [0, 0.875, -0.01], { r: [-0.12, 0, 0], seg: 20 });
          b.torus(0.222, 0.02, gold(), [0, 0.875, -0.002], { r: [Math.PI / 2 - 0.12, 0, 0] }); b.block(0.036, 0.15, 0.03, gold(), [0, 0.86, 0.215]);
          b.limb([[0, 0.95, 0.2], [0, 1.09, 0.08], [0, 1.1, -0.1], [0, 0.98, -0.21]], [0.012, 0.03, 0.03, 0.014], gold(), { sides: 7 });
          for (let i = 0; i < 7; i++) { const a = -0.5 + i * 0.32; b.limb([[0, 1.04 + Math.cos(a) * 0.05, -Math.sin(a) * 0.15], [0, 1.08 + Math.cos(a) * 0.17, -Math.sin(a) * 0.3 - 0.02], [0, 1.04 + Math.cos(a) * 0.2, -Math.sin(a) * 0.38 - 0.08]], [0.03, 0.045, 0.006], cloth(0xc01e2a, 0xff6a4a), { sides: 6, rings: 5 }); }
        }
      },
    });
    if (lv < 2) b.group({ p: [0, 0.56, -0.24], r: [0, Math.PI, 0], s: 1.1 + lv * 0.25 }, () => item.shield(b, { face: glossy(0x2f57ad, 0x5a8bea), rim: plate, mark: trim }));
    else item.quiver(b, { p: [0.14, 0.6, -0.24], paint: leather(0x3a1c1c, 0x7a3a34) });
    if (lv === 2) item.quiver(b, { p: [-0.14, 0.6, -0.24], paint: leather(0x3a1c1c, 0x7a3a34), r: [-0.2, 0, 0.45] });
  },

  // 寒铁守卫 → 寒冰守卫 → 永冻巨卫
  iceguard(b, lv) {
    const plate = [steel(0x4f6a90, 0x90aed0), ice(0x3a8cd8, 0xb8e8ff), ice(0x58b4f4, 0xf0fcff)][lv];
    const under = steel(0x3a527a, 0x5a7aa8);
    const trim = [steel(0x8aa0c0, 0xc8d8ec), steel(0xb0d0f0, 0xffffff), ice(0xd0f4ff, 0xffffff)][lv];
    const frost = ice(0x4fb4f0, 0xe6fbff);
    const glow = 0x8ff0ff;
    person(b, {
      build: 'broad', top: under, legs: under, boots: under, greaves: plate, chest: plate, trim, skirt: [cloth(0x30466e, 0x4c6a9c), cloth(0x1c3c88, 0x3f78d8), cloth(0x2450b0, 0x7ab8ff)][lv], tassets: lv ? plate : null, head: null, skin: under, neck: under, sleeve: under, bracer: plate, glove: under, pouch: false,
      cape: lv ? cloth(0x1c3c88, 0x5a9cf0) : null, capeStyle: { edge: furry(0xd8e8f8, 0xffffff), len: 0.6, width: 1 + lv * 0.05 }, pads: plate, padStyle: { size: 1 + lv * 0.1, layers: 2, spike: 0 },
      R: { at: [0.37, 0.5, 0.17], turn: [0.3, 0, -0.25], hold() { const q = 0.85 + lv * 0.2; b.cyl(0.026, 0.026, 0.62, wood(0x3a3448, 0x6a6480), [0, 0.12, 0]); b.torus(0.034, 0.013, trim, [0, 0.3, 0], { r: [Math.PI / 2, 0, 0] }); b.group({ p: [0, 0.46, 0], s: q }, () => { if (lv) { b.rock(0.15, plate, [0, 0, 0], { s: [1, 1.1, 1] }); ring(6, (x, z, i) => crystal(b, [x * 0.07, 0, z * 0.07], 0.19, 0.042, { r: [z * (1.2 + (i % 2) * 0.5), 0, -x * (1.2 + (i % 2) * 0.5)] }, frost)); crystal(b, [0, 0.06, 0], 0.22, 0.05, {}, frost); if (lv === 2) b.ball(0.12, light(0xc8f8ff), [0, 0, 0]); } else { b.cyl(0.11, 0.11, 0.17, plate, [0, 0, 0], { seg: 8 }); for (let j = 0; j < 2; j++) ring(6, (x, z) => b.cone(0.026, 0.07, trim, [x * 0.1, -0.04 + j * 0.08, z * 0.1], { r: [z * 1.57, 0, -x * 1.57], seg: 5 }), j * 0.5); } }); } },
      L: { at: [-0.31, 0.44, 0.2], swing: 0.1, turn: [0, -0.2, 0], hold() { b.group({ s: 0.82 + lv * 0.12 }, () => { const edge = [[-0.22, 0.38], [0, 0.47], [0.22, 0.38], [0.26, 0.1], [0.2, -0.34], [0, -0.45], [-0.2, -0.34], [-0.26, 0.1]]; b.plate(edge, 0.03, trim, [0, 0, 0.08], { bevel: 0.022 }); b.plate(edge.map(([x, y]) => [x * 0.82, y * 0.84]), 0.045, plate, [0, 0, 0.095], { bevel: 0.024 }); if (lv) { b.gem(0.085, light(glow, 0xffffff), [0, 0.06, 0.15], { s: [0.8, 1.5, 0.5] }); for (const [x, y, r] of [[-0.13, 0.22, 0.6], [0.13, 0.22, -0.6], [-0.12, -0.16, 2.4], [0.12, -0.16, -2.4]]) crystal(b, [x * 0.6, y * 0.7, 0.13], 0.15 + lv * 0.03, 0.03, { r: [0.35, 0, r] }, frost); } else { for (const r of [0, TAU / 6, -TAU / 6]) b.block(0.034, 0.34, 0.016, trim, [0, 0.04, 0.14], { r: [0, 0, r] }); ring(6, (x, y) => b.gem(0.026, trim, [x * 0.17, 0.04 + y * 0.17, 0.145]), Math.PI / 6); b.gem(0.045, light(glow, 0xffffff), [0, 0.04, 0.155], { s: [1, 1, 0.5] }); } if (lv === 2) for (const [x, r] of [[-0.18, 0.4], [0, 0], [0.18, -0.4]]) crystal(b, [x, 0.4, 0.08], 0.2, 0.045, { r: [0, 0, r] }, frost); }); } },
    });
    atHead(b, () => {
      hat.helm(b, plate, trim, undefined, { glow: lv ? glow : undefined });
      if (lv === 0) sides((s) => horn(b, s, [0.18, 0.92, 0], 0.17, steel(0x8aa0c0, 0xe0ecf8)));
      else for (const [x, r, h] of [[0, 0, 0.3], [-0.08, 0.35, 0.22], [0.08, -0.35, 0.22], [-0.15, 0.75, 0.2], [0.15, -0.75, 0.2]].slice(0, 1 + lv * 2)) crystal(b, [x, 1.0 - Math.abs(x) * 0.5, -0.02], h * (0.75 + lv * 0.2), 0.045, { r: [-0.12, 0, r] }, frost);
      if (lv === 2) sides((s) => horn(b, s, [0.19, 0.9, 0], 0.26, frost, 1.2));
    });
    if (lv) sides((s) => { for (const [q, h] of [[0.25, 0.26], [0.75, 0.22], [1.25, 0.16]].slice(0, 1 + lv)) crystal(b, [s * (0.27 + q * 0.03), 0.68 - q * 0.05, -0.02], h * (0.7 + lv * 0.25), 0.05, { r: [-0.15, 0, -s * q] }, frost); });
    if (lv === 2) { b.group({ p: [0, 0.6, -0.24] }, () => { for (const a of [-0.95, -0.45, 0, 0.45, 0.95]) crystal(b, [Math.sin(a) * 0.1, 0, 0], 0.62 - Math.abs(a) * 0.16, 0.07, { r: [-0.3, 0, -a] }, frost); }); rune(b, 0.31, 0.01, glow); }
    if (lv) for (const [x, z, h] of [[0.34, 0.1, 0.2], [-0.35, 0.02, 0.26], [0.22, -0.3, 0.3], [-0.24, -0.27, 0.22]]) crystal(b, [x, 0, z], h * (0.6 + lv * 0.25), 0.052, { r: [z * 0.6, 0, -x * 0.8] }, frost);
  },

  // 破壳幼龙 → 幼龙 → 烈焰飞龙
  dragonling(b, lv) {
    const hide = [scaly(0xd86a3a, 0xffb070), scaly(0xc02e1c, 0xff8a3a), scaly(0x8a1418, 0xf0482a)][lv];
    const age = lv * 0.45;
    b.group({ s: [0.78, 0.9, 0.95][lv], p: [0, lv ? 0 : 0.05, 0] }, () => {
      dragon(b, { age, hide, belly: glossy(0xf0b860, 0xffe8b0), horn: [bone(), bone(0xc8a878, 0xfff0c8), bone(0x2a1c20, 0xc89868)][lv], wing: [glossy(0xe88a4a, 0xffd08a), glossy(0xd8481e, 0xffb04a), glossy(0x7a1016, 0xff7a2a)][lv], eye: [0xffd84a, 0xffe23f, 0xfff07a][lv], plate: lv === 2 ? steel(0x3a2a34, 0x8a6a70) : null });
      if (lv) b.group({ p: [0, 0.95, 0.52 - age * 0.02], r: [1.35, 0, 0] }, () => item.flame(b, 0.55 + lv * 0.4));
      if (lv === 2) { b.group({ p: [0.47, 0.16, -0.16] }, () => item.flame(b, 0.9)); for (const [y, z] of [[1.12, 0.02], [0.92, -0.12], [0.7, -0.14], [0.5, -0.24]]) b.group({ p: [0, y, z], r: [-0.7, 0, 0] }, () => item.flame(b, 0.75)); }
    });
    if (lv === 0) { // 还坐在蛋壳里
      ring(11, (x, z, i) => b.plate([[-0.115, 0], [0.115, 0], [0.13, 0.13 + (i % 2) * 0.1], [0, 0.22 - (i % 2) * 0.07], [-0.13, 0.13 + ((i + 1) % 2) * 0.05]], 0.015, bone(0xe8d8b8, i % 3 ? 0xfff8ea : 0xf0a878), [x * 0.35, 0, z * 0.35], { r: [0.28, Math.PI / 2 - Math.atan2(z, x), 0], bevel: 0.009 }));
      b.group({ p: [0, 0.905, 0.13], r: [-0.12, 0, 0.14] }, () => { b.lathe([[0.17, 0], [0.165, 0.05], [0.1, 0.13], [0, 0.155]], { ...bone(0xe8d8b8, 0xfff8ea), double: true }, [0, 0.09, -0.02], { seg: 14 }); for (const [x, z] of [[0.08, 0.09], [-0.06, 0.11], [0.02, 0.05]]) b.ball(0.026, bone(0xf0a878, 0xf0a878), [x, 0.19, z], { s: [1, 0.5, 1] }); });
    } else ring(4 + lv, (x, z, i) => { b.rock(0.06 + (i % 2) * 0.025, stone(0x3a2420, 0x7a4a3a), [x * 0.36, 0.03, z * 0.36]); if (i % 2 || lv === 2) b.group({ p: [x * 0.37, 0.05, z * 0.37] }, () => item.flame(b, 0.35 + lv * 0.12)); }, 0.4);
  },

  // 部落长者 → 唤雷长老 → 雷霆先知
  stormcaller(b, lv) {
    const hide = [leather(0x7a5a44, 0xa8826a), leather(0x5a3a78, 0x9468b4), leather(0x2a2460, 0x6a5ac8)][lv];
    const pelt = [furry(0x6a5a48, 0xa8927a), furry(0x7a6a5a, 0xe0d4c0), furry(0x3a4468, 0xe0ecff)][lv];
    const sk = skin([0x9a7a5a, 0x6a8ab8, 0x5a86d0][lv], [0xc09a74, 0x98b8e0, 0x98c4ff][lv]);
    const trim = lv ? gold() : bone();
    const spark = 0xffe95a;
    person(b, {
      build: 'broad', top: sk, vest: hide, legs: leather(0x5a4028, 0x7a5a3c), skirt: [cloth(0x9a6a34, 0xc8944a), cloth(0xd08a22, 0x3a6ac8), cloth(0xe8a01e, 0x2a4ae0)][lv], trim, skin: sk, sleeve: sk, bare: true, cuff: trim, bracer: leather(0x4a3020, 0x7a5236), belt: leather(0x4a3020, 0x7a5236), cape: pelt, capeStyle: { len: 0.42 + lv * 0.08, width: 0.9 + lv * 0.05 }, pads: pelt, padStyle: { size: 0.86 + lv * 0.12, layers: 1 + lv, spike: lv }, face: { eye: 0x2a5ac0, brow: [0x3a2a20, 0xb8c4d8, 0xf0f6ff][lv], angry: lv > 0 }, mouth: lv ? null : undefined, boots: furry(0x5a4634, 0x9a8468),
      R: { at: [0.36, 0.54, 0.17], hold: () => item.staff(b, { len: 1.05 + lv * 0.08, paint: wood(0x5a3820, 0x946038), top() {
        if (lv) { b.group({ s: 1 + lv * 0.1 }, () => { b.lathe([[0, -0.035], [0.09, -0.035], [0.105, 0], [0.09, 0.035], [0, 0.035]], glossy(0x2a4ac8, 0x6aa0ff), [0, 0.1, 0], { r: [Math.PI / 2, 0, 0], seg: 18 }); b.torus(0.1, 0.018, gold(), [0, 0.1, 0]); bolt(b, [0, 0.055, 0.045], 0.42); sides((s) => horn(b, s, [0.08, 0.14, 0], 0.15, gold())); }); } else { sides((s) => horn(b, s, [0.01, 0.0, 0], 0.16, wood(0x5a3820, 0x946038))); b.ball(0.05, light(spark), [0, 0.12, 0]); }
        for (const [x, c] of [[0.05, 0xe04a3a], [-0.05, 0x3fa8e0]]) plume(b, cloth(0xf4ecd8, c), [[x, -0.02, 0], [x * 2, -0.1, 0.01], [x * 2.6, -0.22, 0]], 0.03);
        if (lv === 2) { bolt(b, [0, 0.28, 0], 0.9); b.torus(0.17, 0.011, light(spark), [0, 0.1, 0], { r: [1.2, 0.3, 0] }); }
      } }) },
      L: { at: [-0.36, 0.62, 0.17], hold: () => b.group({ swing: ['bob', 0.03] }, () => { b.ball(0.05 + lv * 0.018, light(0xfff3a0, 0xffffff), [0, 0.15, 0]); bolt(b, [0, 0.17, 0], 0.45 + lv * 0.18); if (lv) bolt(b, [0.03, 0.13, 0.02], 0.4 + lv * 0.1, { r: [0, 0, -1.3] }); }) },
      head() {
        if (lv === 0) { hair.long(b, 0x4a3a30, false, 0x2a1e18, 0.34); sides((s) => b.limb([[s * 0.13, 0.75, 0.15], [s * 0.07, 0.745, 0.182]], [0.011, 0.011], light(0x7ad0ff), { sides: 5, rings: 2 })); b.torus(0.202, 0.02, leather(0x8a3a24, 0xc05a3a), [0, 0.905, 0], { r: [Math.PI / 2 - 0.12, 0, 0] }); }
        else { // 白发白须，额前一道金闪电
          hair.long(b, lv === 2 ? 0xf0f6ff : 0xc8d2e4, false, lv === 2 ? 0x9ac0ff : 0x8a9ac0, 0.36); hat.beard(b, lv === 2 ? 0xf4f8ff : 0xd0d8e8, 0.75 + lv * 0.2);
          b.torus(0.204, 0.022, gold(), [0, 0.92, -0.005], { r: [Math.PI / 2 - 0.13, 0, 0] }); bolt(b, [0, 0.9, 0.225], 0.42 + lv * 0.06);
          sides((s) => { b.ball(0.034, gold(), [s * 0.2, 0.89, 0.03]); b.gem(0.022, light(0x6ac8ff, 0xffffff), [s * 0.225, 0.89, 0.04]); b.limb([[s * 0.2, 0.87, 0.04], [s * 0.225, 0.74, 0.06], [s * 0.2, 0.6, 0.09]], [0.03, 0.028, 0.006], furry(0x9aa8c8, lv === 2 ? 0xffffff : 0xdce6f8), { sides: 7, rings: 7 }); b.torus(0.03, 0.009, light([0, 0xe04a3a, 0x4ab4ff][lv]), [s * 0.222, 0.72, 0.062], { r: [Math.PI / 2, 0, 0] }); });
          for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.3; plume(b, cloth(i % 2 ? 0xf4ecd8 : [0, 0x4a78c8, 0x2a4ae0][lv], i % 2 ? [0, 0xe04a3a, 0xffd23f][lv] : 0xf0c02a), [[Math.sin(a) * 0.12, 0.96, -0.05], [Math.sin(a) * 0.3, 0.96 + Math.cos(a) * 0.25, -0.1], [Math.sin(a) * (0.42 + lv * 0.03), 0.94 + Math.cos(a) * (0.4 + lv * 0.04), -0.17]], 0.042); }
        }
      },
    });
    b.group({ swing: ['sway', 0.05, [0, 0.6, 0]] }, () => ring(7, (x, z, i) => { if (z > 0.1) b.ball(0.02, i % 2 ? light(0x4ab4ff, 0xffffff) : gold(), [x * 0.13, 0.61 - z * 0.05, z * 0.13 + 0.02]); }, 0.2));
    for (const s of lv === 2 ? [-1, 1] : lv ? [-1] : []) b.group({ p: [s * 0.4, 0, -0.16], s: 0.9 + lv * 0.08 }, () => { // 图腾柱
      b.cyl(0.095, 0.08, 0.42, wood(0x6b3c1e, 0x9a6438), [0, 0.21, 0], { seg: 9 }); b.torus(0.09, 0.014, light(spark), [0, 0.2, 0], { r: [Math.PI / 2, 0, 0] });
      b.block(0.2, 0.17, 0.17, wood(0x8a5430, 0xc88a50), [0, 0.5, 0]);
      sides((q) => { b.ball(0.028, light(0xfff07a), [q * 0.045, 0.52, 0.09]); b.plate([[0, 0], [0.2, 0.1], [0.17, -0.05]], 0.02, wood(0xb84428, 0xe87a4a), [0, 0.52, 0], { s: [q, 1, 1] }); }); b.cone(0.03, 0.08, gold(), [0, 0.45, 0.08], { r: [1.3, 0, 0], seg: 5 });
      if (lv === 2) bolt(b, [0, 0.66, 0], 0.7);
    });
    if (lv === 2) { rune(b, 0.31, 0.01, spark); orbit(b, 4, 0.54, 0.62, 2, () => bolt(b, [0, 0, 0], 0.7)); }
  },

  // 赤狐剑客 → 灵狐剑客 → 九尾灵狐
  fox(b, lv) {
    const fur = [furry(0xd8651e, 0xff9a4a), furry(0xe07a1e, 0xffb45a), furry(0xe8962a, 0xffd878)][lv];
    const pale = furry(0xf4e4cc, 0xffffff);
    const dark = lv === 2 ? furry(0xb8501a, 0xe07a2a) : furry(0x4a2a1c, 0x7a4a30);
    const coat = [cloth(0x4a6a3a, 0x86a862), cloth(0x1f6a5a, 0x4ab898), satin(0x14705a, 0x4ae0b0)][lv];
    const trim = lv ? gold() : leather(0x8a5c36, 0xc89458);
    const sash = [cloth(0x8a3a24, 0xc8603a), cloth(0xc03a28, 0xf0684a), satin(0xc8282c, 0xff6a50)][lv];
    const glint = lv === 2 ? 0xffe27a : 0x8aff9a;
    const tails = [1, 3, 9][lv];
    // 尾巴
    for (let i = 0; i < tails; i++) {
      const a = tails === 1 ? 0.45 : (i - (tails - 1) / 2) * (lv === 2 ? 0.31 : 0.62);
      const k = (lv === 2 ? 0.98 : [1, 0.92][lv]) * (1 - Math.abs(a) * 0.09);
      const at = (r, up, back) => [Math.sin(a) * r * k, 0.36 + (Math.cos(a) * r + up) * k, -0.13 - back * k];
      const w = lv === 2 ? 0.74 : 0.95;
      b.group({ swing: ['sway', 0.12 + (i % 2) * 0.05, [0, 0.36, -0.13]] }, () => {
        const pts = [at(0, 0, 0), at(0.16, -0.05, 0.15), at(0.37, -0.02, 0.22), at(0.53, 0.02, 0.17)];
        b.limb(pts, [0.035 * w, 0.088 * w, 0.115 * w, 0.082 * w], fur, { sides: 9, rings: 10 });
        b.limb([at(0.49, 0.01, 0.185), at(0.6, 0.03, 0.12), at(0.72, 0.08, 0.05)], [0.093 * w, 0.074 * w, 0.004], lv === 2 ? { ...light(0xfff0c0, 0xffffff), glow: 0.45 } : pale, { sides: 9, rings: 7 });
      });
    }
    const katana = (len, o = {}) => { // 细长的弯剑
      b.cyl(0.018, 0.016, 0.17, cloth(0x2a2a3a, 0x5a5a70), [0, -0.02, 0], { seg: 8 }); for (const y of [-0.07, -0.03, 0.01]) b.torus(0.0185, 0.004, trim, [0, y, 0], { r: [Math.PI / 2, 0.3, 0] });
      b.ball(0.022, trim, [0, -0.108, 0]); b.lathe([[0, 0.066], [0.052, 0.066], [0.056, 0.074], [0.052, 0.084], [0, 0.084]], trim, [0, 0, 0], { seg: 14 });
      b.plate([[-0.021, 0.08], [0.021, 0.08], [0.026, 0.08 + len * 0.4], [0.012, 0.08 + len * 0.78], [-0.038, 0.08 + len], [-0.029, 0.08 + len * 0.72], [-0.017, 0.08 + len * 0.4]], 0.005, steel(0xc4d8d0, 0xffffff), [0, 0, 0], { bevel: 0.009 });
      if (o.rune) b.limb([[-0.004, 0.12, 0.012], [0.004, 0.08 + len * 0.45, 0.012], [-0.022, 0.08 + len * 0.88, 0.01]], [0.005, 0.008, 0.002], light(o.rune, 0xffffff), { sides: 5, rings: 7 });
    };
    person(b, {
      build: lv === 2 ? 'norm' : 'slim', top: coat, legs: lv ? cloth(0xe8dcc4, 0xffffff) : cloth(0x5a4a3a, 0x8a745a), boots: leather(0x4a3020, 0x7a5236), skirt: coat, flare: 1.42 + lv * 0.06, trim, belt: sash, pouch: false, vest: lv === 0 ? leather(0x6a4a2a, 0x9a7046) : null, chest: lv === 2 ? { ...satin(0xf0e4c8, 0xffffff) } : null, collar: lv ? cloth(0xf0e4c8, 0xffffff) : undefined, skin: fur, ears: null, face: null, bracer: lv ? leather(0x3a2a20, 0x6a4a34) : null, glove: dark, cuff: trim, pads: lv ? coat : null, padStyle: { size: 0.68 + lv * 0.12, layers: 1 + lv }, scarf: sash, cape: lv === 0 ? null : undefined, tassets: lv === 2 ? coat : undefined,
      R: { at: [0.33, 0.5, 0.2], turn: [0.35, 0, -0.25], hold: () => katana(0.5 + lv * 0.07, { rune: lv ? glint : undefined }) },
      L: lv === 2 ? { at: [-0.33, 0.48, 0.18], turn: [0.35, 0, 0.3], hold: () => katana(0.46, { rune: glint }) } : { at: [-0.24, 0.4, 0.13], swing: 0.12 },
      head() {
        b.limb([[0, 0.775, 0.1], [0, 0.752, 0.23], [0, 0.744, 0.305]], [0.112, 0.066, 0.03], pale, { sides: 11, rings: 7, s: [1.08, 0.9, 1] }); // 口鼻
        b.limb([[0, 0.86, 0.13], [0, 0.806, 0.235], [0, 0.778, 0.315]], [0.075, 0.042, 0.022], fur, { sides: 9, rings: 6 });
        b.ball(0.024, glossy(0x2a1a1c), [0, 0.772, 0.332], { s: [1.15, 0.85, 0.8] });
        b.limb([[-0.045, 0.722, 0.255], [0, 0.712, 0.295], [0.045, 0.722, 0.255]], [0.004, 0.008, 0.004], cloth(0x5a2a24), { sides: 5, rings: 5 });
        sides((s) => {
          for (const [y, q, r] of [[0.77, 0.25, 0.062], [0.72, 0.225, 0.05]]) b.limb([[s * 0.13, y, 0.07], [s * q, y - 0.02, 0.03], [s * (q + 0.055), y - 0.05, -0.02]], [r, r * 0.72, 0.004], pale, { sides: 7, rings: 5 }); // 腮毛
          b.limb([[s * 0.095, 0.93, 0.0], [s * 0.15, 1.07, -0.01], [s * 0.185, 1.21, -0.02]], [0.078, 0.056, 0.005], fur, { sides: 8, rings: 7, s: [1, 1, 0.62] }); // 耳朵
          b.limb([[s * 0.108, 0.965, 0.036], [s * 0.148, 1.07, 0.026], [s * 0.174, 1.15, 0.006]], [0.043, 0.03, 0.004], lv === 2 ? cloth(0xffb0a0, 0xffe0d4) : pale, { sides: 6, rings: 5, s: [1, 1, 0.5] });
          b.limb([[s * 0.165, 1.13, -0.018], [s * 0.19, 1.225, -0.022]], [0.03, 0.003], dark, { sides: 7 });
          b.limb([[s * 0.13, 0.862, 0.155], [s * 0.185, 0.895, 0.11]], [0.011, 0.003], sash, { sides: 5 }); // 眼角的红纹
        });
        face(b, { y: 0.845, z: 0.16, gap: 0.08, r: 0.034, eye: [0x3a7a2a, 0x2a8a5a, 0xc07a14][lv], brow: null, angry: true });
        sides((s) => b.limb([[s * 0.035, 0.888, 0.182], [s * 0.085, 0.912, 0.168], [s * 0.135, 0.92, 0.13]], [0.007, 0.012, 0.003], dark, { sides: 5, rings: 5 }));
        for (const [x, h] of [[0, 0.1], [-0.05, 0.075], [0.05, 0.08]]) b.limb([[x, 0.985, 0.08], [x * 1.4, 1.0 + h * 0.6, 0.1], [x * 2.2, 0.98 + h, 0.13]], [0.036, 0.028, 0.004], fur, { sides: 6, rings: 5 });
        if (lv === 1) { b.torus(0.2, 0.017, sash, [0, 0.93, -0.005], { r: [Math.PI / 2 - 0.18, 0, 0] }); b.group({ p: [0, 0.965, 0.19], r: [-0.3, 0, 0] }, () => leaf(b, [0, -0.045, 0], 0.11, 0.075, gold())); for (const x of [-0.03, 0.03]) b.group({ swing: ['sway', 0.3, [0, 0.9, -0.19]] }, () => b.limb([[x * 0.4, 0.92, -0.195], [x * 2, 0.82, -0.28], [x * 3.4, 0.68, -0.33]], [0.014, 0.024, 0.004], sash, { sides: 6, rings: 6 })); }
        if (lv === 2) { b.torus(0.2, 0.017, trim, [0, 0.93, -0.005], { r: [Math.PI / 2 - 0.18, 0, 0] }); for (const [a, k] of [[0, 1.25], [0.42, 0.95], [-0.42, 0.95]]) b.group({ p: [Math.sin(a) * 0.2, 0.945 + Math.cos(a) * 0.02, Math.cos(a) * 0.198], r: [-0.25, a, -a * 0.5] }, () => leaf(b, [0, 0, 0], 0.13 * k, 0.07, trim)); b.gem(0.028, light(0x5affb0, 0xffffff), [0, 0.965, 0.205], { s: [0.8, 1.3, 0.7] }); }
      },
    });
    for (const s of lv ? [-1, 1] : [1]) b.group({ swing: ['sway', 0.28, [0, 0.42, 0]] }, () => b.limb([[s * 0.12, 0.42, 0.06], [s * 0.2, 0.32, 0.12], [s * 0.21, 0.17, 0.13]], [0.016, 0.034, 0.006], sash, { sides: 6, rings: 7 })); // 腰带的飘带
    if (lv < 2) b.group({ p: [-0.17, 0.4, -0.02], r: [-1.0, 0.15, 0.1] }, () => { b.limb([[0, -0.1, 0], [0.01, 0.16, 0], [0, 0.4, -0.02]], [0.026, 0.028, 0.02], leather(0x2a3a34, 0x4a7a68), { sides: 8, rings: 5 }); b.torus(0.03, 0.009, trim, [0, -0.08, 0], { r: [Math.PI / 2, 0, 0] }); }); // 剑鞘
    if (lv === 2) rune(b, 0.31, 0.01, 0xffe27a);
    if (lv) orbit(b, 3 + lv * 2, 0.55, 0.42, 1.5, (i) => leaf(b, [0, -0.05, 0], 0.12, 0.065, i % 2 ? { ...light(0x5ac04a, 0xd8ff9a), glow: 0.55 } : { ...light(0xffb02a, 0xfff0a0), glow: 0.6 }, { r: [0.5, 0, 0.7] }));
  },

  // ---- 红 ----
  // 少年王 → 狮心王 → 圣狮大帝
  king(b, lv) {
    const plate = [steel(0x8a93a8, 0xd0d8e8), gold(0xd8921e, 0xffd062), gold(0xf0b02a, 0xfff0a8)][lv];
    const under = [steel(0x5a6478, 0x8a94a8), gold(0xa8701c, 0xd8a03a), steel(0xc8c0d8, 0xffffff)][lv];
    const red = [cloth(0x8a2a34, 0xc04a4a), cloth(0xa81424, 0xe83a3e), satin(0xb81028, 0xff4a48)][lv];
    const mane = [0xd8853a, 0xe8882e, 0xffb43a][lv];
    const ermine = furry(0xe8dcc8, 0xffffff);
    person(b, {
      build: 'broad', top: under, legs: under, boots: under, greaves: plate, chest: plate, pads: plate, padStyle: { size: 0.98 + lv * 0.1, layers: 1 + lv, spike: 0 }, skirt: red, tassets: lv ? plate : null, trim: gold(), cape: red, capeStyle: { edge: ermine, len: 0.6, width: 1 + lv * 0.06, amp: 0.26 }, sleeve: under, bracer: plate, glove: under, pouch: false, face: { eye: 0x7a4a14, brow: 0xa85a1c, angry: true, glow: lv === 2 ? 0xffe27a : undefined }, mouth: lv ? null : undefined,
      R: { at: [0.36, 0.52, 0.17], turn: [0.3, 0, -0.3], hold: () => item.sword(b, { len: 0.66 + lv * 0.12, w: 0.06 + lv * 0.014, blade: steel(0xc8d4ec, 0xffffff), hilt: gold(), gem: 0xff4a4a, rune: lv ? 0xffe27a : undefined, wings: 1 + lv * 0.5 }) },
      L: { at: [-0.31, 0.44, 0.17], swing: 0.1, turn: [0, -0.25, 0], hold: () => b.group({ p: [0, 0, 0.07], s: 1.02 + lv * 0.12 }, () => { item.shield(b, { face: glossy(0xa01424, 0xe83a3e), mark: lv ? red : gold(), rim: gold() }); if (lv) { // 狮头
        ring(12, (x, y) => b.limb([[x * 0.05, 0.03 + y * 0.05, 0.06], [x * 0.115, 0.03 + y * 0.115, 0.07]], [0.03, 0.008], gold(0xb8741c, 0xf0a83a), { sides: 5, rings: 3 })); b.ball(0.066, gold(), [0, 0.03, 0.075], { s: [1, 1, 0.7] }); b.ball(0.036, gold(0xffd976, 0xfff0b0), [0, 0.005, 0.115], { s: [1.1, 0.8, 0.8] }); sides((s) => { b.ball(0.011, light(0xff4a3a), [s * 0.028, 0.045, 0.118]); b.ball(0.02, gold(), [s * 0.05, 0.085, 0.075]); }); } }) },
      head() {
        if (lv === 0) hair.long(b, 0xe8a04a, false, mane, 0.26);
        else for (const [n, q, z, w] of [[15, 0.33, -0.1, 0.07], [12, 0.27, -0.02, 0.06]]) ring(n, (x, y, i) => { if (y > -0.86) b.limb([[x * 0.14, 0.82 + y * 0.14, z + 0.05], [x * q * 0.82, 0.82 + y * q * 0.8, z + 0.03], [x * q * (1 + lv * 0.08), 0.79 + y * q, z - 0.05]], [w, w, 0.006], furry(i % 2 ? 0xa84c14 : 0xc8661e, mane), { sides: 7, rings: 6 }); }, z * 2);
        hat.beard(b, mane, 0.3 + lv * 0.4);
        hat.crown(b, 0.2 + (lv ? 0.005 : 0), 0.955, gold(), [0x4ab4ff, 0xff3a4a, 0xffffff][lv]);
        if (lv) b.lathe([[0.2, 0], [0.19, 0.07], [0.1, 0.13], [0, 0.14]], red, [0, 0.96, 0], { seg: 16 });
        if (lv === 2) { b.ball(0.03, gold(), [0, 1.12, 0]); b.gem(0.04, light(0xff5a4a, 0xfff0d0), [0, 1.18, 0], { s: [0.85, 1.4, 0.85] }); }
      },
    });
    b.lathe([[0.235, -0.06], [0.2, 0.0], [0.13, 0.045]], ermine, [0, 0.645, -0.005], { seg: 26, folds: [9, 0.06], double: true });
    if (lv) sides((s) => { b.group({ p: [s * 0.27, 0.645, 0.075], r: [0, s * 0.5, 0], s: 0.95 + lv * 0.15 }, () => { ring(9, (x, y) => b.limb([[x * 0.03, y * 0.03, 0], [x * 0.085, y * 0.085, -0.01]], [0.024, 0.006], gold(0xb8741c, 0xf0a83a), { sides: 5, rings: 3 })); b.ball(0.052, gold(), [0, 0, 0.012]); b.ball(0.028, gold(0xffd976, 0xfff0b0), [0, -0.018, 0.05]); sides((q) => b.ball(0.0095, light(0xff4a3a), [q * 0.022, 0.014, 0.056])); }); });
    if (lv === 2) { // 背后的圣剑光轮
      b.torus(0.4, 0.016, light(0xffe27a), [0, 0.86, -0.26]);
      ring(9, (x, y, i, a) => { if (y > -0.5) b.group({ p: [x * 0.38, 0.86 + y * 0.38, -0.27], r: [0, 0, a - Math.PI / 2], s: 0.72 }, () => { b.plate([[-0.028, 0], [0.028, 0], [0.024, 0.26], [0, 0.33], [-0.024, 0.26]], 0.008, light(0xffd84a, 0xffffff), [0, 0.04, 0], { bevel: 0.008 }); b.block(0.11, 0.022, 0.026, gold(), [0, 0.03, 0]); }); }, Math.PI / 2);
      rune(b, 0.31, 0.01, 0xffe27a);
    }
  },

  // 冰霜幼龙 → 冰霜巨龙 → 寒冰龙王
  frostdragon(b, lv) {
    const frost = ice(0x4fb4f0, 0xe6fbff);
    const age = 0.45 + lv * 0.28;
    b.group({ s: 0.9 + lv * 0.05 }, () => {
      dragon(b, { age, hide: [scaly(0x4a7ab8, 0x90c0e8), scaly(0x2358b8, 0x6ac0ff), scaly(0x2a3aa8, 0x7ad8ff)][lv], belly: glossy(0xa8d0f0, 0xf0faff), horn: lv ? frost : bone(0xa8c0d8, 0xf0f8ff), wing: [glossy(0x5a90cc, 0xb0d8f4), glossy(0x2a6ae0, 0xa8e8ff), { ...glossy(0x3a5af0, 0xd8f8ff), glow: 0.3 }][lv], eye: 0xc8ffff, plate: lv === 2 ? ice(0x58b4f4, 0xf0fcff) : null });
      if (lv) { sides((s) => { for (const [x, y, z, r, h] of [[0.12, 0.62, -0.12, 0.7, 0.22], [0.08, 0.76, -0.06, 0.5, 0.18], [0.14, 0.46, -0.24, 0.9, 0.22]]) crystal(b, [s * x, y, z], h * (0.7 + lv * 0.25), 0.042, { r: [-0.8, 0, -s * r] }, frost); }); }
      if (lv === 2) { b.group({ p: [0, 1.06, 0.1] }, () => { for (const [x, h, r] of [[0, 0.3, 0], [-0.07, 0.22, 0.35], [0.07, 0.22, -0.35], [-0.13, 0.17, 0.75], [0.13, 0.17, -0.75]]) crystal(b, [x, 0.02 - Math.abs(x) * 0.3, 0], h, 0.034, { r: [-0.25, 0, r] }, frost); }); b.gem(0.05, light(0x8ff0ff), [0, 0.62, 0.2], { s: [0.8, 1.5, 0.7] }); b.torus(0.13, 0.018, steel(0x8ab4e8, 0xffffff), [0, 0.7, 0.06], { r: [Math.PI / 2 - 0.3, 0, 0] }); }
      if (lv) b.group({ p: [0, 0.97, 0.47] }, () => { for (const [x, y, z, r] of [[0, 0, 0, 0.034], [0.04, 0.02, 0.07, 0.026], [-0.03, -0.01, 0.1, 0.024], [0.01, 0.03, 0.16, 0.018]]) b.gem(r, { ...light(0xc8f4ff, 0xffffff), glow: 0.85 }, [x, y - 0.04, z]); });
    });
    for (const [x, z, h] of [[0.4, 0.2, 0.26], [-0.42, 0.15, 0.3], [0.33, -0.3, 0.32], [-0.33, -0.32, 0.24], [0.05, 0.42, 0.14]].slice(0, 3 + lv)) crystal(b, [x, 0, z], h * (0.6 + lv * 0.25), 0.06, { r: [z * 0.5, 0, -x * 0.7] }, frost);
    if (lv === 2) { orbit(b, 6, 0.58, 0.5, 1, () => crystal(b, [0, -0.08, 0], 0.18, 0.036, {}, frost)); rune(b, 0.33, 0.01, 0x8ff0ff); }
  },

  // 烈焰法师 → 陨星法王 → 焚天法神
  meteor(b, lv) {
    const robe = [cloth(0x7a3428, 0xb85a3e), cloth(0x34103a, 0x8a1c3c), satin(0x3a0a14, 0xd8301a)][lv];
    const trim = lv ? gold() : leather(0xb8843a, 0xe0b060);
    person(b, {
      robe, trim, belt: trim, panel: lv ? gold(0xc8842a, 0xffd070) : robe, pouch: lv === 0, pads: [null, glossy(0x3a1a2a, 0x7a2a3a), stone(0x2c1c1a, 0x7a3c2c)][lv], padStyle: { size: 0.9 + lv * 0.08, layers: 1 + lv, spike: 1 + lv }, cape: lv ? cloth(0x1c0c24, lv === 2 ? 0xff5a1a : 0xc83a22) : null, capeStyle: { edge: trim, len: 0.6, width: 1 + lv * 0.05 }, skin: lv === 2 ? 0xd88a6a : 0xd8b0a0, hem: 0.26 + lv * 0.012, scarf: lv === 0 ? cloth(0xd8582a, 0xffa04a) : null, face: { glow: lv ? 0xffa02a : undefined, eye: 0xb84a14, brow: lv ? 0xf0e8e0 : 0x3a1c14, angry: true }, mouth: lv ? null : undefined,
      R: { at: [0.33, 0.54, 0.17], hold: () => item.staff(b, { len: 1.06 + lv * 0.08, paint: lv ? gold(0xa86a22, 0xe8a848) : wood(0x5a3820, 0x946038), top() { b.torus(0.1 + lv * 0.022, 0.02, trim, [0, 0.12, 0], { arc: 4.7, r: [0, 0, -0.8] }); if (lv) magma(b, 0.06 + lv * 0.016, [0, 0.11, 0]); else b.group({ p: [0, 0.07, 0] }, () => item.flame(b, 0.75)); } }) },
      L: { at: [-0.35, 0.66, 0.17], hold: () => b.group({ p: [-0.03, 0.2, 0], swing: ['bob', 0.04] }, () => { if (lv) magma(b, 0.1 + lv * 0.03, [0, 0, 0]); else b.group({ p: [0, -0.1, 0] }, () => item.flame(b, 1)); }) },
      head() {
        if (lv === 0) { hair.spikes(b, 0x6a2418, 0xf0782a, 0.8); hat.beard(b, 0x7a2c1c, 0.1); return; }
        hat.beard(b, lv === 2 ? 0xffc48a : 0xf0e8e0, 1.1 + lv * 0.35);
        if (lv === 1) { hair.short(b, 0xf0e8e0, true); hat.wizard(b, cloth(0x2a0c30, 0x9a1e3c), gold(), 0.16); for (const [x, y, z] of [[0.13, 1.03, 0.11], [-0.1, 1.09, 0.1], [0.02, 1.18, 0.06]]) b.gem(0.026, light(0xffc43a), [x, y, z]); }
        else { hair.short(b, 0xff7a1a, false, 0xffc43a); hat.crown(b, 0.212, 0.945, gold(), 0xff5a1a); for (const [x, z, k, r] of [[0, -0.02, 1.5, 0], [-0.1, -0.02, 1.15, 0.4], [0.1, -0.02, 1.15, -0.4], [0, -0.12, 1.2, 0]]) b.group({ p: [x, 1.0, z], r: [-0.12, 0, r] }, () => item.flame(b, k)); }
      },
    });
    if (lv) orbit(b, 1 + lv * 2, 0.55, 0.55, 1.3, () => magma(b, 0.06 + lv * 0.014, [0, 0, 0]));
    if (lv === 2) { ring(7, (x, z, i) => { b.rock(0.07 + (i % 2) * 0.03, stone(0x2c1c1a, 0x6a3c2c), [x * 0.36, 0.03, z * 0.36]); b.group({ p: [x * 0.33, 0.03, z * 0.33] }, () => item.flame(b, 0.62)); }); rune(b, 0.3, 0.01, 0xff8a2a); }
  },

  // 雷霆战士 → 雷神 → 万雷之神
  thunderlord(b, lv) {
    const plate = [steel(0x707c94, 0xaab6cc), steel(0x8a9ac4, 0xe6eefc), gold(0xe0a02a, 0xffe89a)][lv];
    const under = [leather(0x5a4030, 0x8a6448), steel(0x4a5a8a, 0x7a8ab8), steel(0x2a3a9a, 0x6a8aff)][lv];
    const cloak = [furry(0x5a4634, 0xa08868), cloth(0xa01424, 0xf04a3e), satin(0x1c2aa0, 0x5a8aff)][lv];
    const beard = [0xc87a3a, 0xe08a34, 0xf0f4ff][lv];
    const spark = lv === 2 ? 0x9fdcff : 0xffe95a;
    person(b, {
      build: 'broad', top: under, legs: cloth(0x2a3560, 0x44548a), boots: lv ? under : furry(0x5a4634, 0x9a8468), greaves: lv ? plate : null, chest: plate, pads: plate, padStyle: { size: 1 + lv * 0.08, layers: 1 + lv, spike: 0 }, skirt: [cloth(0x3a4a78, 0x5a70a8), cloth(0x20388e, 0x4a78e8), cloth(0xe8e8ff, 0xffffff)][lv], tassets: lv ? plate : null, trim: lv ? gold() : leather(0x8a5c36, 0xc08a50), cape: cloak, capeStyle: { edge: lv ? gold() : null, len: 0.48 + lv * 0.07, width: 1 + lv * 0.04 }, skin: 0xf0c39a, bare: lv < 2, sleeve: under, bracer: plate, pouch: lv === 0, face: { glow: lv ? 0xbfe8ff : undefined, eye: 0x3a6ad0, brow: beard, angry: true }, mouth: null,
      R: { at: [0.38, 0.64, 0.14], swing: 1.35, turn: [-0.2, 0, -0.25], hold() {
        const q = 0.78 + lv * 0.14;
        b.cyl(0.027, 0.027, 0.6, leather(0x4a2c18, 0x7a5236), [0, 0.12, 0]); for (const y of [-0.12, -0.06, 0.18, 0.24]) b.torus(0.029, 0.008, gold(), [0, y, 0], { r: [Math.PI / 2, 0.3, 0] });
        b.group({ p: [0, 0.48, 0], s: q }, () => { const c = [steel(0x707c94, 0xb8c4d8), steel(0x8a9ac0, 0xf0f6ff), steel(0x6a86d8, 0xffffff)][lv]; b.block(0.4, 0.24, 0.24, c, [0, 0, 0], { round: 0.05 }); sides((s) => { b.block(0.05, 0.275, 0.275, gold(), [s * 0.17, 0, 0]); if (lv) b.lathe([[0.1, 0], [0.1, 0.03], [0.04, 0.08], [0, 0.09]], gold(), [s * 0.195, 0, 0], { r: [0, 0, -s * Math.PI / 2], seg: 8, sharp: true }); }); if (lv) for (const z of [-0.126, 0.126]) { b.torus(0.075, 0.012, gold(), [0, 0, z]); bolt(b, [0, -0.075, z], 0.62, {}, spark); } });
        if (lv === 2) for (const [x, y, r] of [[-0.26, 0.62, 0.8], [0.27, 0.64, -0.8], [0, 0.72, 0], [0.2, 0.32, -2.2]]) bolt(b, [x, y, 0], 0.72, { r: [0, 0, r] }, spark);
      } },
      L: { at: [-0.36, 0.53, 0.17], hold() { if (!lv) return; b.group({ p: [0, 0.1, 0] }, () => { b.ball(0.05 + lv * 0.012, light(0xc8ecff, 0xffffff)); bolt(b, [0, 0.03, 0], 0.55 + lv * 0.18, {}, spark); bolt(b, [0.03, 0, 0.02], 0.5 + lv * 0.1, { r: [0, 0, -1.2] }, spark); bolt(b, [-0.03, 0, 0.02], 0.5, { r: [0, 0, 1.3] }, spark); }); } },
      head() {
        hat.beard(b, beard, 0.7 + lv * 0.45);
        hair.long(b, beard, true, beard, 0.32 + lv * 0.06);
        for (const x of [-0.045, 0.045]) b.torus(0.026, 0.01, gold(), [x, 0.58 - lv * 0.03, 0.2], { r: [Math.PI / 2, 0, 0] });
        b.lathe([[0.215, -0.03], [0.225, 0.03], [0.18, 0.15], [0.05, 0.21], [0, 0.21]], { ...plate, double: true }, [0, 0.87, -0.02], { r: [-0.15, 0, 0], seg: 20 });
        b.torus(0.222, 0.022, lv ? gold() : leather(0x8a5c36, 0xc08a50), [0, 0.89, -0.005], { r: [Math.PI / 2 - 0.15, 0, 0] });
        b.block(0.036, 0.13, 0.03, lv ? gold() : plate, [0, 0.86, 0.215]);
        if (lv === 0) sides((s) => horn(b, s, [0.18, 0.95, 0], 0.22, bone()));
        else { b.gem(0.045, light(0x7fd8ff), [0, 0.945, 0.21], { s: [0.8, 1.4, 0.6] }); sides((s) => wing(b, s, lv === 2 ? { ...light(0xa8dcff, 0xffffff), glow: 0.6 } : cloth(0xe8e4f4, 0xffffff), { p: [0.2, 0.94, -0.02], size: 0.62 + lv * 0.1, feather: true, amp: 0.05, tilt: 0.55, tip: gold() })); b.limb([[0, 0.98, 0.19], [0, 1.1, 0.06], [0, 1.06, -0.14]], [0.012, 0.026, 0.012], gold(), { sides: 7 }); }
      },
    });
    if (lv) orbit(b, 2 + lv * 2, 0.56, 0.35, 2.2, () => bolt(b, [0, 0, 0], 0.7 + lv * 0.1, {}, spark));
    if (lv === 2) { b.torus(0.42, 0.016, light(spark), [0, 0.8, -0.28]); ring(10, (x, y, i, a) => bolt(b, [x * 0.43, 0.8 + y * 0.43, -0.28], 0.85, { r: [0, 0, a - Math.PI / 2] }, i % 2 ? spark : 0xffe95a)); rune(b, 0.32, 0.01, spark); }
  },

  // 林间王子 → 森林之王 → 万木之主
  forestlord(b, lv) {
    const robe = [cloth(0x5a7a3a, 0x9ac468), cloth(0x1f6a34, 0x5ac468), satin(0x0f6a4a, 0x4ae08a)][lv];
    const inner = [cloth(0xc8a868, 0xf0dca4), cloth(0xe0c880, 0xfff4cc), satin(0xf0e0a0, 0xffffff)][lv];
    const bark = wood(0x5a3a20, 0xa87a4c);
    const trim = lv ? gold() : leather(0x8a6434, 0xd0a060);
    const antler = [wood(0x7a5632, 0xd8b484), wood(0x8a6238, 0xf0d4a0), gold(0xe8a02a, 0xfff0a8)][lv];
    const gem = [0x9aff5a, 0x6aff7a, 0x7affc0][lv];
    const green = cloth(0x2f8a34, 0xa0ec6a);
    const bloom = [cloth(0xf8d868, 0xfff2b0), cloth(0xff7aa8, 0xffc8dc), cloth(0xff5a9a, 0xffb0d0)][lv];
    const branch = (s, size) => { // 鹿角，枝头长叶开花
      const q = ([x, y, z]) => [s * (0.1 + x * size), 0.95 + y * size, z * size - 0.02];
      b.limb([[0, 0, 0], [0.12, 0.13, -0.03], [0.17, 0.3, -0.02], [0.13, 0.47, 0.03]].map(q), [0.038, 0.034, 0.026, 0.006], antler, { sides: 8, rings: 12 });
      b.limb([[0.09, 0.1, -0.03], [0.2, 0.13, 0.03], [0.26, 0.21, 0.06]].map(q), [0.025, 0.02, 0.005], antler, { sides: 7, rings: 7 });
      b.limb([[0.16, 0.23, -0.02], [0.28, 0.3, 0.01], [0.31, 0.41, 0.03]].map(q), [0.024, 0.019, 0.005], antler, { sides: 7, rings: 7 });
      if (lv) b.limb([[0.165, 0.34, -0.01], [0.08, 0.42, 0.0], [0.04, 0.52, 0.02]].map(q), [0.018, 0.014, 0.004], antler, { sides: 6, rings: 6 });
      const tips = [[0.26, 0.21, 0.06], [0.31, 0.41, 0.03], [0.13, 0.47, 0.03], ...(lv ? [[0.04, 0.52, 0.02]] : [])];
      for (const [i, t] of tips.entries()) { leaf(b, q(t), 0.11, 0.065, green, { r: [0.1, 0, s * (i % 2 ? -0.7 : 0.6)] }); if (lv && i % 2 === 0) flower(b, q([t[0], t[1] - 0.01, t[2] + 0.03]), 0.045 + lv * 0.006, bloom); }
    };
    if (lv === 2) b.group({ swing: ['sway', 0.03, [0, 0.4, 0]] }, () => { // 背后展开的花枝
      for (const a of [-1.3, -0.87, -0.43, 0, 0.43, 0.87, 1.3]) {
        const len = 0.86 - Math.abs(a) * 0.13;
        const at = (k, side = 0) => [Math.sin(a) * len * k + Math.cos(a) * side, 0.52 + Math.cos(a) * len * k - Math.sin(a) * side, -0.24 - k * 0.07];
        b.limb([at(0), at(0.4, 0.02), at(0.75, -0.02), at(1)], [0.032, 0.027, 0.018, 0.005], bark, { sides: 7, rings: 9 });
        for (const [k, s] of [[0.5, 1], [0.62, -1], [0.78, 1], [0.9, -1]]) leaf(b, at(k), 0.15, 0.085, { ...green, glow: 0.12 }, { r: [0, 0, -a - s * 0.85] });
        flower(b, at(1), 0.075, bloom); b.gem(0.024, light(gem, 0xffffff), at(0.68), { s: [0.8, 1.5, 0.8] });
      }
    });
    person(b, {
      build: lv ? 'broad' : 'norm', robe, trim, belt: bark, panel: inner, pouch: false, hem: 0.27 + lv * 0.016, skin: 0xeab88a, cape: lv ? cloth(0x1a4a24, [0, 0x4a9a4a, 0x3ac07a][lv]) : green, capeStyle: { edge: trim, len: 0.52 + lv * 0.05, amp: 0.24, width: 1 + lv * 0.03 }, pads: bark, padStyle: { size: 0.9 + lv * 0.13, layers: 1 + lv }, chest: lv ? { ...bark, gloss: 0.35 } : null, sleeve: robe, cuff: trim, bracer: lv ? bark : null, face: { eye: 0x3a7a2a, glow: lv === 2 ? 0x8aff9a : undefined, brow: [0x6a4a26, 0x6a8a3a, 0xc8e0a0][lv], angry: lv > 0 }, mouth: lv ? null : undefined,
      R: { at: [0.35, 0.54, 0.18], hold: () => item.staff(b, { len: 1.08 + lv * 0.1, paint: lv === 2 ? wood(0x7a5228, 0xe8c080) : bark, top() { // 抱着晶石的木杖
        for (const [i, a] of [0, TAU / 3, (TAU / 3) * 2].entries()) { const [x, z] = [Math.sin(a), Math.cos(a)]; b.limb([[0, -0.03, 0], [x * 0.09, 0.05, z * 0.09], [x * 0.1, 0.17, z * 0.1], [x * 0.03, 0.27 + i * 0.02, z * 0.03]], [0.024, 0.022, 0.018, 0.004], lv === 2 ? wood(0x7a5228, 0xe8c080) : bark, { sides: 7, rings: 9 }); }
        b.gem(0.062 + lv * 0.014, light(gem, 0xf4fff0), [0, 0.12, 0], { s: [0.85, 1.35, 0.85] });
        for (const [y, a] of [[0.0, 1.1], [0.02, -1.1], ...(lv ? [[-0.1, 1.3], [-0.14, -1.3]] : [])]) leaf(b, [0, y, 0.02], 0.13, 0.075, green, { r: [0, 0, a] });
        if (lv) flower(b, [0, -0.02, 0.05], 0.05, bloom); if (lv === 2) b.torus(0.16, 0.011, trim, [0, 0.12, 0], { r: [1.2, 0.3, 0] });
      } }) },
      L: { at: [-0.35, 0.58, 0.18], hold: () => b.group({ p: [0, 0.09, 0.03], swing: ['bob', 0.03] }, () => { // 掌心的小树苗
        b.ball(0.044 + lv * 0.01, light(gem, 0xf4fff0)); b.limb([[0, 0.03, 0], [0.01, 0.1, 0], [0, 0.15, 0]], [0.011, 0.009, 0.004], wood(0x5a8a3a, 0xa0d868), { sides: 6 }); for (const s of [-1, 1]) leaf(b, [0, 0.11, 0], 0.11 + lv * 0.02, 0.07, { ...green, glow: 0.2 }, { r: [0, 0, s * 0.85] }); if (lv) b.torus(0.1 + lv * 0.014, 0.009, trim, [0, 0, 0], { r: [1.1, 0.3, 0] });
      }) },
      head() {
        if (lv === 0) hair.long(b, 0x8a5a2c, false, 0x5a3a1c, 0.32);
        else { hair.long(b, lv === 2 ? 0xe8f4c8 : 0x6a9a3c, false, lv === 2 ? 0x9ad080 : 0x3a6a28, 0.4); hat.beard(b, lv === 2 ? 0xeaf6d0 : 0x6a9a3c, 0.8 + lv * 0.35); for (const [x, y] of [[-0.05, 0.62], [0.055, 0.58], [0, 0.52]]) flower(b, [x, y - lv * 0.02, 0.2], 0.026, bloom); }
        b.torus(0.204, 0.018, lv ? trim : bark, [0, 0.925, -0.005], { r: [Math.PI / 2 - 0.14, 0, 0] });
        for (const a of [0, 0.45, -0.45, 0.9, -0.9]) b.group({ p: [Math.sin(a) * 0.205, 0.935 + Math.cos(a) * 0.02, Math.cos(a) * 0.202], r: [-0.12, a, -a * 0.4] }, () => leaf(b, [0, 0, 0], 0.12 + (a === 0 ? 0.03 : 0), 0.07, lv ? trim : green)); // 叶冠
        b.gem(0.028 + lv * 0.004, light(gem, 0xffffff), [0, 0.95, 0.212], { s: [0.8, 1.3, 0.7] });
        sides((s) => branch(s, 0.72 + lv * 0.17));
      },
    });
    sides((s) => b.group({ p: [s * (lv ? 0.27 : 0.22), 0.68 + lv * 0.012, 0.03], r: [0, 0, -s * 0.3] }, () => { for (const a of [-0.8, 0, 0.8]) leaf(b, [0, 0, 0], 0.13 + lv * 0.02, 0.08, green, { r: [0.25, 0, a - s * 0.4] }); if (lv) shroom(b, [0.02 * s, 0.01, 0.05], 0.62, glossy(0xd8503a, 0xff9a6a)); if (lv === 2) flower(b, [-0.05 * s, 0.05, 0.07], 0.05, bloom); }));
    for (const a of lv ? [0.5, 1.5, 2.6, 3.7, 4.8, 5.8] : [0.7, 2.8, 4.9]) { // 脚边冒出来的藤蔓
      const [x, z] = [Math.sin(a), Math.cos(a)];
      b.limb([[x * 0.31, 0, z * 0.31], [x * 0.37, 0.08, z * 0.37], [x * 0.34, 0.16 + lv * 0.03, z * 0.34], [x * 0.29, 0.17 + lv * 0.03, z * 0.31]], [0.022, 0.018, 0.012, 0.004], wood(0x3a7a34, 0x8ad05a), { sides: 6, rings: 8 });
      b.group({ p: [x * 0.36, 0.09, z * 0.36], r: [0, a, 0] }, () => leaf(b, [0, 0, 0], 0.11, 0.07, green, { r: [0.5, 0, 0.6] })); if (lv === 2) flower(b, [x * 0.31, 0.2, z * 0.31], 0.042, bloom);
    }
    rune(b, 0.3, 0.012, gem);
    if (lv) orbit(b, 2 + lv * 3, 0.57, 0.5, -1, (i) => (i % 2 ? b.gem(0.034, light(gem, 0xffffff), [0, 0, 0], { s: [0.8, 1.4, 0.8] }) : leaf(b, [0, -0.06, 0], 0.15, 0.085, { ...light(0x4ac04a, 0xd8ff9a), glow: 0.5 }, { r: [0.4, 0, 0.6] })));
  },
};

// ---- 底座：品质越高越讲究，升级后加镶边、宝石和发光的符文 ----
export const RARITY_SCALE = { white: 1, blue: 1.06, gold: 1.13, red: 1.22 };
export const BASE_HEIGHT = 0.12;
const RARITY_PAINT = { white: 0xe9e6dc, blue: 0x3f9dff, gold: 0xffc02a, red: 0xff3b3b };

function pedestal(b, rarity, k) { // k：0 初始，1 满级
  const lit = light(RARITY_PAINT[rarity]);
  const body = { white: stone(0x6f7684, 0xb4bac6), blue: stone(0x34466a, 0x7f9ac8), gold: stone(0x5c4628, 0xc8a060), red: stone(0x43202c, 0x8a3a44) }[rarity];
  const rim = k > 0 ? (k === 1 || rarity === 'gold' || rarity === 'red' ? gold() : steel(0x8a94a8, 0xd0d8e6)) : null;
  const seg = rarity === 'white' ? 12 : 20;
  b.lathe([[0, 0], [0.45, 0], [0.462, 0.012], [0.462, 0.034], [0.45, 0.046], [0.425, 0.052], [0.415, 0.095], [0.4, BASE_HEIGHT - 0.008], [0.385, BASE_HEIGHT], [0, BASE_HEIGHT]], body, [0, 0, 0], { sharp: true, seg, edges: [1, 3, 7] });
  b.torus(0.424, 0.009 + k * 0.006, lit, [0, 0.074, 0], { r: [Math.PI / 2, 0, 0] });
  ring(8, (x, z) => b.block(0.012, 0.004, 0.09, stone(0x3a3c48), [x * 0.33, BASE_HEIGHT, z * 0.33], { r: [0, Math.atan2(x, z), 0] }));
  if (rim) {
    b.torus(0.456, 0.0165, rim, [0, 0.022, 0], { r: [Math.PI / 2, 0, 0] });
    b.torus(0.392, 0.0095, rim, [0, BASE_HEIGHT, 0], { r: [Math.PI / 2, 0, 0] });
    ring(4, (x, z, i, a) => { b.block(0.1, 0.085, 0.05, rim, [x * 0.442, 0.055, z * 0.442], { r: [0, Math.PI / 2 - a, 0] }); b.gem(0.026, lit, [x * 0.472, 0.058, z * 0.472], { s: [1, 1.3, 1] }); }, Math.PI / 4);
  }
  if (k === 1) {
    b.torus(0.33, 0.007, lit, [0, BASE_HEIGHT + 0.003, 0], { r: [Math.PI / 2, 0, 0] });
    ring(4, (x, z) => b.limb([[x * 0.45, 0.06, z * 0.45], [x * 0.535, 0.13, z * 0.535], [x * 0.5, 0.25, z * 0.5]], [0.032, 0.026, 0.004], rim, { rings: 6, sides: 7 }), 0);
    ring(12, (x, z, i, a) => b.block(0.03, 0.006, 0.012, lit, [x * 0.362, BASE_HEIGHT + 0.002, z * 0.362], { r: [0, -a + (i % 2) * 0.8, 0] }), 0.13);
  }
}

// 同一个单位每级一个模型
export function sculptUnit(id, level = 0, detail = 0.62) {
  const b = new Sculpt(detail);
  const max = maxLevel(id);
  pedestal(b, level > max ? 'gold' : UNITS[id].rarity, Math.min(1, level / max));
  b.group({ p: [0, BASE_HEIGHT, 0] }, () => UNIT_MODELS[id](b, level));
  return b;
}
