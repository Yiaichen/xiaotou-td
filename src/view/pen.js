// 画界面用的小工具：底板、描边字、金币和人口的图标。先用 use 换上要画的那块画布。
import { font } from './font.js';

export const SHADE = 'rgba(22,16,32,0.74)';
export const CARD_BG = { white: ['#8d93a3', '#4a4e5c'], blue: ['#4a8fe0', '#1c3a78'], gold: ['#f0b83a', '#7a4a10'], red: ['#f0564a', '#6a1420'], hidden: ['#c25cf0', '#4a1a78'] };
export const middle = (r) => [r.x + r.w / 2, r.y + r.h / 2 + 2];
export const inside = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
// 中间放大一点再落回来，出场更有弹性
export const pop = (q) => (q >= 1 ? 1 : 1 + 2.7 * (q - 1) ** 3 + 1.7 * (q - 1) ** 2);

export function createPen() {
  let g = null;
  function outline(r, radius) {
    g.beginPath();
    g.moveTo(r.x + radius, r.y);
    g.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, radius);
    g.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, radius);
    g.arcTo(r.x, r.y + r.h, r.x, r.y, radius);
    g.arcTo(r.x, r.y, r.x + r.w, r.y, radius);
    g.closePath();
  }
  // 抖音手机上，渐变会跟着上一次填色的透明度变淡。填渐变前先用不透明的颜色在画布外面点一下
  function solid() { g.fillStyle = '#000000'; g.fillRect(-1000, -1000, 1, 1); }
  function fade(r, a, b) { solid(); const f = g.createLinearGradient(0, r.y, 0, r.y + r.h); f.addColorStop(0, a); f.addColorStop(1, b); return f; }
  function panel(r, [a, b], stroke, radius = 14, line = 3) {
    outline(r, radius);
    if (b[0] === '#') { g.fillStyle = b; g.fill(); } // 先垫一层实色，渐变就算变淡也看不出来
    g.fillStyle = fade(r, a, b);
    g.fill();
    if (stroke) { g.lineWidth = line; g.strokeStyle = stroke; g.stroke(); }
    outline({ x: r.x + line, y: r.y + line, w: r.w - line * 2, h: r.h - line * 2 }, Math.max(2, radius - line)); // 内侧高光
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(255,255,255,0.16)';
    g.stroke();
  }
  // 方图画在 (x, y)、边长 size，只画落在 box 里的部分。不用 clip，抖音的画布没有
  function photo(img, box, x, y, size) {
    const [l, t] = [Math.max(box.x, x), Math.max(box.y, y)];
    const [w, h] = [Math.min(box.x + box.w, x + size) - l, Math.min(box.y + box.h, y + size) - t];
    const q = img.width / size;
    g.drawImage(img, (l - x) * q, (t - y) * q, w * q, h * q, l, t, w, h);
  }
  function plate(r, fill = SHADE, radius = 14) { outline(r, radius); g.fillStyle = fill; g.fill(); } // 没有描边的底板，不抢眼
  function text(str, x, y, size, color, align = 'center', edge = 0) {
    g.font = font(size);
    g.textAlign = align;
    g.textBaseline = 'middle';
    if (edge) { g.lineWidth = edge; g.lineJoin = 'round'; g.strokeStyle = 'rgba(20,12,24,0.92)'; g.strokeText(str, x, y); }
    g.fillStyle = color;
    g.fillText(str, x, y);
  }
  const wide = (str, size) => { g.font = font(size); return g.measureText(str).width; };
  function fit(str, x, y, size, width, color, align = 'left', edge = 0) { // 放不下就缩小字号
    const w = wide(str, size);
    text(str, x, y, w > width ? Math.floor(size * width / w) : size, color, align, edge);
  }
  function wrap(str, width, size) {
    g.font = font(size);
    const lines = [''];
    for (const ch of str) {
      const last = lines.at(-1);
      if (g.measureText(last + ch).width <= width) lines[lines.length - 1] += ch;
      else if ('，。、；：」）'.includes(ch) && last) lines.splice(-1, 1, last.slice(0, -1), last.at(-1) + ch); // 标点不放在行首，带上前一个字
      else if (/.[「（]$/.test(last)) lines.splice(-1, 1, last.slice(0, -1), last.at(-1) + ch); // 左引号不留在行尾
      else lines.push(ch);
    }
    return lines;
  }
  function coin(x, y, r = 12) {
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = '#c97f12'; g.fill();
    g.beginPath(); g.arc(x, y - 1.5, r * 0.86, 0, Math.PI * 2); g.fillStyle = '#ffd24a'; g.fill();
    g.beginPath(); g.arc(x, y - 1.5, r * 0.5, 0, Math.PI * 2); g.lineWidth = 2; g.strokeStyle = '#d8941e'; g.stroke();
  }
  function person(x, y, s, color) {
    g.fillStyle = color;
    g.beginPath(); g.arc(x, y - s * 0.42, s * 0.34, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(x, y + s * 0.62, s * 0.62, Math.PI, 0); g.closePath(); g.fill();
  }
  function price(cost, x, y, size, can, align = 'center') { // 金币图标 + 数字
    const w = wide(String(cost), size);
    const left = align === 'center' ? x - (w + size + 2) / 2 : x - w - size - 2;
    coin(left + size * 0.42, y - 1, size * 0.42);
    text(String(cost), left + size + 2, y, size, can ? '#ffe27a' : '#ff8a7a', 'left');
  }
  return { use(next) { g = next; }, outline, solid, fade, panel, plate, text, wide, fit, wrap, photo, coin, person, price };
}
