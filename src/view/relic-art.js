// 效果卡上的图案。全部拆成多边形来画，不用图片，也不用 clip、rotate 这些有的平台没有的画法。
// 每个图案画在 100×100 的格子里，中心是 (0, 0)，y 朝下。
const TAU = Math.PI * 2;
const INK = '#24142a'; // 描边
const TONE = { // 从亮到暗
  gold: ['#fff4b0', '#ffc93a', '#d07c10'], steel: ['#ffffff', '#c3cfe0', '#7686a2'], wood: ['#d79a5e', '#a8683a', '#6b3a1c'], leather: ['#d8a06c', '#9a5c32', '#5c2f14'],
  red: ['#ff9a86', '#ee4a3e', '#9c1c26'], blue: ['#a8e4ff', '#3f9cf0', '#1c4fa8'], green: ['#d2f79a', '#62c43e', '#2a7a2a'], purple: ['#e6baff', '#a55cf0', '#5a23a8'],
  skin: ['#ffe9cf', '#f9c593', '#cf8a56'], paper: ['#fffbe6', '#f6e2b4', '#cfab70'], dark: ['#7a6a92', '#43365a', '#221936'], ice: ['#ffffff', '#b6ecff', '#58b0e8'],
  orange: ['#ffe27a', '#ff9a2e', '#d8480e'], stone: ['#e2ddd2', '#a9a294', '#6b6458'], mud: ['#b98a58', '#865a30', '#4d2f16'], white: ['#ffffff', '#f3f0fa', '#cdc6de'],
};

// ---- 形状：都给出一圈点 ----
const turn = (points, a, x = 0, y = 0) => points.map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)]);
const mirror = (points) => points.map(([x, y]) => [-x, y]);
const oval = (x, y, rx, ry = rx, n = 28) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * TAU) * rx, y + Math.sin(i / n * TAU) * ry]);
const arc = (x, y, r, from, to, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const a = from + (to - from) * i / n; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
const slab = (x, y, w, h, r = 5) => { const q = Math.min(r, w / 2, h / 2); return [[x + w - q, y + q, -1], [x + w - q, y + h - q, 0], [x + q, y + h - q, 1], [x + q, y + q, 2]].flatMap(([cx, cy, k]) => arc(cx, cy, q, k * Math.PI / 2, (k + 1) * Math.PI / 2, 4)); };
const starOf = (x, y, out, inner, n = 5, a = -Math.PI / 2) => Array.from({ length: n * 2 }, (_, i) => { const r = i % 2 ? inner : out; return [x + Math.cos(a + i * Math.PI / n) * r, y + Math.sin(a + i * Math.PI / n) * r]; });
function smooth(points, closed = true, n = 6) { // 过每个点的圆滑曲线
  const at = (i) => (closed ? points[(i + points.length) % points.length] : points[Math.max(0, Math.min(points.length - 1, i))]);
  const out = [];
  for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < n; k++) { const t = k / n; out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); }
  }
  if (!closed) out.push(points.at(-1));
  return out;
}

function kit(g, solid) {
  const trace = (points, closed) => { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (closed) g.closePath(); };
  const fill = (points, tone) => {
    const list = TONE[tone];
    if (list) {
      const ys = points.map(([, y]) => y);
      solid();
      const f = g.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys));
      list.forEach((c, i) => f.addColorStop(i / 2, c));
      g.fillStyle = f;
    } else g.fillStyle = tone;
    trace(points, true);
    g.fill();
  };
  const shape = (points, tone, edge = 5) => { // 先描边再填色，边落在外面，图案才不会变瘦
    if (edge) { g.lineJoin = 'round'; g.lineWidth = edge * 2; g.strokeStyle = INK; trace(points, true); g.stroke(); }
    fill(points, tone);
  };
  const line = (points, width, color, edge = 5) => {
    g.lineJoin = g.lineCap = 'round';
    if (edge) { trace(points); g.lineWidth = width + edge * 2; g.strokeStyle = INK; g.stroke(); }
    trace(points); g.lineWidth = width; g.strokeStyle = color; g.stroke();
    g.lineCap = 'butt';
  };
  const gleam = (points, alpha = 0.55) => fill(points, `rgba(255,255,255,${alpha})`);
  const coin = (x, y, r) => { shape(oval(x, y, r), 'gold', 4); line([...oval(x, y, r * 0.62), [x + r * 0.62, y]], r * 0.14, '#c97a12', 0); shape(slab(x - r * 0.17, y - r * 0.17, r * 0.34, r * 0.34, 1), '#b0660c', 0); gleam(oval(x - r * 0.4, y - r * 0.45, r * 0.2, r * 0.13), 0.9); };
  const bust = (x, y, s, tone) => { shape(smooth([[x - 22 * s, y + 30 * s], [x - 18 * s, y + 6 * s], [x, y - 2 * s], [x + 18 * s, y + 6 * s], [x + 22 * s, y + 30 * s], [x, y + 32 * s]]), tone, 4); shape(oval(x, y - 16 * s, 14 * s), 'skin', 4); gleam(oval(x - 5 * s, y - 22 * s, 4 * s, 3 * s), 0.8); };
  const blade = (a, x = 0, y = 0, s = 1, hilt = 'gold') => { // 剑尖朝上，再转 a
    const part = (points) => turn(points.map(([u, v]) => [u * s, v * s]), a, x, y);
    shape(part([[-8, 14], [-8, -34], [0, -48], [8, -34], [8, 14]]), 'steel');
    fill(part([[-8, 14], [-8, -34], [0, -48], [0, 14]]), 'rgba(255,255,255,0.5)');
    shape(part(slab(-5, 18, 10, 20, 3)), 'leather', 4);
    shape(part(slab(-19, 12, 38, 9, 4)), hilt, 4);
    shape(part(oval(0, 42, 7)), hilt, 4);
  };
  const plus = (x, y, r, tone = 'green') => shape([[-1, -3], [1, -3], [1, -1], [3, -1], [3, 1], [1, 1], [1, 3], [-1, 3], [-1, 1], [-3, 1], [-3, -1], [-1, -1]].map(([a, b]) => [x + a * r / 3, y + b * r / 3]), tone, 4);
  return { shape, fill, line, gleam, coin, bust, blade, plus };
}

const flower = (n, r, far) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU + TAU / n / 2) * far, Math.sin(i / n * TAU + TAU / n / 2) * far, r]);
const ART = {
  // 金币
  bag({ shape, gleam, coin }) {
    shape([[-14, -20], [-22, -42], [-8, -35], [0, -44], [8, -35], [22, -42], [14, -20]], 'leather');
    shape(smooth([[0, -20], [20, -16], [37, 12], [34, 36], [0, 43], [-34, 36], [-37, 12], [-20, -16]]), 'leather');
    shape(slab(-18, -25, 36, 10, 5), 'red', 4);
    coin(0, 14, 16);
    gleam(smooth([[-27, 4], [-21, -4], [-22, 10], [-28, 20]]), 0.35);
  },
  coins({ coin }) { coin(-20, 19, 20); coin(22, 21, 19); coin(1, -16, 23); },
  hand({ shape, coin, gleam }) {
    coin(6, -20, 20);
    shape(slab(-48, 8, 17, 32, 5), 'blue');
    shape(smooth([[-34, 12], [-18, 6], [2, 14], [22, 12], [40, 0], [46, 8], [26, 30], [2, 38], [-34, 36]]), 'skin');
    gleam(smooth([[-24, 15], [-14, 11], [0, 19], [-14, 19]]), 0.5);
  },
  cards({ shape, gleam }) {
    for (const [a, x, tone] of [[-0.34, -17, 'blue'], [0.34, 17, 'red'], [0, 0, 'gold']]) { shape(turn(slab(-19, -30, 38, 58, 6), a, x, a ? 6 : 2), tone); shape(turn(slab(-13, -24, 26, 46, 4), a, x, a ? 6 : 2), 'paper', 0); }
    shape(starOf(0, 0, 13, 5.5), 'purple', 3);
    gleam(slab(-10, -20, 20, 5, 2), 0.7);
  },
  refresh({ shape, line }) {
    for (const k of [0, Math.PI]) {
      const [x, y] = [Math.cos(k + 2.35) * 30, Math.sin(k + 2.35) * 30];
      line(arc(0, 0, 30, k - 0.3, k + 2.2), 12, '#6fd0ff');
      shape(turn([[-17, -5], [17, -5], [0, 19]], k + 2.35, x, y), 'blue');
      line(arc(0, 0, 30, k - 0.3, k + 1.95), 12, '#6fd0ff', 0);
    }
  },
  scale({ shape, line, coin }) {
    coin(-6, 10, 28);
    line(smooth([[36, 24], [40, -4], [26, -28], [0, -34], [-16, -32]], false), 10, '#8cf06a');
    shape([[-14, -48], [-14, -18], [-36, -33]], 'green');
    line(smooth([[36, 24], [40, -4], [26, -28], [0, -34], [-12, -33]], false), 10, '#8cf06a', 0);
  },
  bowl({ shape, gleam, coin }) {
    for (const [x, y, r] of [[-18, -10, 14], [18, -10, 14], [0, -20, 16], [-8, -4, 13], [10, -3, 13]]) coin(x, y, r);
    shape([...arc(0, 0, 38, 0.02, Math.PI - 0.02)], 'red');
    shape(slab(-44, -5, 88, 11, 5), 'gold');
    shape(slab(-18, 35, 36, 9, 4), 'gold');
    shape(turn(slab(-7, -7, 14, 14, 1), Math.PI / 4, 0, 20), 'gold', 3);
    gleam(smooth([[-28, 12], [-23, 12], [-14, 28], [-20, 27]]), 0.45);
  },
  poster({ shape, line, coin }) {
    shape(slab(-32, -42, 64, 84, 3), 'paper');
    shape(oval(0, -14, 19, 17), 'green', 4);
    for (const x of [-7, 7]) shape(oval(x, -17, 4.5), INK, 0);
    line([[-8, -5], [0, -2], [8, -5]], 3, INK, 0);
    shape(starOf(0, -42, 7, 3), 'red', 3);
    coin(-13, 24, 10);
    for (const y of [20, 28]) line([[4, y], [21, y]], 4, '#a8763c', 0);
  },
  map({ shape, line }) {
    shape([[-42, -30], [-14, -38], [14, -30], [42, -38], [42, 30], [14, 38], [-14, 30], [-42, 38]], 'paper');
    shape([[-14, -38], [14, -30], [14, 38], [-14, 30]], 'rgba(160,110,50,0.22)', 0);
    for (const [a, b] of [[[-32, 20], [-25, 12]], [[-19, 6], [-10, 4]], [[-2, 5], [6, 0]], [[11, -5], [15, -11]]]) line([a, b], 5, '#8a5a2a', 0);
    line([[17, -26], [31, -12]], 8, '#ff5a4a', 3); line([[31, -26], [17, -12]], 8, '#ff5a4a', 3); line([[17, -26], [31, -12]], 8, '#ff5a4a', 0);
  },
  rain({ shape, gleam, coin }) {
    coin(-25, 26, 13); coin(3, 36, 11); coin(27, 22, 13);
    shape(smooth([[-36, 2], [-44, -12], [-30, -27], [-14, -40], [10, -38], [22, -28], [40, -22], [42, -2], [24, 6], [-20, 6]]), 'gold');
    gleam(smooth([[-26, -16], [-14, -30], [2, -31], [-10, -22]]), 0.6);
  },
  glove({ shape, coin, gleam }) {
    coin(26, -27, 15);
    for (const [x, y, a, h] of [[-22, -6, -0.32, 30], [-9, -14, -0.1, 34], [5, -14, 0.1, 32]]) shape(turn(slab(-6.5, -h / 2 - 4, 13, h, 6.5), a, x, y), 'skin');
    shape(turn(slab(-7, -17, 14, 32, 7), 0.95, 26, 4), 'skin');
    shape(smooth([[-27, 2], [-6, -4], [14, 2], [20, 18], [10, 31], [-16, 31], [-27, 18]]), 'skin', 0);
    shape(slab(-23, 27, 38, 16, 5), 'purple');
    gleam(smooth([[-19, 8], [-9, 4], [-7, 9], [-17, 16]]), 0.45);
  },
  // 人手
  person({ bust, plus }) { bust(-7, 6, 1.25, 'blue'); plus(31, 24, 17); },
  crew({ bust }) { bust(-25, 2, 0.95, 'green'); bust(25, 2, 0.95, 'red'); bust(0, 11, 1.12, 'blue'); },
  flag({ shape, line, gleam, coin }) {
    line([[-28, -40], [-28, 44]], 7, '#c98a4e');
    shape(oval(-28, -43, 6), 'gold', 4);
    shape(smooth([[-24, -36], [-4, -42], [16, -32], [40, -38], [34, -14], [40, 8], [16, 14], [-4, 4], [-24, 10]]), 'purple');
    coin(7, -14, 13);
    gleam(smooth([[-20, -30], [-6, -36], [-4, -30], [-19, -24]]), 0.4);
  },
  scroll({ shape, line, bust }) {
    shape(slab(-30, -34, 60, 68, 3), 'paper');
    for (const y of [-43, 31]) shape(slab(-38, y, 76, 13, 6), 'gold');
    bust(0, -4, 0.66, 'blue');
    line([[-16, 24], [16, 24]], 4, '#a8763c', 0);
  },
  // 武器
  dagger({ blade }) { blade(0.7, 2, 0, 0.92, 'steel'); },
  sword({ blade, shape }) { blade(0.7, 1, 0, 1.1); for (const [x, y, r] of [[-30, -26, 9], [-14, -40, 6]]) shape(starOf(x, y, r, r * 0.3, 4), 'gold', 3); },
  daggers({ blade }) { blade(-0.72, -1, 0, 1); blade(0.72, 1, 0, 1); },
  arrow({ shape, line }) {
    for (const [x, y] of [[-40, 8], [-22, 34], [-4, 46]]) line([[x, y], [x + 13, y - 13]], 4, '#ffe9a0', 3);
    line([[-26, 26], [22, -22]], 8, '#c98a4e');
    shape([[42, -42], [35, -8], [8, -35]], 'steel');
    for (const q of [0, 10]) shape([[-28 + q, 14 - q], [-14 + q, 28 - q], [-20 + q - 8, 34 - q + 2], [-34 + q - 2, 20 - q + 2]], 'red', 3);
  },
  target({ shape, line, gleam }) {
    [[38, 'red'], [28, 'white'], [18, 'red'], [8, 'gold']].forEach(([r, tone], i) => shape(oval(-4, 4, r), tone, i ? 0 : 5));
    gleam(smooth([[-32, -6], [-22, -22], [-16, -20], [-26, -4]]), 0.4);
    line([[-4, 4], [32, -32]], 6, '#c98a4e', 4);
    shape([[26, -34], [34, -48], [38, -38], [48, -34], [34, -26]], 'blue', 4);
  },
  burst({ shape, line }) {
    shape(starOf(0, 0, 47, 27, 9), 'red');
    shape(starOf(0, 0, 35, 20, 9), 'gold', 0);
    line([[0, -17], [0, 3]], 9, '#ffffff', 4); shape(oval(0, 17, 5.5), '#ffffff', 4);
  },
  fist({ shape, gleam, line }) {
    for (const a of [-0.75, -0.25, 0.25, 0.75]) line(turn([[0, -36], [0, -44]], a, 0, 2), 6, '#ffd24a', 4);
    shape(slab(-19, 24, 38, 20, 4), 'red');
    shape(smooth([[-32, -8], [-30, 20], [-14, 29], [16, 29], [31, 18], [32, -8], [0, -16]]), 'skin');
    for (let i = 0; i < 4; i++) shape(slab(-33 + i * 16.5, -25, 16.5, 28, 8), 'skin', 4);
    shape(turn(slab(-22, -7, 42, 15, 7), -0.12, -3, 12), 'skin', 4);
    gleam(oval(-24, -17, 4, 6), 0.6);
  },
  bolt({ shape, gleam }) { shape([[10, -48], [-30, 6], [-5, 6], [-14, 48], [31, -12], [6, -12], [24, -48]], 'gold', 6); gleam([[12, -42], [-20, 1], [-12, 1], [18, -42]], 0.6); },
  bomb({ shape, line, gleam }) {
    line(smooth([[14, -20], [22, -36], [36, -34]], false), 5, '#e8c48a', 4);
    shape(starOf(38, -34, 15, 6, 6), 'orange', 3);
    shape(turn(slab(-11, -8, 22, 13, 3), 0.55, 13, -21), 'steel');
    shape(oval(-6, 12, 32), 'dark');
    gleam(smooth([[-27, 4], [-18, -10], [-10, -11], [-21, 6]]), 0.6);
  },
  cracker({ shape, line }) {
    line(smooth([[0, -22], [4, -34], [16, -40]], false), 4, '#e8c48a', 4);
    shape(starOf(20, -40, 11, 4, 6), 'orange', 3);
    for (const [x, y, a] of [[-24, 8, 0.34], [24, 8, -0.34], [0, 10, 0]]) { shape(turn(slab(-10, -28, 20, 56, 4), a, x, y), 'red'); for (const v of [-25, 17]) shape(turn(slab(-10, v, 20, 8, 1), a, x, y), 'gold', 0); }
  },
  // 本事
  boot({ shape, gleam }) {
    for (let i = 0; i < 3; i++) shape(smooth([[-14, -20 + i * 11], [-34 + i * 3, -34 + i * 13], [-47 + i * 6, -30 + i * 14], [-32 + i * 3, -14 + i * 11], [-14, -8 + i * 9]]), 'white', 4);
    shape(smooth([[-16, -36], [12, -36], [12, -6], [32, 4], [42, 22], [38, 30], [-16, 30], [-19, 0]]), 'leather');
    shape(slab(-20, 26, 63, 11, 4), 'dark');
    shape(slab(-21, -43, 38, 13, 5), 'gold');
    gleam(smooth([[-10, -26], [-5, -26], [-4, 6], [-10, 8]]), 0.35);
  },
  wind({ line }) {
    const paths = [[[-42, -12], [0, -14], [24, -18], [27, -34], [12, -38], [6, -28]], [[-34, 4], [14, 3], [40, 0], [45, -14], [34, -19]], [[-42, 20], [0, 19], [20, 23], [22, 38], [8, 40], [4, 32]]].map((p) => smooth(p, false));
    for (const p of paths) line(p, 9, '#d8f6ff');
    for (const p of paths) line(p, 9, '#d8f6ff', 0);
    for (const p of paths) line(p.map(([x, y]) => [x, y + 2]), 3, '#7cd0f5', 0);
  },
  eye({ shape, gleam, line }) {
    for (const [x, y, a] of [[-24, -30, -0.5], [0, -37, 0], [24, -30, 0.5]]) line(turn([[0, 4], [0, -8]], a, x, y), 6, '#ffd24a', 4);
    shape(smooth([[-45, 2], [-24, -18], [0, -24], [24, -18], [45, 2], [24, 22], [0, 27], [-24, 22]]), 'white');
    shape(oval(0, 2, 20), 'orange', 3); shape(oval(0, 2, 10), INK, 0);
    gleam(oval(-6, -6, 5.5), 1); gleam(oval(7, 9, 3), 0.8);
  },
  scope({ shape, gleam }) {
    const a = -0.62;
    shape(turn([[-46, -8], [-20, -9], [-20, 9], [-46, 8]], a), 'leather');
    shape(turn([[-22, -12], [8, -14], [8, 14], [-22, 12]], a), 'gold');
    shape(turn([[6, -17], [40, -20], [40, 20], [6, 17]], a), 'leather');
    shape(turn(slab(36, -22, 10, 44, 4), a), 'gold');
    shape(turn(oval(47, 0, 5, 18), a), 'ice', 4);
    gleam(turn([[10, -12], [34, -14], [34, -8], [10, -7]], a), 0.4);
    shape(starOf(-24, -28, 12, 4, 4), 'gold', 3);
  },
  clover({ shape, line, gleam }) {
    line(smooth([[0, 4], [6, 26], [20, 42]], false), 7, '#4aa030');
    for (const [x, y] of flower(4, 0, 21)) { const a = Math.atan2(y, x) + Math.PI / 2; shape(smooth(turn([[0, 20], [-17, 2], [-15, -14], [-5, -16], [0, -10], [5, -16], [15, -14], [17, 2]], a, x, y - 4)), 'green', 4); }
    for (const [x, y] of flower(4, 0, 21)) gleam(oval(x - 3, y - 9, 4, 3), 0.55);
  },
  crystal({ shape, fill, gleam }) {
    shape([[-37, 16], [-25, -8], [-13, 14], [-17, 42], [-31, 42]], 'purple');
    shape([[37, 16], [26, -4], [14, 14], [17, 42], [31, 42]], 'purple');
    shape([[-19, -20], [0, -47], [19, -20], [15, 43], [-15, 43]], 'blue');
    fill([[-19, -20], [0, -47], [-3, -14], [-5, 43], [-15, 43]], 'rgba(255,255,255,0.35)');
    fill([[0, -47], [19, -20], [-3, -14]], 'rgba(255,255,255,0.55)');
    gleam([[8, -8], [11, -10], [9, 28], [7, 28]], 0.4);
  },
  medal({ shape, gleam }) {
    shape([[-30, -46], [-8, -46], [8, -8], [-10, -4]], 'red'); shape([[30, -46], [8, -46], [-8, -8], [10, -4]], 'blue');
    shape(oval(0, 17, 28), 'gold'); shape(oval(0, 17, 20), '#d98a14', 0);
    shape(starOf(0, 16, 18, 8), 'white', 0);
    gleam(smooth([[-20, 8], [-12, -3], [-7, -3], [-16, 10]]), 0.7);
  },
  trophy({ shape, line, gleam }) {
    for (const k of [-1, 1]) line(smooth([[k * 22, -30], [k * 42, -28], [k * 40, -6], [k * 18, 4]], false), 7, '#ffc93a');
    shape([[-26, -40], [26, -40], [22, -8], [10, 8], [-10, 8], [-22, -8]], 'gold');
    shape(slab(-6, 8, 12, 16, 2), 'gold'); shape(slab(-24, 22, 48, 19, 4), 'wood'); shape(slab(-30, -46, 60, 10, 5), 'gold');
    shape(starOf(0, -18, 11, 5), 'white', 0);
    gleam([[-19, -32], [-13, -32], [-12, -12], [-16, -12]], 0.6);
  },
  gear({ shape, gleam }) {
    const teeth = Array.from({ length: 8 }, (_, i) => i / 8 * TAU).flatMap((a) => [[-0.24, 30], [-0.17, 43], [0.17, 43], [0.24, 30]].map(([d, r]) => [Math.cos(a + d) * r, Math.sin(a + d) * r]));
    shape(teeth, 'steel'); shape(oval(0, 0, 21), 'gold', 3); shape(oval(0, 0, 11), 'dark', 3);
    gleam(smooth([[-26, -10], [-14, -25], [-10, -22], [-22, -6]]), 0.6);
  },
  book({ shape, line }) {
    shape([[-46, -24], [0, -14], [46, -24], [46, 32], [0, 42], [-46, 32]], 'red');
    for (const k of [-1, 1]) shape(smooth([[0, -10], [k * 14, -24], [k * 40, -29], [k * 40, 23], [k * 14, 26], [0, 35]]), 'paper', 3);
    line([[0, -10], [0, 34]], 3, '#a8763c', 0);
    for (const y of [-14, -4, 6]) line([[-32, y], [-12, y + 4]], 3.5, '#b08a55', 0);
    shape(starOf(21, -1, 13, 5.5), 'gold', 3);
  },
  helmet({ shape, gleam }) {
    shape(smooth([[-6, -32], [10, -48], [36, -42], [46, -18], [38, 2], [30, -16], [14, -26]]), 'red');
    shape(smooth([[-32, 20], [-33, -10], [-18, -32], [4, -36], [26, -26], [33, -4], [32, 20], [30, 38], [-28, 38]]), 'steel');
    shape([[-24, -2], [24, -2], [21, 10], [5, 12], [5, 36], [-5, 36], [-5, 12], [-21, 10]], INK, 0);
    shape(slab(-36, -14, 70, 9, 4), 'gold', 3);
    gleam(smooth([[-24, -18], [-12, -30], [-8, -27], [-20, -16]]), 0.8);
  },
  hammer({ shape, gleam }) {
    const a = 0.62;
    shape(turn(slab(-6, -18, 12, 66, 4), a, 2, -2), 'wood');
    shape(turn(slab(-30, -38, 60, 26, 5), a, 2, -2), 'steel');
    shape(turn(slab(-9, -40, 18, 30, 3), a, 2, -2), 'gold', 4);
    gleam(turn(slab(-26, -34, 14, 6, 3), a, 2, -2), 0.8);
  },
  // 宝库
  heart({ shape, gleam }) { shape(smooth([[0, -22], [14, -37], [34, -34], [42, -14], [30, 14], [0, 40], [-30, 14], [-42, -14], [-34, -34], [-14, -37]]), 'red', 6); gleam(oval(-23, -18, 8, 6), 0.8); shape(starOf(0, 0, 18, 8), 'gold', 4); },
  lock({ shape, line, gleam }) {
    line([[-19, 4], [-19, -16], ...arc(0, -18, 19, Math.PI, TAU), [19, 4]], 10, '#b9c6d8');
    shape(slab(-32, -6, 64, 48, 9), 'gold');
    shape(oval(0, 13, 8), INK, 0); shape([[-4, 14], [4, 14], [6, 31], [-6, 31]], INK, 0);
    gleam(slab(-25, 0, 24, 6, 3), 0.7);
  },
  crown({ shape, gleam }) {
    shape([[-34, 30], [-42, -20], [-20, 0], [0, -36], [20, 0], [42, -20], [34, 30]], 'gold');
    shape(slab(-36, 24, 72, 14, 5), 'gold');
    for (const [x, y, r] of [[-42, -24, 6], [0, -40, 7], [42, -24, 6]]) shape(oval(x, y, r), 'red', 4);
    for (const [x, tone] of [[-19, 'blue'], [0, 'red'], [19, 'blue']]) shape(oval(x, 31, 5), tone, 0);
    gleam([[-31, -4], [-26, 0], [-24, 20], [-28, 20]], 0.7);
  },
  stone({ shape, line }) {
    shape(oval(0, 28, 42, 15), 'stone'); shape(slab(-32, -4, 64, 34, 4), 'stone'); shape(oval(0, 28, 32, 10), 'rgba(0,0,0,0.12)', 0);
    shape(oval(0, -5, 34, 12), 'stone'); line([...oval(0, -5, 22, 7), [22, -5]], 4, '#ffd23f', 0);
    for (const [x, y, r] of [[0, -32, 11], [-22, -26, 6], [23, -27, 7]]) shape(starOf(x, y, r, r * 0.34, 4), 'gold', 3);
  },
  // 对付怪
  shield({ shape, line, fill }) {
    const edge = [[0, -44], [16, -36], [36, -34], [36, -2], [24, 24], [0, 44], [-24, 24], [-36, -2], [-36, -34], [-16, -36]];
    shape(edge, 'steel'); shape(edge.map(([x, y]) => [x * 0.78, y * 0.78]), 'blue', 0); fill([[0, -34], [0, 34], [-19, 19], [-28, -2], [-28, -26], [-13, -28]], 'rgba(255,255,255,0.25)');
    line([[8, -40], [-4, -18], [10, -6], [-6, 10], [6, 22], [-2, 40]], 7, INK, 0); line([[8, -40], [-4, -18], [10, -6], [-6, 10], [6, 22], [-2, 40]], 2.5, '#ffe27a', 0);
  },
  snow({ line, shape }) {
    const arms = Array.from({ length: 6 }, (_, i) => i / 6 * TAU);
    const parts = arms.flatMap((a) => [[[0, 0], [0, -42]], [[0, -26], [-11, -37]], [[0, -26], [11, -37]]].map((p) => turn(p, a)));
    for (const p of parts) line(p, 7, '#eafaff');
    for (const p of parts) line(p, 7, '#c4eeff', 0);
    shape(starOf(0, 0, 15, 9, 6), 'white', 0);
  },
  bottle({ shape, gleam }) {
    shape(slab(-9, -46, 18, 14, 4), 'wood');
    shape(smooth([[-10, -34], [10, -34], [11, -14], [31, 8], [34, 28], [20, 43], [-20, 43], [-34, 28], [-31, 8], [-11, -14]]), 'ice');
    shape(smooth([[-27, 12], [-10, 8], [8, 14], [27, 10], [29, 27], [18, 37], [-18, 37], [-29, 27]]), 'green', 0);
    for (const [x, y, r] of [[-8, 24, 5], [8, 19, 3.5], [12, 29, 4]]) gleam(oval(x, y, r), 0.65);
    gleam(smooth([[-22, 6], [-10, -8], [-7, -5], [-17, 8]]), 0.9);
  },
  mud({ shape, gleam }) {
    for (const [x, y, r] of [[-30, -18, 7], [30, -22, 6], [8, -34, 8]]) shape(smooth([[x, y - r * 1.8], [x + r, y], [x, y + r], [x - r, y]]), 'mud', 4);
    shape(smooth([[-44, 18], [-30, 2], [-12, 6], [6, -6], [24, 4], [42, 12], [44, 28], [22, 38], [-6, 34], [-30, 38]]), 'mud');
    shape(oval(-10, 20, 13, 7), '#5c3a1c', 0); shape(oval(18, 22, 9, 5), '#5c3a1c', 0);
    gleam(smooth([[-34, 12], [-24, 7], [-16, 10], [-28, 14]]), 0.4);
  },
  hourglass({ shape, gleam }) {
    shape([[-25, -34], [25, -34], [21, -16], [5, 0], [21, 16], [25, 34], [-25, 34], [-21, 16], [-5, 0], [-21, -16]], 'ice');
    shape([[-17, -18], [17, -18], [2, -2], [-2, -2]], 'orange', 0); shape([[-20, 32], [0, 14], [20, 32]], 'orange', 0); shape(slab(-1.5, -4, 3, 24, 1), 'orange', 0);
    for (const y of [-45, 33]) shape(slab(-34, y, 68, 12, 5), 'gold');
    gleam([[-18, -29], [-12, -29], [-12, -20], [-15, -20]], 0.9);
  },
  net({ shape, line }) {
    line([[10, 12], [40, 44]], 9, '#c98a4e');
    const hoop = turn(oval(-8, -10, 34, 30), 0);
    shape(hoop, 'rgba(170,225,255,0.45)', 0);
    for (let i = -2; i <= 2; i++) { const h = Math.sqrt(1 - (i / 2.9) ** 2); line([[-8 + i * 12, -10 - 30 * h], [-8 + i * 12, -10 + 30 * h]], 3, '#ffffff', 1); line([[-8 - 34 * h, -10 + i * 11], [-8 + 34 * h, -10 + i * 11]], 3, '#ffffff', 1); }
    line([...hoop, hoop[0]], 7, '#ffc93a');
  },
  flame({ shape }) {
    shape(smooth([[2, -48], [12, -26], [30, -10], [34, 16], [20, 40], [0, 45], [-20, 40], [-34, 18], [-28, -6], [-16, -16], [-10, -30]]), 'orange', 6);
    shape(smooth([[2, -14], [14, 4], [18, 22], [8, 38], [-10, 38], [-18, 22], [-8, 6]]), 'gold', 0);
    shape(smooth([[0, 12], [7, 24], [2, 35], [-6, 34], [-8, 24]]), 'white', 0);
  },
  // 宝箱
  chest({ shape, gleam, line }) {
    shape([...arc(0, -4, 40, Math.PI, TAU).map(([x, y]) => [x, -4 + (y + 4) * 0.78]), [40, 0], [-40, 0]], 'wood');
    shape(slab(-40, -4, 80, 40, 5), 'wood');
    for (const x of [-33, 21]) { shape(slab(x, -4, 12, 40, 2), 'gold', 3); shape([[x, -5], [x, x < 0 ? -20 : -28], [x + 12, x < 0 ? -28 : -20], [x + 12, -5]], 'gold', 3); }
    shape(slab(-43, -9, 86, 11, 4), 'gold');
    shape(slab(-11, -13, 22, 25, 5), 'gold', 4);
    shape(oval(0, -3, 4), INK, 0); line([[0, -2], [0, 5]], 4, INK, 0);
    gleam(smooth([[-20, -25], [-6, -30], [6, -30], [-8, -24]]), 0.45);
  },
  // 传说
  star({ shape, gleam }) {
    for (const [x, y, r] of [[-37, -30, 9], [38, -24, 11], [34, 34, 8], [-36, 32, 7]]) shape(starOf(x, y, r, r * 0.32, 4), 'ice', 3);
    shape(starOf(0, 2, 42, 19), 'purple', 6); shape(starOf(0, 2, 26, 12), 'gold', 0);
    gleam(oval(-6, -11, 4, 7), 0.7);
  },
  sunrise({ shape, gleam }) {
    for (let i = 0; i < 7; i++) shape(turn([[-7, -29], [7, -29], [0, -47]], (i - 3) * 0.5, 0, 14), 'gold', 4);
    shape([...arc(0, 14, 25, Math.PI, TAU)], 'orange');
    shape(slab(-46, 12, 92, 12, 6), 'blue'); shape(slab(-30, 28, 60, 9, 4), 'blue');
    gleam(smooth([[-16, 5], [-10, -5], [-5, -5], [-11, 6]]), 0.7);
  },
};

export const hasArt = (name) => Object.hasOwn(ART, name);
// 图案画在 (x, y) 正中，占 size 见方
export function drawArt(g, solid, name, x, y, size) {
  g.save();
  g.translate(x, y);
  g.scale(size / 100, size / 100);
  ART[name](kit(g, solid));
  g.restore();
}
