// 量一帧要算多久：假显卡 + 真代码，摆一个最重的场面（12 个满级单位、几十个怪）。
// iPhone 微信普通模式的脚本没有即时编译，所以用 node --jitless 跑才接近真机。用法见 package.json 的 perf。
import { createScene } from '../src/view/scene.js';
import { createHud } from '../src/view/hud.js';
import { createGame } from '../src/core/game.js';
import { ENEMIES } from '../src/core/config.js';
import { FIRST_MAP, MAPS } from '../src/core/maps.js';
import { UNITS, maxLevel } from '../src/core/units.js';

const FRAMES = Number(process.argv[2]) || 180;
const NONE = { slot: null, card: null, pad: null, tag: null, special: false, odds: false };
const TEAM = ['king', 'forestlord', 'meteor', 'thunderlord', 'frostdragon', 'fox', 'archer', 'thief', 'thief', 'thief', 'iceguard', 'stormcaller'];
const WAVE = ['grunt', 'imp', 'wolf', 'knight', 'ogre', 'shade', 'crystal', 'boar'];

// ---- 假画布、假显卡：只记次数和传了多少数据 ----
const count = { draws: 0, tris: 0, shadowTris: 0, gl: 0, upload: 0, texture: 0, text: 0 };
let shadowPass = false;
const NAMES = { 7936: 'fake', 7937: 'fake', 7938: 'WebGL 2.0', 35724: 'WebGL GLSL ES 3.00' };
function fakeGl(canvas) {
  const known = {
    canvas, getContextAttributes: () => ({ alpha: true, antialias: true, depth: true }), isContextLost: () => false, getExtension: () => null, getSupportedExtensions: () => [],
    getParameter: (p) => NAMES[p] ?? (p === 3088 || p === 2978 ? new Int32Array([0, 0, 780, 1688]) : 4096),
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getProgramParameter: (program, p) => (p === 35718 ? uniformsOf(program).length : p === 35721 ? 0 : true), getActiveUniform: (program, i) => uniformsOf(program)[i], getShaderParameter: () => true, getShaderInfoLog: () => '', getProgramInfoLog: () => '',
    createProgram: () => ({ source: '' }), createShader: () => ({}), shaderSource: (shader, source) => { shader.source = source; }, attachShader: (program, shader) => { program.source += shader.source; },
    getAttribLocation: () => 0, getUniformLocation: () => ({}), checkFramebufferStatus: () => 36053,
    bindFramebuffer: (_, f) => { shadowPass = !!f; },
    drawElementsInstanced: (_, n, t, o, i) => { count.draws += 1; count[shadowPass ? 'shadowTris' : 'tris'] += (n / 3) * i; },
    drawElements: (_, n) => { count.draws += 1; count[shadowPass ? 'shadowTris' : 'tris'] += n / 3; },
    bufferSubData: (...a) => { count.upload += a.length > 3 && a[4] ? a[4] * a[2].BYTES_PER_ELEMENT : a[2].byteLength; },
    bufferData: (_, d) => { count.upload += d.byteLength || 0; },
    texSubImage2D: (...a) => { const img = a[a.length - 1]; if (img?.width) count.texture += img.width * img.height * 4; },
    texImage2D: (...a) => { const img = a[a.length - 1]; if (img?.width) count.texture += img.width * img.height * 4; },
  };
  return new Proxy(known, { get(t, k) {
    if (typeof k === 'symbol') return undefined;
    if (k === 'constructor') return { name: 'WebGL2RenderingContext' };
    if (k in t) { const v = t[k]; return typeof v === 'function' ? (...a) => { count.gl += 1; return v(...a); } : v; }
    if (/^[A-Z0-9_]+$/.test(k)) return CONST[k] ?? hash(k);
    return (t[k] = k.startsWith('create') ? () => ({}) : () => null);
  } });
}
// 常用的几个着色器变量，贴图上传靠它们触发
const TYPES = { modelMatrix: 35676, modelViewMatrix: 35676, projectionMatrix: 35676, viewMatrix: 35676, normalMatrix: 35675, diffuse: 35665, emissive: 35665, opacity: 5126, uSun: 35665, uGamma: 5126, uGrain: 35678, map: 35678 };
const uniformsOf = (program) => (program.uniforms ||= Object.entries(TYPES).filter(([name]) => (name === 'map' ? program.source.includes('#define USE_MAP\n') : new RegExp(`uniform [\\w ]+ ${name};`).test(program.source))).map(([name, type]) => ({ name, type, size: 1 })));
const CONST = { VERSION: 7938, SHADING_LANGUAGE_VERSION: 35724, SCISSOR_BOX: 3088, VIEWPORT: 2978, ACTIVE_UNIFORMS: 35718, ACTIVE_ATTRIBUTES: 35721, FRAMEBUFFER: 36160, HIGH_FLOAT: 36338, FRAMEBUFFER_COMPLETE: 36053 };
const hash = (s) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 60000, 7);
const ink = () => new Proxy({ font: '20px' }, { get(t, k) {
  if (k in t) return t[k];
  if (k === 'measureText') return (s) => ({ width: String(s).length * 14 });
  if (k === 'fillText' || k === 'strokeText') return () => { count.text += 1; };
  if (k === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
  if (String(k).startsWith('create')) return () => ({ addColorStop() {} });
  return () => {};
} });
const canvasOf = (width, height) => { const c = { width, height, style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {}, getContext: (kind) => (kind === '2d' ? (c.g ||= ink()) : (c.gl ||= fakeGl(c))) }; return c; };
globalThis.WebGL2RenderingContext ||= class {};
globalThis.self ||= globalThis;

let seed = 11;
Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const platform = { canvas: canvasOf(780, 1688), title: '小偷塔防', maxPixelRatio: 2, muteButton: true, safeArea: () => ({ top: 47, bottom: 34, topRight: 252 }), createCanvas: canvasOf };
const quiet = [console.error, console.warn]; console.error = console.warn = () => {};
const scene = createScene(platform);
const hud = createHud(platform, scene);
const size = { w: 390, h: 844, dpr: 3 };
scene.resize(size, hud.resize(size));

const game = createGame(5, 'hard');
const s = game.state;
Object.assign(s, { gold: 1e6, popCap: 99, lives: 1e6 });
TEAM.forEach((id, pad) => { s.hand[0] = id; game.build(pad, 0); for (let i = 0; i < maxLevel(id); i++) game.upgrade(pad); });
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
