// 榜单里的一行行。“我的战绩”、全服榜和微信好友榜共用；好友榜在单独的脚本里画，所以这里只依赖一支画笔。
import { titleFor } from '../core/config.js';

export const PITCH = 116; // 一行占多高，含 10 的空隙
const SAY = 42; // 带一句话的行多高出来的部分
const MEDAL = ['#ffd24a', '#d5dcee', '#e3a06a'];

// said：有几行带一句话
export const scrollLimit = (count, height, said = 0) => Math.max(0, count * PITCH + said * SAY - 10 - height);

function circle(g, x, y, r, color) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = color; g.fill(); }
function box(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function write(g, str, x, y, size, color, align = 'left') {
  g.font = `bold ${size}px sans-serif`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(str, x, y);
  return g.measureText(str).width;
}
// 名字太长就截断。按字符拆，表情不会被切成两半
function clip(g, str, size, width) {
  g.font = `bold ${size}px sans-serif`;
  if (g.measureText(str).width <= width) return str;
  const chars = [...str];
  while (chars.length && g.measureText(`${chars.join('')}…`).width > width) chars.pop();
  return `${chars.join('')}…`;
}

// rows：{ name, note, score, face, me, rank, say }，已经排好序。rank 是第几名，不写就按顺序数。face 有值（哪怕是空图）就留出头像的位置；say 是写在下面的一句话
export function drawRows(g, rows, { width, height, offset = 0, pitch = PITCH }) {
  let next = -offset;
  rows.forEach((row, i) => {
    const y = next;
    const h = pitch - 10 + (row.say ? SAY : 0);
    next += h + 10;
    if (y > height || y + h < 0) return;
    const mid = y + h / 2;
    const line = y + (pitch - 10) / 2; // 名字和称号这两行的中间
    box(g, 0, y, width, h, 20);
    g.fillStyle = row.me ? 'rgba(255,200,80,0.24)' : 'rgba(255,255,255,0.09)';
    g.fill();
    const rank = row.rank ?? i + 1;
    const medal = MEDAL[rank - 1];
    if (medal) circle(g, 46, mid, 27, medal);
    write(g, String(rank), 46, mid + 2, rank > 999 ? 24 : 32, medal ? '#3a2208' : '#cfc4e6', 'center');
    let x = 92;
    if (row.face !== undefined) {
      circle(g, 128, mid, 36, 'rgba(255,255,255,0.16)');
      if (row.face) { g.save(); g.beginPath(); g.arc(128, mid, 34, 0, Math.PI * 2); g.clip(); g.drawImage(row.face, 94, mid - 34, 68, 68); g.restore(); }
      x = 180;
    }
    const right = width - 24;
    const used = write(g, String(row.score), right, mid + 2, 36, '#ffe27a', 'right');
    circle(g, right - used - 24, mid, 14, '#c97f12');
    circle(g, right - used - 24, mid - 1, 12, '#ffd24a');
    const title = titleFor(row.score);
    const room = right - used - 54 - x;
    write(g, clip(g, row.name ?? title.name, 32, room), x, line - 19, 32, row.name === undefined ? title.color : '#ffffff');
    const own = row.name === undefined ? 0 : write(g, title.name, x, line + 23, 25, title.color) + 14;
    write(g, clip(g, row.note, 24, room - own), x + own, line + 23, 24, '#b9aecb');
    if (row.say) write(g, clip(g, `“${row.say}”`, 27, room), x, line + 62, 27, '#ffe9a0');
  });
}
