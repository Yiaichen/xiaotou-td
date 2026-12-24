// 量一帧要算多久：假显卡 + 真代码，摆一个最重的场面（12 个满级单位、几十个怪）。
// iPhone 微信普通模式的脚本没有即时编译，所以用 node --jitless 跑才接近真机。用法见 package.json 的 perf。
import { createScene } from '../src/view/scene.js';
import { createHud } from '../src/view/hud.js';
import { createGame } from '../src/core/game.js';
import { ENEMIES } from '../src/core/config.js';
import { FIRST_MAP, MAPS } from '../src/core/maps.js';
import { HIDDEN_IDS, UNITS, maxLevel } from '../src/core/units.js';
import { count, fakeStage } from './fake-gpu.mjs';

const FRAMES = Number(process.argv[2]) || 180;
const NONE = { slot: null, card: null, pad: null, tag: null, special: false, odds: false };
const TEAM = process.argv[3] === 'hidden' ? ['fox', 'archer', 'thief', 'thief', 'thief', 'iceguard'] : ['king', 'forestlord', 'meteor', 'thunderlord', 'frostdragon', 'fox', 'archer', 'thief', 'thief', 'thief', 'iceguard', 'stormcaller'];
const FUSED = process.argv[3] === 'hidden' ? HIDDEN_IDS.slice(0, 6) : []; // 加 hidden：换成 6 张隐藏卡
const WAVE = ['grunt', 'imp', 'wolf', 'knight', 'ogre', 'shade', 'crystal', 'boar'];

let seed = 11;
Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const platform = fakeStage();
const quiet = [console.error, console.warn]; console.error = console.warn = () => {};
const scene = createScene(platform);
const hud = createHud(platform, scene);
const size = { w: 390, h: 844, dpr: 3 };
scene.resize(size, hud.resize(size));

const game = createGame(5, 'hard');
const s = game.state;
Object.assign(s, { gold: 1e6, popCap: 99, lives: 1e6 });
const put = (id, pad) => { s.hand[0] = id; game.build(pad, 0); for (let i = 0; i < maxLevel(id); i++) game.upgrade(pad); };
FUSED.forEach((id, pad) => { UNITS[id].parents.forEach((red, i) => put(red, i ? 11 : pad)); game.fuse(pad, 11); for (let i = 0; i < 4; i++) game.update(0.25); s.towers[pad].kills = 300; });
TEAM.forEach((id, i) => put(id, FUSED.length + i));
Object.assign(s, { gold: 900, popCap: 40, wave: 27, waveTimer: 1e6 });
game.takeEvents();
const time = { rules: 0, events: 0, hud: 0, scene: 0 };
const lap = (key, fn) => { const t = performance.now(); fn(); const d = performance.now() - t; time[key] += d; return d; };
const refill = () => { while (s.spawns.length + s.enemies.length < 40) s.spawns.push({ type: WAVE[Math.floor(Math.random() * WAVE.length)], wave: 27, at: Math.random() * 6 }); };
const frame = (measure) => {
  refill();
  for (const e of s.enemies) if (!e.weak) { e.weak = true; e.hp = e.maxHp *= 0.4; } // 边死边来，金币才会一直跳
  if (s.enemies.length > 60) s.enemies.length = 60;
  const run = measure ? lap : (_, fn) => { fn(); return 0; };
  let total = run('rules', () => game.update(1 / 60));
  total += run('events', () => { for (const e of game.takeEvents()) scene.onEvent(e); });
  total += run('hud', () => hud.draw(game, { screen: 'play', focus: NONE, grow: 1, message: '', banner: null, records: {}, runs: [], rank: null, speed: 1, drag: null, muted: false, music: true }));
  total += run('scene', () => scene.render(s, 1 / 60, NONE));
  return total;
};
for (let i = 0; i < 420; i++) frame(false); // 先让怪走满整条路
for (const k of Object.keys(count)) count[k] = 0;
const each = Array.from({ length: FRAMES }, () => frame(true)).sort((a, b) => a - b);
[console.error, console.warn] = quiet;
const per = (n) => (n / FRAMES).toFixed(2);
console.log(`${s.towers.filter(Boolean).length} 个满级单位，${s.enemies.length} 只怪，${process.execArgv.includes('--jitless') ? '没有编译加速（iPhone 微信默认这样）' : '有编译加速'}`);
console.log(`每帧 ${per(each.reduce((a, b) => a + b, 0))} 毫秒（最慢的 5% 有 ${each[Math.floor(FRAMES * 0.95)].toFixed(1)}）：${Object.entries({ 规则: time.rules, 特效触发: time.events, 界面: time.hud, 画面: time.scene }).map(([k, v]) => `${k} ${per(v)}`).join('，')}`);
console.log(`每帧 绘制 ${per(count.draws)} 次，三角形 ${Math.round(count.tris / FRAMES)} + 影子 ${Math.round(count.shadowTris / FRAMES)}，显卡指令 ${per(count.gl)}，传顶点 ${Math.round(count.upload / FRAMES / 1024)} KB，传贴图 ${Math.round(count.texture / FRAMES / 1024)} KB，写字 ${per(count.text)}`);
