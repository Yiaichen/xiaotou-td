// 每个音效怎么合成：名字 → [说明, 秒数, 做法]。改完运行 npm run sounds 重新生成 assets/audio。
// 带音高的声音都用 C 大调五声音阶，同时响起来也不会打架。
import { note } from './synth.mjs';

// ---- 常用零件 ----
const thump = (s, { at = 0, f = [210, 62], d = 0.16, gain = 1 } = {}) => s
  .tone({ at, d, f, gain, bend: 0.5, decay: 2 })
  .noise({ at, d: d * 0.4, f: [1400, 420], type: 'low', gain: gain * 0.9 });
const whoosh = (s, { at = 0, d = 0.16, f = [900, 3200], gain = 1, q = 1.4 } = {}) => s
  .noise({ at, d, f, q, gain, attack: d * 0.4, decay: 1.8 });
const ting = (s, { at = 0, f = 2600, d = 0.22, gain = 1 } = {}) => s
  .bell({ at, d, f, gain, parts: [1, 1.48, 2.76, 4.1] })
  .noise({ at, d: 0.012, f: 7000, gain: gain * 0.5 });
const coins = (s, n, { at = 0, over = 0.4, gain = 0.5 } = {}) => {
  for (let i = 0; i < n; i++) ting(s, { at: at + (i / n) * over + s.rand(0, 0.02), f: note(['C7', 'E7', 'G7', 'A7', 'D7'][i % 5]) * s.rand(0.99, 1.01), d: s.rand(0.14, 0.26), gain: gain * s.rand(0.6, 1) });
  return s;
};
const crackle = (s, n, { at = 0, over = 0.2, f = [2200, 7000], gain = 0.6 } = {}) => {
  for (let i = 0; i < n; i++) s.noise({ at: at + s.rand(0, over), d: s.rand(0.004, 0.022), f: s.rand(...f), q: 2, gain: gain * s.rand(0.4, 1) });
  return s;
};
const spark = (s, { at = 0, d = 0.14, f = 150, gain = 0.7 } = {}) => {
  let hold = 1;
  let left = 0;
  s.tone({ at, d, wave: 'saw', gain, decay: 1.6, f: () => { if (left-- <= 0) { hold = s.rand(0.6, 2.2); left = Math.round(s.rand(60, 420)); } return f * hold; } });
  return crackle(s, Math.round(d * 90), { at, over: d * 0.8, gain });
};
// 手机喇叭放不出低音，所以爆炸除了低频，还要有一层 500～1000 Hz 的“轰”
const boom = (s, { at = 0, d = 0.5, f = [150, 42], gain = 1, bright = 1800 } = {}) => s.layer(gain, (l) => l
  .tone({ d: d * 0.8, f, bend: 0.45, gain: 0.5, decay: 1.8 })
  .noise({ d, f: [bright, 160], type: 'low', q: 0.9, gain: 1.1, decay: 2.6, bend: 0.6 })
  .noise({ d: d * 0.8, f: [bright * 0.55, 380], q: 0.8, gain: 1.5, decay: 2.4, bend: 0.7 })
  .noise({ d: 0.05, f: 2400, gain: 0.8 })
  .drive(2.6).filter('high', 90, 0.7), at);
const flame = (s, { at = 0, d = 0.35, f = [500, 1500], gain = 1 } = {}) => s
  .noise({ at, d, f, q: 0.7, gain, attack: d * 0.25, decay: 1.7 })
  .noise({ at, d, f: [260, 420], q: 0.8, gain: gain * 1.1, attack: d * 0.2, decay: 1.6 });
const frost = (s, n, { at = 0, over = 0.2, gain = 0.4, high = 1, d = [0.12, 0.35] } = {}) => {
  const scale = ['C6', 'D6', 'E6', 'G6', 'A6', 'C7', 'D7', 'E7', 'G7'].map(note);
  for (let i = 0; i < n; i++) s.bell({ at: at + s.rand(0, over), d: s.rand(...d), f: scale[Math.floor(s.rand(0, scale.length))] * high, gain: gain * s.rand(0.4, 1), parts: [1, 2.41, 3.9] });
  return s;
};
const brass = (s, list, { gain = 1, bright = 2600 } = {}) => { // list：[开始, 时长, 音名]
  for (const [at, d, name] of list) {
    s.layer(gain, (l) => {
      for (const cents of [0.996, 1.004]) l.tone({ d, f: note(name) * cents, wave: 'saw', gain: 0.5, attack: 0.025, hold: d * 0.55, decay: 1.4, vib: [5.5, 0.004] });
      l.filter('low', (x) => 500 + bright * Math.min(1, x * l.out.length / (0.05 * 44100)) * (1 - x * 0.4), 0.9);
    }, at);
  }
  return s;
};
const choir = (s, names, { at = 0, d = 1, gain = 0.4, vowel = 'a', to } = {}) => {
  names.forEach((n, i) => s.voice({ at: at + i * 0.012, d, f: note(n) * (1 + i * 0.002), vowel, to, breath: 0.05, gain, attack: d * 0.18, hold: d * 0.3, vib: [5 + i * 0.3, 0.006] }));
  return s;
};
const harp = (s, names, { at = 0, step = 0.06, d = 0.6, gain = 0.6 } = {}) => {
  names.forEach((n, i) => s.tone({ at: at + i * step, d, f: note(n), wave: 'tri', gain, decay: 3 }).tone({ at: at + i * step, d: d * 0.5, f: note(n) * 2, gain: gain * 0.4, decay: 3 }));
  return s;
};
const drum = (s, { at = 0, gain = 1, f = [130, 70], d = 0.32 } = {}) => s
  .tone({ at, d, f, bend: 0.4, gain, decay: 2.2 })
  .tone({ at, d: d * 0.5, f: [f[0] * 2.3, f[1] * 2.2], bend: 0.4, gain: gain * 0.5 })
  .noise({ at, d: 0.05, f: [1500, 500], type: 'low', gain: gain * 1.1 });
const knock = (s, { at = 0, f = 620, gain = 1 } = {}) => s
  .tone({ at, d: 0.07, f: [f * 1.25, f], gain, decay: 3 })
  .noise({ at, d: 0.018, f: 2600, gain: gain * 0.6 });

export const RECIPES = {
  // ---- 界面 ----
  tap: ['点选', 0.09, (s) => knock(s, { f: 880 })],
  no: ['不能这样做', 0.26, (s) => s.layer(1, (l) => l.tone({ d: 0.1, f: 196, wave: 'square' }).tone({ at: 0.12, d: 0.13, f: 156, wave: 'square' }).filter('low', 1300))],
  'build-white': ['白卡上阵', 0.4, (s) => { thump(s); s.bell({ at: 0.03, d: 0.35, f: note('G5'), gain: 0.4, parts: [1, 2, 3.01] }); }],
  'build-blue': ['蓝卡上阵', 0.6, (s) => { thump(s, { f: [190, 56] }); harp(s, ['G5', 'C6'], { at: 0.03, step: 0.08, d: 0.45, gain: 0.45 }); s.room(0.5, 0.15); }],
  'build-gold': ['金卡上阵', 1, (s) => { thump(s, { f: [180, 50], d: 0.22, gain: 1.2 }); harp(s, ['C5', 'E5', 'G5', 'C6'], { at: 0.03, step: 0.065, d: 0.6, gain: 0.45 }); frost(s, 7, { at: 0.25, over: 0.35, gain: 0.16 }); s.room(0.9, 0.25); }],
  'build-red': ['红卡上阵', 1.5, (s) => { boom(s, { d: 0.6, gain: 0.7 }); brass(s, [[0.05, 0.16, 'G4'], [0.2, 0.16, 'C5'], [0.35, 0.8, 'E5'], [0.35, 0.8, 'G5']], { gain: 0.42 }); frost(s, 10, { at: 0.4, over: 0.5, gain: 0.14 }); s.room(1.1, 0.25); }],
  upgrade: ['升级', 0.7, (s) => { harp(s, ['C5', 'E5', 'G5', 'C6', 'E6'], { step: 0.055, d: 0.42, gain: 0.55 }); whoosh(s, { d: 0.3, f: [1200, 5200], gain: 0.25 }); s.room(0.6, 0.18); }],
  'upgrade-top': ['升到满级', 1.5, (s) => { whoosh(s, { d: 0.4, f: [500, 5600], gain: 0.5 }); harp(s, ['C5', 'E5', 'G5', 'C6', 'E6', 'G6'], { step: 0.05, d: 0.6, gain: 0.42 }); brass(s, [[0.3, 0.7, 'C5'], [0.3, 0.7, 'G5'], [0.3, 0.7, 'E5']], { gain: 0.34 }); drum(s, { at: 0.3, gain: 0.9 }); frost(s, 10, { at: 0.4, over: 0.6, gain: 0.14 }); s.room(1.1, 0.25); }],
  'upgrade-saint': ['盗圣现世', 2, (s) => { whoosh(s, { d: 0.5, f: [400, 6000], gain: 0.55 }); brass(s, [[0.2, 0.14, 'G4'], [0.34, 0.14, 'C5'], [0.48, 1, 'E5'], [0.48, 1, 'G5'], [0.48, 1, 'C5']], { gain: 0.38 }); drum(s, { at: 0.2, gain: 0.7 }); drum(s, { at: 0.48, gain: 1.1 }); choir(s, ['C5', 'G5'], { at: 0.48, d: 1.1, gain: 0.2 }); coins(s, 16, { at: 0.55, over: 0.95, gain: 0.4 }); s.room(1.3, 0.25); }],
  sell: ['卖出', 0.6, (s) => { whoosh(s, { d: 0.18, f: [1600, 500], gain: 0.7 }); coins(s, 5, { at: 0.08, over: 0.26, gain: 0.5 }); }],
  refresh: ['换一手卡', 0.5, (s) => { for (let i = 0; i < 6; i++) s.noise({ at: i * 0.048, d: 0.05, f: [5200 - i * 260, 1700], q: 1.1, gain: 0.9, decay: 3 }).tone({ at: i * 0.048, d: 0.03, f: 420 + i * 40, wave: 'tri', gain: 0.35 }); knock(s, { at: 0.32, f: 700, gain: 0.7 }); }],
  pop: ['人口 +1', 0.45, (s) => { for (const [i, n] of ['C5', 'G5'].entries()) s.tone({ at: i * 0.1, d: 0.3, f: note(n), gain: 0.8, decay: 3.4 }).tone({ at: i * 0.1, d: 0.1, f: note(n) * 4, gain: 0.25, decay: 3 }); s.tone({ d: 0.08, f: [300, 900], gain: 0.5 }); }],
  synergy: ['羁绊激活', 1.3, (s) => { choir(s, ['C4', 'G4', 'E5'], { d: 1, gain: 0.32, vowel: 'o', to: 'a' }); harp(s, ['C5', 'G5', 'C6', 'E6', 'G6'], { step: 0.07, d: 0.7, gain: 0.35 }); whoosh(s, { d: 0.45, f: [500, 4200], gain: 0.25 }); s.room(1.2, 0.3); }],

  // ---- 金币和怪物 ----
  steal: ['偷到金币', 0.2, (s) => { ting(s, { f: note('E7'), d: 0.18 }); ting(s, { at: 0.035, f: note('A7'), d: 0.15, gain: 0.55 }); }],
  'steal-twice': ['偷到双倍', 0.4, (s) => coins(s, 4, { over: 0.16, gain: 0.8 })],
  'die-grunt': ['地精倒下', 0.24, (s) => { s.voice({ d: 0.2, f: [420, 170], vowel: 'a', to: 'o', size: 0.75, breath: 0.35 }); thump(s, { at: 0.08, d: 0.1, gain: 0.35 }); }],
  'die-imp': ['火苗怪倒下', 0.17, (s) => s.voice({ d: 0.15, f: [900, 420], vowel: 'i', to: 'e', size: 0.7, breath: 0.25 })],
  'die-wolf': ['野狼倒下', 0.28, (s) => s.voice({ d: 0.26, f: (x) => 480 + 420 * Math.sin(Math.min(1, x * 1.5) * Math.PI), vowel: 'u', to: 'i', size: 0.85, breath: 0.3 })],
  'die-knight': ['铁甲兵倒下', 0.36, (s) => { s.bell({ d: 0.22, f: 760, gain: 0.7, parts: [1, 1.62, 2.4, 3.7] }).bell({ at: 0.07, d: 0.26, f: 540, gain: 0.6, parts: [1, 1.71, 2.9] }); s.noise({ d: 0.1, f: 3200, gain: 0.6 }); thump(s, { at: 0.06, gain: 0.5 }); }],
  'die-ogre': ['大块头倒下', 0.5, (s) => { s.voice({ d: 0.36, f: [150, 80], vowel: 'o', to: 'u', size: 1.25, breath: 0.45, rough: 0.8 }); thump(s, { at: 0.2, f: [140, 48], d: 0.26, gain: 0.8 }); }],
  'die-warlord': ['绿皮头领倒下', 1.1, (s) => { s.voice({ d: 0.7, f: [190, 70], vowel: 'a', to: 'o', size: 1.2, breath: 0.5, rough: 1.2 }); boom(s, { at: 0.38, d: 0.55, gain: 0.8 }); coins(s, 9, { at: 0.42, over: 0.45, gain: 0.28 }); s.room(0.9, 0.2); }],
  'die-boss': ['怪兽大王倒下', 2.2, (s) => { s.voice({ d: 1.3, f: [170, 42], vowel: 'a', to: 'u', size: 1.4, breath: 0.6, rough: 1.4 }); for (const [i, at] of [0.35, 0.7, 1.1].entries()) boom(s, { at, d: 0.7 + i * 0.12, gain: 0.7 + i * 0.12 }); frost(s, 14, { at: 1.1, over: 0.6, gain: 0.12 }); s.room(1.6, 0.3); }],
  crit: ['暴击', 0.16, (s) => { s.noise({ d: 0.06, f: [5200, 1600], q: 0.8 }); s.tone({ d: 0.13, f: [1500, 420], wave: 'saw', gain: 0.5, bend: 0.5 }); thump(s, { d: 0.1, gain: 0.6 }); }],
  leak: ['宝库被闯', 0.85, (s) => { thump(s, { f: [160, 46], d: 0.26, gain: 1.1 }); for (const at of [0.02, 0.24, 0.46]) s.bell({ at, d: 0.34, f: note('A4') * 2, gain: 0.45, parts: [1, 1.19, 2.7, 4.2] }); s.room(0.6, 0.18); }],

  // ---- 局势 ----
  wave: ['新一波', 1.35, (s) => { drum(s, { gain: 0.9 }); drum(s, { at: 0.2, gain: 0.7 }); brass(s, [[0.4, 0.85, 'C4'], [0.4, 0.85, 'G4']], { gain: 0.5, bright: 1500 }); drum(s, { at: 0.4, gain: 1 }); s.room(1, 0.25); }],
  'boss-warlord': ['绿皮头领登场', 1.5, (s) => { s.layer(1, (l) => l.voice({ d: 1.15, f: (x) => 95 + 60 * Math.sin(x * Math.PI), vowel: 'o', to: 'a', size: 1.25, breath: 0.7, rough: 1.4, attack: 0.1, hold: 0.4 }).drive(2)); drum(s, { gain: 0.7, f: [110, 55] }); drum(s, { at: 0.95, gain: 0.7, f: [110, 55] }); s.room(1.1, 0.25); }],
  'boss-boss': ['怪兽大王登场', 2.8, (s) => { s.layer(1, (l) => l.voice({ at: 0.35, d: 2, f: (x) => 58 + 50 * Math.sin(x * Math.PI), vowel: 'u', to: 'a', size: 1.45, breath: 0.9, rough: 1.8, attack: 0.25, hold: 0.8 }).drive(2.6)); s.bell({ d: 2.4, f: 98, gain: 0.8, parts: [1, 1.52, 2.33, 3.1, 4.4, 5.9], soft: 0.35 }); drum(s, { gain: 0.9, f: [95, 45], d: 0.5 }); s.room(1.9, 0.35); }],
  'relic-offer': ['宝箱出现', 1.3, (s) => { knock(s, { f: 300, gain: 0.7 }); harp(s, ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'E6'], { at: 0.05, step: 0.075, d: 0.6, gain: 0.45 }); frost(s, 8, { at: 0.45, over: 0.4, gain: 0.14 }); s.room(1.1, 0.3); }],
  relic: ['打开宝箱', 1.2, (s) => { knock(s, { f: 340 }); s.layer(0.5, (l) => l.tone({ d: 0.2, f: [190, 330], wave: 'saw', vib: [31, 0.12] }).filter('band', 900, 1.5), 0.05); harp(s, ['C6', 'E6', 'G6'], { at: 0.24, step: 0.02, d: 0.85, gain: 0.45 }); coins(s, 7, { at: 0.26, over: 0.45, gain: 0.28 }); s.room(1, 0.25); }],
  win: ['守住了', 3, (s) => { brass(s, [[0, 0.17, 'G4'], [0.16, 0.17, 'C5'], [0.32, 0.17, 'E5'], [0.48, 0.42, 'G5'], [0.94, 0.17, 'E5'], [1.1, 1.4, 'G5'], [1.1, 1.4, 'C5'], [1.1, 1.4, 'E5'], [1.1, 1.4, 'C4']], { gain: 0.36 }); for (const at of [0, 0.48, 1.1]) drum(s, { at, gain: 0.6 }); frost(s, 18, { at: 1.1, over: 1, gain: 0.12 }); coins(s, 12, { at: 1.2, over: 1, gain: 0.14 }); s.room(1.5, 0.28); }],
  lose: ['宝库被搬空', 2.4, (s) => { brass(s, [[0, 0.4, 'E4'], [0.4, 0.4, 'D4'], [0.8, 1.3, 'C4'], [0.8, 1.3, 'G3'], [0.8, 1.3, 'D#4']], { gain: 0.5, bright: 1000 }); drum(s, { at: 0.8, f: [100, 45], d: 0.6, gain: 0.9 }); s.room(1.6, 0.3); }],

  // ---- 普通攻击：出手 ----
  'fire-dagger': ['飞刀', 0.13, (s) => { whoosh(s, { d: 0.12, f: [2400, 6200] }); s.bell({ d: 0.08, f: 3300, gain: 0.25 }); }],
  'fire-arrow': ['弓箭', 0.2, (s) => { s.pluck({ d: 0.18, f: 196, gain: 1.2, damp: 0.8, ring: 0.985 }); whoosh(s, { at: 0.01, d: 0.12, f: [1800, 3800], gain: 0.7 }); }],
  'fire-gem': ['弹出宝石', 0.22, (s) => { s.bell({ d: 0.2, f: note('A6'), gain: 0.75, parts: [1, 2.02, 3.4] }); s.bell({ at: 0.03, d: 0.16, f: note('E7'), gain: 0.4, parts: [1, 2.3] }); whoosh(s, { d: 0.09, f: [1400, 4200], gain: 0.35 }); }],
  'fire-coin': ['抛金币', 0.2, (s) => { ting(s, { f: note('D7'), d: 0.18, gain: 0.8 }); whoosh(s, { d: 0.08, gain: 0.3 }); }],
  'fire-slash': ['挥砍', 0.17, (s) => { whoosh(s, { d: 0.16, f: [700, 3400], gain: 1.1 }); s.noise({ at: 0.05, d: 0.07, f: 6000, q: 1.5, gain: 0.3 }); }],
  'fire-holy': ['圣光', 0.32, (s) => { s.bell({ d: 0.3, f: note('E6'), gain: 0.6, parts: [1, 2, 3], attack: 0.01 }).bell({ at: 0.03, d: 0.28, f: note('G6'), gain: 0.45, parts: [1, 2], attack: 0.01 }); }],
  'fire-snow': ['雪球', 0.17, (s) => { s.noise({ d: 0.09, f: [1500, 500], q: 0.8 }); whoosh(s, { at: 0.03, d: 0.12, f: [600, 1500], gain: 0.8 }); }],
  'fire-ice': ['冰锥', 0.24, (s) => { frost(s, 3, { over: 0.03, gain: 0.7, d: [0.1, 0.2] }); whoosh(s, { d: 0.13, f: [3000, 7000], gain: 0.5 }); }],
  'fire-bottle': ['扔瓶子', 0.17, (s) => { whoosh(s, { d: 0.15, f: [600, 1900] }); s.tone({ at: 0.02, d: 0.08, f: [520, 760], gain: 0.3 }); }],
  'fire-fire': ['火弹', 0.27, (s) => flame(s, { d: 0.25, f: [500, 2100] })],
  'fire-zap': ['电击', 0.15, (s) => spark(s, { d: 0.13, f: 210 })],
  'fire-venom': ['药水', 0.2, (s) => { s.tone({ d: 0.09, f: [240, 620], gain: 0.9 }).tone({ at: 0.07, d: 0.11, f: [300, 820], gain: 0.8 }); s.noise({ d: 0.14, f: [900, 1700], q: 1.5, gain: 0.35 }); }],
  'fire-petal': ['花瓣', 0.42, (s) => { harp(s, ['E6', 'A6', 'C7'], { step: 0.035, d: 0.26, gain: 0.5 }); whoosh(s, { d: 0.2, f: [1800, 4600], gain: 0.45 }); }],
  'fire-thorn': ['带刺的种子', 0.3, (s) => { knock(s, { f: 360, gain: 0.8 }); whoosh(s, { at: 0.02, d: 0.22, f: [700, 2400], gain: 0.8 }); s.pluck({ d: 0.24, f: 147, gain: 0.7, damp: 0.7, ring: 0.985 }); }],

  // ---- 普通攻击：命中 ----
  'hit-blade': ['剑击中', 0.09, (s) => { s.noise({ d: 0.05, f: [4200, 1300], q: 0.8 }); s.tone({ d: 0.07, f: [380, 140], gain: 0.7 }); }],
  'hit-arrow': ['射中', 0.09, (s) => { s.tone({ d: 0.08, f: [330, 150], gain: 1, bend: 0.5 }); s.noise({ d: 0.03, f: 2200 }); }],
  'hit-magic': ['法术命中', 0.16, (s) => { s.tone({ d: 0.14, f: [900, 420], gain: 0.7, fm: [1.5, 1.2] }); s.noise({ d: 0.09, f: [2600, 900], gain: 0.5 }); }],
  'hit-ice': ['冰锥命中', 0.17, (s) => { s.noise({ d: 0.04, f: 5200, gain: 0.8 }); frost(s, 3, { over: 0.03, gain: 0.45, high: 1.1, d: [0.07, 0.14] }); }],
  'hit-zap': ['电中', 0.1, (s) => crackle(s, 9, { over: 0.07, gain: 1 })],
  'hit-coin': ['金币砸中', 0.13, (s) => { ting(s, { f: note('G7'), d: 0.11 }); s.tone({ d: 0.05, f: [420, 200], gain: 0.5 }); }],

  // ---- 爆炸 ----
  'blast-big': ['火球、陨石落地', 0.95, (s) => { boom(s, { d: 0.75, f: [130, 36], bright: 2600, gain: 1.1 }); flame(s, { at: 0.06, d: 0.6, f: [900, 350], gain: 0.5 }); crackle(s, 14, { at: 0.12, over: 0.55, f: [900, 3000], gain: 0.4 }); s.room(0.7, 0.18); }],
  'blast-fire': ['火焰爆开', 0.4, (s) => { flame(s, { d: 0.38, f: [1500, 400] }); thump(s, { gain: 0.7 }); }],
  'blast-glass': ['瓶子炸开', 0.45, (s) => { s.noise({ d: 0.05, f: 5600, gain: 0.9 }); for (let i = 0; i < 6; i++) s.bell({ at: s.rand(0, 0.1), d: s.rand(0.05, 0.13), f: s.rand(2300, 5200), gain: 0.35, parts: [1, 1.7] }); flame(s, { at: 0.05, d: 0.36, f: [700, 1500], gain: 0.7 }); }],
  'blast-snow': ['雪球炸开', 0.26, (s) => { s.noise({ d: 0.22, f: [2300, 420], type: 'low', q: 0.8, decay: 3 }); s.tone({ d: 0.12, f: [210, 90], gain: 0.7 }); }],
  'blast-ice': ['冰块炸开', 0.45, (s) => { s.noise({ d: 0.09, f: [6200, 2200], gain: 0.9 }); frost(s, 8, { over: 0.12, gain: 0.4 }); thump(s, { gain: 0.5 }); }],
  'blast-thorn': ['种子炸开', 0.55, (s) => { thump(s, { f: [190, 60], d: 0.24, gain: 0.95 }); crackle(s, 14, { over: 0.26, f: [900, 3200], gain: 0.7 }); for (let i = 0; i < 6; i++) knock(s, { at: 0.05 + s.rand(0, 0.24), f: s.rand(500, 1200), gain: 0.35 }); s.noise({ d: 0.4, f: [2600, 700], q: 0.9, gain: 0.5 }); }],

  // ---- 技能和特殊攻击 ----
  chain: ['连锁闪电', 0.32, (s) => { s.noise({ d: 0.03, f: 5200 }); spark(s, { d: 0.28, f: 110, gain: 0.9 }); }],
  strike: ['一道落雷', 0.42, (s) => { s.noise({ d: 0.04, f: 5800, gain: 1.1 }); crackle(s, 10, { over: 0.1, f: [1500, 7000], gain: 0.9 }); s.layer(0.8, (l) => l.noise({ d: 0.38, f: [1700, 260], type: 'low', gain: 1.3, decay: 2.6, bend: 0.5 }).drive(2)); }],
  spin: ['火舞', 0.34, (s) => { flame(s, { d: 0.32, f: [600, 2600], gain: 0.9 }); whoosh(s, { d: 0.26, f: [1000, 3000], gain: 0.5 }); }],
  burst: ['破阵', 0.4, (s) => { s.noise({ d: 0.07, f: [5200, 1500] }); s.bell({ d: 0.34, f: 980, gain: 0.55, parts: [1, 1.52, 2.4, 3.6] }); thump(s, { d: 0.22, gain: 1 }); }],
  flash: ['一闪', 0.6, (s) => { whoosh(s, { d: 0.2, f: [900, 6400], gain: 1 }); s.bell({ at: 0.09, d: 0.48, f: 1976, gain: 0.42, parts: [1, 1.5, 2.01, 3.1] }); s.bell({ at: 0.13, d: 0.36, f: 2637, gain: 0.25, parts: [1, 2.02] }); s.noise({ at: 0.08, d: 0.06, f: 6200, q: 1.4, gain: 0.5 }); }],
  'line-arrow': ['重弩贯穿', 0.34, (s) => { s.pluck({ d: 0.3, f: 98, gain: 1.4, damp: 0.7, ring: 0.99 }); whoosh(s, { d: 0.24, f: [1200, 5200], gain: 0.9 }); thump(s, { d: 0.1, gain: 0.6 }); }],
  'cast-breath': ['寒霜吐息', 1.1, (s) => { s.noise({ d: 0.95, f: [500, 3400], q: 0.8, attack: 0.12, hold: 0.25, decay: 1.6 }); s.voice({ d: 0.6, f: [150, 90], vowel: 'a', size: 1.3, breath: 0.9, rough: 1, gain: 0.6, attack: 0.06 }); frost(s, 14, { at: 0.15, over: 0.6, gain: 0.2 }); s.room(0.9, 0.22); }],
  'cast-frostNova': ['冰霜新星', 1, (s) => { s.noise({ d: 0.4, f: [7000, 900], q: 0.8, gain: 0.9 }); frost(s, 16, { over: 0.3, gain: 0.32, d: [0.25, 0.6] }); thump(s, { f: [170, 50], d: 0.26, gain: 0.8 }); s.room(1.1, 0.3); }],
  'cast-judge': ['王者裁决', 1.4, (s) => { choir(s, ['C4', 'E4', 'G4', 'C5'], { d: 1.1, gain: 0.3 }); boom(s, { at: 0.02, d: 0.6, gain: 0.85 }); s.bell({ d: 1, f: note('C5'), gain: 0.4, parts: [1, 2.01, 2.76, 4.1] }); frost(s, 8, { at: 0.1, over: 0.4, gain: 0.14 }); s.room(1.4, 0.3); }],
  'cast-thunder': ['天雷', 1, (s) => { s.noise({ d: 0.05, f: 6200, gain: 1.2 }); crackle(s, 22, { over: 0.16, f: [1500, 7000], gain: 1 }); s.layer(0.9, (l) => l.noise({ d: 0.9, f: [1500, 110], type: 'low', gain: 1.4, decay: 2.2, bend: 0.5 }).shake(17, 0.45).drive(2.2)); s.room(1, 0.22); }],

  'cast-fanKnives': ['千刃', 0.65, (s) => { s.layer(0.6, (l) => l.bell({ d: 0.5, f: 2100, parts: [1, 1.34, 1.93, 2.6], attack: 0.03 })); for (let i = 0; i < 7; i++) whoosh(s, { at: 0.06 + i * 0.05, d: 0.11, f: [2200 + i * 200, 6400], gain: 0.7 }); }],
  'cast-flameSpray': ['龙息', 1.2, (s) => { s.layer(0.9, (l) => l.voice({ d: 0.7, f: (x) => 190 + 130 * Math.sin(x * Math.PI), vowel: 'o', to: 'a', size: 0.95, breath: 0.6, rough: 1, attack: 0.06, hold: 0.2 }).drive(1.8)); flame(s, { at: 0.2, d: 0.95, f: [600, 1700], gain: 0.9 }); s.room(0.7, 0.18); }],
  'cast-meteors': ['陨石雨', 1.5, (s) => { for (let i = 0; i < 4; i++) s.tone({ at: i * 0.2, d: 0.62, f: [2300 - i * 180, 420], gain: 0.4, attack: 0.08, hold: 0.2, vib: [24, 0.012] }); s.layer(1, (l) => l.noise({ d: 1.4, f: [180, 700], type: 'low', gain: 1.4, attack: 0.4, hold: 0.4 }).shake(11, 0.4).drive(2)); s.room(1, 0.2); }],
  'cast-stormTotem': ['雷霆图腾', 1.3, (s) => { for (const at of [0, 0.18, 0.36]) drum(s, { at, gain: 0.9, f: [150, 75] }); choir(s, ['C3', 'G3', 'C4'], { at: 0.32, d: 0.85, gain: 0.45, vowel: 'o' }); spark(s, { at: 0.36, d: 0.6, f: 100, gain: 0.4 }); s.room(0.9, 0.22); }],
  'cast-bramble': ['荆棘丛生', 1.6, (s) => { s.layer(1, (l) => l.noise({ d: 1.2, f: [300, 1100], q: 0.9, gain: 1, attack: 0.3, hold: 0.3 }).shake(13, 0.35)); crackle(s, 30, { at: 0.05, over: 0.9, f: [700, 2800], gain: 0.55 }); harp(s, ['C4', 'E4', 'G4', 'C5', 'E5', 'G5'], { at: 0.12, step: 0.09, d: 0.7, gain: 0.32 }); choir(s, ['C4', 'G4'], { at: 0.2, d: 1, gain: 0.2 }); thump(s, { f: [130, 45], d: 0.36, gain: 0.8 }); s.room(1.2, 0.28); }],

  // ---- 特殊怪 ----（加在最后：每个声音的随机种子按顺序来，插在中间会让后面的全变样）
  special: ['特殊怪关卡', 1.7, (s) => { s.bell({ d: 1.4, f: note('A3'), gain: 0.7, parts: [1, 1.5, 2.02, 2.9, 4.1], soft: 0.4 }); drum(s, { gain: 0.8 }); drum(s, { at: 0.22, gain: 0.6 }); brass(s, [[0.36, 0.2, 'A4'], [0.54, 0.2, 'C5'], [0.72, 0.8, 'E5'], [0.72, 0.8, 'A4']], { gain: 0.36, bright: 2000 }); drum(s, { at: 0.72, gain: 1 }); s.room(1.3, 0.28); }],
  dodge: ['闪开', 0.16, (s) => { whoosh(s, { d: 0.15, f: [2600, 900], gain: 1, q: 1.1 }); s.tone({ d: 0.1, f: [700, 340], gain: 0.25 }); }],
  block: ['护盾挡住', 0.2, (s) => { s.bell({ d: 0.18, f: note('E6'), gain: 0.8, parts: [1, 2.32, 3.7] }); s.noise({ d: 0.03, f: 4200, gain: 0.5 }); }],
  'shield-break': ['破盾', 0.5, (s) => { s.noise({ d: 0.07, f: [6000, 2400], q: 0.7, gain: 0.9 }); crackle(s, 14, { over: 0.22, f: [3000, 8000], gain: 0.6 }); frost(s, 9, { at: 0.02, over: 0.22, gain: 0.4, d: [0.1, 0.26] }); }],
  split: ['分裂', 0.34, (s) => { for (const [i, f] of [260, 390, 540].entries()) s.tone({ at: i * 0.075, d: 0.13, f: [f, f * 2.3], gain: 0.8, bend: 0.6 }); s.noise({ d: 0.24, f: [500, 1500], q: 1.6, gain: 0.5 }); }],
  'die-shade': ['影子怪倒下', 0.3, (s) => { s.voice({ d: 0.26, f: (x) => 640 + 260 * Math.sin(Math.min(1, x * 1.6) * Math.PI) - 160 * x, vowel: 'i', to: 'o', size: 0.68, breath: 0.2 }); whoosh(s, { at: 0.06, d: 0.22, f: [2200, 900], gain: 0.4 }); }],
  'die-shell': ['铁甲龟倒下', 0.4, (s) => { s.bell({ d: 0.32, f: 330, gain: 0.9, parts: [1, 1.7, 2.6, 3.9] }); s.bell({ at: 0.09, d: 0.22, f: 440, gain: 0.5, parts: [1, 1.66, 2.8] }); thump(s, { at: 0.03, gain: 0.8 }); }],
  'die-hare': ['疾风兔倒下', 0.17, (s) => s.voice({ d: 0.15, f: (x) => 1150 + 260 * Math.sin(x * Math.PI) - 420 * x, vowel: 'i', size: 0.62, breath: 0.2 })],
  'die-boar': ['肉山猪倒下', 0.6, (s) => { s.voice({ d: 0.42, f: (x) => 210 + 150 * Math.sin(Math.min(1, x * 2) * Math.PI) - 70 * x, vowel: 'e', to: 'o', size: 1.1, breath: 0.5, rough: 1.3 }); thump(s, { at: 0.28, f: [130, 42], d: 0.3, gain: 1 }); }],
  'die-treant': ['树精倒下', 0.5, (s) => { crackle(s, 16, { over: 0.24, f: [900, 2600], gain: 0.8 }); s.tone({ d: 0.36, f: [150, 78], wave: 'saw', gain: 0.4, vib: [21, 0.09] }); thump(s, { at: 0.24, f: [170, 60], d: 0.2, gain: 0.8 }); }],
  'die-crystal': ['晶石卫士碎裂', 0.5, (s) => { thump(s, { f: [200, 70], gain: 0.7 }); crackle(s, 10, { over: 0.16, gain: 0.7 }); frost(s, 10, { over: 0.24, gain: 0.45, d: [0.1, 0.24] }); }],
  'die-slime': ['史莱姆破掉', 0.24, (s) => { s.tone({ d: 0.16, f: [520, 130], gain: 1, bend: 0.5 }); s.noise({ d: 0.2, f: [1500, 420], q: 1.3, gain: 0.7 }); }],
  'die-slimelet': ['小史莱姆破掉', 0.13, (s) => { s.tone({ d: 0.1, f: [820, 260], gain: 1, bend: 0.5 }); s.noise({ d: 0.1, f: [2200, 900], q: 1.4, gain: 0.5 }); }],
  'die-bull': ['蛮牛倒下', 0.55, (s) => { s.voice({ d: 0.44, f: (x) => 120 + 45 * Math.sin(x * Math.PI) - 38 * x, vowel: 'u', to: 'a', size: 1.35, breath: 0.4, rough: 0.7, attack: 0.05 }); thump(s, { at: 0.26, f: [150, 48], d: 0.26, gain: 0.9 }); }],
  fuse: ['盗神降临', 2.6, (s) => { whoosh(s, { d: 0.5, f: [300, 7000], gain: 0.5 }); coins(s, 18, { at: 0.1, over: 1.1, gain: 0.2 }); boom(s, { at: 0.38, d: 0.7, gain: 0.5 }); brass(s, [[0.1, 0.14, 'C5'], [0.24, 0.14, 'E5'], [0.38, 1.3, 'G5'], [0.38, 1.3, 'C5'], [0.38, 1.3, 'E5'], [0.38, 1.3, 'C6']], { gain: 0.32 }); choir(s, ['C5', 'G5', 'E6'], { at: 0.38, d: 1.6, gain: 0.26 }); s.room(1.5, 0.3); }],

  // ---- 隐藏卡 ----
  'fire-lance': ['冰枪直刺', 0.24, (s) => { whoosh(s, { d: 0.18, f: [1500, 6400], gain: 1 }); s.bell({ at: 0.03, d: 0.18, f: 1760, gain: 0.35, parts: [1, 1.5, 2.6] }); frost(s, 3, { at: 0.06, over: 0.06, gain: 0.35, d: [0.08, 0.15] }); }],
  'fire-claw': ['巨爪横扫', 0.28, (s) => { for (const [i, f] of [900, 1150, 1450].entries()) whoosh(s, { at: i * 0.028, d: 0.15, f: [f, f * 3.2], gain: 0.75 }); s.voice({ d: 0.2, f: [150, 95], vowel: 'a', size: 1.2, breath: 0.7, rough: 1.2, gain: 0.55 }); }],
  'fire-sun': ['抛出小太阳', 0.32, (s) => { flame(s, { d: 0.28, f: [700, 2500], gain: 0.9 }); s.bell({ d: 0.3, f: note('G5'), gain: 0.4, parts: [1, 2.01, 3.02], attack: 0.01 }); }],
  'fire-gale': ['带电的冰核', 0.24, (s) => { whoosh(s, { d: 0.2, f: [1100, 5200], gain: 0.8 }); spark(s, { at: 0.02, d: 0.12, f: 190, gain: 0.35 }); frost(s, 2, { over: 0.03, gain: 0.4, d: [0.08, 0.16] }); }],
  'fire-rime': ['结霜的松果', 0.24, (s) => { knock(s, { f: 430, gain: 0.7 }); whoosh(s, { at: 0.02, d: 0.18, f: [800, 2800], gain: 0.7 }); frost(s, 3, { at: 0.03, over: 0.08, gain: 0.3, d: [0.08, 0.16] }); }],
  'fire-star': ['弹出星星', 0.32, (s) => { harp(s, ['A6', 'E7'], { step: 0.04, d: 0.24, gain: 0.55 }); whoosh(s, { d: 0.16, f: [2000, 6000], gain: 0.5 }); }],
  'fire-lava': ['抛出岩浆', 0.34, (s) => { thump(s, { f: [230, 90], d: 0.14, gain: 0.8 }); flame(s, { at: 0.02, d: 0.3, f: [420, 1300], gain: 0.8 }); s.tone({ at: 0.05, d: 0.1, f: [180, 330], gain: 0.4 }); }],
  'fire-seed': ['弹出雷种', 0.22, (s) => { s.pluck({ d: 0.2, f: 262, gain: 1, damp: 0.7, ring: 0.985 }); crackle(s, 6, { at: 0.02, over: 0.1, gain: 0.5 }); whoosh(s, { d: 0.12, f: [1500, 4200], gain: 0.4 }); }],
  'blast-star': ['星星落地', 0.55, (s) => { thump(s, { f: [200, 64], d: 0.2, gain: 0.9 }); harp(s, ['C6', 'G6', 'C7', 'E7'], { at: 0.01, step: 0.025, d: 0.4, gain: 0.32 }); s.noise({ d: 0.12, f: [5200, 1500], gain: 0.6 }); }],
  'blast-zap': ['雷种炸开', 0.36, (s) => { s.noise({ d: 0.04, f: 5600, gain: 1 }); spark(s, { d: 0.22, f: 130, gain: 0.7 }); thump(s, { f: [220, 70], d: 0.16, gain: 0.8 }); }],
  charge: ['霜龙冲过', 0.75, (s) => { s.noise({ d: 0.62, f: (x) => 500 + 3600 * Math.sin(Math.min(1, x * 1.3) * Math.PI), q: 0.8, gain: 1, attack: 0.1, decay: 1.6 }); for (let i = 0; i < 4; i++) thump(s, { at: 0.04 + i * 0.1, f: [170, 60], d: 0.1, gain: 0.6 }); frost(s, 9, { at: 0.12, over: 0.42, gain: 0.26 }); }],
  blink: ['闪到身边斩一刀', 0.28, (s) => { s.noise({ d: 0.03, f: 6200, gain: 0.9 }); spark(s, { d: 0.12, f: 170, gain: 0.55 }); whoosh(s, { at: 0.03, d: 0.15, f: [1200, 5600], gain: 1 }); s.bell({ at: 0.05, d: 0.18, f: 1568, gain: 0.32, parts: [1, 1.5, 2.7] }); }],
  trample: ['兽群撞上', 0.22, (s) => { thump(s, { f: [180, 58], d: 0.16, gain: 1 }); s.noise({ at: 0.01, d: 0.1, f: [1300, 500], gain: 0.6 }); knock(s, { at: 0.05, f: 300, gain: 0.5 }); }],
  grow: ['隐藏卡的技能变强', 1.3, (s) => { whoosh(s, { d: 0.42, f: [500, 6200], gain: 0.4 }); harp(s, ['A4', 'C5', 'E5', 'A5', 'C6', 'E6', 'A6'], { step: 0.05, d: 0.55, gain: 0.42 }); choir(s, ['A4', 'E5'], { at: 0.28, d: 0.8, gain: 0.24 }); s.room(1, 0.28); }],
  'fuse-start': ['两张红卡开始融合', 1, (s) => { s.noise({ d: 0.9, f: [260, 4800], q: 1, gain: 0.9, attack: 0.6, decay: 1.2, bend: 1.6 }); s.tone({ d: 0.9, f: [note('A3'), note('A5')], wave: 'tri', gain: 0.5, attack: 0.4, vib: [9, 0.02] }); s.tone({ d: 0.9, f: [note('A5'), note('E5')], gain: 0.35, attack: 0.4, vib: [7, 0.02] }); frost(s, 12, { at: 0.2, over: 0.65, gain: 0.14 }); }],
  'fuse-hidden': ['隐藏卡降临', 2.4, (s) => { boom(s, { d: 0.8, gain: 0.75 }); s.bell({ d: 1.8, f: note('A3'), gain: 0.5, parts: [1, 1.5, 2.02, 3.01, 4.1], soft: 0.4 }); brass(s, [[0.04, 0.16, 'A4'], [0.2, 0.16, 'C5'], [0.36, 1.2, 'E5'], [0.36, 1.2, 'A5'], [0.36, 1.2, 'A4']], { gain: 0.3 }); choir(s, ['A4', 'E5', 'A5'], { at: 0.3, d: 1.5, gain: 0.28, vowel: 'o', to: 'a' }); frost(s, 14, { at: 0.4, over: 1, gain: 0.13 }); s.room(1.5, 0.32); }],
  'cast-dragoon': ['霜龙冲锋', 1.1, (s) => { s.layer(0.9, (l) => l.voice({ d: 0.7, f: (x) => 170 + 160 * Math.sin(x * Math.PI), vowel: 'a', to: 'o', size: 1.15, breath: 0.6, rough: 1.1, attack: 0.05, hold: 0.2 }).drive(1.8)); brass(s, [[0, 0.12, 'G4'], [0.12, 0.45, 'C5']], { gain: 0.3 }); frost(s, 12, { at: 0.1, over: 0.6, gain: 0.2 }); s.room(0.9, 0.22); }],
  'cast-sunfall': ['烈日坠地', 1.3, (s) => { choir(s, ['C4', 'G4', 'C5'], { d: 1, gain: 0.3 }); s.tone({ d: 0.75, f: [1700, 260], gain: 0.4, attack: 0.1, hold: 0.25, vib: [19, 0.012] }); flame(s, { at: 0.05, d: 0.9, f: [400, 1600], gain: 0.8 }); s.room(1.1, 0.25); }],
  'cast-blink': ['雷光连斩', 0.9, (s) => { s.noise({ d: 0.05, f: 6000, gain: 1 }); crackle(s, 16, { over: 0.16, gain: 0.8 }); s.layer(0.8, (l) => l.voice({ d: 0.5, f: (x) => 200 + 120 * Math.sin(x * Math.PI), vowel: 'a', size: 1.2, breath: 0.6, rough: 1.4, attack: 0.03, hold: 0.15 }).drive(2)); s.room(0.8, 0.2); }],
  'cast-stampede': ['万兽奔腾', 1.8, (s) => { for (let i = 0; i < 22; i++) thump(s, { at: 0.1 + i * 0.068 + s.rand(0, 0.03), f: [s.rand(140, 200), 56], d: 0.11, gain: 0.3 + 0.5 * Math.sin((i / 22) * Math.PI) }); brass(s, [[0, 0.7, 'G3'], [0, 0.7, 'D4']], { gain: 0.45, bright: 1300 }); s.layer(0.8, (l) => l.noise({ d: 1.6, f: [260, 600], type: 'low', gain: 1.1, attack: 0.4, hold: 0.5 }).shake(12, 0.4)); s.room(1, 0.2); }],
  'cast-twinbreath': ['冰火吐息', 1.4, (s) => { s.layer(0.8, (l) => l.voice({ d: 0.6, f: [210, 110], vowel: 'a', to: 'o', size: 1.2, breath: 0.8, rough: 1.1, attack: 0.05 }).drive(1.8)); s.noise({ d: 0.7, f: [700, 3800], q: 0.8, attack: 0.08, hold: 0.15, gain: 0.8, decay: 1.8 }); frost(s, 9, { at: 0.08, over: 0.4, gain: 0.2 }); flame(s, { at: 0.42, d: 0.85, f: [500, 1600], gain: 1.1 }); s.room(0.9, 0.2); }],
  'cast-blizzard': ['暴风雪', 2.2, (s) => { s.layer(1, (l) => l.noise({ d: 2, f: (x) => 700 + 900 * Math.sin(x * 9) * (1 - x * 0.4) + 500, q: 1.6, gain: 1.2, attack: 0.25, hold: 0.8, decay: 1.4 })); s.noise({ d: 1.9, f: [400, 900], type: 'low', gain: 0.7, attack: 0.3, hold: 0.7 }); frost(s, 18, { at: 0.2, over: 1.5, gain: 0.14 }); s.noise({ d: 0.04, f: 5800, gain: 0.8 }); s.room(1.3, 0.28); }],
  'cast-icethorns': ['冰棘之路', 1.2, (s) => { for (let i = 0; i < 3; i++) { crackle(s, 9, { at: i * 0.16, over: 0.14, f: [1800, 6400], gain: 0.6 }); frost(s, 5, { at: i * 0.16 + 0.03, over: 0.1, gain: 0.32 }); thump(s, { at: i * 0.16, f: [170, 60], gain: 0.6 }); } harp(s, ['C4', 'G4', 'C5', 'E5'], { at: 0.1, step: 0.1, d: 0.6, gain: 0.3 }); s.room(1.1, 0.28); }],
  'cast-starstorm': ['星雷天降', 1.5, (s) => { harp(s, ['E7', 'C7', 'A6', 'G6', 'E6', 'C6', 'A5'], { step: 0.07, d: 0.6, gain: 0.36 }); for (let i = 0; i < 3; i++) s.tone({ at: 0.1 + i * 0.2, d: 0.55, f: [2600 - i * 200, 700], gain: 0.25, attack: 0.08, hold: 0.15, vib: [22, 0.012] }); crackle(s, 14, { at: 0.2, over: 0.8, gain: 0.45 }); choir(s, ['A4', 'E5'], { d: 1.1, gain: 0.2 }); s.room(1.3, 0.3); }],
  'cast-volcano': ['小火山', 1.4, (s) => { s.layer(1, (l) => l.noise({ d: 1.1, f: [160, 520], type: 'low', gain: 1.4, attack: 0.25, hold: 0.25 }).shake(14, 0.45).drive(2)); boom(s, { at: 0.34, d: 0.6, gain: 0.8 }); flame(s, { at: 0.36, d: 0.85, f: [600, 1800], gain: 0.8 }); crackle(s, 12, { at: 0.36, over: 0.6, f: [900, 3000], gain: 0.4 }); s.room(0.9, 0.2); }],
  'cast-vinebind': ['雷藤缠绕', 1.2, (s) => { s.tone({ d: 0.6, f: [130, 320], wave: 'saw', gain: 0.35, attack: 0.1, vib: [15, 0.05] }); crackle(s, 18, { over: 0.5, f: [800, 3000], gain: 0.55 }); harp(s, ['G4', 'C5', 'D5', 'G5'], { at: 0.05, step: 0.07, d: 0.6, gain: 0.34 }); spark(s, { at: 0.35, d: 0.5, f: 120, gain: 0.5 }); s.room(1, 0.22); }],

  // ---- 盗亦有道 ----
  'fuse-honor': ['盗亦有道', 3.2, (s) => { s.bell({ d: 2.6, f: note('C3'), gain: 0.6, parts: [1, 1.5, 2.02, 2.76, 4.1], soft: 0.5 }); whoosh(s, { d: 0.6, f: [260, 7600], gain: 0.45 }); coins(s, 26, { at: 0.3, over: 1.9, gain: 0.18 }); harp(s, ['C4', 'E4', 'G4', 'C5', 'E5', 'G5', 'C6'], { at: 0.05, step: 0.06, d: 0.7, gain: 0.3 }); boom(s, { at: 0.56, d: 0.9, gain: 0.6 }); brass(s, [[0.1, 0.16, 'G4'], [0.26, 0.14, 'C5'], [0.4, 0.16, 'D5'], [0.56, 1.6, 'E5'], [0.56, 1.6, 'G5'], [0.56, 1.6, 'C5'], [0.56, 1.6, 'C6']], { gain: 0.3 }); choir(s, ['C5', 'G5', 'E6'], { at: 0.56, d: 2, gain: 0.28, vowel: 'o', to: 'a' }); s.room(1.6, 0.32); }],
};
