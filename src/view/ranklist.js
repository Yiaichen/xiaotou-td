// 榜单里的一行行。“我的战绩”、全服榜和微信好友榜共用；好友榜在单独的脚本里画，所以这里只依赖一支画笔。
import { titleFor } from '../core/config.js';
import { drawPlate, shinyText } from './podium.js';

export const PITCH = 116; // 一行占多高，含 10 的空隙
const SAY = 42; // 带一句话的行多高出来的部分
const MEDAL = ['#ffd24a', '#d5dcee', '#e3a06a'];

const TALL = [36, 16, 16]; // 全服榜前三名的行多高出来的部分

const isGrand = (row) => !!row.grand && row.rank <= 3;
// 每一行画在哪：[{ row, rank, y, h }]。tall：前三名的行要不要加高
export function placeRows(rows, { offset = 0, pitch = PITCH, tall = true } = {}) {
  let next = -offset;
  return rows.map((row, i) => {
    const y = next;
    const h = pitch - 10 + (row.say ? SAY : 0) + (tall && isGrand(row) ? TALL[row.rank - 1] : 0);
    next += h + 10;
    return { row, rank: row.rank ?? i + 1, y, h };
  });
}
export function scrollLimit(rows, height) {
  const last = placeRows(rows).pop();
  return last ? Math.max(0, last.y + last.h - height) : 0;
}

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

// 放不下就把字缩小，缩到 least 还放不下才截断
function shrink(g, str, size, width, least) {
  g.font = `bold ${size}px sans-serif`;
  const fits = Math.max(least, Math.min(size, Math.floor(size * width / g.measureText(str).width)));
  return [clip(g, str, fits, width), fits];
}

// 前三名：金、银、铜的底，奖牌，大字写第几波
function drawGrand(g, { row, rank, y, h }, width, plate) {
  const big = h - (row.say ? SAY : 0) > PITCH; // 加高的行，字也大一些
  const first = rank === 1 && big;
  const seal = { x: big ? 66 : 56, y: h / 2 + (rank === 1 ? 9 : 0), r: first ? 36 : big ? 33 : 29 };
  plate(g, rank, y, width, h, seal);
  const line = y + (h - (row.say ? SAY : 0)) / 2 + (row.say ? 3 : 0);
  const [x, right] = [big ? 126 : 108, width - 26];
  const unit = shinyText(g, rank, '波', right, line + (first ? 12 : 9), first ? 32 : 28, 'right');
  const used = unit + 8 + shinyText(g, rank, String(row.wave), right - unit - 8, line + 1, first ? 60 : big ? 50 : 44, 'right');
  const room = right - used - 20 - x;
  const tag = row.me && big ? 46 : 0; // 榜单里自己那一行，名字后面跟一个“我”
  const up = line - (first ? 25 : big ? 21 : 19);
  const [name, size] = shrink(g, row.name, first ? 38 : 34, room - tag, 22);
  const wide = shinyText(g, rank, name, x, up, size, 'left', '#ffffff');
  if (tag) {
    box(g, x + wide + 10, up - 17, 36, 33, 10); g.fillStyle = '#fff3c4'; g.fill();
    write(g, '我', x + wide + 28, up, 24, '#4a2404', 'center');
  }
  const down = line + (first ? 27 : big ? 24 : 22);
  const title = titleFor(row.score);
  g.font = 'bold 24px sans-serif';
  const pill = g.measureText(title.name).width + 22;
  box(g, x - 3, down - 18, pill, 36, 12); g.fillStyle = 'rgba(16,8,20,0.62)'; g.fill();
  write(g, title.name, x + 8, down + 1, 24, title.color);
  const [note, small] = shrink(g, row.note, 24, room - pill - 9, 18);
  shinyText(g, rank, note, x + pill + 7, down + 1, small, 'left', '#fff4d8');
  if (!row.say) return;
  const foot = y + h - 33;
  box(g, x - 3, foot - 19, width - x - 20, 38, 12); g.fillStyle = 'rgba(16,8,20,0.42)'; g.fill();
  write(g, clip(g, `“${row.say}”`, 27, width - x - 40), x + 6, foot + 1, 27, '#ffedb0');
}

// rows：{ name, note, score, wave, grand, face, me, rank, say }，已经排好序。score 是金币，决定称号；右边的大字：有 wave 就写第几波，没有就写金币。grand：前三名用金银铜的样子，plate 是画那块底的函数。
// rank 是第几名，不写就按顺序数。face 有值（哪怕是空图）就留出头像的位置；say 是写在下面的一句话
export function drawRows(g, rows, { width, height, offset = 0, pitch = PITCH, tall = true, plate = drawPlate }) {
  for (const at of placeRows(rows, { offset, pitch, tall })) {
    const { row, rank, y, h } = at;
    if (y > height || y + h < 0) continue;
    if (isGrand(row)) { drawGrand(g, at, width, plate); continue; }
    const mid = y + h / 2;
    const line = y + (pitch - 10) / 2; // 名字和称号这两行的中间
    box(g, 0, y, width, h, 20);
    g.fillStyle = row.me ? 'rgba(255,200,80,0.24)' : 'rgba(255,255,255,0.09)';
    g.fill();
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
    const used = write(g, row.wave ? `第 ${row.wave} 波` : String(row.score), right, mid + 2, 36, '#ffe27a', 'right');
    if (!row.wave) { circle(g, right - used - 24, mid, 14, '#c97f12'); circle(g, right - used - 24, mid - 1, 12, '#ffd24a'); }
    const title = titleFor(row.score);
    const room = right - used - (row.wave ? 20 : 54) - x; // 54 里有金币图标的位置
    write(g, clip(g, row.name ?? title.name, 32, room), x, line - 19, 32, row.name === undefined ? title.color : '#ffffff');
    const own = row.name === undefined ? 0 : write(g, title.name, x, line + 23, 25, title.color) + 14;
    write(g, clip(g, row.note, 24, room - own), x + own, line + 23, 24, '#b9aecb');
    if (row.say) write(g, clip(g, `“${row.say}”`, 27, room), x, line + 62, 27, '#ffe9a0');
  }
}
