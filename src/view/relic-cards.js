// 开宝箱的三张大卡：先背面朝上，再一张张翻开。颜色看质量，质量越高边框越华丽，金卡、红卡还有流光。
// 每张卡只在翻面时重画，动画全靠缩放；会动的光单独一层。卡面不用 clip，抖音的画布没有。
import { QUALITIES, RELICS, relicDesc } from '../core/relics.js';
import { FUSED, HONOR } from '../core/units.js';
import { drawArt } from './relic-art.js';

const TAU = Math.PI * 2;
export const SKIN = { // base 卡面，metal 边框，glow 往外散的光，word 名字
  white: { base: ['#8b94a8', '#4c5468', '#262a3a'], metal: ['#ffffff', '#c3ccdc', '#78839b'], face: ['#eef2fa', '#9aa5bb', '#555f77'], glow: '214,224,245', word: '#ffffff', dark: '#1c1f2c' },
  green: { base: ['#43a356', '#1c5c38', '#0b2c1d'], metal: ['#ecffd8', '#86dd68', '#2f8a3c'], face: ['#d6ffb8', '#5cbc52', '#1d6a38'], glow: '126,236,110', word: '#ddffc4', dark: '#08200f' },
  blue: { base: ['#3f86e8', '#1b478f', '#0b1e48'], metal: ['#e6f6ff', '#6cb8ff', '#2a62bc'], face: ['#c4ecff', '#4a9cf0', '#1a4a9c'], glow: '96,176,255', word: '#cdebff', dark: '#081531' },
  gold: { base: ['#e09a26', '#914e0c', '#401f05'], metal: ['#fffce0', '#ffd24a', '#b9730e'], face: ['#fff3b4', '#f2ae2c', '#a35c0a'], glow: '255,204,76', word: '#fff0a8', dark: '#2c1503' },
  red: { base: ['#e63e50', '#85142a', '#36050f'], metal: ['#fff2d0', '#ff8a5c', '#c42034'], face: ['#ffd8b8', '#f2523e', '#8a1428'], glow: '255,92,84', word: '#ffe2c0', dark: '#270309' },
};
const RANK = Object.keys(QUALITIES);
export const SPILL = 24; // 光散到卡外面多少
export const FLIP = { gap: 0.13, turn: 0.42, rise: 0.22 }; // 一张比一张晚多久、翻一张多久、之前飘上来多久
export const OPEN = FLIP.gap * 2 + FLIP.rise + FLIP.turn; // 三张全翻开要几秒，这之前点不了
export const LEAVE = 0.42; // 挑完以后，卡飞走要几秒

const ramp = (g, solid, x0, y0, x1, y1, colors) => { solid(); const f = g.createLinearGradient(x0, y0, x1, y1); colors.forEach((c, i) => f.addColorStop(i / (colors.length - 1), c)); return f; };
const trace = (g, points) => { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
// 卡的外形：切角，上下正中各鼓出一块。inset 是往里缩多少
function outlineOf({ x, y, w, h }, inset = 0) {
  const [l, t, r, b] = [x + inset, y + inset, x + w - inset, y + h - inset];
  const c = Math.max(4, 26 - inset * 0.6);
  const m = x + w / 2;
  return [[l + c, t], [m - 48, t], [m - 34, t - 11], [m + 34, t - 11], [m + 48, t], [r - c, t], [r, t + c], [r, b - c], [r - c, b], [m + 48, b], [m + 34, b + 11], [m - 34, b + 11], [m - 48, b], [l + c, b], [l, b - c], [l, t + c]];
}
const hexagon = (x, y, r) => Array.from({ length: 6 }, (_, i) => [x + Math.cos(i / 6 * TAU - Math.PI / 2) * r, y + Math.sin(i / 6 * TAU - Math.PI / 2) * r]);
const gem = (x, y, s, q = 1.35) => [[x, y - s * q], [x + s, y], [x, y + s * q], [x - s, y]];

// 从徽章往外射的光，碰到卡边为止，所以不用 clip
function rays(g, { x, y, w, h }, cx, cy, count) {
  const far = (a) => { const [c, s] = [Math.cos(a), Math.sin(a)]; return Math.min(c > 0 ? (x + w - cx) / c : c < 0 ? (x - cx) / c : 1e9, s > 0 ? (y + h - cy) / s : s < 0 ? (y - cy) / s : 1e9); };
  for (let i = 0; i < count; i++) {
    const [a, b] = [(i / count) * TAU + 0.05, ((i + 0.5) / count) * TAU + 0.05];
    trace(g, [[cx, cy], [cx + Math.cos(a) * far(a), cy + Math.sin(a) * far(a)], [cx + Math.cos(b) * far(b), cy + Math.sin(b) * far(b)]]);
    g.fill();
  }
}

// 正反面共用的底：光晕、卡面、边框
function drawBase({ g, solid }, r, skin, rank, cy) {
  const cx = r.x + r.w / 2;
  g.lineJoin = 'round';
  const strong = 0.55 + rank * 0.14;
  for (const [wide, alpha] of [[40, 0.07], [28, 0.12], [17, 0.2]]) { trace(g, outlineOf(r)); g.lineWidth = wide; g.strokeStyle = `rgba(${skin.glow},${alpha * strong})`; g.stroke(); }
  trace(g, outlineOf(r));
  g.fillStyle = skin.dark; g.fill();
  g.fillStyle = ramp(g, solid, 0, r.y, 0, r.y + r.h, skin.base); g.fill();
  g.fillStyle = `rgba(${skin.glow},${0.07 + rank * 0.022})`;
  rays(g, { x: r.x + 10, y: r.y + 10, w: r.w - 20, h: r.h - 20 }, cx, cy, 14 + rank * 2);
  trace(g, outlineOf(r, 3)); g.lineWidth = 13; g.strokeStyle = skin.dark; g.stroke();
  g.lineWidth = 7; g.strokeStyle = ramp(g, solid, r.x, r.y, r.x + r.w, r.y + r.h, [skin.metal[0], skin.metal[1], skin.metal[2], skin.metal[1], skin.metal[0]]); g.stroke();
  trace(g, outlineOf(r, 13)); g.lineWidth = 1.8; g.strokeStyle = `rgba(${skin.glow},0.55)`; g.stroke();
  // 上下正中嵌宝石，蓝卡往上四角也有
  const stones = [[cx, r.y - 6, 11], [cx, r.y + r.h + 6, 11]];
  if (rank >= 2) for (const [x, y] of [[r.x + 17, r.y + 17], [r.x + r.w - 17, r.y + 17], [r.x + 17, r.y + r.h - 17], [r.x + r.w - 17, r.y + r.h - 17]]) stones.push([x, y, 8]);
  for (const [x, y, s] of stones) {
    trace(g, gem(x, y, s + 4)); g.fillStyle = skin.dark; g.fill();
    trace(g, gem(x, y, s)); g.fillStyle = ramp(g, solid, 0, y - s, 0, y + s, skin.metal); g.fill();
    trace(g, [[x, y - s * 1.35], [x + s, y], [x, y]]); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fill();
  }
}

// 六边形徽章，两边的羽翼一档比一档多
function drawBadge({ g, solid }, cx, cy, r, skin, rank) {
  for (const side of [-1, 1]) for (let i = rank - 1; i >= 0; i--) {
    const up = r * (0.34 - i * 0.24);
    const reach = r * (1.36 - i * 0.12);
    const fin = [[cx + side * r * 0.72, cy + up + r * 0.2], [cx + side * reach, cy + up - r * 0.24], [cx + side * (reach - r * 0.13), cy + up + r * 0.12], [cx + side * r * 0.74, cy + up + r * 0.42]];
    trace(g, fin); g.lineWidth = 7; g.strokeStyle = skin.dark; g.stroke();
    g.fillStyle = ramp(g, solid, 0, cy + up - r * 0.24, 0, cy + up + r * 0.42, skin.metal); g.fill();
  }
  const ring = (q, fill) => { trace(g, hexagon(cx, cy, r * q)); g.fillStyle = fill; g.fill(); };
  ring(1.1, skin.dark);
  ring(1.02, ramp(g, solid, 0, cy - r, 0, cy + r, skin.metal));
  ring(0.87, skin.dark);
  ring(0.81, ramp(g, solid, 0, cy - r, 0, cy + r, skin.face));
  g.fillStyle = 'rgba(255,255,255,0.2)';
  trace(g, [[cx - r * 0.7, cy - r * 0.4], [cx, cy - r * 0.8], [cx + r * 0.7, cy - r * 0.4], [cx - r * 0.7, cy + r * 0.12]]); g.fill(); // 上半截反光
}

const badgeOf = (r) => ({ cx: r.x + r.w / 2, cy: r.y + r.h * 0.31, size: Math.min(82, r.h * 0.2) });

export function drawCardBack(tools, id, r) {
  const { g, solid } = tools;
  const quality = RELICS[id].quality;
  const skin = SKIN[quality];
  const [cx, cy] = [r.x + r.w / 2, r.y + r.h / 2];
  drawBase(tools, r, skin, RANK.indexOf(quality), cy);
  drawBadge({ g, solid }, cx, cy, 86, skin, 0);
  drawArt(g, solid, 'chest', cx, cy, 104);
}

// portrait(id, level) 拿单位头像
export function drawCardFront(tools, id, state, r) {
  const { g, solid, text, fit, wide, portrait } = tools;
  const { quality, name, art, own } = RELICS[id];
  const skin = SKIN[quality];
  const rank = RANK.indexOf(quality);
  const { cx, cy, size } = badgeOf(r);
  drawBase(tools, r, skin, rank, cy);
  drawBadge({ g, solid }, cx, cy, size, skin, rank);
  const face = own ? HONOR : art === 'god' ? FUSED : null; // 和盗神、盗亦有道有关的，直接用它们的头像
  if (face) {
    const big = size * 2.05;
    g.drawImage(portrait(face.id, face.level), cx - big / 2, cy - big * 0.56, big, big);
    if (own) drawArt(g, solid, art, cx + size * 0.66, cy + size * 0.58, size * 0.78);
  } else drawArt(g, solid, art, cx, cy, size * 1.36);
  const at = (q) => r.y + r.h * q;
  fit(name, cx, at(0.6), 40, r.w - 34, skin.word, 'center', 8);
  // 名字下面一道分隔线，中间嵌一颗小宝石
  solid();
  const f = g.createLinearGradient(r.x + 24, 0, r.x + r.w - 24, 0);
  for (const [q, a] of [[0, 0], [0.3, 0.9], [0.7, 0.9], [1, 0]]) f.addColorStop(q, `rgba(${skin.glow},${a})`);
  g.fillStyle = f; g.fillRect(r.x + 24, at(0.673) - 1.5, r.w - 48, 3);
  trace(g, gem(cx, at(0.673), 6)); g.fillStyle = skin.metal[0]; g.fill();
  const lines = relicDesc(id, state).split('\n');
  const long = Math.max(...lines.map((line) => wide(line, 26)));
  const small = Math.min(26, Math.floor(26 * (r.w - 32) / long)); // 两行一样大
  lines.forEach((line, i) => text(line, cx, at(0.745) + i * 35, small, '#ffffff', 'center', 4));
  const label = own ? '盗亦有道专属' : QUALITIES[quality].name;
  text(label, cx, at(0.93), 24, skin.metal[1], 'center', 5);
  for (const side of [-1, 1]) { trace(g, gem(cx + side * (label.length * 12 + 15), at(0.93) - 2, 5)); g.fillStyle = skin.metal[1]; g.fill(); }
}

// 第 i 张卡现在的样子。since：摆出来几秒了。front：翻到正面没有；wide：横着压扁到几成；down：离原位还有多远
export function poseOf(i, since) {
  const t = since - i * FLIP.gap;
  const rise = Math.max(0, Math.min(1, t / FLIP.rise));
  const q = Math.max(0, Math.min(1, (t - FLIP.rise) / FLIP.turn));
  const settle = q > 0.5 ? Math.sin((q - 0.5) * TAU) * 0.07 : 0; // 翻到正面时微微放大再落回来
  return { front: q >= 0.5, wide: Math.max(0.03, Math.abs(Math.cos(q * Math.PI))), size: 1 + settle, down: (1 - rise) ** 2 * 90, alpha: rise, done: q >= 1 };
}
// 挑完以后：挑中的放大散开，另外两张往下掉
export function leaveOf(chosen, past) {
  const q = Math.min(1, past / LEAVE);
  return chosen ? { size: 1 + 0.22 * Math.sqrt(q), alpha: 1 - q ** 3 } : { size: 1 - 0.12 * q, down: 70 * q * q, alpha: Math.max(0, 1 - q * 1.9) };
}

// 会动的光：翻开时一圈亮光；金卡、红卡扫过流光、四周闪星星。only 是只给哪几张画
const STARS = Array.from({ length: 11 }, (_, i) => ({ at: (i * 0.618) % 1, beat: 1.5 + (i % 4) * 0.45, from: (i * 0.377) % 1, size: 9 + (i % 3) * 5 }));
function onEdge(r, q) { // 沿卡边走一圈，q 从 0 到 1
  const d = q * 2 * (r.w + r.h);
  if (d < r.w) return [r.x + d, r.y];
  if (d < r.w + r.h) return [r.x + r.w, r.y + d - r.w];
  if (d < r.w * 2 + r.h) return [r.x + r.w - (d - r.w - r.h), r.y + r.h];
  return [r.x, r.y + r.h - (d - r.w * 2 - r.h)];
}
export const isShiny = (id) => ['gold', 'red'].includes(RELICS[id].quality);
export function drawShine({ g }, id, r, since, clock) {
  const skin = SKIN[RELICS[id].quality];
  const rank = RANK.indexOf(RELICS[id].quality);
  if (since < 0.5) { // 刚翻开：一圈光往外散
    const q = since / 0.5;
    const out = { x: r.x - q * 14, y: r.y - q * 14, w: r.w + q * 28, h: r.h + q * 28 };
    trace(g, outlineOf(out)); g.lineJoin = 'round'; g.lineWidth = 12 * (1 - q) + 2; g.strokeStyle = `rgba(${skin.glow},${(1 - q) * (0.5 + rank * 0.12)})`; g.stroke();
    trace(g, outlineOf(r, 4)); g.fillStyle = `rgba(255,255,255,${(1 - q) ** 2 * 0.75})`; g.fill();
  }
  if (!isShiny(id)) return;
  const pulse = 0.5 + Math.sin(clock * 3.2) * 0.5;
  trace(g, outlineOf(r)); g.lineJoin = 'round'; g.lineWidth = 16 + pulse * 10; g.strokeStyle = `rgba(${skin.glow},${0.1 + pulse * 0.12})`; g.stroke();
  const part = (since % 2.6) / 1.1; // 每 2.6 秒扫一次
  if (part < 1) {
    g.save();
    trace(g, outlineOf(r, 7)); g.clip();
    const [lean, x] = [r.h * 0.32, r.x - 150 + part * (r.w + 300)];
    for (const [dx, half, alpha] of [[0, 40, 0.42], [58, 9, 0.3]]) {
      const c = x - dx;
      const f = g.createLinearGradient(c - half, 0, c + half, 0);
      for (const [q, a] of [[0, 0], [0.5, alpha], [1, 0]]) f.addColorStop(q, `rgba(255,255,255,${a})`);
      g.save(); g.transform(1, 0, -lean * 2 / r.h, 1, lean * 2 / r.h * (r.y + r.h / 2), 0); g.fillStyle = f; g.fillRect(c - half, r.y - 12, half * 2, r.h + 24); g.restore();
    }
    g.restore();
  }
  for (const s of rank === 4 ? STARS : STARS.slice(0, 7)) {
    const q = (clock / s.beat + s.from) % 1;
    const [x, y] = onEdge(r, (s.at + Math.floor(clock / s.beat + s.from) * 0.29) % 1);
    const size = s.size * Math.sin(q * Math.PI);
    const thin = size * 0.16;
    trace(g, [[x, y - size], [x + thin, y - thin], [x + size, y], [x + thin, y + thin], [x, y + size], [x - thin, y + thin], [x - size, y], [x - thin, y - thin]]);
    g.fillStyle = '#ffffff'; g.fill();
  }
}
