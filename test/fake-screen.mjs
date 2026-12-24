// 测界面用的假屏幕：假画布记下写过的字和位置（算上平移和缩放），按字数估宽度；镜头用真的。make 是做界面的函数
import { createCamera } from '../src/view/camera.js';

const NONE = { slot: null, card: null, pad: null, moving: false, over: null, tag: null, special: false, odds: false };
const RECORD = { stolen: 0, wave: 0, wins: 0 };

export function fakeScreen([w, h], about, make, map = 'forest') {
  const written = [];
  const images = [];
  const gradient = { addColorStop() {} };
  let at = { x: 0, y: 0, k: 1 };
  const stack = [];
  const moves = {
    save: () => stack.push(at), restore: () => { at = stack.pop() || at; },
    translate: (x, y) => { at = { ...at, x: at.x + x * at.k, y: at.y + y * at.k }; }, scale: (q) => { at = { ...at, k: at.k * q }; },
    setTransform: () => { at = { x: 0, y: 0, k: 1 }; stack.length = 0; },
  };
  const g = new Proxy({ font: '20px' }, {
    get(t, key) {
      if (key in t) return t[key];
      if (key in moves) return moves[key];
      if (key === 'measureText') return (s) => ({ width: [...String(s)].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.56), 0) * parseFloat(/(\d+)px/.exec(t.font)[1]) });
      if (key === 'fillText') return (s, x, y) => written.push({ s: String(s), x: at.x + x * at.k, y: at.y + y * at.k, size: parseFloat(/(\d+)px/.exec(t.font)[1]) * at.k, align: t.textAlign });
      if (key === 'drawImage') return (...a) => images.push(a);
      if (key === 'clip' && about.inline) throw new Error('抖音的画布没有 clip');
      if (key.startsWith?.('create')) return () => gradient;
      return () => {};
    },
  });
  const { project, fit } = createCamera(); // 和游戏里用同一个镜头
  const scene = {
    project,
    hudLayer: () => ({ changed() {}, show() {}, place() {}, dispose() {} }), label() {}, portrait: () => ({ width: 224 }), mugshot: () => ({ width: 224 }),
  };
  const platform = { ...about, createCanvas: (cw, ch) => ({ width: cw, height: ch, getContext: () => g }) };
  const hud = make(platform, scene);
  const region = hud.resize({ w, h, dpr: 2 }, map);
  fit({ w, h }, region);
  const draw = (game, ui = {}) => { written.length = 0; hud.draw(game, { screen: 'play', focus: NONE, grow: 1, message: '', banner: null, records: { easy: RECORD, hard: RECORD, hell: RECORD }, runs: [], rank: null, speed: 1, drag: null, muted: false, music: true, ...ui }); return written; };
  return { hud, scene, platform, draw, region, written, images, k: w / 720, w, h };
}
