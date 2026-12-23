// 人形角色的身体、头饰、武器。单位模型在 units.js 里组合这些零件。
// 人物脚底在 y=0，身高约 1，面朝 +z。头部零件按“头心在 y=0.81、半径 0.192”来做，放进 atHead 里会自动对到身体上。
import { bone, cloth, furry, gold, ice, leather, light, skin, steel, wood } from './sculpt.js';

const DARK = { c: 0x17131c, metal: 0, gloss: 0.9, glow: 0 };
const HEAD = { y: 0.85, s: 0.84 };
export const atHead = (b, build) => b.group({ p: [0, HEAD.y - 0.81 * HEAD.s, 0], s: HEAD.s }, build);

// 五官。glow：整只眼发光；eye：瞳色
export function face(b, o = {}) {
  const { y = 0.8, z = 0.165, eye = 0x4a2f1c, glow, brow = 0x3a2a22, gap = 0.074, r = 0.036, angry, lash } = o;
  for (const s of [-1, 1]) {
    if (glow) {
      b.ball(r * 0.86, light(glow), [s * gap, y, z], { s: [1.15, angry ? 0.72 : 1.1, 0.5], r: [0, s * 0.3, s * (angry ? 0.35 : 0)] });
      b.ball(r * 0.4, light(0xffffff), [s * gap, y, z + r * 0.35], { s: [1.1, 0.8, 0.5] });
    } else {
      b.ball(r, { ...DARK, c: 0xfdf8f0, gloss: 0.6 }, [s * gap, y, z], { s: [0.95, 1.18, 0.5], r: [0, s * 0.3, 0] });
      b.ball(r * 0.7, { ...DARK, c: eye, c2: eye, gloss: 0.9 }, [s * (gap - 0.004), y - 0.002, z + r * 0.27], { s: [0.95, 1.2, 0.45], r: [0, s * 0.25, 0] });
      b.ball(r * 0.36, DARK, [s * (gap - 0.005), y - 0.002, z + r * 0.5], { s: [1, 1.25, 0.4] });
      b.ball(r * 0.24, light(0xffffff), [s * (gap - 0.005) + 0.009, y + r * 0.42, z + r * 0.6]);
      b.limb([[s * (gap - 0.036), y + r * 0.78, z + 0.012], [s * gap, y + r * 1.3, z + 0.012], [s * (gap + 0.038), y + r * (lash ? 1.1 : 0.72), z - 0.008]], [0.004, lash ? 0.011 : 0.0085, 0.003], cloth(lash ? 0x1c1218 : 0x2a1c18), { sides: 5, rings: 5 });
    }
    if (brow !== null) b.limb([[s * (gap - 0.036), y + r * 2.1 - (angry ? 0.026 : 0), z + 0.01], [s * gap, y + r * 2.35, z + 0.004], [s * (gap + 0.045), y + r * 1.9 + (angry ? 0.014 : 0), z - 0.022]], [0.013, 0.012, 0.004], cloth(brow), { sides: 5, rings: 5 });
  }
}

const lerp = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const BODY = { // 半径
  slim: { chest: 0.136, waist: 0.1, hip: 0.128, shoulder: 0.162, arm: 0.86 },
  norm: { chest: 0.158, waist: 0.122, hip: 0.134, shoulder: 0.186, arm: 1 },
  broad: { chest: 0.196, waist: 0.15, hip: 0.15, shoulder: 0.228, arm: 1.24 },
};

function hand(b, side, paint, grip, out) {
  if (grip) { // 握拳：手指绕着手里的东西，原点就是握把中心
    b.ball(0.044, paint, [0, 0, -0.018], { s: [0.95, 1.12, 0.8] });
    for (let i = 0; i < 4; i++) b.torus(0.03, 0.0148 - i * 0.001, paint, [0, 0.036 - i * 0.0245, 0], { r: [Math.PI / 2, 0, -0.5], arc: 4.2 });
    b.limb([[side * -0.026, 0.02, -0.01], [side * -0.034, 0.036, 0.018], [side * -0.006, 0.038, 0.038]], [0.017, 0.015, 0.011], paint, { sides: 6, rings: 4 });
    return;
  }
  b.ball(0.042, paint, [0, 0, 0], { s: [1, 1, 0.85] });
  const across = [-out[2], 0, out[0]];
  for (let i = 0; i < 4; i++) {
    const k = (i - 1.5) * 0.02;
    const root = [across[0] * k + out[0] * 0.02, out[1] * 0.02, across[2] * k + out[2] * 0.02];
    const len = 0.062 - Math.abs(i - 1.3) * 0.007;
    b.limb([root, [root[0] + out[0] * len * 0.6, root[1] + out[1] * len * 0.6 + 0.006, root[2] + out[2] * len * 0.6], [root[0] + out[0] * len, root[1] + out[1] * len - 0.01, root[2] + out[2] * len]], [0.0145, 0.0135, 0.009], paint, { sides: 5, rings: 4 });
  }
  b.limb([[0, 0.012, 0.012], [side * -0.034, 0.03, 0.024], [side * -0.036, 0.052, 0.03]], [0.016, 0.014, 0.009], paint, { sides: 5, rings: 4 });
}

function arm(b, side, conf, c) {
  const { at, hold, swing, turn = [0, 0, 0] } = conf;
  const { body, sleeve, cuff, bracer, glove, bare, puff } = c;
  const root = [side * body.shoulder, 0.6, 0];
  const mid = lerp(root, at, 0.5);
  const elbow = [mid[0] + side * 0.05, mid[1] - 0.045, mid[2] - 0.035];
  const k = body.arm;
  b.group({ swing: swing === 0 ? undefined : ['hit', swing ?? (side > 0 ? 1.15 : 0.35), root] }, () => {
    b.limb([root, lerp(root, elbow, 0.5), elbow], [0.062 * k, (puff ? 0.078 : 0.058) * k, 0.046 * k], bare ? glove : sleeve, { rings: 6, sides: 10 });
    b.limb([elbow, lerp(elbow, at, 0.4), at], [0.047 * k, 0.05 * k, 0.034 * k], bare || bracer ? glove : sleeve, { rings: 6, sides: 10 });
    if (bracer) {
      b.limb([lerp(elbow, at, 0.28), lerp(elbow, at, 0.84)], [0.059 * k, 0.047 * k], bracer, { sides: 9 });
      for (const [q, w] of [[0.24, 0.062], [0.87, 0.05]]) b.limb([lerp(elbow, at, q - 0.02), lerp(elbow, at, q + 0.02)], [w * k, w * k], cuff, { sides: 9 });
    } else if (cuff && !bare) b.limb([lerp(elbow, at, 0.76), lerp(elbow, at, 0.88)], [0.047 * k, 0.052 * k], cuff, { sides: 9 });
    const d = [at[0] - elbow[0], at[1] - elbow[1], at[2] - elbow[2]];
    const l = Math.hypot(...d) || 1;
    b.group({ p: at, r: turn, s: 0.92 + k * 0.12 }, () => hand(b, side, glove, !!hold, d.map((v) => v / l)));
    if (hold) b.group({ p: at, r: turn }, hold);
  });
}

function legs(b, o, body, trim) {
  const leg = o.legs ?? cloth(0x4a3b33);
  const boot = o.boots ?? leather(0x3a2a22, 0x5a4030);
  const wide = body === BODY.broad ? 1.18 : body === BODY.slim ? 0.9 : 1;
  for (const s of [-1, 1]) {
    const x = s * 0.082 * wide;
    b.limb([[x * 0.86, 0.36, 0], [x * 1.12, 0.22, 0.026], [x * 1.22, 0.1, 0]], [0.084 * wide, 0.064 * wide, 0.05 * wide], leg, { sides: 10, rings: 6 });
    b.lathe([[0.05, 0.03], [0.06, 0.08], [0.068, 0.15], [0.084, 0.2]], boot, [x * 1.22, 0, 0], { seg: 12, s: [wide, 1, wide] });
    b.limb([[x * 1.22, 0.046, -0.018], [x * 1.3, 0.052, 0.045], [x * 1.36, 0.038, 0.1]], [0.05 * wide, 0.054 * wide, 0.038 * wide], boot, { sides: 9, rings: 5 });
    b.block(0.098 * wide, 0.02, 0.2, leather(0x1f1613), [x * 1.29, 0.01, 0.035], { r: [0, s * 0.1, 0] });
    if (o.greaves) { // 胫甲和护膝
      b.lathe([[0.062, 0.06], [0.07, 0.13], [0.076, 0.21], [0.07, 0.235]], o.greaves, [x * 1.2, 0, 0.004], { seg: 12, from: -1.5, arc: 3, s: [wide, 1, wide] });
      b.ball(0.044 * wide, o.greaves, [x * 1.13, 0.235, 0.062], { s: [1, 1.15, 0.7] });
      b.block(0.016, 0.13, 0.016, trim, [x * 1.21, 0.14, 0.078 * wide], { r: [0.06, 0, 0] });
      b.ball(0.036 * wide, o.greaves, [x * 1.35, 0.052, 0.112], { s: [1.15, 0.85, 0.9] });
    } else b.torus(0.082, 0.014, o.cuffs ?? trim, [x * 1.22, 0.195, 0], { r: [Math.PI / 2, 0, 0], s: [wide, wide, 1] });
  }
}

// 肩甲：layers 层叠下来，spike 加尖刺
export function pauldron(b, side, x, paint, trim, { size = 1, layers = 2, spike = 0 } = {}) {
  b.group({ p: [side * x, 0.605, 0], r: [0, 0, -side * 0.38], s: [side * size, size, size] }, () => {
    for (let i = layers - 1; i >= 0; i--) {
      const q = 1 - i * 0.1;
      b.group({ p: [0.012 + i * 0.026, -i * 0.042, 0], r: [0, 0, -i * 0.24] }, () => {
        b.lathe([[0.108 * q, -0.022], [0.106 * q, 0.012], [0.083 * q, 0.056], [0.04 * q, 0.082], [0, 0.088]], { ...paint, double: true }, [0, 0, 0], { seg: 14, s: [1.05, 1, 1.12] });
        b.torus(0.108 * q, 0.0125, trim, [0, -0.018, 0], { r: [Math.PI / 2, 0, 0], s: [1.05, 1.12, 1] });
      });
    }
    b.ball(0.022, trim, [0.02, 0.09, 0]);
    for (let i = 0; i < spike; i++) b.cone(0.027, 0.13 + (spike - i) * 0.022, trim, [0.01 + i * 0.05, 0.072 - i * 0.026, 0], { r: [0, 0, -0.25 - i * 0.42], seg: 7 });
  });
}

// 披风：带褶、会飘。edge 是下摆的镶边
export function cape(b, paint, { edge, len = 0.56, width = 1, amp = 0.3, y = 0.655, z = -0.015, folds = 9 } = {}) {
  const arc = Math.PI * 0.86 * width;
  const from = Math.PI - arc / 2;
  const at = (k) => [0.12 + 0.2 * k ** 0.8, y - len * k];
  b.group({ swing: ['sway', amp, [0, y, 0]] }, () => {
    b.lathe([at(1), at(0.72), at(0.42), at(0.18), at(0)], paint, [0, 0, z], { from, arc, seg: 26, folds: [folds, 0.1] });
    if (edge) b.lathe([at(1).map((v, i) => v + (i ? -0.004 : 0.006)), at(0.9).map((v, i) => v + (i ? 0 : 0.006))], edge, [0, 0, z], { from, arc, seg: 26, folds: [folds, 0.1 * 0.95] });
  });
}

// o: build 体型，skin/top/legs/robe 衣服，trim 镶边，chest 胸甲，pads 肩甲，cape 披风，head 头上的东西，R/L 两只手
export function person(b, o) {
  const body = BODY[o.build ?? 'norm'];
  const sk = o.skin?.metal !== undefined ? o.skin : skin(o.skin ?? 0xf0bd92, 0xf8d3ac);
  const top = o.top ?? cloth(0x3f74d9);
  const trim = o.trim ?? gold();
  const sash = o.belt === undefined ? leather(0x51331d, 0x7a5230) : o.belt;
  if (o.robe) {
    const hem = o.hem ?? 0.262;
    const skirt = [[hem * 1.02, 0.015], [hem * 0.94, 0.1], [hem * 0.76, 0.24], [body.waist * 1.22, 0.38], [body.waist * 1.05, 0.435]];
    b.lathe(skirt, { ...o.robe, double: true }, [0, 0, 0], { seg: 40, folds: [11, 0.085] });
    b.lathe([[hem * 1.045, 0.012], [hem * 1.02, 0.055]], trim, [0, 0, 0], { seg: 40, folds: [11, 0.085], double: true });
    b.lathe([[body.waist, 0.41], [body.waist * 1.06, 0.46], [body.chest, 0.555], [body.chest * 0.96, 0.6], [0.1, 0.655], [0.052, 0.685]], o.robe, [0, 0, 0], { seg: 20, s: [1, 1, 0.82] });
    b.block(0.082, 0.33, 0.016, o.panel ?? trim, [0, 0.215, hem * 0.79], { r: [-0.4, 0, 0] }); // 前襟
    for (const s of [-1, 1]) b.limb([[s * 0.05, 0.655, body.chest * 0.42], [s * 0.022, 0.55, body.chest * 0.84], [0, 0.45, body.chest * 0.76]], [0.012, 0.016, 0.012], trim, { sides: 6, rings: 7 });
    for (const s of [-1, 1]) b.ball(0.05, o.boots ?? leather(0x3a2a22), [s * 0.085, 0.03, 0.2], { s: [0.85, 0.6, 1.3] });
  } else {
    legs(b, o, body, trim);
    b.lathe([[0.03, 0.31], [body.hip * 0.94, 0.33], [body.hip, 0.375], [body.waist, 0.44], [body.chest, 0.545], [body.chest * 0.98, 0.6], [0.105, 0.655], [0.05, 0.685]], top, [0, 0, 0], { seg: 20, s: [1, 1, 0.8] });
    if (o.skirt) {
      const w = body.hip * (o.flare ?? 1.55);
      b.lathe([[w, 0.16], [w * 0.9, 0.235], [body.hip * 1.12, 0.33], [body.waist * 1.08, 0.415]], { ...o.skirt, double: true }, [0, 0, 0], { seg: 40, folds: [10, 0.09], s: [1, 1, 0.92] });
      b.lathe([[w * 1.03, 0.156], [w * 1.0, 0.186]], { ...trim, double: true }, [0, 0, 0], { seg: 40, folds: [10, 0.09], s: [1, 1, 0.92] });
    }
    if (!o.chest && !o.vest && o.collar !== null) for (const s of [-1, 1]) b.limb([[s * 0.052, 0.665, body.chest * 0.34], [s * 0.034, 0.6, body.chest * 0.72], [0, 0.53, body.chest * 0.81]], [0.012, 0.0135, 0.01], o.collar ?? trim, { sides: 6, rings: 6 });
  }
  if (o.vest) b.lathe([[body.hip * 1.1, 0.33], [body.waist * 1.14, 0.44], [body.chest * 1.09, 0.55], [body.chest * 1.06, 0.605], [0.1, 0.665]], o.vest, [0, 0, 0], { from: 0.42, arc: Math.PI * 2 - 0.84, seg: 20, s: [1, 1, 0.84] });
  b.cyl(0.058, 0.054, 0.09, o.neck ?? sk, [0, 0.695, 0]);
  if (sash) {
    b.torus(body.waist * 1.09, 0.021, sash, [0, 0.425, 0], { r: [Math.PI / 2, 0, 0], s: [1, 0.85, 1.35] });
    b.block(0.066, 0.058, 0.022, trim, [0, 0.425, body.waist * 0.98]);
    b.block(0.036, 0.03, 0.026, leather(0x2a1c14), [0, 0.425, body.waist * 0.985]);
    if (o.pouch !== false) for (const s of o.robe ? [1] : [-1, 1]) {
      b.block(0.066, 0.068, 0.044, leather(0x6b4527, 0x8a5c34), [s * body.waist * 0.86, 0.398, body.waist * 0.66], { r: [0, s * 0.75, 0] });
      b.block(0.07, 0.026, 0.05, leather(0x4a2f1c), [s * body.waist * 0.87, 0.426, body.waist * 0.67], { r: [0, s * 0.75, 0] });
    }
  }
  if (o.chest) { // 胸甲：两片胸板、中脊、护喉
    b.lathe([[body.waist * 1.1, 0.42], [body.waist * 1.16, 0.46], [body.chest * 1.1, 0.545], [body.chest * 1.09, 0.6], [0.112, 0.66]], { ...o.chest, double: true }, [0, 0, 0], { seg: 20, s: [1.02, 1, 0.86] });
    for (const s of [-1, 1]) b.ball(body.chest * 0.56, o.chest, [s * body.chest * 0.44, 0.565, body.chest * 0.56], { s: [1, 0.92, 0.62], r: [0, s * 0.35, 0] });
    b.limb([[0, 0.64, body.chest * 0.66], [0, 0.57, body.chest * 0.98], [0, 0.45, body.waist * 1.04]], [0.01, 0.013, 0.01], trim, { sides: 6, rings: 6 });
    b.torus(body.waist * 1.14, 0.0125, trim, [0, 0.455, 0], { r: [Math.PI / 2, 0, 0], s: [1.02, 0.86, 1] });
    b.lathe([[0.108, 0.652], [0.098, 0.69], [0.105, 0.715]], { ...o.chest, double: true }, [0, 0, 0], { seg: 16, s: [1, 1, 0.9] });
    b.torus(0.106, 0.01, trim, [0, 0.715, 0], { r: [Math.PI / 2, 0, 0], s: [1, 0.9, 1] });
  }
  if (o.tassets) for (const a of [-0.95, 0.95, 2.2, -2.2]) { // 腰下的甲片
    b.lathe([[body.hip * 1.5, 0.215], [body.hip * 1.42, 0.25], [body.hip * 1.12, 0.4]], o.tassets, [0, 0, 0], { from: a - 0.42, arc: 0.84, seg: 24, s: [1, 1, 0.9] });
    b.lathe([[body.hip * 1.54, 0.208], [body.hip * 1.48, 0.238]], trim, [0, 0, 0], { from: a - 0.44, arc: 0.88, seg: 24, s: [1, 1, 0.9] });
  }
  if (o.cape) cape(b, o.cape, o.capeStyle);
  if (o.pads) for (const s of [-1, 1]) pauldron(b, s, body.shoulder * 1.08, o.pads, trim, o.padStyle);
  if (o.scarf) { b.torus(0.088, 0.036, o.scarf, [0, 0.69, 0.006], { r: [Math.PI / 2 + 0.1, 0, 0] }); b.torus(0.098, 0.028, o.scarf, [0, 0.665, 0.012], { r: [Math.PI / 2 - 0.12, 0.1, 0] }); }
  if (o.head !== false) {
    atHead(b, () => {
      b.ball(0.188, sk, [0, 0.825, -0.004], { s: [1, 0.98, 0.98] });
      b.ball(0.142, sk, [0, 0.745, 0.036], { s: [1.05, 0.82, 0.95] }); // 下颌
      b.limb([[0, 0.815, 0.178], [0, 0.775, 0.202], [0, 0.762, 0.186]], [0.012, 0.0235, 0.017], sk, { sides: 7, rings: 5 });
      for (const s of [-1, 1]) if (o.ears !== null) { b.ball(0.042, sk, [s * 0.188, 0.795, -0.005], { s: [0.5, 1.05, 0.8] }); b.ball(0.022, skin(0xd8926a), [s * 0.2, 0.795, 0.004], { s: [0.4, 1, 0.8] }); }
      if (o.face !== null) {
        face(b, o.face);
        if (o.mouth !== null) b.limb([[-0.04, 0.704 + (o.smile ?? 0.012), 0.163], [0, 0.698, 0.176], [0.04, 0.704 + (o.smile ?? 0.012), 0.163]], [0.006, 0.0115, 0.006], cloth(o.mouth ?? 0x8a3a30), { sides: 5, rings: 5 });
      }
      o.head?.();
    });
  }
  const c = { body, sleeve: o.sleeve ?? (o.robe || top), cuff: o.cuff ?? trim, bracer: o.bracer, glove: o.glove ?? sk, puff: o.puff, bare: o.bare };
  if (o.R) arm(b, 1, o.R, c);
  if (o.L) arm(b, -1, o.L, c);
}

// ---- 头发和帽子 ----
// 一绺一绺的头发：cap 是贴头皮的底，lock 是从头顶往外翘的发束
const cap = (b, p) => b.lathe([[0.196, -0.05], [0.206, 0.05], [0.165, 0.155], [0.07, 0.205], [0, 0.212]], { ...p, double: true }, [0, 0.8, -0.022], { seg: 18, r: [-0.3, 0, 0] });
const lock = (b, p, a, y, { out = 0.03, len = 0.16, r = 0.05, base = 0.19 } = {}) => {
  const [x, z] = [Math.sin(a), Math.cos(a)];
  b.limb([[x * base * 0.72, y + 0.05, z * base * 0.72], [x * (base + out), y, z * (base + out)], [x * (base + out * 0.6), y - len * 0.6, z * (base + out * 0.6)], [x * (base + out * 1.9), y - len, z * (base + out * 1.9)]], [r * 0.7, r, r * 0.75, 0.005], p, { sides: 7, rings: 7 });
};
export const hair = {
  short(b, c, under, tip) { // under：戴帽子时只留下面一圈
    const p = furry(tip ?? c, c);
    if (under) { for (const a of [1.25, 1.75, 2.3, 2.85, 3.43, 3.98, 4.53, 5.03]) lock(b, p, a, 0.86, { len: 0.15, out: 0.014, r: 0.047, base: 0.18 }); return; }
    cap(b, p);
    for (const [a, y, len] of [[-0.75, 0.965, 0.1], [-0.35, 0.985, 0.1], [0.08, 0.99, 0.1], [0.5, 0.975, 0.11], [1.0, 0.95, 0.13]]) lock(b, p, a, y, { len, out: 0.012, r: 0.05, base: 0.178 });
    for (const a of [1.5, 2.0, 2.55, 3.14, 3.73, 4.28, 4.78]) lock(b, p, a, 0.88, { len: 0.17, out: 0.022, r: 0.052, base: 0.18 });
  },
  long(b, c, under, tip, len = 0.42) {
    hair.short(b, c, under, tip);
    b.group({ swing: ['sway', 0.16, [0, 0.8, 0]] }, () => { for (const [i, a] of [1.62, 2.05, 2.5, 2.92, 3.36, 3.78, 4.23, 4.66].entries()) lock(b, furry(tip ?? c, c), a, 0.82, { len: len - (i % 2) * 0.05, out: 0.03, r: 0.062, base: 0.175 }); });
  },
  tail(b, c, under, tip, len = 1) {
    hair.short(b, c, under, tip);
    b.torus(0.036, 0.018, gold(), [0, 0.965, -0.17], { r: [0.7, 0, 0] });
    b.group({ swing: ['sway', 0.2, [0, 0.95, 0]] }, () => { for (const x of [-0.03, 0.02, 0.05]) b.limb([[x * 0.3, 0.965, -0.16], [x, 1.02, -0.27 - x], [x * 1.4, 0.97 - 0.2 * len, -0.33], [x * 2, 0.97 - 0.46 * len, -0.27 - x]], [0.036, 0.056, 0.05, 0.006], furry(tip ?? c, c), { sides: 7, rings: 9 }); });
  },
  spikes(b, c, tip, size = 1) {
    const p = furry(c, tip ?? c);
    cap(b, furry(c));
    for (const [a, el, h] of [[0, 1.35, 0.24], [0.5, 1.0, 0.23], [-0.5, 1.0, 0.23], [0.15, 0.72, 0.16], [1.3, 0.75, 0.24], [-1.3, 0.75, 0.24], [2.2, 0.85, 0.26], [-2.2, 0.85, 0.26], [3.14, 1.05, 0.28], [2.7, 0.35, 0.22], [-2.7, 0.35, 0.22], [1.7, 0.2, 0.17], [-1.7, 0.2, 0.17]]) {
      const d = [Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)];
      const q = (k, lift = 0) => [d[0] * k, 0.81 + d[1] * k + lift, d[2] * k - 0.01];
      b.limb([q(0.15), q(0.15 + h * size * 0.5), q(0.15 + h * size, 0.03 * size)], [0.066, 0.046, 0.004], p, { sides: 7, rings: 5 });
    }
  },
};

export const hat = {
  hood(b, paint, o = {}) {
    const lining = o.lining ?? cloth(0x1a1420);
    b.lathe([[0.2, -0.2], [0.24, -0.08], [0.242, 0.06], [0.178, 0.2], [0.05, 0.268], [0, 0.274]], { ...paint, double: true }, [0, 0.8, -0.03], { from: Math.PI * 0.25, arc: Math.PI * 1.5, seg: 24, r: [-0.12, 0, 0], folds: [7, 0.05] });
    b.lathe([[0.19, -0.18], [0.222, -0.06], [0.222, 0.06], [0.16, 0.185], [0, 0.25]], { ...lining, double: true }, [0, 0.8, -0.024], { from: Math.PI * 0.27, arc: Math.PI * 1.46, seg: 16, r: [-0.12, 0, 0] });
    if (o.tip !== false) b.limb([[0, 1.03, -0.05], [0, 1.08, -0.17], [0, 1.0, -0.27]], [0.09, 0.055, 0.012], paint, { rings: 6 });
    b.torus(0.186, 0.027, o.rim ?? paint, [0, 0.8, 0.085], { r: [-0.1, 0, 0], s: [1, 1.14, 1] });
    if (o.mantle !== false) { // 搭在肩上的一圈
      b.lathe([[0.268, -0.12], [0.235, -0.04], [0.165, 0.03]], { ...paint, double: true }, [0, 0.62, 0], { seg: 30, folds: [9, 0.07] });
      if (o.rim) b.lathe([[0.277, -0.126], [0.264, -0.096]], { ...o.rim, double: true }, [0, 0.62, 0], { seg: 30, folds: [9, 0.07] });
    }
  },
  wizard(b, paint, band, bend = 0.12) {
    b.lathe([[0.02, 0.01], [0.36, -0.01], [0.375, 0.012], [0.34, 0.03], [0.2, 0.035], [0.02, 0.04]], paint, [0, 0.905, 0], { seg: 24, r: [-0.13, 0, 0] });
    b.limb([[0, 0.92, 0], [0, 1.1, -0.03], [bend * 0.4, 1.26, -0.08], [bend, 1.36, -0.2]], [0.2, 0.125, 0.065, 0.012], paint, { sides: 14, rings: 12 });
    b.torus(0.178, 0.025, band, [0, 0.965, -0.012], { r: [Math.PI / 2 - 0.13, 0, 0] });
    b.block(0.07, 0.06, 0.025, gold(), [0, 0.965, 0.175], { r: [-0.13, 0, 0] });
  },
  helm(b, paint, trim, plume, o = {}) { // 全盔：盔体、面甲、眼缝、透气孔
    b.lathe([[0.15, -0.21], [0.205, -0.15], [0.222, 0], [0.19, 0.14], [0.09, 0.22], [0, 0.235]], paint, [0, 0.82, 0], { seg: 22 });
    b.lathe([[0.17, -0.2], [0.222, -0.13], [0.236, -0.02]], paint, [0, 0.82, 0.008], { from: -1.15, arc: 2.3, seg: 18 });
    b.block(0.31, 0.042, 0.06, o.glow ? light(o.glow) : { c: 0x120e14, metal: 0, gloss: 0.3, glow: 0 }, [0, 0.835, 0.186]);
    b.block(0.036, 0.25, 0.05, trim, [0, 0.8, 0.222]);
    b.limb([[-0.17, 0.868, 0.165], [0, 0.876, 0.236], [0.17, 0.868, 0.165]], [0.012, 0.016, 0.012], trim, { sides: 6, rings: 8 });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.block(0.012, 0.055, 0.02, cloth(0x120e14), [s * (0.06 + i * 0.034), 0.735, 0.222 - i * 0.017], { r: [0, s * (0.25 + i * 0.12), 0] });
    b.torus(0.212, 0.018, trim, [0, 0.7, 0], { r: [Math.PI / 2, 0, 0] });
    b.limb([[0, 1.0, 0.17], [0, 1.065, 0.03], [0, 1.0, -0.15]], [0.014, 0.022, 0.014], trim, { sides: 7, rings: 8 });
    if (plume) b.group({ swing: ['sway', 0.18, [0, 1.06, 0]] }, () => { for (const [x, k] of [[0, 1], [-0.035, 0.86], [0.035, 0.86]]) b.limb([[x * 0.4, 1.04, 0.05], [x, 1.04 + 0.19 * k, -0.01], [x * 1.3, 1.02 + 0.14 * k, -0.2], [x * 1.4, 0.86, -0.3 - 0.03 * k]], [0.025, 0.06, 0.058, 0.008], plume, { rings: 10, sides: 7 }); });
  },
  kettle(b, paint) { // 宽檐盔
    b.lathe([[0.2, -0.02], [0.31, -0.045], [0.315, -0.02], [0.215, 0.03], [0.19, 0.12], [0.08, 0.2], [0, 0.21]], { ...paint, double: true }, [0, 0.89, 0], { seg: 22 });
    b.block(0.03, 0.19, 0.03, paint, [0, 1.0, 0.13], { r: [-0.75, 0, 0] });
  },
  crown(b, r = 0.165, y = 0.97, paint = gold(), jewel = 0xe23a4a) {
    b.torus(r, 0.022, paint, [0, y, 0], { r: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 2;
      b.cone(0.042, 0.13, paint, [Math.cos(a) * r, y, Math.sin(a) * r], { seg: 6 });
      b.ball(0.02, light(jewel), [Math.cos(a) * (r + 0.014), y + 0.03, Math.sin(a) * (r + 0.014)]);
    }
  },
  goggles(b, y = 0.9, lens = 0x7fe9ff) {
    b.torus(0.198, 0.02, leather(0x3b2a20), [0, y, 0], { r: [Math.PI / 2 - 0.1, 0, 0] });
    for (const s of [-1, 1]) {
      b.cyl(0.058, 0.052, 0.05, steel(0xc79a4a), [s * 0.068, y + 0.012, 0.185], { r: [Math.PI / 2, 0, 0] });
      b.ball(0.043, ice(lens), [s * 0.068, y + 0.012, 0.205], { s: [1, 1, 0.45] });
    }
  },
  horns(b, paint, size = 1) {
    for (const s of [-1, 1]) b.limb([[s * 0.15, 0.93, 0], [s * 0.3 * size, 1.0, 0.02], [s * 0.36 * size, 1.16 * (0.9 + size * 0.1), 0.05]], [0.055, 0.045, 0.008], paint, { rings: 7 });
  },
  antlers(b, paint, size = 1) {
    for (const s of [-1, 1]) {
      b.limb([[s * 0.09, 0.96, 0], [s * 0.2 * size, 1.14, -0.03], [s * 0.18 * size, 1.36, 0.02]], [0.03, 0.025, 0.008], paint, { sides: 6, rings: 7 });
      b.limb([[s * 0.17 * size, 1.1, -0.02], [s * 0.31 * size, 1.2, 0.03]], [0.022, 0.007], paint, { sides: 6 });
      b.limb([[s * 0.2 * size, 1.2, -0.02], [s * 0.32 * size, 1.35, 0]], [0.02, 0.006], paint, { sides: 6 });
    }
  },
  beard(b, c, long = 1) { // 一绺一绺的胡子，加两撇八字胡
    const p = furry(c, c);
    b.limb([[0, 0.725, 0.11], [0, 0.67, 0.155], [0, 0.63 - 0.05 * long, 0.13]], [0.1, 0.085, 0.03], p, { sides: 10, rings: 6 });
    for (const [x, k] of [[0, 1], [-0.045, 0.86], [0.045, 0.86], [-0.09, 0.62], [0.09, 0.62], [-0.13, 0.36], [0.13, 0.36]]) {
      const z = 0.185 - Math.abs(x) * 0.55;
      b.limb([[x * 1.1, 0.735 + Math.abs(x) * 0.35, z - 0.02], [x * 1.05, 0.68, z + 0.02], [x * 0.9, 0.655 - (0.07 + 0.13 * long) * k * 0.6, z + 0.015], [x * 0.55, 0.655 - (0.07 + 0.13 * long) * k, z + 0.005]], [0.03, 0.041, 0.032, 0.004], p, { sides: 7, rings: 7 });
    }
    for (const s of [-1, 1]) b.limb([[0, 0.757, 0.196], [s * 0.05, 0.742, 0.2], [s * 0.1, 0.735, 0.172], [s * 0.135, 0.762, 0.135]], [0.018, 0.025, 0.018, 0.003], p, { sides: 7, rings: 6 });
  },
};

// ---- 手里的东西：原点在手心，朝上为 +y ----
export const item = {
  sword(b, o = {}) {
    const { len = 0.55, w = 0.045, blade = steel(0xc8d2e4, 0xf4f8ff), hilt = gold(), grip = leather(0x3a2418), gem, rune, wings = 0 } = o;
    b.cyl(0.019, 0.017, 0.13, grip, [0, 0, 0], { seg: 9 });
    for (const y of [-0.035, 0, 0.035]) b.torus(0.0195, 0.005, hilt, [0, y, 0], { r: [Math.PI / 2, 0.2, 0] });
    b.ball(0.029, hilt, [0, -0.08, 0]);
    b.limb([[-w * 2.5, 0.085 + 0.05 * wings, 0], [-w * 1.2, 0.078, 0], [0, 0.074, 0], [w * 1.2, 0.078, 0], [w * 2.5, 0.085 + 0.05 * wings, 0]], [0.012, 0.021, 0.027, 0.021, 0.012], hilt, { sides: 7, rings: 10 });
    b.plate([[-w, 0.09], [w, 0.09], [w * 1.04, 0.09 + len * 0.2], [w * 0.8, 0.09 + len * 0.82], [0, 0.09 + len], [-w * 0.8, 0.09 + len * 0.82], [-w * 1.04, 0.09 + len * 0.2]], 0.007, blade, [0, 0, 0], { bevel: 0.014 });
    b.block(w * 0.42, len * 0.62, 0.031, rune ? light(rune) : { ...blade, c: 0x8894aa, c2: 0xb0bccf }, [0, 0.1 + len * 0.36, 0], { round: 0.004 });
    if (gem) b.ball(0.024, light(gem), [0, 0.078, 0.018]);
  },
  dagger(b, o = {}) { item.sword(b, { len: 0.26, w: 0.032, ...o }); },
  // 弯刀：刀身往一侧弯
  sabre(b, o = {}) {
    const { len = 0.42, blade = steel(0xc8d2e4, 0xf4f8ff), hilt = gold(), grip = leather(0x3a2418), rune } = o;
    b.cyl(0.018, 0.016, 0.12, grip, [0, 0, 0], { seg: 9 });
    b.ball(0.026, hilt, [0, -0.074, 0]);
    b.block(0.11, 0.024, 0.05, hilt, [0, 0.066, 0]);
    b.plate([[-0.026, 0.07], [0.026, 0.07], [0.045, 0.07 + len * 0.35], [0.034, 0.07 + len * 0.7], [-0.055, 0.07 + len], [-0.022, 0.07 + len * 0.62], [-0.008, 0.07 + len * 0.35]], 0.006, blade, [0, 0, 0], { bevel: 0.012 });
    if (rune) b.limb([[0.012, 0.1, 0.012], [0.02, 0.07 + len * 0.4, 0.012], [-0.012, 0.07 + len * 0.8, 0.012]], [0.005, 0.007, 0.003], light(rune), { sides: 5, rings: 6 });
  },
  staff(b, o = {}) {
    const { len = 1.05, paint = wood(0x7a4c2a), top } = o;
    b.limb([[0, -0.42, 0], [0.012, 0.1, 0], [0, len - 0.345, 0]], [0.022, 0.026, 0.022], paint, { sides: 8, rings: 5 });
    b.torus(0.03, 0.012, gold(), [0, 0.12, 0], { r: [Math.PI / 2, 0, 0] });
    if (top) b.group({ p: [0, len - 0.38, 0] }, top);
  },
  spear(b, o = {}) {
    b.cyl(0.02, 0.02, 1.15, wood(0x8a5a33), [0, 0.12, 0]);
    b.plate([[-0.05, 0], [0, -0.05], [0.05, 0], [0, 0.22]], 0.006, o.blade ?? steel(), [0, 0.72, 0], { bevel: 0.012 });
  },
  bow(b, o = {}) { // 竖着拿，弓臂朝前。tier 越高弓臂越华丽
    const { paint = wood(0x6b4222, 0xa8703a), size = 0.36, tip = gold(), string = 0xf4ead2, tier = 0, gem = 0x7fe0ff } = o;
    b.limb([[0, -size, -0.05], [0, -size * 0.86, 0.045], [0, -size * 0.45, 0.115], [0, 0, 0.055], [0, size * 0.45, 0.115], [0, size * 0.86, 0.045], [0, size, -0.05]], [0.01, 0.021, 0.029, 0.031, 0.029, 0.021, 0.01], paint, { sides: 8, rings: 20, s: [1.25, 1, 1] });
    b.cyl(0.036, 0.036, 0.1, leather(0x3a2418), [0, 0, 0.056], { seg: 9 });
    for (const s of [-1, 1]) {
      b.torus(0.034, 0.009, tip, [0, s * 0.058, 0.062], { r: [Math.PI / 2, 0, 0] });
      b.limb([[0, s * size * 0.97, -0.05], [0, s * size * 1.07, -0.035], [0, s * size * 1.1, 0.012]], [0.02, 0.017, 0.006], tip, { sides: 6, rings: 4 });
      if (tier > 0) b.limb([[0, s * size * 0.3, 0.1], [0, s * size * 0.52, 0.135], [0, s * size * 0.72, 0.1]], [0.012, 0.02, 0.008], tip, { sides: 6, rings: 6, s: [1.7, 1, 1] });
      if (tier > 1) { b.plate([[0, 0], [0.12, 0.05], [0.05, 0.1], [0.15, 0.17], [0.02, 0.17]], 0.01, tip, [0, s * size * 0.36, 0.1], { r: [0, -Math.PI / 2, 0], s: [1, s, 1] }); b.gem(0.026, light(gem), [0, s * size * 0.6, 0.13]); }
    }
    b.cyl(0.004, 0.004, size * 1.98, light(string), [0, 0, -0.05]);
  },
  arrow(b, from, to, o = {}) { // 从 from 指到 to 的箭
    const { shaft = wood(0xc89a60), head = steel(0xdfe7f2), fin = cloth(0xf4f0e4), glow } = o;
    const d = to.map((v, i) => v - from[i]);
    const l = Math.hypot(...d);
    b.group({ p: from, r: [0, Math.atan2(d[0], d[2]), 0] }, () => b.group({ r: [Math.PI / 2 - Math.asin(d[1] / l), 0, 0] }, () => {
      b.cyl(0.009, 0.009, l, glow ? light(glow) : shaft, [0, l / 2, 0], { seg: 6 });
      b.cone(0.026, 0.085, glow ? light(glow) : head, [0, l - 0.01, 0], { seg: 5 });
      for (const a of [0, 2.09, 4.19]) b.plate([[0, 0.02], [0.03, 0], [0.03, 0.07], [0, 0.1]], 0.003, fin, [0, 0, 0], { r: [0, a, 0], bevel: 0.002 });
    }));
  },
  quiver(b, o = {}) {
    const { p = [0.08, 0.56, -0.16], paint = leather(0x5a3a22, 0x7a5230), rim = gold(), fin = cloth(0xf2f2f2), r = [-0.2, 0, -0.45] } = o;
    b.group({ p, r }, () => {
      b.cyl(0.05, 0.062, 0.33, paint, [0, 0, 0], { seg: 11 });
      for (const y of [-0.13, 0.14]) b.torus(0.06, 0.01, rim, [0, y, 0], { r: [Math.PI / 2, 0, 0] });
      for (const [x, z] of [[0, 0.02], [0.026, -0.016], [-0.026, -0.012], [0.03, 0.02]]) { b.cyl(0.007, 0.007, 0.16, wood(0xc89a60), [x, 0.2, z], { seg: 5 }); for (const a of [0, 1.57]) b.block(0.034, 0.066, 0.004, fin, [x, 0.27, z], { r: [0, a, 0] }); }
    });
  },
  shield(b, o = {}) { // 盾面朝 +z
    const { face: paint = steel(0x5b7fc4), rim = gold(), kind = 'kite', mark = gold(), gem } = o;
    if (kind === 'round') {
      b.lathe([[0.2, -0.018], [0.2, 0.004], [0.16, 0.024], [0.08, 0.042], [0, 0.046]], paint, [0, 0, 0], { r: [Math.PI / 2, 0, 0], seg: 22 });
      b.torus(0.2, 0.019, rim, [0, 0, 0]);
      b.lathe([[0.072, 0], [0.066, 0.026], [0.03, 0.05], [0, 0.056]], rim, [0, 0, 0.032], { r: [Math.PI / 2, 0, 0], seg: 14 });
      for (let i = 0; i < 8; i++) b.ball(0.013, mark, [Math.cos(i * 0.785) * 0.165, Math.sin(i * 0.785) * 0.165, 0.028]);
      if (gem) b.ball(0.03, light(gem), [0, 0, 0.082], { s: [1, 1, 0.6] });
    } else {
      const edge = [[-0.2, 0.19], [-0.1, 0.225], [0, 0.27], [0.1, 0.225], [0.2, 0.19], [0.195, -0.02], [0.12, -0.21], [0, -0.33], [-0.12, -0.21], [-0.195, -0.02]];
      b.plate(edge, 0.02, rim, [0, 0, 0], { bevel: 0.018 });
      b.plate(edge.map(([x, y]) => [x * 0.8, y * 0.8]), 0.034, paint, [0, 0, 0.012], { bevel: 0.016 });
      b.plate(Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 0.05 : 0.118; return [Math.cos(a) * r, 0.03 + Math.sin(a) * r]; }), 0.012, mark, [0, 0, 0.05], { bevel: 0.007 }); // 五角星
      b.plate([[-0.085, -0.115], [0, -0.17], [0.085, -0.115], [0.085, -0.145], [0, -0.202], [-0.085, -0.145]], 0.01, mark, [0, 0, 0.05], { bevel: 0.006 });
      for (const [x, y] of [[-0.17, 0.165], [0.17, 0.165], [-0.165, -0.04], [0.165, -0.04], [0, -0.285], [0, 0.235]]) b.ball(0.014, mark, [x, y, 0.024]);
      if (gem) { b.torus(0.042, 0.012, mark, [0, 0.032, 0.062]); b.ball(0.036, light(gem), [0, 0.032, 0.062], { s: [1, 1, 0.6] }); }
    }
  },
  // 火苗：几条扭动的火舌，根部亮、尖端深
  flame(b, size = 1, inner = 0xfff0a0, outer = 0xff6a12) {
    b.group({ s: size }, () => {
      for (const [x, z, h, bend, r] of [[0, 0, 0.3, 0.03, 0.07], [0.045, 0.02, 0.2, 0.05, 0.045], [-0.045, 0.015, 0.22, -0.055, 0.048], [0.01, -0.045, 0.21, -0.03, 0.045], [0, 0.05, 0.14, 0.03, 0.036]]) {
        b.limb([[x * 0.5, 0, z * 0.5], [x + bend * 0.4, h * 0.36, z], [x - bend * 0.35, h * 0.7, z], [x + bend, h, z]], [r * 0.82, r, r * 0.52, 0.004], light(inner, outer), { sides: 7, rings: 7 });
      }
    });
  },
  flask(b, liquid = 0x7be04a, s = 1) {
    b.lathe([[0, -0.07], [0.06, -0.065], [0.075, -0.02], [0.05, 0.035], [0.02, 0.06], [0.02, 0.1], [0.028, 0.105], [0, 0.105]], { ...light(liquid), glow: 0.75, gloss: 1 }, [0, 0, 0], { seg: 12, s });
    b.cyl(0.022, 0.026, 0.03, wood(0xa8794a), [0, 0.115 * s, 0], { s });
  },
};
