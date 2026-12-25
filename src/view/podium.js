// 全服榜前三名的皮肤：金、银、铜各一套底色、底纹、边框和奖牌。全用画笔画，不用图片，也只依赖一支画笔。
const TAU = Math.PI * 2;
const SKINS = [
  { // 金：放射光芒 + 皇冠
    base: ['#a34a00', '#ffb422', '#d86f06', '#5c1c02'], edge: ['#fff8cf', '#e6a62e', '#fff2ae', '#b06f14', '#ffe48a'], glow: '255,196,64', line: '255,240,180',
    metal: ['#fffbe0', '#ffd24a', '#c47a10'], face: ['#ffe88a', '#f0a81e', '#a85f08'], leaf: ['#fff0a0', '#d08a18'], ink: '#4a2404', words: ['#fffef2', '#ffd65c'], dark: '#3a1c02',
  },
  { // 银：菱格纹 + 双剑
    base: ['#2c4684', '#93b6f2', '#4a6cb4', '#1b2a58'], edge: ['#ffffff', '#93a7cb', '#f0f5ff', '#66799f', '#dbe6fb'], glow: '170,200,255', line: '235,243,255',
    metal: ['#ffffff', '#d3e0fa', '#7288b8'], face: ['#ffffff', '#b9cdf2', '#6079ad'], leaf: ['#f4f8ff', '#8b9fc4'], ink: '#26324c', words: ['#ffffff', '#c6d8fa'], dark: '#182238',
  },
  { // 铜：人字纹 + 盾牌
    base: ['#6a2408', '#e07a3c', '#9c4118', '#3a1005'], edge: ['#ffe3c8', '#cb7f4b', '#ffd2ac', '#8a4a26', '#f3b98c'], glow: '255,150,90', line: '255,222,196',
    metal: ['#fff0e2', '#eba271', '#8a4520'], face: ['#ffd0a6', '#cf7c46', '#783a18'], leaf: ['#ffd9b8', '#b0653a'], ink: '#431b08', words: ['#fff8f0', '#ffc293'], dark: '#2e1206',
  },
];

function box(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function blend(g, x0, y0, x1, y1, colors) {
  const c = g.createLinearGradient(x0, y0, x1, y1);
  colors.forEach((color, i) => c.addColorStop(i / (colors.length - 1), color));
  return c;
}
function shape(g, points) { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }

// ---- 底纹 ----
function rays(g, x, y, far, count) { // 从奖牌往外射的光
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + 0.06;
    shape(g, [[x, y], [x + Math.cos(a) * far, y + Math.sin(a) * far], [x + Math.cos(a + TAU / count / 2) * far, y + Math.sin(a + TAU / count / 2) * far]]);
    g.fill();
  }
}
function lattice(g, w, h, step) { // 菱格，交点上有小菱形
  g.beginPath();
  for (let x = -h; x < w + h; x += step) { g.moveTo(x, 0); g.lineTo(x + h, h); g.moveTo(x + h, 0); g.lineTo(x, h); }
  g.stroke();
}
function chevrons(g, w, h, step) { // 一排往右的箭头
  g.beginPath();
  for (let x = -h / 2; x < w + h; x += step) { g.moveTo(x, 0); g.lineTo(x + h / 2.6, h / 2); g.lineTo(x, h); }
  g.stroke();
}

// ---- 图案。(x, y) 是中心，s 是半宽 ----
function crown(g, x, y, s) {
  const p = (a, b) => [x + a * s, y + b * s];
  shape(g, [p(-0.78, 0.6), p(-1, -0.32), p(-0.46, 0.08), p(0, -0.72), p(0.46, 0.08), p(1, -0.32), p(0.78, 0.6)]);
  g.fill();
  for (const [a, b, r] of [[-1, -0.42, 0.12], [0, -0.84, 0.14], [1, -0.42, 0.12]]) { g.beginPath(); g.arc(...p(a, b), r * s, 0, TAU); g.fill(); }
}
function swords(g, x, y, s) {
  for (const side of [-1, 1]) {
    const at = (a, b) => [x + side * (a * 0.72 - b * 0.7) * s, y + (a * 0.7 + b * 0.72) * s]; // a 沿着剑身，b 横着
    shape(g, [at(-1.25, 0), at(-1.05, -0.12), at(0.5, -0.12), at(0.5, 0.12), at(-1.05, 0.12)]); g.fill();
    shape(g, [at(0.54, -0.42), at(0.7, -0.42), at(0.7, 0.42), at(0.54, 0.42)]); g.fill();
    shape(g, [at(0.74, -0.08), at(1.1, -0.08), at(1.1, 0.08), at(0.74, 0.08)]); g.fill();
    g.beginPath(); g.arc(...at(1.2, 0), 0.13 * s, 0, TAU); g.fill();
  }
}
function shield(g, x, y, s) {
  const edge = (q) => {
    g.beginPath();
    g.moveTo(x, y - s * q);
    g.quadraticCurveTo(x + 0.5 * s * q, y - 0.72 * s * q, x + 0.92 * s * q, y - 0.74 * s * q);
    g.quadraticCurveTo(x + 0.98 * s * q, y + 0.5 * s * q, x, y + 1.1 * s * q);
    g.quadraticCurveTo(x - 0.98 * s * q, y + 0.5 * s * q, x - 0.92 * s * q, y - 0.74 * s * q);
    g.quadraticCurveTo(x - 0.5 * s * q, y - 0.72 * s * q, x, y - s * q);
    g.closePath();
  };
  edge(1); g.fill();
  edge(0.76); g.fill();
  shape(g, [[x, y - 0.5 * s], [x + 0.32 * s, y], [x, y + 0.6 * s], [x - 0.32 * s, y]]); g.fill();
}
const MARKS = [crown, swords, shield];

// 奖牌：两边桂冠，中间是名次，第一名头上有皇冠
function medal(g, skin, rank, x, y, r) {
  const glow = g.createRadialGradient(x, y, r * 0.6, x, y, r * 2);
  glow.addColorStop(0, `rgba(${skin.glow},0.75)`);
  glow.addColorStop(1, `rgba(${skin.glow},0)`);
  g.fillStyle = glow;
  g.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
    const a = Math.PI / 2 - side * (0.32 + i * 0.39); // 从正下方往上长
    const [cx, cy] = [x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2];
    const t = a - side * 1.05; // 叶尖朝外朝上
    const [lx, ly] = [Math.cos(t) * r * 0.3, Math.sin(t) * r * 0.3];
    const wide = 0.5;
    g.beginPath();
    g.moveTo(cx - lx, cy - ly);
    g.quadraticCurveTo(cx - ly * wide * 1.6, cy + lx * wide * 1.6, cx + lx * 1.35, cy + ly * 1.35);
    g.quadraticCurveTo(cx + ly * wide * 1.6, cy - lx * wide * 1.6, cx - lx, cy - ly);
    g.fillStyle = blend(g, cx, cy - r * 0.3, cx, cy + r * 0.3, skin.leaf);
    g.fill();
    g.strokeStyle = skin.dark; g.lineWidth = 1.2; g.stroke();
  }
  const disc = (q, color) => { g.beginPath(); g.arc(x, y, r * q, 0, TAU); g.fillStyle = color; g.fill(); };
  disc(1.06, skin.dark);
  disc(1, blend(g, x, y - r, x, y + r, skin.metal));
  disc(0.84, skin.ink);
  const face = g.createRadialGradient(x - r * 0.25, y - r * 0.35, r * 0.05, x, y, r * 0.85);
  skin.face.forEach((color, i) => face.addColorStop(i / 2, color));
  disc(0.79, face);
  g.beginPath(); g.arc(x, y, r * 0.68, Math.PI * 1.08, Math.PI * 1.62); g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = r * 0.07; g.lineCap = 'round'; g.stroke(); g.lineCap = 'butt';
  g.font = `bold ${Math.round(r * 1.12)}px sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillText(String(rank), x, y + r * 0.12);
  g.fillStyle = skin.ink; g.fillText(String(rank), x, y + r * 0.06);
  if (rank !== 1) return;
  const [cx, cy, s] = [x, y - r * 1.12, r * 0.62];
  g.lineJoin = 'round';
  g.fillStyle = g.strokeStyle = skin.dark;
  crown(g, cx, cy + 1.5, s * 1.16);
  g.fillStyle = blend(g, cx, cy - s, cx, cy + s * 0.6, ['#fffbe0', '#ffd24a', '#d98a14']);
  crown(g, cx, cy, s);
  for (const [dx, color] of [[-0.42, '#6ec6ff'], [0, '#ff6a5a'], [0.42, '#6ec6ff']]) { g.beginPath(); g.arc(cx + dx * s, cy + s * 0.36, s * 0.12, 0, TAU); g.fillStyle = color; g.fill(); }
}

export const RADIUS = 24; // 圆角

// 一整块底：底色、底纹、水印、边框、奖牌。左上角在 (0, y)
export function drawPlate(g, rank, y, w, h, seal) {
  const skin = SKINS[rank - 1];
  g.save();
  g.translate(0, y);
  // 往外散的光
  for (const [out, alpha] of [[5, 0.1], [3, 0.2]]) { box(g, -out, -out, w + out * 2, h + out * 2, RADIUS + out); g.fillStyle = `rgba(${skin.glow},${alpha})`; g.fill(); }
  g.save();
  box(g, 0, 0, w, h, RADIUS);
  g.clip();
  g.fillStyle = blend(g, 0, 0, w, h * 0.9, skin.base);
  g.fillRect(0, 0, w, h);
  g.fillStyle = `rgba(${skin.line},0.24)`;
  g.strokeStyle = `rgba(${skin.line},0.24)`;
  g.lineWidth = 2.5;
  if (rank === 1) rays(g, seal.x, seal.y, w * 1.1, 26);
  else if (rank === 2) lattice(g, w, h, 34);
  else { g.lineWidth = 9; g.strokeStyle = `rgba(${skin.line},0.16)`; chevrons(g, w, h, 34); }
  // 奖牌四周最亮；右边和下边压暗，字才清楚；上半截有一层反光
  const halo = g.createRadialGradient(seal.x, seal.y, 10, seal.x, seal.y, 230);
  halo.addColorStop(0, `rgba(${skin.line},0.55)`);
  halo.addColorStop(1, `rgba(${skin.line},0)`);
  g.fillStyle = halo;
  g.fillRect(0, 0, w, h);
  g.fillStyle = blend(g, 0, 0, w, h * 0.6, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.06)', 'rgba(0,0,0,0.3)']);
  g.fillRect(0, 0, w, h);
  g.save();
  g.translate(w - 122, h * 0.52);
  g.rotate(rank === 2 ? 0 : 0.16);
  g.fillStyle = `rgba(${skin.line},0.26)`;
  MARKS[rank - 1](g, 0, 0, Math.min(h * 0.6, 88));
  g.restore();
  // 撒一些小菱形的亮粉，位置固定，只撒在右半边，不落在名字和金币上
  for (let i = 0; i < 16; i++) {
    const [a, b] = [(i * 0.618) % 1, (i * 0.377 + 0.13) % 1];
    const [x, y0, q] = [w * (0.62 + a * 0.36), h * b, 1.5 + ((i * 7) % 5) * 0.75];
    shape(g, [[x, y0 - q * 1.5], [x + q, y0], [x, y0 + q * 1.5], [x - q, y0]]);
    g.fillStyle = `rgba(${skin.line},${0.3 + ((i * 3) % 4) * 0.15})`;
    g.fill();
  }
  g.fillStyle = blend(g, 0, 0, 0, h * 0.5, [`rgba(${skin.line},0.3)`, `rgba(${skin.line},0.02)`]);
  g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h * 0.3); g.quadraticCurveTo(w * 0.5, h * 0.62, 0, h * 0.42); g.closePath(); g.fill();
  g.restore();
  // 双线边框，四角是折线饰纹，上下正中各嵌一颗菱形
  box(g, 2, 2, w - 4, h - 4, RADIUS - 2);
  g.strokeStyle = blend(g, 0, 0, w, h, skin.edge); g.lineWidth = 4.5; g.stroke();
  box(g, 8.5, 8.5, w - 17, h - 17, RADIUS - 8);
  g.strokeStyle = `rgba(${skin.line},0.42)`; g.lineWidth = 1.5; g.stroke();
  g.strokeStyle = skin.edge[0];
  g.fillStyle = skin.edge[0];
  g.lineWidth = 3;
  for (const [cx, cy, sx, sy] of [[w, 0, -1, 1], [w, h, -1, -1], [0, 0, 1, 1], [0, h, 1, -1]]) {
    const p = (a, b) => [cx + sx * a, cy + sy * b];
    g.beginPath(); g.moveTo(...p(14, 40)); g.lineTo(...p(14, 24)); g.lineTo(...p(24, 14)); g.lineTo(...p(40, 14)); g.stroke();
    shape(g, [p(18, 23), p(23, 18), p(28, 23), p(23, 28)]); g.fill();
  }
  for (const [cx, cy] of [[w / 2, 2], [w / 2, h - 2]]) {
    shape(g, [[cx - 16, cy], [cx, cy - 6], [cx + 16, cy], [cx, cy + 6]]);
    g.fillStyle = skin.dark; g.fill();
    shape(g, [[cx - 12, cy], [cx, cy - 4], [cx + 12, cy], [cx, cy + 4]]);
    g.fillStyle = skin.metal[1]; g.fill();
  }
  medal(g, skin, rank, seal.x, seal.y, seal.r);
  g.restore();
}

// 底和奖牌一共上百笔，每次都画的话滑动会卡，所以每种大小只画一次，存成小画布再贴。make(w, h) 建画布，sharp 是一个单位几个像素
const SPILL = 8; // 光散到外面多少
export function createPlates(make, free) {
  let kept = {};
  const clear = () => { Object.values(kept).forEach((c) => free?.(c)); kept = {}; };
  return {
    clear,
    draw(sharp, g, rank, y, w, h, seal) {
      const key = [rank, w, h].join(':');
      if (!kept[key]) {
        const c = make(Math.ceil((w + SPILL * 2) * sharp), Math.ceil((h + SPILL * 2) * sharp));
        const pen = c.getContext('2d');
        pen.save();
        pen.scale(sharp, sharp);
        pen.translate(SPILL, SPILL);
        drawPlate(pen, rank, 0, w, h, seal);
        pen.restore();
        kept[key] = c;
      }
      g.drawImage(kept[key], -SPILL, y - SPILL, kept[key].width / sharp, kept[key].height / sharp);
    },
  };
}

// 带描边和上下渐变的字，返回宽度
export function shinyText(g, rank, str, x, y, size, align = 'left', color = null) {
  const skin = SKINS[rank - 1];
  g.font = `bold ${size}px sans-serif`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = Math.max(4, size * 0.16);
  g.strokeStyle = skin.dark;
  g.strokeText(str, x, y + 1.5);
  g.fillStyle = color || blend(g, 0, y - size / 2, 0, y + size / 2, skin.words);
  g.fillText(str, x, y);
  return g.measureText(str).width;
}

// 扫过一行的一道光。part 从 0 到 1，从左扫到右；左上角在 (0, 0)
export function drawSweep(g, w, h, part) {
  g.save();
  box(g, 0, 0, w, h, RADIUS);
  g.clip();
  const lean = h * 0.45;
  const at = -120 - lean + part * (w + 240 + lean * 2);
  for (const [dx, half, alpha] of [[0, 62, 0.5], [84, 13, 0.32]]) {
    const x = at - dx;
    g.fillStyle = blend(g, x - half, 0, x + half, 0, ['rgba(255,255,255,0)', `rgba(255,255,255,${alpha})`, 'rgba(255,255,255,0)']);
    g.save();
    g.transform(1, 0, -lean * 2 / h, 1, lean, 0);
    g.fillRect(x - half, 0, half * 2, h);
    g.restore();
  }
  g.restore();
}
// 四角的星光，size 是半长
export function drawTwinkle(g, x, y, size) {
  const q = size * 0.14;
  shape(g, [[x, y - size], [x + q, y - q], [x + size, y], [x + q, y + q], [x, y + size], [x - q, y + q], [x - size, y], [x - q, y - q]]);
  g.fillStyle = '#ffffff';
  g.fill();
}
