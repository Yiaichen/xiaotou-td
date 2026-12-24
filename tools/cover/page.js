// 拼封面：logo 里的小偷、游戏里的单位和怪，加上游戏名。由 tools/cover.mjs 在无界面浏览器里运行。
// 抖音多数地方会把 9:16 裁成 3:4，所以字和人物都放在中间 1440 高以内（y 240～1680）。
import { SRGBColorSpace, WebGLRenderer } from '../../vendor/three/three.module.js';
import { createStudio } from '../../src/view/portraits.js';
import { drawTitle } from '../logo/title.js';

const [W, H] = [1080, 1920];
const create = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const out = create(W, H);
const g = out.getContext('2d');
const hero = new Image();
hero.onload = compose;
hero.src = window.HERO;

function compose() {
  // 天空和放射光，和 logo 一个样子
  const mid = [W / 2, 900];
  const sky = g.createRadialGradient(...mid, 40, ...mid, 1250);
  for (const [q, c] of [[0, '#fff3a6'], [0.26, '#5fe3e8'], [0.6, '#1f8fe0'], [1, '#1a3fa6']]) sky.addColorStop(q, c);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  g.save();
  g.translate(...mid);
  const ray = g.createRadialGradient(0, 0, 80, 0, 0, 1300);
  ray.addColorStop(0, 'rgba(255,255,220,0.55)'); ray.addColorStop(1, 'rgba(255,255,255,0.07)');
  g.fillStyle = ray;
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + 0.1; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a - 0.09) * 1700, Math.sin(a - 0.09) * 1700); g.lineTo(Math.cos(a + 0.09) * 1700, Math.sin(a + 0.09) * 1700); g.fill(); }
  g.restore();

  // 小偷趴在城墙上
  const HERO = { x: -30, y: 500, size: 1140 };
  g.save();
  g.shadowColor = 'rgba(16,20,80,0.55)'; g.shadowBlur = 50; g.shadowOffsetY = 14;
  g.drawImage(hero, HERO.x, HERO.y, HERO.size, HERO.size);
  g.restore();

  // 墙根的草地和石板路
  const land = g.createLinearGradient(0, 1430, 0, H);
  land.addColorStop(0, '#a5d64a'); land.addColorStop(0.35, '#6fb236'); land.addColorStop(1, '#2f6b28');
  g.fillStyle = land;
  g.beginPath(); g.moveTo(0, 1470); g.quadraticCurveTo(W / 2, 1405, W, 1470); g.lineTo(W, H); g.lineTo(0, H); g.fill();

  // 裁成 3:4 就看不到的下半截：一条石板路，怪排着队走
  const road = g.createLinearGradient(0, 1750, 0, 1910);
  road.addColorStop(0, '#e6d3a4'); road.addColorStop(1, '#b99a62');
  for (const [dy, fill] of [[14, 'rgba(30,60,16,0.55)'], [0, road]]) { g.fillStyle = fill; g.beginPath(); g.moveTo(0, 1770 + dy); g.quadraticCurveTo(W / 2, 1730 + dy, W, 1770 + dy); g.lineTo(W, 1896 + dy); g.quadraticCurveTo(W / 2, 1856 + dy, 0, 1896 + dy); g.fill(); }
  g.strokeStyle = 'rgba(120,88,44,0.35)'; g.lineWidth = 5;
  for (let x = 40; x < W; x += 118) { const y = 1754 + ((x - W / 2) / (W / 2)) ** 2 * 18; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 26, y + 122); g.stroke(); }

  // 站在墙前面的单位：满级的样子
  const S = 640;
  const gl = create(S, S);
  const renderer = new WebGLRenderer({ canvas: gl, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(S, S, false);
  renderer.outputColorSpace = SRGBColorSpace;
  const studio = createStudio(renderer);
  function stand(key, x, foot, size, turn, flip = false) { // foot：脚底在哪
    studio.draw(key, { turn, time: 0.6 });
    const px = create(S, S); const p = px.getContext('2d'); p.drawImage(gl, 0, 0);
    const { data } = p.getImageData(0, 0, S, S);
    let low = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 40) low = Math.floor(i / 4 / S);
    g.fillStyle = 'rgba(20,40,10,0.35)';
    g.beginPath(); g.ellipse(x, foot - size * 0.03, size * 0.27, size * 0.06, 0, 0, Math.PI * 2); g.fill();
    g.save();
    g.translate(x, foot); if (flip) g.scale(-1, 1);
    g.shadowColor = 'rgba(20,16,50,0.5)'; g.shadowBlur = 16; g.shadowOffsetY = 5;
    g.drawImage(px, -size / 2, -size * (low / S), size, size);
    g.restore();
}
  for (const u of window.CAST ?? [['frostdragon:2', 190, 1530, 440, 0.5], ['king:2', 890, 1530, 430, -0.4], ['archer:2', 400, 1560, 330, 0.3], ['meteor:2', 680, 1560, 340, -0.25],
    ['enemy:grunt', 130, 1862, 190, 1.2], ['enemy:warlord', 345, 1854, 215, 1.2], ['enemy:grunt', 560, 1850, 190, 1.2], ['enemy:wolf', 765, 1854, 200, 1.2], ['enemy:grunt', 960, 1862, 190, 1.2]]) stand(...u);

  // 开始玩：只是画出来的样子，点封面哪里都一样进游戏
  const B = { x: W / 2 - 198, y: 1564, w: 396, h: 108 };
  const round = (r, q) => { g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, q); };
  g.save(); g.shadowColor = 'rgba(30,10,0,0.5)'; g.shadowBlur = 24; g.shadowOffsetY = 10;
  round(B, 54); g.fillStyle = '#8a3d08'; g.fill(); g.restore();
  const face = g.createLinearGradient(0, B.y, 0, B.y + B.h);
  face.addColorStop(0, '#ffe36a'); face.addColorStop(0.5, '#ffc02a'); face.addColorStop(1, '#ff8a14');
  round({ ...B, h: B.h - 8 }, 50); g.fillStyle = face; g.fill(); g.lineWidth = 6; g.strokeStyle = '#fff3cf'; g.stroke();
  g.font = '900 56px "PingFang SC", "Noto Sans SC", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#5a2400';
  g.fillText('开始玩', W / 2, B.y + B.h / 2 - 2);

  drawTitle(g, { x: W / 2, y: 392, size: 205, words: '小偷TD', create });
  document.body.textContent = out.toDataURL('image/png');
}
