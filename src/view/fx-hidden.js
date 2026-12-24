// 隐藏卡的特效：弹体、命中、大招、兽群、脚下的光带。fx.js 把基本效果传进来，这里只管怎么组合。
import { SYNERGIES, UNITS, grown, isHidden } from '../core/units.js';
import { around, crystal, sprig } from './fx-parts.js';
import { geometryFor } from './portraits.js';
import { item } from './models/people.js';
import { bolt } from './models/parts.js';
import { star } from './models/hidden.js';
import { cloth, furry, gold, ice, light, stone, wood } from './models/sculpt.js';

const BRIGHT = { kingdom: 0xffb81e, frost: 0x5ad8ff, flame: 0xff6a1a, storm: 0x7a86ff, forest: 0x6ae04a }; // 阵营的标志色偏暗，隐藏卡的光要亮一些
// 单位发光的颜色。隐藏卡有两种，两张红卡各一种
export const tonesOf = (id) => UNITS[id].factions.map((tag) => (isHidden(id) ? BRIGHT[tag] : parseInt(SYNERGIES[tag].color.slice(1), 16)));
const VIOLET = 0xff8af6;

// 弹体朝 +z 飞。字段和 fx.js 里的 SHOTS 一样
export const HIDDEN_SHOTS = {
  sun: { arc: 0.4, trail: [0xff8a1a, 0xfff0a0], topTrail: 0xffd84a, spin: 5, flame: true, make(b) { // 小太阳
    b.ball(0.12, light(0xffb02a, 0xfff6c8));
    around(10, (x, y, a, i) => b.cone(0.035, i % 2 ? 0.09 : 0.16, light(0xff7a1a, 0xffe07a), [x * 0.11, y * 0.11, 0], { r: [0, 0, a - Math.PI / 2], seg: 5 }));
    b.torus(0.17, 0.013, gold(), [0, 0, 0], { r: [1.2, 0.4, 0] });
  } },
  gale: { arc: 0.16, trail: [0x3f8aff, 0xf0fcff], topTrail: 0xffe95a, spin: 11, jag: 0.05, make(b) { // 裹着闪电的冰核
    b.gem(0.13, { ...ice(0x4a9aff, 0xf4feff), glow: 0.45 }, [0, 0, 0], { s: [0.75, 0.75, 1.7] });
    around(4, (x, y, a) => crystal(b, [x * 0.05, y * 0.05, -0.05], 0.2, 0.028, { r: [Math.PI / 2 - y * 0.7, 0, -x * 0.7] }));
    for (const a of [0, 2.1, 4.2]) b.group({ r: [0, 0, a] }, () => bolt(b, [0.12, -0.04, 0], 0.55, { r: [0, 0.5, 0] }, 0xffe95a));
  } },
  rime: { arc: 0.45, trail: [0x4ad8b8, 0xf4fffa], topTrail: 0xa8ff8a, spin: 4, make(b) { // 结霜的松果
    b.ball(0.1, wood(0x4a7a5a, 0xb8f0d0), [0, 0, 0], { s: [0.9, 0.9, 1.3] });
    for (const [z, r, n] of [[-0.07, 0.085, 5], [0, 0.1, 6], [0.07, 0.075, 5]]) around(n, (x, y, a) => b.group({ p: [x * r, y * r, z], r: [0, 0, a - Math.PI / 2] }, () => sprig(b, [0, 0, 0], 0.12, 0.09, { r: [0.9, 0, 0] }, { ...cloth(0x3aa87a, 0xe8fff4), glow: 0.35 })));
    crystal(b, [0, 0, 0.08], 0.24, 0.045, { r: [Math.PI / 2, 0, 0] });
    for (const a of [0.8, 2.9, 5]) b.group({ r: [0, 0, a] }, () => sprig(b, [0.03, 0, -0.1], 0.26, 0.12, { r: [-Math.PI / 2 - 0.3, 0, 0] }, { ...light(0x3ac89a, 0xe0fff4), glow: 0.4 }));
  } },
  star: { arc: 0.35, trail: [0x8a5aff, 0xfff4c0], topTrail: 0xffd84a, spin: 8, make(b) {
    star(b, 0.19, [0, 0, 0], light(0xffc83a, 0xfffbe0));
    star(b, 0.15, [0, 0, 0], light(0xb08aff, 0xffffff), { r: [0, Math.PI / 2, 0] });
    b.torus(0.2, 0.011, light(0xc8b0ff), [0, 0, 0], { r: [1.2, 0.3, 0] });
  } },
  lava: { arc: 0.95, trail: [0xff4a12, 0xffd04a], topTrail: 0xff8a2a, spin: 3, flame: true, make(b) { // 岩浆块，后面甩着小石头
    b.rock(0.14, stone(0x2c1c1a, 0x7a3c2c)); b.rock(0.145, light(0xff5a10, 0xffd850), [0, 0, 0], { r: [0.5, 0.6, 0.2] });
    for (const [x, y, z, r] of [[0.08, 0.05, -0.16, 0.05], [-0.07, 0.02, -0.22, 0.04], [0.01, -0.05, -0.28, 0.03]]) b.rock(r, light(0xff7a1a, 0xffd84a), [x, y, z]);
    b.group({ r: [-Math.PI / 2, 0, 0], s: 1.4 }, () => item.flame(b, 1.1));
  } },
  seed: { arc: 0.32, trail: [0x5ad83a, 0xf6ffd8], topTrail: 0x5ac8ff, spin: 7, make(b) { // 带电的种子
    b.ball(0.1, { ...light(0x9ae03a, 0xffffd0), glow: 0.7 }, [0, 0, 0], { s: [0.85, 0.85, 1.3] });
    b.ball(0.075, wood(0x7a5228, 0xe8c080), [0, 0, -0.08], { s: [1.15, 1.15, 0.7] });
    for (const a of [0.5, 2.6, 4.7]) b.group({ r: [0, 0, a] }, () => { sprig(b, [0.03, 0, -0.08], 0.24, 0.12, { r: [-Math.PI / 2 - 0.4, 0, 0] }); bolt(b, [0.13, -0.03, 0.02], 0.42, { r: [0, 0.6, 0.2] }, 0x8fdcff); });
  } },
};
export const HIDDEN_HIT = {
  lance: [0x6fd8ff, 0xffffff], claw: [0x8aff6a, 0xfff4b0], sun: [0xffa01e, 0xfff6c0], gale: [0x5a9aff, 0xf0faff],
  rime: [0x5ae8c8, 0xf4fffa], star: [0xa07aff, 0xfff0b0], lava: [0xff5a12, 0xffd850], seed: [0x7ae84a, 0xf4ffd0],
};
export const HIDDEN_BLAST = { // [冲击波, 火光, 碎屑]
  lance: [0x5ac8ff, 0xffffff, 0xd8f4ff], claw: [0x6ae05a, 0xfff0a0, 0x7a5a30], sun: [0xffa01e, 0xfff0a0, 0x8a3a1a], gale: [0x5a9aff, 0xe8faff, 0xbfe4ff],
  rime: [0x5ae0c0, 0xf0fffa, 0xc8ffe8], star: [0xa07aff, 0xfff0b0, 0xffd84a], starfall: [0xa07aff, 0xfff0b0, 0xffd84a], lava: [0xff5a12, 0xffd04a, 0x3a2420], zap: [0x5ab8ff, 0xffffff, 0xffe95a],
};
// 兽群里的鹿和狼。镜头从上往下看，所以身子圆、腿张得开，背上一道亮鬃毛
function beast(b, { hide, mane, horn }) {
  const coat = { ...furry(...hide), glow: 0.3 };
  const bright = { ...light(...mane), glow: 0.6 };
  const hoof = { ...furry(hide[0], hide[0]), glow: 0.1 };
  b.group({ s: 1.25, p: [0, 0, -0.1] }, () => {
    b.limb([[0, 0.36, -0.3], [0, 0.42, -0.1], [0, 0.42, 0.12], [0, 0.44, 0.24]], [0.12, 0.165, 0.18, 0.12], coat, { sides: 12, rings: 9 }); // 身子
    b.limb([[0, 0.46, 0.18], [0, 0.6, 0.32], [0, 0.66, 0.38]], [0.13, 0.1, 0.09], coat, { sides: 10, rings: 7 }); // 脖子
    b.ball(0.12, coat, [0, 0.68, 0.42], { s: [1, 0.92, 1.1] });
    b.limb([[0, 0.66, 0.46], [0, 0.61, 0.6], [0, 0.6, 0.65]], [0.085, 0.055, 0.035], coat, { sides: 8, rings: 5 });
    b.ball(0.028, hoof, [0, 0.62, 0.67]);
    for (const [y, z, r] of [[0.77, 0.3, 0.07], [0.69, 0.2, 0.085], [0.62, 0.08, 0.08], [0.6, -0.05, 0.07], [0.58, -0.17, 0.055]]) b.cone(r, 0.16, bright, [0, y, z], { r: [-0.9, 0, 0], seg: 5 }); // 鬃毛
    b.group({ swing: ['sway', 0.35, [0, 0.42, -0.3]] }, () => b.limb([[0, 0.42, -0.32], [0, 0.5, -0.48], [0, 0.47, horn ? -0.54 : -0.72]], [0.05, horn ? 0.09 : 0.1, 0.01], bright, { sides: 8, rings: 6 }));
    for (const s of [-1, 1]) {
      b.ball(0.022, light(0xffffff, 0xffffff), [s * 0.07, 0.7, 0.51]);
      if (horn) { // 鹿角往两边张开，从上面也认得出
        b.limb([[s * 0.05, 0.77, 0.38], [s * 0.18, 0.9, 0.32], [s * 0.32, 0.98, 0.36], [s * 0.34, 1.1, 0.42]], [0.032, 0.03, 0.024, 0.006], bright, { sides: 6, rings: 9 });
        for (const [x, y, z, dx, dz] of [[0.16, 0.88, 0.33, 0.02, 0.15], [0.26, 0.95, 0.34, 0.14, -0.06], [0.31, 0.98, 0.36, 0.14, 0.06]]) b.limb([[s * x, y, z], [s * (x + dx), y + 0.1, z + dz]], [0.02, 0.005], bright, { sides: 5, rings: 4 });
        b.cone(0.035, 0.12, coat, [s * 0.12, 0.72, 0.36], { r: [0, 0, -s * 1.3], seg: 6 });
      } else b.cone(0.055, 0.16, coat, [s * 0.075, 0.8, 0.38], { r: [-0.1, 0, -s * 0.22], seg: 5 });
      const leg = (k, z, foot) => b.group({ swing: ['walk', s * k, [0, 0.4, z]] }, () => { b.limb([[s * 0.1, 0.4, z], [s * 0.14, 0.22, z + 0.03], [s * 0.14, 0.05, foot]], [0.075, 0.05, 0.035], coat, { sides: 7, rings: 6 }); b.ball(0.045, hoof, [s * 0.14, 0.035, foot + 0.01], { s: [1, 0.7, 1.2] }); });
      leg(1, 0.16, 0.2); leg(-1, -0.24, -0.26);
    }
  });
}
// 会飞、会长出来的小模型
export const HIDDEN_BITS = {
  star: (b) => star(b, 0.5, [0, 0, 0], light(0xffc83a, 0xfffbe0)),
  leaf: (b) => sprig(b, [0, -0.5, 0], 1, 0.55, {}, { ...light(0x4ac04a, 0xd8ff9a), glow: 0.35 }),
  frostvine: (b) => { // 冰棘：一丛冰，缠着藤
    crystal(b, [0, 0, 0], 1, 0.17, {}, ice(0x4ad0c0, 0xf4fffc)); around(4, (x, z) => crystal(b, [x * 0.13, 0, z * 0.13], 0.66, 0.11, { r: [z * 0.5, 0, -x * 0.5] }));
    b.limb([[0.2, 0, 0.1], [0.1, 0.3, 0.22], [-0.18, 0.5, 0.1], [-0.05, 0.75, -0.12]], [0.05, 0.045, 0.035, 0.006], wood(0x2a7a5a, 0x8ae8b0), { sides: 6, rings: 9 });
    sprig(b, [-0.16, 0.5, 0.12], 0.3, 0.18, { r: [0.3, 0, 0.9] }, { ...cloth(0x3aa87a, 0xc8ffe0), glow: 0.2 });
  },
  volcano: (b) => {
    b.lathe([[0.62, 0], [0.5, 0.1], [0.34, 0.32], [0.22, 0.52], [0.2, 0.56], [0.13, 0.5]], stone(0x2c1c1a, 0x7a4030), [0, 0, 0], { seg: 18, folds: [7, 0.16] });
    b.ball(0.15, light(0xff7a1a, 0xffe07a), [0, 0.5, 0], { s: [1, 0.4, 1] });
    around(5, (x, z, a) => { const q = (r, y, d = 0) => [Math.cos(a + d) * r, y, Math.sin(a + d) * r]; b.limb([q(0.2, 0.54), q(0.31, 0.36, 0.12), q(0.43, 0.19, -0.08), q(0.6, 0.03, 0.06)], [0.03, 0.036, 0.04, 0.02], light(0xff5a10, 0xffc83a), { sides: 5, rings: 8 }); });
    around(6, (x, z, a, i) => b.rock(0.08 + (i % 2) * 0.03, stone(0x33211f, 0x6a4438), [x * 0.6, 0.03, z * 0.6]));
  },
  stag: (b) => beast(b, { hide: [0x1f8a50, 0x8af0a0], mane: [0xffc83a, 0xfff6b0], horn: true }),
  wolf: (b) => beast(b, { hide: [0x1f5f6a, 0x7ad8d0], mane: [0xf0fff4, 0xffffff] }),
  sunstone: (b) => { // 四面八方都是光芒，从哪边看都是太阳
    b.ball(0.5, light(0xffa01e, 0xfff0a0));
    for (const [lat, n] of [[0.35, 4], [1.05, 8], [1.6, 9], [2.2, 7]]) around(n, (x, z, a, i) => b.group({ r: [0, a + lat, 0] }, () => b.group({ r: [0, 0, -lat] }, () => b.cone(0.1, i % 2 ? 0.3 : 0.5, light(0xff6a12, 0xffe07a), [0, 0.44, 0], { seg: 5 }))));
    b.torus(0.8, 0.03, gold(), [0, 0, 0], { r: [1.2, 0.3, 0], seg: 40 });
  },
  magma: (b) => { b.rock(0.3, stone(0x2c1c1a, 0x7a3c2c)); b.rock(0.29, light(0xff5a10, 0xffd850), [0, 0, 0], { r: [0.5, 0.6, 0.2] }); },
};
// 每张隐藏卡放技能要用的模型，趁空闲先建好
const NEEDS = {
  frostknight: ['spike'], sunking: ['sunstone'], stormlion: [], beastlord: ['stag', 'wolf', 'leaf'], twindragon: ['spike'], stormdragon: ['spike'],
  grovedragon: ['frostvine', 'leaf'], starmage: ['star'], lavatree: ['volcano', 'magma'], thunderstag: ['vine', 'leaf'],
};
// 从天上掉下来的东西。from 是从哪里抛出来的
export const HIDDEN_DROPS = {
  sunfall: { bit: 'sunstone', scale: 1.9, spin: 2, ribbon: [2.2, 0xff8a1a, 0xfff0a0], glow: [0xff8a1a, 0xffd84a], path: (d, k) => ({ x: d.x, y: 0.5 + k * 7, z: d.z - k * 0.5 }) },
  starfall: { bit: 'star', scale: 0.85, spin: 9, ribbon: [0.7, 0x8a5aff, 0xfff0b0], glow: [0x9a6aff, 0xffd84a], path: (d, k) => ({ x: d.x + k * 1.8, y: 0.2 + k * 5.5, z: d.z - k * 0.8 }) },
  lava: { bit: 'magma', scale: 0.8, spin: 6, ribbon: [0.55, 0xff5a12, 0xffd04a], glow: [0xff5a1a, 0xffb02a], path: (d, k) => { const from = d.from || d; return { x: d.x + (from.x - d.x) * k, y: 0.2 + 0.5 * k + Math.sin(Math.min(1, k) * Math.PI) * 2.3, z: d.z + (from.z - d.z) * k }; } },
};

export function createHiddenFx(f) {
  const { add, sparks, debris, rise, spikes, vines, flash, wave, rune, smoke, beam, lightning, crescent, flameUp, ribbon, popup, over, muzzle, rand, solid, ghost } = f;
  const at0 = (pad) => { const m = muzzle(pad); return { ...m, y: 0.2 }; };
  const headTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
  let dashes = []; // 一闪而过的身影
  const trails = new Map(); // 兽群跑过的位置
  const lastBlink = new Map();
  const leaves = (n, at, r = 0.4) => { for (let i = 0; i < n; i++) add('glow', { x: at.x + rand(-r, r), y: 0.15, z: at.z + rand(-r, r), vy: rand(0.9, 2.1), life: rand(0.4, 0.65), size: rand(0.2, 0.38), color: i % 2 ? 0x6ae03a : 0xf4ffa8, grow: 0.1 }); };
  const rays = (at, n, r, color, width = 0.16, life = 0.3) => around(n, (x, z, a) => beam({ x: at.x + x * 0.15, y: 0.25, z: at.z + z * 0.15 }, { x: at.x + x * r, y: 0.25, z: at.z + z * r }, color, width, life));

  // 每次命中的收尾，十张各不相同
  const finish = {
    frostknight(at) { wave(at, 0.95, 0x5ac8ff, 0.4); spikes(at, 6, 0.36, 0.62); crescent({ ...at, y: 0.5 }, 0xffd84a, 1.2, { turn: rand(0, 6), life: 0.24 }); sparks(6, at, 0xf0fcff, { up: 2.6, size: 0.18 }); },
    sunking(at) { wave(at, 1, 0xffa01e, 0.4); flash(at, 0xff9a1a, 2, 0.26); rays(at, 8, 1.1, 0xffb02a, 0.2, 0.26); for (let i = 0; i < 9; i++) flameUp(at, 0.5, 1.5); },
    stormlion(at) { lightning({ x: at.x + rand(-0.6, 0.6), y: 3.4, z: at.z - 0.4 }, at, 0x5ab8ff, 0.22); for (const t of [0.5, -0.5, 1.5]) crescent({ ...at, y: 0.55 }, 0x7fd0ff, 1.3, { turn: t + rand(-0.2, 0.2), life: 0.24 }); wave(at, 0.8, 0xffe95a, 0.3); },
    beastlord(at) { wave(at, 0.9, 0x6ae05a, 0.42); vines(at, 3, 0.3, 0.5); leaves(7, at); sparks(5, at, 0xffd84a, { up: 3, size: 0.17 }); },
    twindragon(at, e) { if (e.look === 'fire') { wave(at, 1, 0xff6a1a, 0.38); flash(at, 0xff7a2a, 1.7, 0.24); for (let i = 0; i < 8; i++) flameUp(at, 0.45, 1.5); } else { wave(at, 1, 0x5ac8ff, 0.42); spikes(at, 6, 0.38, 0.6); sparks(5, at, 0xf0fcff, { size: 0.17 }); } wave(at, 0.6, 0xe08aff, 0.5); },
    stormdragon(at) { wave(at, 0.95, 0x4a9aff, 0.4); spikes(at, 4, 0.36, 0.58); for (let i = 0; i < 3; i++) { const a = rand(0, 6.28); lightning(at, { x: at.x + Math.cos(a) * 0.95, y: 0.12, z: at.z + Math.sin(a) * 0.95 }, 0xffe95a, 0.1); } for (let i = 0; i < 2; i++) crescent({ ...at, y: 0.35 + i * 0.3 }, 0xbfe4ff, 1.2 + i * 0.3, { turn: i * 2.4, spin: 12, life: 0.32 }); },
    grovedragon(at) { wave(at, 0.95, 0x5ae0c0, 0.44); around(3, (x, z, a, i) => rise('frostvine', { x: at.x + x * 0.32, z: at.z + z * 0.32 }, { size: rand(0.42, 0.62), grow: true, life: 0.7, delay: i * 0.03 })); leaves(5, at); sparks(4, at, 0xe8fff8, { size: 0.16 }); },
    starmage(at) { wave(at, 0.9, 0xa07aff, 0.42); flash(at, 0x8a5aff, 1.6, 0.24); rays(at, 5, 0.95, 0xffd84a, 0.16, 0.26); rise('star', at, { from: 0.4, to: 1.5, size: 0.42, life: 0.5 }); sparks(6, at, 0xfff0b0, { up: 3, size: 0.17 }); },
    lavatree(at) { wave(at, 1, 0xff5a12, 0.38); flash(at, 0xff6a1a, 1.8, 0.26); for (let i = 0; i < 12; i++) flameUp(at, 0.42, 1.6); debris(5, at, 0x3a2420, { up: 4, size: 0.13 }); debris(4, at, 0xff8a2a, { up: 4.6, size: 0.09 }); },
    thunderstag(at) { wave(at, 0.75, 0x7ae84a, 0.4); lightning({ x: at.x + rand(-0.4, 0.4), y: 3, z: at.z - 0.3 }, at, 0x5ac8ff, 0.16); leaves(5, at, 0.3); },
  };

  // 近战：出手的样子
  const strike = {
    lance(from, to) { // 冰枪直刺
      const turn = headTo(from, to) - Math.PI / 2;
      beam({ ...from, y: 0.75 }, { ...to, y: 0.45 }, 0x4ab8ff, 0.62, 0.24);
      for (const k of [0.35, 0.6, 0.85]) crescent({ x: from.x + (to.x - from.x) * k, y: 0.55, z: from.z + (to.z - from.z) * k }, 0x8fe8ff, 0.7 + k * 0.7, { turn, life: 0.2 + k * 0.08 });
      for (let i = 1; i < 5; i++) rise('spike', { x: from.x + (to.x - from.x) * (0.3 + i * 0.16) + rand(-0.12, 0.12), z: from.z + (to.z - from.z) * (0.3 + i * 0.16) }, { size: rand(0.28, 0.45), grow: true, life: 0.5, delay: i * 0.025 });
      sparks(6, to, 0xe8fbff, { speed: 2, size: 0.17 });
    },
    claw(from, to) { // 三道爪痕，外加一记斧光
      const turn = headTo(from, to) - Math.PI / 2;
      for (const [i, k] of [-1, 0, 1].entries()) crescent({ x: to.x + Math.cos(turn) * k * 0.06, y: 0.45 + i * 0.12, z: to.z + k * 0.2 }, i % 2 ? 0xffe27a : 0x7aff5a, 1.35 + i * 0.12, { turn: turn + k * 0.26, life: 0.26 + i * 0.03 });
      const d = Math.hypot(to.x - from.x, to.z - from.z) || 1;
      crescent({ x: from.x, y: 0.62, z: from.z }, 0x5ae08a, 1.7, { turn, vx: (to.x - from.x) / d * 5, vz: (to.z - from.z) / d * 5, life: 0.3, from: 0.7 });
      leaves(3, to, 0.3);
    },
  };

  // 自己一套画法的爆炸
  const blast = {
    sunfall(at, e) {
      const r = e.radius;
      flash({ ...at, y: 0.8 }, 0xffa01e, r * 4, 0.4); flash(at, 0xffffff, r * 2, 0.2);
      beam({ ...at, y: 7 }, at, 0xffa01e, r * 1.5, 0.45, 0xfff0a0);
      for (const [k, c, life] of [[1, 0xffd84a, 0.45], [1.35, 0xff6a1a, 0.7], [1.8, 0xffb02a, 0.95]]) wave(at, r * k, c, life);
      rune(at, r * 1.1, 0xffa01e, 1);
      rays(at, 14, r * 1.7, 0xffb02a, 0.34, 0.4);
      sparks(30, at, 0xffe27a, { speed: r * 2.6, up: 5, size: 0.3, life: 0.7 });
      debris(12, at, 0x5a2a1a, { speed: r * 2, up: 4.4, size: 0.18 });
      for (let i = 0; i < 26; i++) flameUp(at, r * 0.8, 1.8);
      smoke(7, at, 0x6a5040, 0.6);
    },
    starfall(at, e) {
      wave(at, e.radius * 1.1, 0xa07aff, 0.45); flash(at, 0x8a5aff, e.radius * 2.6, 0.28); flash(at, 0xffe9a0, e.radius * 1.3, 0.16);
      rays(at, 6, e.radius * 1.2, 0xffd84a, 0.2, 0.28);
      for (let i = 0; i < 2; i++) rise('star', { x: at.x + rand(-0.4, 0.4), z: at.z + rand(-0.4, 0.4) }, { from: 0.3, to: rand(1.4, 2.2), size: rand(0.24, 0.4), life: 0.6 });
      sparks(12, at, 0xfff0b0, { speed: 2.4, up: 3.6, size: 0.22 });
    },
  };

  // 一头扎过去的吐息。wide 是宽度
  function gust(from, to, wide, hot) {
    const [dx, dz] = [to.x - from.x, to.z - from.z];
    const d = Math.hypot(dx, dz) || 1;
    const [sx, sz] = [-dz / d, dx / d];
    const [main, lit] = hot ? [0xff5a12, 0xffc84a] : [0x5ac8ff, 0xffffff];
    const spot = (k, s) => ({ x: from.x + dx * k + sx * s, z: from.z + dz * k + sz * s });
    beam(from, { ...to, y: 0.4 }, main, wide * 1.5, 0.42, lit);
    for (let i = 0; i < 74; i++) { const v = rand(1.2, 2.3); const s = rand(-1, 1) * wide; add('glow', { x: from.x + dx * rand(0, 0.15), y: from.y, z: from.z + dz * rand(0, 0.15), vx: dx * v + sx * s * 2, vz: dz * v + sz * s * 2, vy: rand(-1, 0.4), life: rand(0.36, 0.6), size: rand(0.35, 0.85), color: i % 3 ? main : lit, grow: 1.7 }); }
    const n = Math.round(11 + wide * 4);
    for (let i = 1; i <= n; i++) {
      const p = spot(i / n, rand(-0.85, 0.85) * wide);
      if (hot) { const k = i / n; add('glow', { ...p, y: 0.15, vy: rand(1, 2), life: 0.4 + k * 0.5, size: rand(0.5, 0.95), color: i % 2 ? 0xff5a12 : 0xffb02a, grow: 0.15 }); if (i % 3 === 0) debris(1, { ...p, y: 0.2 }, 0x4a2a20, { up: 3 }); } else rise('spike', p, { size: rand(0.5, 0.95), grow: true, life: 0.8, delay: (i / n) * 0.28 });
    }
    wave({ x: to.x, z: to.z }, wide, main, 0.5);
  }

  const handlers = {
    charge(e) { // 霜龙冲锋
      const from = at0(e.pad);
      const to = { x: e.x, y: 0.2, z: e.z };
      const d = Math.hypot(to.x - from.x, to.z - from.z) || 1;
      dashes.push({ unit: 'frostknight', a: from, b: to, t: 0, life: 0.42, turn: headTo(from, to), tint: [0.55, 0.9, 1.25, 0.4], lift: 0.35 });
      beam({ ...from, y: 0.4 }, { ...to, y: 0.4 }, 0x4ab8ff, 1.3, 0.55);
      const n = Math.round(d * 2.2);
      for (let i = 1; i <= n; i++) { const k = i / n; for (const s of [-1, 1]) { const off = s * rand(0.35, 0.8); rise('spike', { x: from.x + (to.x - from.x) * k - (to.z - from.z) / d * off, z: from.z + (to.z - from.z) * k + (to.x - from.x) / d * off }, { size: rand(0.5, 0.95), grow: true, life: 0.9, delay: k * 0.36 }); } }
      wave(from, 1.1, 0x8fe8ff, 0.4); rune(to, 1, 0x5ac8ff, 0.8);
    },
    blink(e) { // 雷光连斩：闪到怪身边斩一刀
      const to = { x: e.x, y: 0.55, z: e.z };
      const from = lastBlink.get(e.pad) && e.turn ? lastBlink.get(e.pad) : { ...muzzle(e.pad), y: 0.7 };
      lastBlink.set(e.pad, to);
      lightning(from, to, 0x5ab8ff, 0.3); lightning(from, to, 0xffe95a, 0.12);
      const side = e.turn % 2 ? 1 : -1;
      const stand = { x: e.x + side * 0.65, y: 0, z: e.z + 0.2 };
      dashes.push({ unit: 'stormlion', a: stand, b: { ...stand, x: e.x + side * 0.4 }, t: 0, life: 0.2, turn: headTo(stand, to), tint: [0.6, 0.9, 1.35, 0.6], hit: 1 });
      crescent(to, 0x5ab8ff, 2.1, { turn: rand(0, 6.28), life: 0.3 }); crescent({ ...to, y: 0.7 }, 0xffe95a, 1.6, { turn: rand(0, 6.28), life: 0.22 });
      flash(to, 0x7fd0ff, 1.8, 0.2); wave({ ...to, y: 0.1 }, 0.9, 0x7fc8ff, 0.3); sparks(7, to, 0xe8f6ff, { speed: 2.6, up: 2.6, size: 0.17 });
    },
    trample(e) { const at = { x: e.x, y: 0.25, z: e.z }; wave(at, 0.8, 0x8aff6a, 0.35); smoke(2, at, 0x9a8a68, 0.4); leaves(4, at); sparks(5, at, 0xffe27a, { speed: 2.2, up: 3 }); },
    bind(e) { // 雷藤缠住，接着一下一下地电
      const at = { x: e.x, y: 0.3, z: e.z };
      if (e.first) { around(5, (x, z, a, i) => rise('vine', { x: at.x + x * 0.34, z: at.z + z * 0.34 }, { size: rand(0.62, 0.85), life: 3, delay: i * 0.04, stay: true })); rune(at, 0.75, 0x7ae84a, 1.2); wave(at, 1, 0x6ae05a, 0.5); leaves(8, at); lightning({ x: at.x, y: 5, z: at.z - 0.5 }, at, 0x5ac8ff, 0.24); return; }
      for (let i = 0; i < 2; i++) { const a = rand(0, 6.28); lightning({ x: at.x + Math.cos(a) * 0.5, y: 0.1, z: at.z + Math.sin(a) * 0.4 }, { x: at.x - Math.cos(a) * 0.3, y: rand(0.6, 1), z: at.z }, i ? 0xffe95a : 0x5ac8ff, 0.12); }
      sparks(4, { ...at, y: 0.6 }, 0xd8f4ff, { size: 0.15 });
    },
    seed(e) { const at = { x: e.x, y: 0.6, z: e.z }; flash(at, 0x9aff5a, 0.9, 0.2); leaves(3, at, 0.2); },
    grow(e) { // 又多了一层
      const at = at0(e.pad);
      const [a, b] = tonesOf(e.unit);
      beam({ ...at, y: 6 }, at, VIOLET, 1.4, 0.9); wave(at, 1.4, VIOLET, 0.6); wave(at, 2.2, 0xffe9a0, 0.9); rune(at, 1.15, VIOLET, 1.1);
      for (let i = 0; i < 26; i++) { const q = (i / 26) * 15; add('glow', { x: at.x + Math.cos(q) * 0.6, y: 0.1 + i * 0.02, z: at.z + Math.sin(q) * 0.6, vy: 2 + i * 0.05, life: 0.8, size: 0.28, color: [a, b, VIOLET][i % 3] }); }
      popup(over(e.pad, 1.1), '技能变强！', '#ff9cf5', 1.35, 1.5);
    },
    fusing(e) { // 两张红卡各化成一道自己颜色的光，绕着飞到一起
      const to = { ...muzzle(e.pad), y: 1 };
      for (const [i, pad] of [e.pad, ...e.from].entries()) {
        const at = at0(pad);
        const c = tonesOf(e.unit)[i];
        rune(at, 0.95, c, 1); beam({ ...at, y: 6 }, at, c, 1.1, 0.85); wave(at, 1.3, c, 0.6);
        for (let n = 0; n < 34; n++) add('glow', { x: at.x + rand(-0.4, 0.4), y: rand(0.2, 1.6), z: at.z + rand(-0.3, 0.3), ...(pad === e.pad ? { vy: rand(1, 2.6) } : { to }), life: rand(0.45, 0.95), size: rand(0.26, 0.55), color: n % 4 ? c : 0xffffff });
      }
    },
    fuse(e) { // 隐藏卡降临
      const at = at0(e.pad);
      const [a, b] = tonesOf(e.unit);
      for (const pad of e.from) { const p = { ...at0(pad), y: 0.4 }; smoke(6, p, 0xd8c8f0, 0.45); sparks(16, p, b, { up: 3.8 }); }
      flash({ ...at, y: 1 }, VIOLET, 4.6, 0.5); flash({ ...at, y: 1 }, 0xffffff, 2.4, 0.3);
      beam({ ...at, y: 8 }, at, VIOLET, 3, 1.3); beam({ ...at, x: at.x - 0.35, y: 8 }, { ...at, x: at.x - 0.35 }, a, 1.2, 1.5, null); beam({ ...at, x: at.x + 0.35, y: 8 }, { ...at, x: at.x + 0.35 }, b, 1.2, 1.5, null);
      for (const [r, c, life] of [[1.3, 0xffffff, 0.5], [2.4, a, 0.8], [3.6, b, 1.1], [5, VIOLET, 1.4]]) wave(at, r, c, life);
      rune(at, 1.15, VIOLET, 1.5); rune({ ...at, y: 0.24 }, 1.9, a, 1.8); rune({ ...at, y: 0.28 }, 2.6, b, 2);
      for (const c of [a, b, VIOLET]) sparks(20, { ...at, y: 0.9 }, c, { speed: 3.4, up: 6.4, life: 1.2, size: 0.34 });
      around(8, (x, z, q, i) => rise('star', { x: at.x + x * 1.5, z: at.z + z * 1.5 }, { from: 0.3, to: 2.6, size: 0.4, life: 1.1, delay: i * 0.05 }));
      popup(over(e.pad, 1.2), UNITS[e.unit].name, '#ffb8f8', 1.8, 1.9);
    },
  };

  function zone(z, dt, fade, field, enemies) {
    const first = !z.shown;
    z.shown = true;
    const inside = (k = 0.85) => { const a = rand(0, 6.28); const r = Math.sqrt(Math.random()) * z.r * k; return { x: z.x + Math.cos(a) * r, z: z.z + Math.sin(a) * r }; };
    const often = (n) => Math.random() < dt * n * fade;
    if (z.look === 'blizzard') { // 全场暴风雪：斜着刮过去的雪、风线，怪脚下结冰
      if (first) { wave(z, 6, 0x8fd8ff, 1); wave(z, 9, 0xffffff, 1.3); rune(z, 2, 0x6fc8ff, 1.4); }
      for (let i = 0; i < dt * 170 * fade; i++) add('glow', { x: rand(field.x0, field.x1) + 1.6, y: rand(1.6, 4.2), z: rand(field.z0, field.z1), vx: rand(-4.6, -3), vy: rand(-3.6, -2.2), vz: rand(-0.2, 0.9), life: rand(0.55, 1), size: rand(0.12, 0.3), color: Math.random() > 0.35 ? 0xffffff : 0x9fdcff, grow: 0.7 });
      if (often(13)) { const p = { x: rand(field.x0 + 1, field.x1 + 1), y: rand(0.5, 2.4), z: rand(field.z0, field.z1) }; beam(p, { x: p.x - rand(1.6, 3), y: p.y - 0.5, z: p.z + 0.3 }, 0xa8e0ff, 0.12, 0.34); }
      if (often(9) && enemies.length) spikes(enemies[Math.floor(Math.random() * enemies.length)], 3, 0.32, 0.5);
      if (often(1.6) && enemies.length) { const p = enemies[Math.floor(Math.random() * enemies.length)]; lightning({ x: p.x + rand(-0.6, 0.6), y: 5, z: p.z - 0.5 }, { x: p.x, y: 0.3, z: p.z }, 0x6ab8ff, 0.18); }
      return;
    }
    if (z.look === 'icethorn') {
      if (first) {
        rise('frostvine', z, { size: 1.25, life: z.time, stay: true });
        around(7, (x, q, a, i) => rise('frostvine', { x: z.x + x * z.r * 0.72, z: z.z + q * z.r * 0.72 }, { size: rand(0.6, 0.95), life: z.time - i * 0.05, delay: 0.04 + i * 0.05, stay: true }));
        wave(z, z.r * 1.2, 0x5ae0c0, 0.5); rune(z, z.r, 0x4ad8b8, z.time); add('circle', { x: z.x, y: 0.1, z: z.z, flat: true, life: z.time, size: z.r * 2, color: 0x8fffe0, hold: true });
      }
      if (often(16)) add('glow', { ...inside(), y: 0.15, vy: rand(0.4, 1.2), life: 0.8, size: rand(0.14, 0.3), color: Math.random() > 0.5 ? 0x8fffe0 : 0xffffff });
      return;
    }
    // 火山
    if (first) { rise('volcano', z, { size: 1.15, life: z.time, stay: true, turn: 0.4 }); wave(z, z.r * 1.6, 0xff6a1a, 0.6); rune(z, z.r * 1.1, 0xff6a1a, z.time); debris(8, { ...z, y: 0.3 }, 0x4a2a20, { up: 3.6 }); smoke(5, z, 0x5a4a44, 0.5); }
    if (often(34)) { const p = inside(0.2); add('glow', { ...p, y: 0.65, vy: rand(1.2, 2.6), vx: rand(-0.4, 0.4), life: rand(0.35, 0.6), size: rand(0.35, 0.7), color: Math.random() > 0.4 ? 0xff6a1a : 0xffc43a, grow: 0.15 }); }
    if (often(13)) flameUp(z, z.r * 0.8, 1);
    if (often(3)) add('puff', { x: z.x, y: 1.1, z: z.z, vx: rand(-0.2, 0.3), vy: rand(0.6, 1.1), life: 0.8, size: rand(0.4, 0.7), color: 0x5a4a48, grow: 0.3 });
  }

  // 兽群：领头的带着几只，后面的沿它跑过的路跟上
  const PACK = [[0, 0, 'stag', 1.12], [6, -0.36, 'wolf', 0.95], [7, 0.36, 'wolf', 0.95], [13, 0.02, 'stag', 0.98], [18, -0.36, 'wolf', 0.85], [20, 0.34, 'stag', 0.86]];
  function herds(list, dt, clock) {
    for (const id of [...trails.keys()]) if (!list.some((h) => h.id === id)) trails.delete(id);
    for (const h of list) {
      if (h.x === undefined) continue;
      let path = trails.get(h.id);
      if (!path) { trails.set(h.id, path = []); wave(h, 1.4, 0x8aff6a, 0.5); smoke(4, h, 0xa89a78, 0.5); }
      const last = path[path.length - 1];
      if (!last || Math.hypot(last.x - h.x, last.z - h.z) > 0.13) path.push({ x: h.x, z: h.z, dx: -h.dx, dz: -h.dz }); // 往传送门跑，和怪的方向相反
      if (path.length > 24) path.shift();
      for (const [back, side, bit, size] of PACK) {
        const p = path[path.length - 1 - back];
        if (!p) continue;
        const phase = clock * 20 + back;
        solid(bit, HIDDEN_BITS[bit]).push({ x: p.x - p.dz * side, y: 0.05 + Math.abs(Math.sin(phase * 0.5)) * 0.16, z: p.z + p.dx * side, turn: Math.atan2(p.dx, p.dz), scale: size, walk: Math.sin(phase), time: clock });
        if (Math.random() < dt * 14) add('glow', { x: p.x - p.dz * side, y: 0.3, z: p.z + p.dx * side, vy: rand(0.3, 1), life: 0.45, size: rand(0.18, 0.34), color: Math.random() > 0.5 ? 0x7aff6a : 0xffe27a });
      }
      if (Math.random() < dt * 16) smoke(1, h, 0xb0a282, 0.42);
    }
  }

  function draw(state, dt, clock) {
    herds(state.herds, dt, clock);
    for (const e of state.enemies) if (e.seeded) { add('glow', { once: true, x: e.x, y: 0.85, z: e.z, size: 0.4 + 0.14 * Math.sin(clock * 12), color: 0x9aff4a }); add('glow', { once: true, x: e.x, y: 0.85, z: e.z, size: 0.2, color: 0xffffff }); }
    dashes = dashes.filter((d) => { d.t += dt; return d.t < d.life; });
    for (const d of dashes) {
      const k = d.t / d.life;
      const q = k * k * (3 - 2 * k);
      const p = { x: d.a.x + (d.b.x - d.a.x) * q, z: d.a.z + (d.b.z - d.a.z) * q };
      const scale = 1.25 * (k > 0.8 ? 1 - (k - 0.8) * 2.4 : 1);
      ghost(d.unit).push({ ...p, y: -0.16 * scale + (d.lift || 0) * Math.sin(k * Math.PI), turn: d.turn, scale, hit: d.hit ? Math.sin(k * Math.PI) : 0.5, time: clock * 2, tint: d.tint });
      if (d.lift) for (let i = 0; i < 3; i++) add('glow', { x: p.x + rand(-0.4, 0.4), y: rand(0.2, 1.1), z: p.z + rand(-0.3, 0.3), life: 0.4, size: rand(0.3, 0.6), color: i ? 0x5ac8ff : 0xffffff, grow: 0.2 });
    }
  }

  // 隐藏卡脚下：两道光带绕着转，一张红卡一个颜色；每成长一层多一颗光珠
  function halo({ x, y, z, scale, time, unit, kills }) {
    const tones = tonesOf(unit);
    const r = 0.6 * scale;
    for (const [i, c] of tones.entries()) ribbon((q) => { const a = time * 1.9 + i * Math.PI - q * 1.9; return { x: x + Math.cos(a) * r, y: y + 0.12 + i * 0.05 + q * 0.12, z: z + Math.sin(a) * r }; }, 6, 0.13 * scale, c, 0xffffff, 0.8);
    const { layers } = grown(UNITS[unit].active, kills);
    for (let i = 0; i < Math.min(8, layers); i++) { const a = -time * 1.2 + (i / Math.min(8, layers)) * 6.283; const p = { x: x + Math.cos(a) * r * 1.12, y: y + 0.55 + Math.sin(time * 2 + i) * 0.08, z: z + Math.sin(a) * r * 1.12 }; add('glow', { once: true, ...p, size: 0.34 * scale, color: VIOLET }); add('glow', { once: true, ...p, size: 0.15 * scale, color: 0xffffff }); }
  }

  return {
    finish, strike, blast, handlers, zone, draw, halo, gust,
    prepare(id) { for (const bit of NEEDS[id]) f.bit(bit); if (id === 'frostknight' || id === 'stormlion') ghost(id); },
    clear() { dashes = []; trails.clear(); lastBlink.clear(); },
  };
}
