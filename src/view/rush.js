// 冲关画面：战场压暗，只剩自己的阵容，中间的波数一路往上跳。底下那层只画一次，数字那层每帧画
import { RELICS } from '../core/relics.js';
import { SKIN } from './relic-cards.js';

export const RUSH = { w: 700, h: 420 }; // 数字那一层多大，中心在屏幕正中偏上
const TONES = [[150, ['#f4e2ff', '#c884ff', '#7a34e8']], [100, ['#ffe0e6', '#ff6a80', '#d0245a']], [50, ['#fff0c0', '#ffa23a', '#e8501a']], [0, ['#fff6b8', '#ffd23f', '#f59a1e']]]; // 从第几波起换成什么颜色
const LINES = Array.from({ length: 26 }, (_, i) => ({ a: (i * 2.399) % (Math.PI * 2), at: (i * 0.618) % 1, v: 1.1 + (i % 5) * 0.22 })); // 从中间往外冲的线：方向、从哪开始、多快
const toneOf = (wave) => TONES.find(([from]) => wave >= from)[1];

export function drawRushBack({ g, page, H, at, rays, text, solid, plate, middle }) {
  solid();
  const f = g.createLinearGradient(0, 0, 0, H); // 上面透一些，看得见自己的阵容；下面平时是塔卡，地图没铺到，压实了盖住
  for (const [q, a] of [[0, 0.5], [0.3, 0.52], [0.45, 0.76], [0.7, 0.86], [0.82, 1], [1, 1]]) f.addColorStop(q, `rgba(20,11,36,${a})`);
  g.fillStyle = f;
  g.fillRect(page.x, 0, page.w, H);
  rays(at.cx, at.cy, 420, '255,170,60');
  text('冲关中', at.cx, at.title, 60, '#ffe9a0', 'center', 10);
  plate(at.halt, 'rgba(255,255,255,0.16)', 22);
  text('停下，我自己来', ...middle(at.halt), 33, '#ffffff');
}

// dash：{ from: 从第几波开始冲, best: 以前最远第几波, relic: 刚拿的宝箱 }，clock 只用来动那些线
export function drawRushFront({ g, at, text, solid, wide }, { wave, stolen, kills, lives }, dash, clock) {
  const { cx, cy } = at;
  const tone = toneOf(wave);
  g.lineCap = 'round';
  for (const { a, at: from, v } of LINES) {
    const q = (clock * v + from) % 1;
    const [r, long] = [150 + q * 190, 26 + q * 70];
    const [x, y] = [Math.cos(a), Math.sin(a) * 0.56]; // 压扁一点，配合这一层的形状
    g.globalAlpha = Math.sin(q * Math.PI) * 0.6;
    g.strokeStyle = tone[1];
    g.lineWidth = 2 + q * 3;
    g.beginPath(); g.moveTo(cx + x * r, cy + y * r); g.lineTo(cx + x * (r + long), cy + y * (r + long)); g.stroke();
  }
  g.globalAlpha = 1;
  const size = 190;
  const n = String(wave);
  solid();
  const f = g.createLinearGradient(0, cy - size * 0.42, 0, cy + size * 0.42);
  tone.forEach((c, i) => f.addColorStop(i / 2, c));
  const half = wide(n, size) / 2;
  text(n, cx, cy, size, f, 'center', 18);
  text('第', cx - half - 14, cy + 44, 50, '#fff3dc', 'right', 9);
  text('波', cx + half + 14, cy + 44, 50, '#fff3dc', 'left', 9);
  const beat = dash.best > 0 && wave > dash.best;
  text(beat ? `超过最远纪录：第 ${dash.best} 波` : dash.best > 0 ? `最远纪录：第 ${dash.best} 波` : `从第 ${dash.from} 波开始冲`, cx, cy + 122, 31, beat ? '#ffdf6a' : '#cfc4e6', 'center', 7);
  text(`金币 ${stolen} · 打倒 ${kills} 个 · 宝库生命 ${Math.max(0, Math.ceil(lives))}`, cx, cy + 166, 27, '#efe8ff', 'center', 6);
  if (dash.relic) text(`随机宝箱：${RELICS[dash.relic].name}`, cx, cy + 206, 26, SKIN[RELICS[dash.relic].quality].metal[1], 'center', 6);
}
