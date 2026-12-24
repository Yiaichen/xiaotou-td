// 游戏名：自己画的笔画，抖音版是“小偷TD”，不用字体文件，没有字体版权问题。每个字画在 100×100 的格子里。
// 一笔：[粗细, [x, y], [x, y], ...]，经过的点之间用直线或圆角连接
const GLYPHS = {
  小: [[19, [51, 8], [51, 84], [36, 78]], [18, [25, 36], [11, 66]], [18, [76, 36], [90, 66]]],
  偷: [
    [13, [24, 6], [6, 40]], [13, [18, 34], [18, 94]],
    [12, [63, 5], [35, 31]], [12, [63, 5], [94, 31]], [10, [51, 36], [77, 36]],
    [10, [40, 50], [40, 80], [35, 94]], [10, [40, 50], [63, 50], [63, 93], [56, 92]], [8, [42, 64], [61, 64]], [8, [42, 77], [61, 77]],
    [10, [76, 52], [76, 79]], [11, [92, 47], [92, 93], [82, 91]],
  ],
  塔: [
    [13, [6, 38], [34, 38]], [13, [20, 12], [20, 80]], [13, [5, 86], [36, 78]],
    [11, [43, 15], [97, 15]], [11, [57, 5], [57, 25]], [11, [83, 5], [83, 25]],
    [12, [70, 29], [43, 53]], [12, [70, 29], [97, 53]], [10, [58, 56], [82, 56]],
    [12, [51, 70], [89, 70], [89, 93], [51, 93], [51, 70]],
  ],
  防: [
    [13, [11, 8], [11, 95]], [12, [11, 9], [34, 9], [25, 34], [36, 50], [34, 60], [23, 61]],
    [13, [46, 28], [96, 28]], [13, [67, 32], [62, 64], [42, 94]], [13, [66, 52], [90, 52], [86, 88], [73, 91]],
  ],
  T: [[19, [14, 14], [86, 14]], [19, [50, 14], [50, 90]]],
  D: [[19, [20, 13], [20, 88]], [19, [20, 13], [48.0, 13.0], [56.5, 13.9], [64.5, 16.7], [71.7, 21.2], [77.7, 27.1], [82.2, 34.2], [85.0, 42.2], [86.0, 50.5], [85.0, 58.8], [82.2, 66.8], [77.7, 73.9], [71.7, 79.8], [64.5, 84.3], [56.5, 87.1], [48.0, 88.0], [20, 88]]],
};
const COIN_DOT = [70, 9, 10]; // “防”字的一点换成金币

export function drawTitle(g, { x, y, size, gap = 0.06, words = '小偷塔防', create }) {
  const W = g.canvas.width;
  const H = g.canvas.height;
  const chars = [...words];
  const tilt = [-0.05, 0.03, -0.025, 0.05];
  const lift = [0.02, -0.035, -0.035, 0.02];
  const step = size * (1 + gap);
  const k = size / 100;

  // 只画形状：grow 是往外扩多少，用来做描边
  const shape = (grow, color, dx = 0, dy = 0, target = g) => {
    chars.forEach((ch, i) => {
      target.save();
      target.translate(x + (i - 1.5) * step + dx, y + lift[i] * size + dy);
      target.rotate(tilt[i]);
      target.scale(k, k);
      target.translate(-50, -50);
      target.lineCap = 'round';
      target.lineJoin = 'round';
      target.strokeStyle = target.fillStyle = color;
      for (const [w, ...pts] of GLYPHS[ch]) {
        target.lineWidth = w + (grow * 2) / k;
        target.beginPath();
        pts.forEach((p, n) => {
          if (!n) { target.moveTo(...p); return; }
          if (n === pts.length - 1) target.lineTo(...p); else target.arcTo(...p, ...pts[n + 1], 5);
        });
        target.stroke();
      }
      if (ch === '防') { target.beginPath(); target.arc(COIN_DOT[0], COIN_DOT[1], COIN_DOT[2] + grow / k, 0, Math.PI * 2); target.fill(); }
      target.restore();
    });
  };
  const s = size / 220; // 描边粗细跟着字走
  g.save();
  g.shadowColor = 'rgba(20,6,40,0.55)';
  g.shadowBlur = 30 * s;
  g.shadowOffsetY = 14 * s;
  shape(21 * s, '#2a0f4e', 0, 12 * s);
  g.restore();
  for (let i = 12; i >= 0; i--) shape(21 * s, '#2a0f4e', 0, i * s); // 最外圈深紫
  for (let i = 11; i >= 0; i--) shape(7 * s, i ? '#a4480c' : '#fff6d8', 0, i * s); // 字的厚度，再加一圈浅边
  // 字面：上浅下深的金色，另有上半截高光
  const c = create(W, H);
  const f = c.getContext('2d');
  shape(0, '#000', 0, 0, f);
  f.globalCompositeOperation = 'source-in';
  const top = y - size * 0.56;
  const paint = f.createLinearGradient(0, top, 0, y + size * 0.56);
  for (const [q, color] of [[0, '#fff27a'], [0.42, '#ffd21f'], [0.56, '#ffae0a'], [1, '#ff7a12']]) paint.addColorStop(q, color);
  f.fillStyle = paint;
  f.fillRect(0, 0, W, H);
  g.drawImage(c, 0, 0);
  const shine = create(W, H);
  const h = shine.getContext('2d');
  shape(-3 * s, '#fff', 0, 0, h);
  h.globalCompositeOperation = 'destination-out';
  shape(-3 * s, '#000', 0, 5 * s, h);
  g.globalAlpha = 0.85;
  g.drawImage(shine, 0, 0);
  g.globalAlpha = 1;
}
