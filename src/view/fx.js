// 特效：光点、光束、冲击波、法阵、刀光、飞行物、飘字。全部合批，数量封顶。隐藏卡专用的在 fx-hidden.js。
import {
  AddEquation, CanvasTexture, Color, CustomBlending, InstancedMesh, Matrix4, MeshBasicMaterial,
  OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3, DoubleSide,
} from '../../vendor/three/three.module.js';
import { FIRST_MAP, MAPS, MOST_PADS } from '../core/maps.js';
import { HONOR, RARITY, SYNERGIES, UNITS, maxLevel, nameAt, isFused, isHidden, isHonor } from '../core/units.js';
import { Batch, flush } from './actors.js';
import { geometryFor } from './portraits.js';
import { ARROW, createLetters } from './letters.js';
import { BASE_HEIGHT, GOD_WING, RARITY_SCALE } from './models/units.js';
import { Sculpt, bone, cloth, gold, ice, light, skin, stone, steel, wood } from './models/sculpt.js';
import { item } from './models/people.js';
import { around, bloom, crystal, sprig } from './fx-parts.js';
import { HIDDEN_BITS, HIDDEN_BLAST, HIDDEN_DROPS, HIDDEN_HIT, HIDDEN_SHOTS, createHiddenFx, tonesOf } from './fx-hidden.js';

const M = new Matrix4();
const P = new Vector3();
const D = new Vector3();
const S = new Vector3();
const V = new Vector3();
const Q = new Quaternion();
const R = new Quaternion();
const C = new Color();
const Z = new Vector3(0, 0, 1);
const tones = new Map(); // 颜色换算一次就记住
const toneOf = (hex) => { let c = tones.get(hex); if (!c) tones.set(hex, c = new Color(hex)); return c; };
const FLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

function coinModel(b, r, top) { // 竖着的金币，绕竖轴转就会翻面
  b.group({ r: [Math.PI / 2, 0, 0] }, () => {
    b.cyl(r, r, r * 0.3, gold(0xf0a024, 0xffd35a), [0, 0, 0], { seg: 18 });
    for (const s of [-1, 1]) { b.torus(r * 0.84, r * 0.1, gold(0xffe07a, 0xfff6c8), [0, s * r * 0.15, 0], { r: [Math.PI / 2, 0, 0] }); b.block(r * 0.56, r * 0.12, r * 0.56, top ? light(0xc06aff, 0xffffff) : gold(0xffe07a, 0xfff6c8), [0, s * r * 0.17, 0], { r: [0, 0.78, 0] }); }
    if (top) around(8, (x, z, a) => b.cone(r * 0.16, r * 0.42, gold(0xffe07a, 0xfff6c8), [x * r * 0.95, 0, z * r * 0.95], { r: [0, -a, -Math.PI / 2], seg: 5 }));
  });
}
const SHOT_SIZE = 1.45; // 比真实比例大，手机上才看得清
// 各种飞行物。模型朝 +z 飞；top 是满级的样子。trail：[光带颜色, 芯的颜色]，topTrail 是满级另加的两条螺旋光带
const SHOTS = {
  coin: { arc: 0.5, trail: [0xffa81e, 0xffd86a], topTrail: 0xb04aff, spin: 9, make: (b, top) => coinModel(b, top ? 0.16 : 0.12, top) },
  gem: { arc: 0.4, trail: [0xff4a8a, 0xffe0f0], topTrail: 0x4affc8, spin: 7, make(b, top) { b.gem(0.11, { ...ice(0xff3f7c, 0xffd0e4), glow: 0.5 }, [0, 0, 0], { s: [0.9, 1.25, 0.9] }); if (top) { around(3, (x, z, a, i) => b.gem(0.075, { ...ice([0x4affc8, 0x5ab4ff, 0xffd84a][i], 0xffffff), glow: 0.6 }, [x * 0.15, 0, z * 0.15], { s: [0.8, 1.3, 0.8] })); b.torus(0.16, 0.012, light(0xfff0b0), [0, 0, 0], { r: [Math.PI / 2, 0, 0] }); } } },
  dagger: { arc: 0.22, trail: [0xff7a6a, 0xffffff], topTrail: 0xff2a3a, make(b, top) { b.group({ r: [Math.PI / 2, 0, 0], s: top ? 1.05 : 0.8 }, () => item.dagger(b, top ? { rune: 0xff3a4a, wings: 1.5 } : {})); if (top) for (const s of [-1, 1]) b.group({ p: [s * 0.13, 0, -0.1], r: [Math.PI / 2, 0, s * 0.12], s: 0.62 }, () => item.dagger(b, { rune: 0xff3a4a })); } },
  arrow: { arc: 0.22, trail: [0xffc85a, 0xfff6d8], topTrail: 0x5ad8ff, make(b, top) {
    b.cyl(0.013, 0.013, 0.44, top ? light(0xbff0ff) : wood(0xc89a60), [0, 0, 0], { r: [Math.PI / 2, 0, 0], seg: 6 });
    b.plate([[-0.036, 0], [0, 0.13], [0.036, 0], [0, 0.03]], 0.012, top ? light(0x8fe8ff, 0xffffff) : steel(0xdfe7f2, 0xffffff), [0, 0, 0.18], { r: [Math.PI / 2, 0, 0], s: top ? 1.5 : 1, bevel: 0.008 });
    around(3, (x, y, a) => b.plate([[0, 0.02], [0.05, -0.03], [0.05, 0.08], [0, 0.12]], 0.004, top ? light(0xffd84a, 0xffffff) : cloth(0xf4f0e4, 0xffffff), [0, 0, -0.22], { r: [Math.PI / 2, a, 0], bevel: 0.003, s: top ? 1.4 : 1 }));
  } },
  holy: { arc: 0.3, trail: [0xffd23a, 0xffffff], topTrail: 0xfff6c0, spin: 5, make(b, top) { b.ball(top ? 0.1 : 0.075, light(0xffe89a, 0xffffff)); around(top ? 6 : 3, (x, y, a) => b.gem(top ? 0.2 : 0.15, light(0xffd84a, 0xfff6d0), [0, 0, 0], { s: [0.2, 1.1, 0.2], r: [0, 0, a / 2] })); if (top) b.torus(0.18, 0.013, gold(), [0, 0, 0]); } },
  snow: { arc: 0.9, trail: [0xa8dcff, 0xffffff], topTrail: 0x5ac0ff, spin: 5, make(b, top) { b.ball(0.12, { ...skin(0xb4cde8, 0xffffff), gloss: 0.5 }); for (const [x, y, z] of [[0.07, 0.05, 0.05], [-0.06, 0.06, -0.04], [0.02, -0.08, 0.05]]) b.ball(0.055, skin(0xc8dcf0, 0xffffff), [x, y, z]); if (top) for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0.7, 0.7, 0], [-0.7, -0.7, 0], [0.7, -0.7, 0], [-0.7, 0.7, 0]]) b.gem(0.07, ice(0x4fb4f0, 0xf0fcff), [x * 0.12, y * 0.12, z * 0.12], { s: [0.5 + Math.abs(x), 0.5 + Math.abs(y), 0.5 + Math.abs(z)] }); } },
  ice: { arc: 0.2, trail: [0x5ac8ff, 0xf0fcff], topTrail: 0xa0b4ff, make(b, top) { b.group({ r: [Math.PI / 2, 0, 0] }, () => { crystal(b, [0, -0.14, 0], top ? 0.52 : 0.38, top ? 0.075 : 0.055); around(top ? 5 : 3, (x, z) => crystal(b, [x * 0.03, -0.14, z * 0.03], top ? 0.3 : 0.19, 0.032, { r: [z * 0.32, 0, -x * 0.32] })); }); } },
  bottle: { arc: 1.1, trail: [0xff8a2a, 0xffe08a], topTrail: 0xff4a1a, spin: 8, flame: true, make(b, top) { item.flask(b, 0xff6a1a, top ? 1.7 : 1.3); b.group({ p: [0, top ? 0.2 : 0.15, 0] }, () => item.flame(b, top ? 0.85 : 0.45)); if (top) b.torus(0.13, 0.014, gold(), [0, -0.02, 0], { r: [Math.PI / 2, 0, 0] }); } },
  fire: { arc: 0.25, trail: [0xff5a1a, 0xffe27a], topTrail: 0xffb02a, flame: true, make(b, top) { const k = top ? 1.35 : 1; b.rock(0.085 * k, stone(0x3a201a, 0x8a4028)); b.rock(0.09 * k, light(0xff7a1a, 0xffd84a), [0, 0, 0], { r: [0.5, 0.6, 0.2] }); b.group({ r: [-Math.PI / 2, 0, 0], s: k }, () => { item.flame(b, 1.15); if (top) for (const s of [-1, 1]) b.group({ p: [s * 0.07, -0.02, 0], r: [0, 0, -s * 0.35] }, () => item.flame(b, 0.95)); }); } },
  zap: { arc: 0.12, trail: [0x5ab0ff, 0xffffff], topTrail: 0xffe95a, spin: 14, jag: 0.07, make(b, top) { b.ball(top ? 0.09 : 0.065, light(0xc8ecff, 0xffffff)); for (const a of [0, 1.05, 2.1]) b.gem(top ? 0.22 : 0.15, light(top ? 0xffe95a : 0x8fd0ff, 0xffffff), [0, 0, 0], { s: [0.16, 1.2, 0.16], r: [a * 0.7, 0, a] }); if (top) b.torus(0.17, 0.012, light(0x9fdcff), [0, 0, 0], { r: [1.1, 0.4, 0] }); } },
  venom: { arc: 0.9, trail: [0x6ae02a, 0xe0ffb0], topTrail: 0xb0ff3a, make(b, top) { const goo = { ...light(0x5ac020, 0xc8ff6a), glow: 0.6, gloss: 1 }; b.ball(0.1, goo); b.ball(0.06, goo, [0, 0.02, -0.12]); b.ball(0.035, goo, [0.03, 0.05, -0.19]); if (top) { b.group({ p: [0, 0.02, 0.07] }, () => bloom(b, 0.13, light(0xf0ff8a, 0xffffff))); for (const [x, y, z] of [[0.11, 0.02, -0.04], [-0.1, 0.05, -0.06], [0, 0.13, -0.1]]) b.ball(0.05, goo, [x, y, z]); } } },
  petal: { arc: 0.3, trail: [0xff6aa8, 0xffe8f2], topTrail: 0xffd84a, spin: 8, make(b, top) { b.group({ r: [Math.PI / 2, 0, 0] }, () => { bloom(b, top ? 0.2 : 0.15, { ...light(top ? 0xff5ac8 : 0xff7ab0, 0xffe4f0), glow: 0.75 }, top ? 7 : 5); if (top) { b.group({ p: [0, 0, 0.05] }, () => bloom(b, 0.12, light(0xfff0a0, 0xffffff), 5)); around(4, (x, y) => b.ball(0.025, light(0xffe27a, 0xffffff), [x * 0.26, y * 0.26, 0])); } }); } },
  thorn: { arc: 0.35, trail: [0x4ac83a, 0xf0ffc0], topTrail: 0xffb0d8, spin: 6, make(b, top) { // 带刺的种子，拖着叶子
    const seed = wood(0x5a7a2a, 0xb8e05a); const k = top ? 1.3 : 1;
    b.ball(0.1 * k, seed, [0, 0, 0], { s: [0.9, 0.9, 1.25] }); b.ball(0.055 * k, light(0xd8ff7a, 0xffffff), [0, 0, 0.09 * k]);
    around(6, (x, y, a) => b.cone(0.026 * k, 0.1 * k, wood(0x7a5a2a, 0xf0d890), [x * 0.085 * k, y * 0.085 * k, 0], { r: [0, 0, a - Math.PI / 2], seg: 5 }));
    for (const a of top ? [0, 1.57, 3.14, 4.71] : [0.6, 3.7]) b.group({ r: [0, 0, a] }, () => sprig(b, [0.03, 0, -0.08 * k], 0.24 * k, 0.11 * k, { r: [-Math.PI / 2 - 0.35, 0, 0] }));
    if (top) b.group({ p: [0, 0.02, 0.12] }, () => bloom(b, 0.09, light(0xff8ac8, 0xffffff)));
  } },
  ...HIDDEN_SHOTS,
};
const HIT = { // 命中：[主色, 亮色]
  dagger: [0xff8a7a, 0xffffff], arrow: [0xffd88a, 0xffffff], coin: [0xffc83a, 0xfff3b0], gem: [0xff5a9a, 0xffe0f0], holy: [0xffe27a, 0xffffff],
  ice: [0x6fd8ff, 0xf0fcff], zap: [0x7fc8ff, 0xffffff], venom: [0x7be03a, 0xd8ff9a], petal: [0xff7ab4, 0xffeaf4], thorn: [0x6ad84a, 0xf0ffc8], fire: [0xff7a2a, 0xffe27a], slash: [0xffe9b0, 0xffffff],
  ...HIDDEN_HIT,
};
const BLAST = { // 爆炸：[冲击波, 火光, 碎屑]
  snow: [0xbfe8ff, 0xffffff, 0xf0f8ff], ice: [0x6fd8ff, 0xe8fbff, 0xbfeeff], bottle: [0xff6a1a, 0xffc04a, 0x7bd0ff], fire: [0xff5a1a, 0xffc43a, 0x5a2a1a],
  thorn: [0x5ad03a, 0xf0ffb0, 0x4a8a2a], meteor: [0xff4a12, 0xffc43a, 0x4a2a24], venom: [0x7be03a, 0xd8ff9a, 0x4a7a2a],
  ...HIDDEN_BLAST,
};
// 近战刀光的颜色：[平时, 满级]
const BLADE = { knight: [0xfff0c8, 0xffd23a], mushroom: [0xfff0c8, 0x8aff6a], iceguard: [0xa8e4ff, 0x4ac8ff], thunderlord: [0xc8e4ff, 0x7fc0ff], fox: [0xffd0a0, 0xffd84a], king: [0xffe08a, 0xffb81e], stormlion: [0x7fd0ff, 0x4ab0ff] };
// 满级后每次命中多出来的一下，按单位的气质分
const FINISH = {
  thief: 'gold', scout: 'wind', archer: 'light', snowman: 'ice', alchemist: 'fire', drummer: 'storm', mushroom: 'leaf', herbalist: 'venom',
  jeweler: 'gem', knight: 'holy', sunkeeper: 'holy', frostmage: 'ice', flamedancer: 'fire', lightning: 'storm', fairy: 'bloom',
  knifer: 'blade', crossbow: 'holy', iceguard: 'ice', dragonling: 'fire', stormcaller: 'storm', fox: 'gale',
  king: 'holy', frostdragon: 'ice', meteor: 'fire', thunderlord: 'storm', forestlord: 'leaf',
};
// 会掉在地上或长出来的小模型
const BITS = {
  chip: (b) => b.rock(0.5, cloth(0xffffff)),
  coin: (b) => b.group({ s: 0.5 }, () => coinModel(b, 1)),
  gem: (b) => b.gem(0.6, { ...ice(0xff3f7c, 0xffffff), glow: 0.5 }),
  spike: (b) => { crystal(b, [0, 0, 0], 1, 0.17); around(3, (x, z) => crystal(b, [x * 0.12, 0, z * 0.12], 0.62, 0.11, { r: [z * 0.4, 0, -x * 0.4] })); },
  bloom: (b) => bloom(b, 0.5, cloth(0xff4a90, 0xffa8cc), 5),
  vine: (b) => { // 从地里钻出来的荆棘
    const stem = wood(0x3a7a2a, 0x9ae05a); const tip = wood(0x7a5a2a, 0xf4e0a0);
    for (const [a, h, k] of [[0.3, 1, 1], [2.4, 0.74, 0.85], [4.4, 0.62, 0.8]]) { const [x, z] = [Math.cos(a), Math.sin(a)]; b.limb([[x * 0.06, 0, z * 0.06], [x * 0.24, h * 0.42, z * 0.24], [x * 0.12, h * 0.78, z * 0.12], [x * -0.1, h, z * -0.1]], [0.1 * k, 0.085 * k, 0.055 * k, 0.008], stem, { sides: 7, rings: 9 }); for (const [y, q] of [[0.3, 1], [0.55, -1], [0.75, 1]]) b.cone(0.035, 0.15, tip, [x * 0.22, h * y, z * 0.22], { r: [z * q * 1.2, 0, -x * q * 1.2], seg: 5 }); }
    sprig(b, [0.16, 0.36, 0.05], 0.36, 0.2, { r: [0.3, 0, -0.9] }); sprig(b, [-0.12, 0.28, 0.08], 0.32, 0.18, { r: [0.3, 0, 0.9] });
  },
  sword: (b) => { b.plate([[-0.13, 0.25], [0.13, 0.25], [0.12, 1.5], [0, 1.85], [-0.12, 1.5]], 0.03, light(0xffd84a, 0xffffff), [0, 1.85, 0], { r: [0, 0, Math.PI], bevel: 0.03 }); b.block(0.62, 0.1, 0.12, gold(), [0, 1.62, 0]); b.cyl(0.045, 0.045, 0.4, gold(0xb8741c, 0xf0a83a), [0, 1.85, 0]); b.ball(0.08, light(0xff5a4a), [0, 2.08, 0]); },
  meteor: (b) => { b.rock(0.3, stone(0x33211f, 0x6a4438)); b.rock(0.285, light(0xff5a1a, 0xffc43a), [0, 0, 0], { r: [0.5, 0.6, 0.2] }); },
  ...HIDDEN_BITS,
};
// 从天上掉下来的东西：长什么样、怎么掉（k 从 1 到 0）、拖尾和火光的颜色
const DROPS = {
  meteor: { bit: 'meteor', scale: 1.15, spin: 5, ribbon: [0.75, 0xff5a1a, 0xffd06a], glow: [0xff5a1a, 0xffb02a], path: (d, k) => ({ x: d.x - k * 1.6, y: 0.2 + k * 5.5, z: d.z - k * 0.8 }) },
  ...HIDDEN_DROPS,
};

function texture(createCanvas, size, paint) {
  const canvas = createCanvas(size, size);
  const g = canvas.getContext('2d');
  paint(g, size);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}
const radial = (stops) => (g, n) => {
  const f = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  for (const [k, a] of stops) f.addColorStop(k, `rgba(255,255,255,${a})`);
  g.fillStyle = f;
  g.fillRect(0, 0, n, n);
};
const TEXTURES = {
  glow: radial([[0, 1], [0.18, 0.75], [0.45, 0.22], [1, 0]]),
  puff: radial([[0, 1], [0.55, 0.9], [0.8, 0.35], [1, 0]]),
  ring: radial([[0, 0], [0.55, 0.02], [0.8, 0.25], [0.92, 1], [0.97, 0.5], [1, 0]]),
  circle: radial([[0, 0.05], [0.7, 0.1], [0.93, 0.28], [0.96, 1], [0.985, 1], [1, 0]]),
  beam(g, n) { const f = g.createLinearGradient(0, 0, 0, n); for (const [k, a] of [[0, 0], [0.3, 0.22], [0.44, 1], [0.56, 1], [0.7, 0.22], [1, 0]]) f.addColorStop(k, `rgba(255,255,255,${a})`); g.fillStyle = f; g.fillRect(0, 0, n, n); },
  slash(g, n) { // 月牙刀光：外缘亮、向内变淡，两头收尖
    const c = n / 2;
    g.beginPath();
    g.arc(c, c, n * 0.48, -1.75, 1.75);
    g.arc(c - n * 0.2, c, n * 0.5, 1.23, -1.23, true);
    g.closePath();
    const f = g.createRadialGradient(c - n * 0.12, c, n * 0.24, c, c, n * 0.48);
    for (const [k, a] of [[0, 0], [0.45, 0.3], [0.8, 0.75], [0.94, 1], [1, 0.7]]) f.addColorStop(k, `rgba(255,255,255,${a})`);
    g.fillStyle = f;
    g.fill();
  },
  rune(g, n) { // 魔法花环：两圈细线，中间一朵八瓣花，外圈一排小圆点
    g.translate(n / 2, n / 2);
    g.strokeStyle = '#fff';
    g.fillStyle = '#fff';
    for (const [r, w] of [[0.46, 0.022], [0.36, 0.01]]) { g.lineWidth = n * w; g.beginPath(); g.arc(0, 0, n * r, 0, Math.PI * 2); g.stroke(); }
    g.lineWidth = n * 0.014;
    for (let i = 0; i < 8; i++) {
      g.save();
      g.rotate((i / 8) * Math.PI * 2);
      g.beginPath(); g.moveTo(0, -n * 0.1); g.quadraticCurveTo(n * 0.115, -n * 0.24, 0, -n * 0.355); g.quadraticCurveTo(-n * 0.115, -n * 0.24, 0, -n * 0.1); g.stroke();
      for (const a of [0, Math.PI / 8]) { g.rotate(a); g.beginPath(); g.arc(0, -n * 0.41, n * (a ? 0.009 : 0.017), 0, Math.PI * 2); g.fill(); }
      g.restore();
    }
  },
};

export function createFx(scene, camera, createCanvas) {
  let { pads } = MAPS[FIRST_MAP]; // 石台的位置，换地图时跟着换
  let field; // 场地的范围，暴风雪要刮满全场
  const measure = () => { const [xs, zs] = [0, 1].map((i) => pads.map((p) => p[i])); field = { x0: Math.min(...xs) - 1.5, x1: Math.max(...xs) + 1.5, z0: Math.min(...zs) - 1.5, z1: Math.max(...zs) + 1.5 }; };
  measure();
  const maps = {};
  // 纯叠加的光在亮草地上会发白，看不出颜色；所以先按 cover 压暗底色，再把光加上去。颜色越暗压得越少，淡出时不会留黑边
  const glowing = (map, cover) => {
    const m = new MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <colorspace_fragment>', `#include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * gl_FragColor.a, gl_FragColor.a * ${cover.toFixed(2)} * max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)));`);
    };
    m.customProgramCacheKey = () => `glow${cover}`;
    return m;
  };
  const pool = (name, capacity, cover) => { // cover 不填就是普通的半透明（烟）
    maps[name] ||= texture(createCanvas, name === 'rune' ? 256 : 128, TEXTURES[name]);
    const mesh = new InstancedMesh(new PlaneGeometry(1, 1), cover ? glowing(maps[name], cover) : new MeshBasicMaterial({ map: maps[name], transparent: true, depthWrite: false, side: DoubleSide }), capacity);
    for (let i = 0; i < capacity; i++) mesh.setColorAt(i, C.set(0xffffff));
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.renderOrder = cover ? 4 : 3;
    scene.add(mesh);
    return { mesh, capacity, items: [] };
  };
  const pools = { puff: pool('puff', 90), ring: pool('ring', 60, 0.8), circle: pool('circle', 8, 0.6), rune: pool('rune', 30, 0.8), slash: pool('slash', 40, 0.9), beam: pool('beam', 700, 0.8), glow: pool('glow', 640, 0.5) };
  const add = (name, o) => { const p = pools[name]; if (p.items.length < p.capacity) p.items.push({ t: 0, vx: 0, vy: 0, vz: 0, g: 0, turn: 0, spin: 0, grow: 1, ...o }); };

  const solids = {}; // 飞行物和落石，按样子合批
  const solid = (name, make) => (solids[name] ||= (() => { const b = new Sculpt(0.7); make(b); return new Batch(b.build(), 60, scene); })());
  const ghosts = {}; // 单位的身影，冲锋、瞬移时一闪而过
  const ghost = (id) => (ghosts[id] ||= new Batch(geometryFor(`${id}:0`), 6, scene, false));
  let chips = []; // 碎屑、金币：会掉落弹跳
  let risers = []; // 冰刺、荆棘、剑、花：原地升起或落下再消失
  let rangeOf = null;

  const rand = (a, b) => a + Math.random() * (b - a);
  const height = (id) => BASE_HEIGHT + 0.62 * RARITY_SCALE[UNITS[id].rarity];
  let towers = [];
  const muzzle = (pad) => ({ x: pads[pad][0], y: towers[pad] ? height(towers[pad].type) : 0.7, z: pads[pad][1] });
  const maxed = (t) => !!t && t.level >= maxLevel(t.type);
  const unitOf = (e) => (e.pad === undefined ? null : towers[e.pad]);

  // ---- 基本效果 ----
  let thick = 1; // 火花的密度，手机吃力时调低
  function sparks(n, at, color, o = {}) {
    for (let i = 0; i < n * thick; i++) {
      const a = rand(0, 6.28);
      const v = (o.speed ?? 1.5) * rand(0.35, 1.15);
      add('glow', { x: at.x, y: at.y ?? 0.4, z: at.z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: (o.up ?? 1.8) * rand(0.4, 1.3), g: o.gravity ?? 5, life: (o.life ?? 0.45) * rand(0.7, 1.3), size: (o.size ?? 0.2) * rand(0.7, 1.3), color, grow: o.grow ?? 0.2 });
    }
  }
  function debris(n, at, color, o = {}) {
    for (let i = 0; i < n * thick && chips.length < 70; i++) {
      const a = rand(0, 6.28);
      const v = (o.speed ?? 1.7) * rand(0.4, 1.2);
      C.set(color);
      chips.push({ x: at.x, y: at.y ?? 0.35, z: at.z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: (o.up ?? 2.6) * rand(0.6, 1.3), t: 0, life: rand(0.45, 0.8) * (o.last ?? 1), size: (o.size ?? 0.13) * rand(0.6, 1.3), bit: o.bit ?? 'chip', tint: o.bit ? undefined : [C.r, C.g, C.b, 0.96] });
    }
  }
  // from、to：高度从哪到哪；grow：先长后缩
  const rise = (bit, at, o = {}) => { if (risers.length < 60) risers.push({ bit, x: at.x, z: at.z, t: -(o.delay ?? 0), life: 0.5, from: 0, to: 0, size: 1, turn: rand(0, 6), ...o }); };
  const spikes = (at, n, r, size = 0.5) => around(n, (x, z, a, i) => rise('spike', { x: at.x + x * r, z: at.z + z * r }, { size: size * rand(0.7, 1.15), grow: true, life: 0.55, delay: i * 0.012 }));
  const vines = (at, n, r, size = 0.55, life = 0.7) => around(n, (x, z, a, i) => rise('vine', { x: at.x + x * r, z: at.z + z * r }, { size: size * rand(0.75, 1.15), grow: true, life, delay: i * 0.03 }));
  const flash = (at, color, size, life = 0.18) => add('glow', { x: at.x, y: at.y ?? 0.4, z: at.z, life, size, color, grow: 0.6 });
  const wave = (at, radius, color, life = 0.38) => add('ring', { x: at.x, y: 0.09, z: at.z, flat: true, life, size: radius * 2.1, color, from: 0.25 });
  const rune = (at, radius, color, life = 0.7) => add('rune', { x: at.x, y: at.y ?? 0.15, z: at.z, flat: true, life, size: radius * 2, color, spin: 1.6, from: 0.6, hold: true });
  const smoke = (n, at, color, size = 0.4) => { for (let i = 0; i < n; i++) add('puff', { x: at.x + rand(-0.15, 0.15), y: (at.y ?? 0.3) + rand(0, 0.2), z: at.z + rand(-0.1, 0.1), vx: rand(-0.6, 0.6), vz: rand(-0.6, 0.6), vy: rand(0.4, 1.1), life: rand(0.35, 0.65), size: size * rand(0.6, 1.1), color, grow: 0 }); };
  function beam(a, b, color, width = 0.16, life = 0.18, core = 0xffffff) {
    add('beam', { a, b, life, size: width, color });
    if (core !== null) add('beam', { a, b, life: life * 0.8, size: width * 0.42, color: core });
  }
  function lightning(a, b, color = 0x5ab8ff, width = 0.16) {
    let from = a;
    const n = 5;
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      const j = i === n ? 0 : 0.17;
      const to = { x: a.x + (b.x - a.x) * k + rand(-j, j), y: a.y + (b.y - a.y) * k + rand(-j, j), z: a.z + (b.z - a.z) * k + rand(-j, j) };
      beam(from, to, color, width, 0.2);
      from = to;
    }
    flash(b, color, 0.7);
  }
  function crescent(at, color, size, o = {}) { // 有色的月牙里面再叠一道白刃
    const turn = o.turn ?? 0;
    const base = { x: at.x, y: at.y ?? 0.5, z: at.z, flat: true, life: 0.24, size, color, from: 0.55, ...o, turn };
    add('slash', base);
    if (color !== 0xffffff) add('slash', { ...base, y: base.y + 0.02, size: size * 0.93, life: base.life * 0.5, color: 0xffffff, fade: 0.7 });
  }
  const flameUp = (at, r, k = 1) => add('glow', { x: at.x + rand(-r, r), y: 0.12, z: at.z + rand(-r, r) * 0.8, vy: rand(0.7, 1.5), life: rand(0.3, 0.55), size: rand(0.25, 0.5) * k, color: Math.random() > 0.4 ? 0xff6a1a : 0xffb02a, grow: 0.1 });

  // ---- 飘字 ----
  const letters = createLetters(scene, camera, createCanvas);
  letters.learn(`0123456789+!${ARROW}闪避破盾满级！升级挡住了${Object.values(UNITS).map((u) => u.skill.name + (u.names || []).join('') + (u.parents ? u.name : '')).join('')}可融合？技能变强`);
  let texts = [];
  let labels = []; // 单位脚边的标签：{ text, x, y, z, color, size }
  function popup(at, text, color, size = 1, life = 0.8) {
    if (texts.length >= 26) return null;
    const t = { text, color, size, life, t: 0, x: at.x + rand(-0.12, 0.12), y: at.y ?? 1, z: at.z };
    texts.push(t);
    return t;
  }
  const tally = Array.from({ length: MOST_PADS }, () => null); // 每个位置最近一次偷钱的飘字，几枚金币前后脚命中就加在同一个数上
  function drawTexts(dt) {
    texts = texts.filter((t) => { t.t += dt; return t.t < t.life; });
    letters.begin();
    for (const l of labels) letters.push(l.text, l.x, l.y, l.z, l.color, l.size);
    for (const t of texts) {
      const k = t.t / t.life;
      t.y += dt * 0.8;
      letters.push(t.text, t.x, t.y, t.z, t.color, Math.min(1, t.t * 10) * (1 + Math.max(0, 0.25 - t.t * 1.6)) * (k > 0.78 ? (1 - k) * 4.5 : 1) * t.size);
    }
    letters.end();
  }

  // ---- 满级命中的收尾 ----
  const finish = {
    gold(at) { wave(at, 0.75, 0xffc83a, 0.4); flash(at, 0xffb81e, 1.5, 0.22); debris(5, at, 0, { bit: 'coin', size: 0.16, up: 3.6, speed: 1.3, last: 1.3 }); sparks(6, at, 0xc06aff, { up: 3, size: 0.16 }); },
    gem(at) { wave(at, 0.7, 0xff5a9a, 0.4); flash(at, 0xff8ac0, 1.4, 0.22); debris(5, at, 0, { bit: 'gem', size: 0.13, up: 3.2 }); [0x4affc8, 0x5ab4ff, 0xffd84a].forEach((c) => sparks(3, at, c, { size: 0.17 })); },
    wind(at) { for (let i = 0; i < 3; i++) crescent({ ...at, y: 0.3 + i * 0.22 }, i % 2 ? 0xc8ffb0 : 0x5aff9a, 1.0 + i * 0.28, { turn: i * 2.1, spin: 13, life: 0.34 }); sparks(5, at, 0xc8ffb0, { up: 2.6, size: 0.15 }); },
    light(at) { beam({ x: at.x + 0.25, y: 2.8, z: at.z - 0.2 }, at, 0x5ac8ff, 0.42, 0.26); wave(at, 0.7, 0x8fe4ff, 0.32); sparks(6, at, 0xffe27a, { up: 2.8, size: 0.17 }); },
    ice(at) { wave(at, 0.85, 0x6fd8ff, 0.4); spikes(at, 5, 0.3, 0.52); debris(4, at, 0xd8f4ff, { size: 0.12 }); sparks(5, at, 0xe8fbff, { size: 0.16 }); },
    fire(at) { wave(at, 0.85, 0xff6a1a, 0.36); flash(at, 0xff7a2a, 1.6, 0.24); for (let i = 0; i < 8; i++) flameUp(at, 0.35, 1.35); debris(3, at, 0x5a2a1a, { size: 0.11 }); },
    storm(at) { const c = 0x6ac0ff; lightning({ x: at.x + rand(-0.5, 0.5), y: 3.4, z: at.z - 0.4 }, at, c, 0.2); for (let i = 0; i < 2; i++) { const a = rand(0, 6.28); lightning(at, { x: at.x + Math.cos(a) * 0.75, y: 0.12, z: at.z + Math.sin(a) * 0.75 }, 0xffe95a, 0.09); } wave(at, 0.6, c, 0.26); },
    leaf(at) { wave(at, 0.75, 0x5ad03a, 0.42); vines(at, 3, 0.26, 0.5); for (let i = 0; i < 6; i++) add('glow', { x: at.x + rand(-0.3, 0.3), y: 0.15, z: at.z + rand(-0.3, 0.3), vy: rand(1, 2), life: 0.5, size: 0.34, color: i % 2 ? 0x6ae03a : 0xf0ffa0, grow: 0.1 }); },
    bloom(at) { wave(at, 0.75, 0xff7ab8, 0.42); rise('bloom', at, { from: 0.3, to: 1.3, size: 0.75, life: 0.6, turn: 0 }); sparks(8, at, 0xffd0e4, { up: 2.8, size: 0.2 }); sparks(4, at, 0xffe27a, { up: 3.2, size: 0.15 }); },
    gale(at) { for (const [t, c] of [[0.6, 0xffd84a], [-0.7, 0x8affa0]]) crescent({ ...at, y: 0.55 }, c, 1.45, { turn: t + rand(-0.2, 0.2), life: 0.28 }); wave(at, 0.75, 0xffd84a, 0.36); sparks(7, at, 0xfff0b0, { speed: 2.2, up: 2.6, size: 0.17 }); },
    venom(at) { wave(at, 0.75, 0x7be03a, 0.42); smoke(4, at, 0x7ab84a, 0.42); for (let i = 0; i < 6; i++) add('glow', { x: at.x + rand(-0.3, 0.3), y: 0.2, z: at.z + rand(-0.3, 0.3), vy: rand(0.8, 1.7), life: 0.55, size: rand(0.16, 0.34), color: i % 2 ? 0x8dff4a : 0xe0ffa0 }); },
    holy(at) { beam({ x: at.x, y: 3.4, z: at.z - 0.15 }, { ...at, y: 0.1 }, 0xffc83a, 0.55, 0.3); wave(at, 0.8, 0xffd84a, 0.4); sparks(7, at, 0xfff0b0, { up: 3.2, size: 0.17 }); },
    blade(at) { for (const t of [0.7, -0.7]) crescent({ ...at, y: 0.55 }, 0xff3a4a, 1.35, { turn: t + rand(-0.2, 0.2), life: 0.26 }); flash(at, 0xff5a4a, 1.1); sparks(7, at, 0xffb0a0, { speed: 2.4, size: 0.15 }); },
  };
  const royal = (at) => { // 盗神：金币落地炸开一根金柱和一圈红光
    finish.gold(at);
    beam({ x: at.x, y: 3, z: at.z - 0.15 }, { ...at, y: 0.1 }, 0xffb81e, 0.5, 0.26);
    wave(at, 1.05, 0xff5a7a, 0.34);
  };
  const honored = (at) => { // 盗亦有道：地上印出一枚金钱，玉色和金色两圈光
    finish.gold(at);
    beam({ x: at.x, y: 3.4, z: at.z - 0.15 }, { ...at, y: 0.1 }, 0xffe08a, 0.62, 0.3);
    rune({ ...at, y: 0.13 }, 0.62, 0xffc83a, 0.45);
    wave(at, 1.2, 0x4affc0, 0.36);
  };
  const over = (pad, dy = 0.75) => ({ ...muzzle(pad), y: muzzle(pad).y + dy });

  // 一条渐细渐淡的光带，path(q) 给出 0..1 上的点
  function ribbon(path, n, width, color, core, fade = 1) {
    let a = path(0);
    for (let i = 1; i <= n; i++) {
      const b = path(i / n);
      const k = 1 - (i - 0.5) / n;
      add('beam', { once: true, a, b, size: width * (0.25 + 0.75 * k), color, fade: fade * k });
      if (core) add('beam', { once: true, a, b, size: width * 0.4 * k, color: core, fade: fade * k });
      a = b;
    }
  }
  const special = createHiddenFx({ add, sparks, debris, rise, spikes, vines, flash, wave, rune, smoke, beam, lightning, crescent, flameUp, ribbon, popup, over, muzzle, rand, solid, ghost, bit: (name) => solid(name, BITS[name]) });
  const finisher = (e, at) => { const t = unitOf(e); if (maxed(t)) (isHonor(t) ? honored : isFused(t) ? royal : special.finish[t.type] || finish[FINISH[t.type]])(at, e); };

  const HANDLERS = {
    fire(e) {
      const at = muzzle(e.pad);
      const to = { x: e.x, y: 0.45, z: e.z };
      if (special.strike[e.look]) special.strike[e.look](at, to);
      else if (e.look === 'slash') {
        const angle = Math.atan2(e.x - at.x, e.z - at.z) - Math.PI / 2;
        const color = BLADE[e.unit]?.[e.top ? 1 : 0] ?? 0xfff0c8;
        const grow = 1.35 + (towers[e.pad]?.level ?? 0) * 0.18;
        crescent(to, color, grow, { turn: angle + rand(-0.4, 0.4) });
        sparks(3, to, 0xffffff, { size: 0.14, life: 0.25 });
        if (e.top) { // 满级：交叉两刀，再推出一道剑气
          crescent({ ...to, y: 0.62 }, color, grow * 1.15, { turn: angle + 0.9, life: 0.3 });
          crescent({ ...to, y: 0.56 }, 0xffffff, grow * 0.8, { turn: angle - 0.8, life: 0.2 });
          const d = Math.hypot(e.x - at.x, e.z - at.z) || 1;
          for (const k of [0, 0.3]) crescent({ x: at.x + (e.x - at.x) * k, y: 0.6, z: at.z + (e.z - at.z) * k }, color, 1.0 + k, { turn: angle, vx: (e.x - at.x) / d * 4.5, vz: (e.z - at.z) / d * 4.5, life: 0.28, from: 0.8 });
        }
      } else if (HIT[e.look] && !e.side) {
        const [c, lit] = HIT[e.look];
        flash(at, c, e.top ? 0.95 : 0.5, 0.15);
        if (e.top) { sparks(4, at, lit, { speed: 1, up: 1.4, size: 0.15, life: 0.3 }); rune({ ...at, y: 0.24 }, 0.52, c, 0.32); }
      }
    },
    hit(e) {
      const [c, lit] = HIT[e.look] || HIT.arrow;
      const at = { x: e.x, y: 0.45, z: e.z };
      flash(at, c, 0.65);
      sparks(4, at, lit, { size: 0.13, life: 0.28 });
      if (e.look === 'coin') debris(1, at, 0, { bit: 'coin', size: 0.13, up: 3 });
      if (!e.echo) finisher(e, at);
    },
    blast(e) {
      const [c, lit, bit] = BLAST[e.look] || BLAST.fire;
      const at = { x: e.x, y: 0.3, z: e.z };
      const top = maxed(unitOf(e));
      const big = e.look === 'meteor';
      if (special.blast[e.look]) { special.blast[e.look](at, e); return; }
      wave(at, e.radius, c, big ? 0.5 : 0.36);
      flash(at, c, e.radius * (top ? 3 : 2.3), 0.26);
      flash(at, lit, e.radius * 1.2, 0.18);
      sparks((big ? 14 : 7) + (top ? 5 : 0), at, lit, { speed: e.radius * 2.1, up: 2.6, size: 0.22 });
      debris(big ? 7 : 3, at, bit, { speed: e.radius * 1.8 });
      if (['bottle', 'fire', 'meteor', 'sun', 'lava'].includes(e.look)) smoke(big ? 6 : 3, at, 0x6a5c54, 0.42);
      if (big) for (let i = 0; i < 9; i++) flameUp(at, e.radius * 0.7, 1.4);
      if (big && top) { wave(at, e.radius * 1.35, 0xffc43a, 0.65); beam({ x: at.x, y: 3, z: at.z }, at, 0xff6a1a, 0.9, 0.3, 0xffe27a); around(8, (x, z) => flameUp({ x: at.x + x * e.radius, z: at.z + z * e.radius }, 0.08, 1.9)); } else finisher(e, at);
    },
    nova(e) {
      const at = { x: e.x, y: 0.2, z: e.z };
      const c = 0x6fd8ff;
      const top = maxed(unitOf(e));
      wave(at, e.radius, c, 0.5); wave(at, e.radius * 0.7, 0xffffff, 0.4);
      rune(at, e.radius, c, 0.7);
      around(18, (x, z, a, i) => add('glow', { x: at.x, y: 0.25, z: at.z, vx: x * e.radius * 2.4, vz: z * e.radius * 2.4, vy: 0.5, g: 1, life: 0.42, size: 0.32, color: i % 2 ? c : 0xffffff, grow: 0.3 }));
      debris(8, at, 0xc8f0ff, { speed: 2.2, size: 0.15 });
      spikes(at, 8, e.radius * 0.62, 0.6);
      if (top) { spikes(at, 12, e.radius * 0.95, 0.85); rise('spike', at, { size: 1.4, grow: true, life: 0.75 }); rune(at, e.radius * 1.3, 0xe0f6ff, 0.9); beam({ ...at, y: 4 }, at, c, 0.9, 0.4); }
    },
    pillar(e) {
      const at = { x: e.x, y: 0.3, z: e.z };
      const sky = { x: e.x + rand(-0.4, 0.4), y: 6, z: e.z - 0.6 };
      const top = maxed(unitOf(e));
      if (e.look === 'zap') {
        lightning(sky, at, 0x6ac0ff, top ? 0.42 : 0.26); lightning(sky, at, top ? 0xffe95a : 0xbfe4ff, 0.14);
        sparks(6, at, 0xcfeaff, { size: 0.2 }); wave(at, top ? 0.95 : 0.6, 0x6ac0ff, 0.3);
        if (top) for (let i = 0; i < 2; i++) { const a = rand(0, 6.28); lightning(at, { x: at.x + Math.cos(a), y: 0.12, z: at.z + Math.sin(a) }, 0xffe95a, 0.1); }
      } else { // 王者裁决：天上落下一把圣剑
        rise('sword', at, { from: 5, to: 0, size: top ? 1.05 : 0.75, life: 0.75, drop: 0.16, turn: 0.2 });
        beam({ ...sky, x: at.x }, at, 0xffc83a, top ? 1.7 : 1.0, 0.5); wave(at, top ? 1.8 : 1.1, 0xffd84a, 0.5); rune(at, top ? 1.4 : 0.9, 0xffc83a);
        sparks(top ? 26 : 16, at, 0xfff0b0, { speed: 2.6, up: 3.2 });
        if (top) { wave(at, 2.6, 0xfff0b0, 0.75); around(6, (x, z, a, i) => rise('sword', { x: at.x + x * 0.85, z: at.z + z * 0.85 }, { from: 4, to: 0, size: 0.42, life: 0.6, drop: 0.16, delay: 0.07 + i * 0.03, turn: a })); }
      }
    },
    line(e) {
      const from = muzzle(e.pad);
      const to = { x: e.x, y: 0.42, z: e.z };
      const top = maxed(unitOf(e));
      if (e.wide) { special.gust({ ...from, y: from.y + 0.45 }, to, e.wide, e.look === 'flame'); return; }
      const along = (k) => ({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, z: from.z + (to.z - from.z) * k });
      if (e.look === 'arrow') { // 重弩
        beam(from, to, 0xffb83a, top ? 0.42 : 0.2, top ? 0.3 : 0.22);
        flash(from, 0xffd88a, top ? 1.3 : 0.7, 0.14);
        const [dx, dz] = [to.x - from.x, to.z - from.z];
        const d = Math.hypot(dx, dz) || 1;
        for (let i = 1; i < 7; i++) sparks(1, along(i / 7), 0xfff0c0, { size: 0.17, speed: 0.8, up: 1 });
        if (top) { // 两侧各一道金光，沿路炸开圣光
          for (const s of [-0.24, 0.24]) beam({ x: from.x - dz / d * s * 0.3, y: from.y, z: from.z + dx / d * s * 0.3 }, { x: to.x - dz / d * s, y: 0.42, z: to.z + dx / d * s }, 0xff7a2a, 0.14, 0.34);
          for (const k of [0.4, 0.62, 0.84]) wave(along(k), 0.55, 0xffd84a, 0.32);
          finish.holy(along(0.95));
        }
        return;
      }
      const n = top ? 76 : 46; // 寒霜吐息
      for (let i = 0; i < n; i++) { const k = i / n; add('glow', { x: from.x + (to.x - from.x) * k * 0.2, y: from.y, z: from.z + (to.z - from.z) * k * 0.2, vx: (to.x - from.x) * rand(1.2, 2.2) + rand(-0.8, 0.8), vz: (to.z - from.z) * rand(1.2, 2.2) + rand(-0.8, 0.8), vy: rand(-0.7, 0.3), life: rand(0.4, 0.62), size: rand(0.3, 0.75) * (top ? 1.25 : 1), color: i % 3 ? 0x6fd0ff : 0xffffff, grow: 1.6 }); }
      for (let i = 1; i < (top ? 12 : 7); i++) { const k = i / (top ? 12 : 7); for (const s of top ? [-1, 1] : [0]) rise('spike', { x: along(k).x + s * rand(0.2, 0.45), z: along(k).z + s * rand(0.1, 0.35) }, { size: rand(0.45, 0.8), grow: true, life: 0.7, delay: k * 0.3 }); }
    },
    chain(e) {
      const top = maxed(unitOf(e));
      let from = e.pad === undefined ? null : { ...muzzle(e.pad), y: muzzle(e.pad).y + 0.3 };
      if (top) rune({ ...from, y: 0.24 }, 0.55, 0x6ac0ff, 0.35);
      for (const p of e.points) {
        const to = { x: p.x, y: 0.45, z: p.z };
        if (from) { lightning(from, to, 0x5ab8ff, top ? 0.3 : 0.16); if (top) lightning(from, to, 0xffe95a, 0.12); }
        sparks(top ? 6 : 3, to, 0xd8f0ff, { size: 0.15, life: 0.25 });
        if (top) { wave(to, 0.6, 0x6ac0ff, 0.28); const a = rand(0, 6.28); lightning(to, { x: to.x + Math.cos(a) * 0.7, y: 0.12, z: to.z + Math.sin(a) * 0.7 }, 0xb08aff, 0.09); }
        from = to;
      }
    },
    spin(e) {
      const at = muzzle(e.pad);
      const top = maxed(unitOf(e));
      wave(at, e.radius, 0xff7a2a, 0.32);
      around(14, (x, z, a, i) => add('glow', { x: at.x + x * 0.4, y: 0.4, z: at.z + z * 0.4, vx: Math.cos(a + 0.9) * e.radius * 2.4, vz: Math.sin(a + 0.9) * e.radius * 2.4, vy: 0.4, life: 0.34, size: 0.42, color: i % 2 ? 0xff6a1a : 0xffc04a, grow: 0.4 }));
      for (const t of top ? [0, 2.1, 4.2] : [0]) crescent({ ...at, y: 0.4 }, 0xff7a1a, e.radius * 1.7, { turn: t + rand(0, 1), spin: 11, life: 0.32 });
      if (top) { wave(at, e.radius * 0.7, 0xffe27a, 0.4); around(10, (x, z) => { for (let i = 0; i < 2; i++) flameUp({ x: at.x + x * e.radius * 0.85, z: at.z + z * e.radius * 0.85 }, 0.1, 1.7); }); }
    },
    burst(e) {
      const at = { x: e.x, y: 0.5, z: e.z };
      const swift = e.look === 'flash';
      const top = maxed(unitOf(e));
      crescent(at, swift ? 0xffc83a : 0xffe27a, (swift ? 2 : 1.7) * (top ? 1.35 : 1), { life: 0.3, turn: rand(0, 6), spin: top ? 7 : 0 });
      if (swift) crescent({ ...at, y: 0.7 }, 0x8aff9a, 1.6 * (top ? 1.35 : 1), { life: 0.24, turn: rand(0, 6) });
      wave(at, top ? 1.2 : 0.8, swift ? 0xff9a2a : 0xffd84a);
      sparks(9, at, swift ? 0xffe0a0 : 0xfff0b0, { speed: 2.2 });
    },
    steal(e) {
      const to = muzzle(e.pad);
      for (let i = 0; i < (e.twice ? 4 : 2); i++) add('glow', { x: e.x, y: 0.6, z: e.z, to, life: 0.4 + i * 0.07, size: 0.3, color: 0xffc83a });
      const last = tally[e.pad];
      if (last && last.t < 0.38 && texts.includes(last)) { last.sum += e.gold; last.text = `+${last.sum}`; last.t = Math.min(last.t, 0.1); return; }
      const fused = towers[e.pad] && isFused(towers[e.pad]);
      tally[e.pad] = popup({ ...to, y: to.y + (fused ? 1.15 : 0.6) }, `+${e.gold}`, e.twice ? '#ff9f1c' : '#ffd84a', e.twice || fused ? 1.15 : 0.9);
      if (tally[e.pad]) tally[e.pad].sum = e.gold;
    },
    die(e) {
      const at = { x: e.x, y: 0.4, z: e.z };
      const boss = e.enemy === 'boss';
      smoke(boss ? 14 : 3, at, 0x8a7f92, boss ? 0.8 : 0.34);
      sparks(boss ? 40 : 4, at, 0xffd8a0, { speed: boss ? 4 : 1.5, up: boss ? 5 : 2 });
      if (e.gold) popup({ ...at, y: 0.9 }, `+${e.gold}`, '#fff3c0', 0.72, 0.65);
      if (boss || e.enemy === 'warlord') { wave(at, boss ? 3.4 : 1.8, 0xffc83a, 0.8); flash(at, 0xffc86a, boss ? 5 : 2.6, 0.4); sparks(14, at, 0xffe27a, { speed: 3, up: 4.4, size: 0.3 }); debris(14, at, 0, { bit: 'coin', size: 0.2, speed: 2.6, up: 5, last: 1.6 }); }
    },
    dodge(e) { if (Math.random() < 0.6) popup({ x: e.x, y: 1.1, z: e.z }, '闪避', '#d8b8ff', 0.72, 0.5); smoke(1, { x: e.x, y: 0.4, z: e.z }, 0x7a4ad0, 0.3); },
    block(e) { // 护盾挡下一次；最后一次碎掉
      const at = { x: e.x, y: 0.6, z: e.z };
      if (e.left > 0) { sparks(3, at, 0x9af0ff, { speed: 1.6 }); return; }
      flash(at, 0x7ae0ff, 1.7, 0.25); wave({ ...at, y: 0.15 }, 1, 0x7ae0ff, 0.45); sparks(12, at, 0xc8f6ff, { speed: 2.4, up: 3 });
      popup({ ...at, y: 1.15 }, '破盾', '#9af0ff', 0.9, 0.7);
    },
    cold(e) { // 寒潮：每个怪脚下炸开冰刺
      for (const p of e.points.slice(0, 24)) {
        const at = { x: p.x, y: 0.2, z: p.z };
        wave(at, 0.6, 0x6fd8ff, 0.45);
        spikes(at, 3, 0.3, 0.45);
        sparks(3, at, 0xe8fbff, { up: 2.4, size: 0.17 });
      }
    },
    guard(e) { const at = { x: e.x, y: 0.6, z: e.z }; flash(at, 0xffd84a, 1.8, 0.28); wave({ ...at, y: 0.15 }, 1.1, 0xffc83a, 0.45); sparks(12, at, 0xffe9a0, { speed: 2.4, up: 3 }); popup({ ...at, y: 1.2 }, '挡住了', '#ffe27a', 1, 0.9); }, // 大铁锁
    split(e) { const at = { x: e.x, y: 0.3, z: e.z }; wave({ ...at, y: 0.12 }, 0.9, 0x6af09a, 0.4); sparks(12, at, 0x8affb0, { speed: 2, up: 3.4, size: 0.3 }); },
    crit(e) { popup({ x: e.x, y: 1.05, z: e.z }, `${e.amount}!`, '#ff6a4a', Math.min(1.35, 0.8 + e.amount / 1500), 0.6); },
    build(e) {
      const at = { x: pads[e.pad][0], y: 0.15, z: pads[e.pad][1] };
      const c = new Color(RARITY[e.rarity].color).getHex();
      wave(at, 0.95, c, 0.5); rune(at, 0.75, c, 0.8); sparks(12, at, c, { speed: 1.3, up: 3.2, life: 0.6 }); smoke(4, at, 0xc8bca8, 0.32);
      if (e.rarity === 'gold' || e.rarity === 'red') { beam({ ...at, y: 6 }, at, c, e.rarity === 'red' ? 1.5 : 1, 0.75); wave(at, 1.7, c, 0.8); sparks(20, at, c, { speed: 2.4, up: 5, life: 0.9, size: 0.3 }); }
    },
    upgrade(e) { // 变身：光柱、旋转上升的光点；满级再加一轮
      const at = { x: pads[e.pad][0], y: 0.2, z: pads[e.pad][1] };
      const c = new Color(RARITY[UNITS[e.unit].rarity].color).getHex();
      const saint = e.top && e.unit === 'thief';
      wave(at, 1, 0xffd84a, 0.5); rune(at, 0.75, 0xffc83a, 0.7); flash({ ...at, y: 0.7 }, 0xfff0c0, 2.2, 0.32);
      beam({ ...at, y: 4 }, at, 0xffd84a, e.top ? 1.3 : 0.75, e.top ? 0.75 : 0.45);
      for (let i = 0; i < 18; i++) { const a = (i / 18) * 12.6; add('glow', { x: at.x + Math.cos(a) * 0.45, y: 0.1 + i * 0.02, z: at.z + Math.sin(a) * 0.45, vy: 2 + i * 0.05, life: 0.65, size: 0.24, color: 0xffd84a }); }
      if (e.top) {
        wave(at, 1.7, c, 0.75); wave(at, 2.5, 0xffe9a0, 1); rune(at, 1.25, c, 1.1);
        sparks(26, at, c, { speed: 2.4, up: 5.4, life: 0.95, size: 0.3 });
        finish[FINISH[e.unit]]({ ...at, y: 0.4 });
        if (saint) { debris(26, { ...at, y: 1 }, 0, { bit: 'coin', size: 0.24, speed: 2.4, up: 6.5, last: 2 }); beam({ ...at, y: 6 }, at, 0xa04aff, 2, 0.9); }
      }
      popup(over(e.pad), UNITS[e.unit].names ? nameAt(e.unit, e.level) : e.top ? '满级！' : `${e.level + 1} 级`, e.top ? '#ff9f1c' : '#ffe27a', e.top ? 1.4 : 1, e.top ? 1.3 : 0.9);
    },
    fusing(e) { // 三圣归一：另外两个化成金光飞过来
      if (isHidden(e.unit)) { special.handlers.fusing(e); return; }
      const to = { ...muzzle(e.pad), y: 0.9 };
      for (const pad of [e.pad, ...e.from]) { const at = { x: pads[pad][0], y: 0.2, z: pads[pad][1] }; rune(at, 0.85, 0xffc83a, 1); beam({ ...at, y: 5 }, at, 0xffd84a, 0.9, 0.8); }
      for (const pad of e.from) {
        const at = muzzle(pad);
        for (let i = 0; i < 26; i++) add('glow', { x: at.x + rand(-0.35, 0.35), y: rand(0.2, 1.3), z: at.z + rand(-0.25, 0.25), to, life: rand(0.5, 0.95), size: rand(0.24, 0.5), color: i % 3 ? 0xffc83a : e.level === HONOR.level ? 0x4affc0 : 0xb04aff });
      }
      if (e.level === HONOR.level) { // 三个石台之间连起金光，盗神脚下的光圈越收越紧
        for (const pad of e.from) { const p = { x: pads[pad][0], y: 0.5, z: pads[pad][1] }; beam(p, to, 0xffe08a, 0.5, 0.75); beam(p, to, 0x4affc0, 0.24, 0.8, null); }
        rune({ ...to, y: 0.16 }, 1.9, 0x4affc0, 0.9);
      }
    },
    fuse(e) {
      if (isHidden(e.unit)) { special.handlers.fuse(e); return; }
      const at = { x: pads[e.pad][0], y: 0.2, z: pads[e.pad][1] };
      for (const pad of e.from) { const p = { x: pads[pad][0], y: 0.4, z: pads[pad][1] }; smoke(5, p, 0xf0dca0, 0.45); sparks(12, p, 0xffc83a, { up: 3.4 }); debris(5, p, 0, { bit: 'coin', size: 0.18, up: 4 }); }
      flash({ ...at, y: 0.9 }, 0xfff0c0, 3.6, 0.45);
      beam({ ...at, y: 7 }, at, 0xffc83a, 2.6, 1.1); beam({ ...at, y: 7 }, at, 0xff4a6a, 1.3, 1.3, null);
      for (const [r, c, life] of [[1.2, 0xffd84a, 0.5], [2.4, 0xff5a7a, 0.8], [3.8, 0xffe9a0, 1.1]]) wave(at, r, c, life);
      rune(at, 1, 0xffc83a, 1.2); rune({ ...at, y: 0.18 }, 1.7, 0xff5a7a, 1.4);
      sparks(40, { ...at, y: 0.8 }, 0xffe27a, { speed: 3.2, up: 6, life: 1.1, size: 0.32 });
      debris(34, { ...at, y: 1 }, 0, { bit: 'coin', size: 0.26, speed: 3, up: 7, last: 2.2 });
      if (e.level === HONOR.level) { // 盗亦有道：光柱更粗，再下一阵金币雨，场上每个单位都分到一束光
        beam({ ...at, y: 9 }, at, 0xffffff, 1.7, 1.5); beam({ ...at, y: 9 }, at, 0x4affc0, 3.4, 1.2, null);
        wave(at, 5.6, 0x4affc0, 1.3); wave(at, 7.5, 0xffd84a, 1.6);
        rune({ ...at, y: 0.2 }, 2.5, 0x4affc0, 1.8);
        for (let i = 0; i < 26; i++) debris(1, { x: at.x + rand(-2.6, 2.6), y: rand(3, 6), z: at.z + rand(-2.2, 2.2) }, 0, { bit: 'coin', size: 0.24, speed: 0.4, up: 0.5, last: 2.4 });
        towers.forEach((t, i) => {
          if (!t || i === e.pad) return;
          const p = { x: pads[i][0], y: 0.18, z: pads[i][1] };
          beam({ ...p, y: 3.4 }, p, 0xffd84a, 0.8, 1); wave(p, 1.1, 0x4affc0, 0.9); sparks(6, { ...p, y: 0.5 }, 0xffe27a, { up: 3, size: 0.2 });
        });
      }
      popup(over(e.pad), nameAt(e.unit, e.level), e.level === HONOR.level ? '#ffe9a0' : '#ff9f1c', 1.7, 1.6);
    },
    move(e) { // 原地一团烟，落地一圈光
      const [from, to] = [e.from, e.pad].map((i) => ({ x: pads[i][0], y: 0.2, z: pads[i][1] }));
      smoke(5, from, 0xd8d0c0, 0.4);
      wave(to, 1, 0x7ec4ff, 0.55); rune(to, 0.75, 0x7ec4ff, 0.8);
      for (let i = 0; i < 8; i++) add('glow', { x: from.x + rand(-0.2, 0.2), y: rand(0.3, 1), z: from.z + rand(-0.2, 0.2), to: { ...to, y: 0.6 }, life: rand(0.3, 0.45), size: 0.26, color: 0x9fd8ff });
      tally[e.pad] = null; // 金币数字从新位置重新累计
    },
    sell(e) { const at = { x: pads[e.pad][0], y: 0.4, z: pads[e.pad][1] }; smoke(7, at, 0xd8d0c0, 0.45); sparks(10, at, 0xffc83a, { up: 3 }); },
    cast(e) {
      const at = muzzle(e.pad);
      const { rarity, factions } = UNITS[e.unit];
      const tones = tonesOf(e.unit);
      const [c] = tones;
      const last = tones[factions.length - 1]; // 隐藏卡有两种颜色，外圈用第二种
      rune({ ...at, y: 0.2 }, 0.8, c, 0.9);
      flash(at, c, 1.7, 0.35);
      sparks(10, at, c, { speed: 1, up: 2.8, gravity: 1, life: 0.6 });
      if (maxed(towers[e.pad])) { rune({ ...at, y: 0.22 }, 1.25, last, 1.1); wave({ ...at, y: 0.2 }, 1.5, last, 0.6); beam({ ...at, y: 4.5 }, { ...at, y: 0.2 }, c, 0.9, 0.5); }
      popup(over(e.pad, 0.45), e.name, RARITY[rarity].color, 1.12, 1);
    },
    synergy(e) { const c = new Color(SYNERGIES[e.tag].color).getHex(); towers.forEach((t, i) => { if (!t) return; const u = UNITS[t.type]; if (u.factions.includes(e.tag) || u.roles.includes(e.tag)) { const at = { x: pads[i][0], y: 0.18, z: pads[i][1] }; wave(at, 1.1, c, 0.7); beam({ ...at, y: 2.6 }, at, c, 0.7, 0.6); } }); },
  };

  for (const type of ['charge', 'blink', 'trample', 'bind', 'seed', 'grow']) HANDLERS[type] = special.handlers[type];

  // ---- 每帧 ----
  function place(o, dt) {
    const k = o.once ? 0 : o.t / o.life;
    if (o.a) { // 光束：一张对着镜头的长条
      D.set(o.b.x - o.a.x, o.b.y - o.a.y, o.b.z - o.a.z);
      const len = D.length() || 0.001;
      D.divideScalar(len);
      P.set((o.a.x + o.b.x) / 2, (o.a.y + o.b.y) / 2, (o.a.z + o.b.z) / 2);
      V.copy(camera.position).sub(P).normalize();
      const up = S.crossVectors(V, D).normalize();
      V.crossVectors(D, up);
      M.makeBasis(D, up, V);
      M.scale(S.set(len, o.size * (1 - k * 0.6), 1)).setPosition(P);
      C.copy(toneOf(o.color)).multiplyScalar((1 - k * k) * (o.fade ?? 1));
      return;
    }
    if (o.to) {
      const q = k * k;
      P.set(o.x + (o.to.x - o.x) * q, o.y + (o.to.y - o.y) * q + Math.sin(q * Math.PI) * 0.6, o.z + (o.to.z - o.z) * q);
    } else {
      o.vy -= o.g * dt;
      o.x += o.vx * dt; o.y = Math.max(0.06, o.y + o.vy * dt); o.z += o.vz * dt;
      P.set(o.x, o.y, o.z);
    }
    o.turn += o.spin * dt;
    Q.copy(o.flat ? FLAT : camera.quaternion);
    if (o.turn) Q.multiply(R.setFromAxisAngle(Z, o.turn));
    const grown = o.from !== undefined ? o.from + (1 - o.from) * Math.sqrt(k) : 1 + (o.grow - 1) * k;
    M.compose(P, Q, S.setScalar(Math.max(0.001, o.size * grown)));
    C.copy(toneOf(o.color)).multiplyScalar((o.hold ? Math.min(1, (1 - k) * 2.5) : 1 - k * k) * (o.fade ?? 1));
  }

  function drawPools(dt) {
    for (const p of Object.values(pools)) {
      const { mesh, items } = p;
      let n = 0;
      for (const o of items) {
        if (o.once) { if (o.seen) continue; o.seen = true; } else { o.t += dt; if (o.t >= o.life) continue; } // once：只画这一帧，每帧重新放
        place(o, dt);
        if (p === pools.puff) C.copy(toneOf(o.color));
        M.toArray(mesh.instanceMatrix.array, n * 16);
        C.toArray(mesh.instanceColor.array, n * 3);
        items[n++] = o;
      }
      items.length = n;
      mesh.count = n;
      mesh.visible = n > 0;
      if (n) { flush(mesh.instanceMatrix, n); flush(mesh.instanceColor, n); }
    }
  }

  // 盗神翅膀上的流光：光带从翅根沿上缘跑到翅尖，跑到头甩出去；羽尖不断掉金粉。pose 和传给 Batch.push 的一样
  const EDGE = [[0, 0.03], [0.15, 0.22], [0.33, 0.3], [0.48, 0.28], [0.64, 0.27], [0.82, 0.34]]; // 比翅膀上缘高一点，光才衬得出来；最后一点在翅尖外面
  const FEATHERS = Array.from({ length: 7 }, (_, i) => [0.62 - i * 0.07, 0.22 - i * 0.087]);
  function wings({ x, y, z, turn, scale, time }, dt) {
    const { p, size, amp, tilt } = GOD_WING;
    const [ct, st] = [Math.cos(turn), Math.sin(turn)];
    for (const side of [-1, 1]) {
      const flap = side * amp * Math.sin(time * 5);
      const [cf, sf] = [Math.cos(flap), Math.sin(flap)];
      const spot = ([u, v]) => { // 翅膀平面上的点 → 场上的位置，和模型里的摆放、扇动一致
        const [ax, ay] = [side * u * size * Math.cos(tilt), v * size];
        const lx = (side * p[0] + ax * cf - ay * sf) * scale;
        const ly = (BASE_HEIGHT + p[1] + ax * sf + ay * cf) * scale;
        const lz = (p[2] - u * size * Math.sin(tilt) + 0.07) * scale;
        return { x: x + lx * ct + lz * st, y: y + ly, z: z - lx * st + lz * ct };
      };
      const edge = (k) => { const f = Math.max(0, Math.min(1, k)) * (EDGE.length - 1); const i = Math.min(EDGE.length - 2, Math.floor(f)); const [a, b] = [EDGE[i], EDGE[i + 1]]; return spot([a[0] + (b[0] - a[0]) * (f - i), a[1] + (b[1] - a[1]) * (f - i)]); };
      const head = (time * 0.75 + (side > 0 ? 0 : 0.12)) % 1 * 1.35; // 超过 1 的一小段是尾巴在收
      ribbon((q) => edge(head - q * 0.6), 7, 0.24 * scale, 0xffa010, 0xfff0b0, head > 1 ? (1.35 - head) / 0.35 : 1);
      if (head < 1) {
        add('glow', { once: true, ...edge(head), size: 0.55 * scale, color: 0xffc83a });
        if (head + dt * 1.02 >= 1) sparks(6, edge(1), 0xffd84a, { speed: 0.9, up: 1.2, gravity: 1.5, size: 0.17, life: 0.6 }); // 跑到翅尖，甩出几点金星
      }
      add('glow', { once: true, ...spot([0.3, 0.06]), size: (1.05 + 0.12 * Math.sin(time * 3)) * scale, color: 0xff9a1a, fade: 0.2 }); // 翅膀周围一团暖光
      if (Math.random() < dt * 9 * thick) {
        const at = spot(FEATHERS[Math.floor(Math.random() * FEATHERS.length)]);
        add('glow', { ...at, vx: side * rand(0.1, 0.5) * ct, vz: -side * rand(0.1, 0.5) * st, vy: rand(-0.25, 0.2), g: 0.7, life: rand(0.5, 0.95), size: rand(0.1, 0.2), color: Math.random() > 0.35 ? 0xffc83a : 0xfff0b0, grow: 0.1 });
      }
    }
  }

  function drawShots(state, dt, clock) {
    for (const b of Object.values(solids)) b.begin();
    for (const b of Object.values(ghosts)) b.begin();
    for (const s of state.shots) {
      const def = SHOTS[s.look];
      if (!def) continue;
      const from = muzzle(s.pad);
      const top = maxed(s.by);
      const at = (q) => ({ x: from.x + (s.target.x - from.x) * q, y: from.y + (0.45 - from.y) * q + Math.sin(q * Math.PI) * def.arc, z: from.z + (s.target.z - from.z) * q });
      const k = Math.min(1, s.t / s.flight);
      const a = at(k);
      const b = at(Math.min(1.06, k + 0.06));
      const heading = Math.atan2(b.x - a.x, b.z - a.z);
      const fused = isFused(s.by);
      const honor = isHonor(s.by);
      const scale = RARITY_SCALE[UNITS[s.by.type].rarity] * SHOT_SIZE * (fused ? 1.45 : top ? 1.04 : 0.92 + 0.12 * (s.by.level / maxLevel(s.by.type)));
      solid(top ? `${s.look}+` : s.look, (m) => def.make(m, top)).push({ ...a, turn: heading + (def.spin ? clock * def.spin : 0), scale });
      // 光带：沿飞过的路往回画
      const back = Math.min(k, (top ? 0.22 : 0.16) / s.flight);
      const wobble = def.jag ? (p) => ({ x: p.x + rand(-def.jag, def.jag), y: p.y + rand(-def.jag, def.jag), z: p.z }) : (p) => p;
      const gap = Math.min(back, 0.05 / s.flight / SHOT_SIZE); // 光带从弹体身后开始，不盖住弹体
      const tail = (q) => at(k - gap - (back - gap) * q);
      const rich = top && !s.echo; // 连发的后几枚拖尾从简：盗神一次 15 枚，全画满手机吃不消
      ribbon((q) => wobble(tail(q)), rich ? 7 : 4, (top ? 0.24 : 0.13) * scale, def.trail[0], def.trail[1], 0.85);
      if (rich) {
        const [sx, sz] = [Math.cos(heading), -Math.sin(heading)];
        for (const phase of [0, Math.PI]) ribbon((q) => { const p = tail(q); const w = clock * 16 - q * 5 + phase; const r = 0.17 * (0.6 + q); return { x: p.x + sx * Math.cos(w) * r, y: p.y + Math.sin(w) * r, z: p.z + sz * Math.cos(w) * r }; }, 6, 0.09, honor ? (phase ? 0x4affc0 : 0xffffff) : fused ? 0xff3a5a : def.topTrail, null, 0.95);
      }
      add('glow', { once: true, ...a, size: (top ? 0.75 : 0.5) * scale, color: def.trail[0], fade: 0.32 });
      if (Math.random() < dt * (rich ? 46 : top ? 14 : 26)) add('glow', { x: a.x + rand(-0.06, 0.06), y: a.y + rand(-0.06, 0.06), z: a.z, life: 0.3, size: def.flame ? 0.4 : 0.18, color: top && Math.random() > 0.5 ? def.topTrail : def.trail[0], grow: 0.2, vy: def.flame ? 0.7 : -0.3 });
    }
    for (const d of state.drops) {
      const { bit, scale, spin, ribbon: [width, color, core], glow, path } = DROPS[d.look] || DROPS.meteor;
      const size = maxed(d.by) && d.look === 'meteor' ? 1.4 : 1;
      const k = 1 - d.t / d.delay;
      const a = path(d, k);
      if (d.look === 'sunfall' && !d.shown) { d.shown = true; rune({ x: d.x, y: 0.14, z: d.z }, d.radius, 0xffa01e, d.delay + 0.2); } // 先在地上照出一圈
      solid(bit, BITS[bit]).push({ ...a, turn: clock * spin, scale: scale * size });
      ribbon((q) => path(d, k + q * 0.42), 6, width * size, color, core, 1);
      for (let i = 0; i < 2; i++) add('glow', { x: a.x + rand(-0.1, 0.1), y: a.y + 0.1, z: a.z, vx: a.x > d.x ? 0.8 : -0.8, vy: 1.6, life: 0.32, size: rand(0.5, 0.95) * Math.max(0.7, Math.min(2, scale)), color: glow[i], grow: 0.15 });
    }
    chips = chips.filter((c) => { c.t += dt; return c.t < c.life; });
    for (const c of chips) {
      c.vy -= 9 * dt; c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt;
      if (c.y < 0.06) { c.y = 0.06; if (c.vy < -1) { c.vy *= -0.42; c.vx *= 0.6; c.vz *= 0.6; } else c.vy = 0; } // 落地弹一下
      solid(c.bit, BITS[c.bit]).push({ x: c.x, y: c.y, z: c.z, turn: c.t * 9, scale: c.size * (1 - (c.t / c.life) ** 3), tint: c.tint });
    }
    risers = risers.filter((c) => { c.t += dt; return c.t < c.life; });
    for (const c of risers) {
      if (c.t < 0) continue;
      const k = c.t / c.life;
      const move = c.drop ? Math.min(1, c.t / c.drop) ** 2 : 1 - (1 - k) ** 2;
      const size = c.stay ? c.size * Math.min(1, c.t * 5, (c.life - c.t) * 3) : c.size * (c.grow ? Math.min(1, k * 7) : 1) * (k > 0.65 ? (1 - k) / 0.35 : 1); // stay：长出来就一直立着，到点才缩回去
      solid(c.bit, BITS[c.bit]).push({ x: c.x, y: c.from + (c.to - c.from) * move, z: c.z, turn: c.turn, scale: Math.max(0.001, size), tint: c.tint });
    }
    special.draw(state, dt, clock);
    for (const b of Object.values(solids)) b.end();
    for (const b of Object.values(ghosts)) b.end();
  }

  function drawZones(state, dt) {
    for (const z of state.zones) {
      const fade = Math.min(1, (z.time - z.t) * 2);
      if (['blizzard', 'icethorn', 'volcano'].includes(z.look)) special.zone(z, dt, fade, field, state.enemies);
      else if (z.look === 'fire') { for (let n = dt * 26 * fade * Math.max(1, z.r ** 2); n > 0; n--) if (Math.random() < n) flameUp(z, z.r * 0.8, z.r > 1.2 ? 1.5 : 1.1); }
      else {
        if (!z.shown) { z.shown = true; add('rune', { x: z.x, y: 0.12, z: z.z, flat: true, life: z.time, size: z.r * 2.1, color: 0x3ac84a, spin: 0.5, hold: true }); add('circle', { x: z.x, y: 0.1, z: z.z, flat: true, life: z.time, size: z.r * 2, color: 0xa0ff5a, hold: true }); }
        if (Math.random() < dt * 11 * fade) { const a = rand(0, 6.28); const r = Math.sqrt(Math.random()) * z.r * 0.85; rise('vine', { x: z.x + Math.cos(a) * r, z: z.z + Math.sin(a) * r }, { size: rand(0.4, 0.72), grow: true, life: rand(0.8, 1.2) }); }
        if (maxed(z.by) && Math.random() < dt * 6 * fade) rise('bloom', { x: z.x + rand(-z.r, z.r) * 0.7, z: z.z + rand(-z.r, z.r) * 0.7 }, { from: 0.15, to: 1.2, size: 0.42, life: 0.9, turn: 0 });
        if (Math.random() < dt * 28 * fade) add('glow', { x: z.x + rand(-z.r, z.r) * 0.8, y: 0.1, z: z.z + rand(-z.r, z.r) * 0.8, vy: rand(0.5, 1.4), life: 0.7, size: rand(0.18, 0.36), color: Math.random() > 0.5 ? 0x8aff5a : 0xfff0a0 });
      }
    }
  }

  return {
    onEvent(e) { HANDLERS[e.type]?.(e); },
    streak: (at, dir, color) => beam(at, { x: at.x - dir.dx * 0.55, y: at.y, z: at.z - dir.dz * 0.55 }, color, 0.16, 0.22), // 跑得快的怪身后的风线
    sparkle: (at, color, size = 0.2) => add('glow', { ...at, vy: rand(0.3, 0.9), life: rand(0.4, 0.8), size, color }),
    // 提前建好某个单位要用的弹体，免得第一次开火时卡一下
    prepare(id, top) {
      for (const look of UNITS[id].shots || [UNITS[id].shot]) { const def = SHOTS[look]; if (def) solid(top ? `${look}+` : look, (m) => def.make(m, top)); }
      if (isHidden(id)) special.prepare(id);
    },
    label(list) { labels = list; },
    wings,
    halo: special.halo,
    thin(k) { thick = k; },
    // 持续显示的圈：选中单位的射程
    range(at, radius) { rangeOf = at && { ...at, radius }; },
    update(dt, state, clock, calm = dt) {
      towers = state.towers;
      drawZones(state, dt);
      drawShots(state, dt, clock);
      if (rangeOf && !pools.circle.items.some((o) => o.range)) add('circle', { range: true, life: 1e9 });
      pools.circle.items = pools.circle.items.filter((o) => !o.range || rangeOf);
      for (const o of pools.circle.items) if (o.range) Object.assign(o, { x: rangeOf.x, y: 0.11, z: rangeOf.z, flat: true, size: rangeOf.radius * 2.08, color: 0xffe9a0 });
      drawPools(dt);
      drawTexts(Math.min(dt, calm));
    },
    setPads(list) { pads = list; measure(); },
    clear() {
      for (const p of Object.values(pools)) p.items = [];
      chips = [];
      risers = [];
      special.clear();
      texts = [];
      labels = [];
    },
  };
}
