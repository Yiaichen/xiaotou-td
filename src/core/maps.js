// 地图的规则部分：怪走哪、石台在哪、宝库在哪。画面在 src/view/models/scenery.js，按同样的名字对应。
// 坐标是 x, z。镜头从 +z 方向俯视，z 越大越靠近屏幕下方。右上角（x > 1.2，z < -4.5）盖着伤害面板，只放风景。
//   routes  怪的路线，可以有几条，怪轮流走。起点在画面外，传送门立在起点往里 1.05 的地方
//   pads    石台，离路中间至少 0.95，彼此至少隔 1.15
//   vault   宝库，在路的尽头
//   talk    提示写在哪一段横着的路上（z）
//   hp      怪物生命的倍数：路长短、弯多弯少会影响难度，用它找平，各张图一样难
export const MAPS = {
  forest: {
    name: '翠溪林地', desc: '小溪穿林，三座木桥', hp: 1, talk: -1.3, vault: [2.3, 6.6],
    routes: [[[-4.6, -6.4], [-0.2, -6.4], [-0.2, -3.9], [3.3, -3.9], [3.3, -1.3], [-3.3, -1.3], [-3.3, 1.3], [3.3, 1.3], [3.3, 3.9], [-3.3, 3.9], [-3.3, 6.5], [1.5, 6.5]]],
    pads: [
      [-3.65, -5.1], [-2.45, -5.1], [-1.25, -5.1], [0.82, -5.1],
      [-2.8, -2.6], [-1.6, -2.6], [-0.4, -2.6], [2.15, -2.6],
      [-2, 0], [0.7, 0], [1.9, 0], [3.1, 0],
      [-0.6, 2.6], [0.65, 2.6], [1.9, 2.6],
      [-2, 5.2], [-0.8, 5.2], [0.4, 5.2], [1.6, 5.2],
    ],
  },
  snow: {
    name: '雪岭回廊', desc: '一路盘到中间的宝库', hp: 1.03, talk: -3.8, vault: [1.4, 3.75],
    routes: [[[-3.3, -7.7], [-3.3, 6.4], [3.3, 6.4], [3.3, -3.8], [-0.6, -3.8], [-0.6, 3.7], [0.6, 3.7]]],
    pads: [
      [-0.68, -5.1], [0.57, -5.1],
      [-1.95, -5.05], [-1.95, -3.6], [-1.95, -2.15], [-1.95, -0.7], [-1.95, 0.75], [-1.95, 2.2], [-1.95, 3.65], [-1.95, 5.1],
      [0.75, -2.45], [2, -2.45], [0.75, -1], [2, -1], [0.75, 0.45], [0.75, 1.85],
      [-0.65, 5.1], [0.6, 5.1], [1.95, 5.1],
    ],
  },
  desert: {
    name: '绿洲古道', desc: '两个传送门，半路汇合', hp: 1, talk: -1.1, vault: [2.3, 6.6],
    routes: [
      [[-4.6, -6.4], [-0.7, -6.4], [-0.7, -3.8], [-3.3, -3.8], [-3.3, -1.1], [0, -1.1], [0, 1.5], [3.3, 1.5], [3.3, 4], [-3.3, 4], [-3.3, 6.5], [1.5, 6.5]],
      [[4.6, -3.6], [1.2, -3.6], [1.2, -1.1], [0, -1.1], [0, 1.5], [3.3, 1.5], [3.3, 4], [-3.3, 4], [-3.3, 6.5], [1.5, 6.5]],
    ],
    pads: [
      [-3.2, -5.1], [-1.98, -5.1], [-2, -2.45], [-0.75, -2.45],
      [2.45, -2.35], [3.65, -2.35], [2.5, -1],
      [-1.35, 0.2], [1.35, 0.25], [2.6, 0.25],
      [-2.8, 2.75], [-1.6, 2.75], [-0.4, 2.75], [0.8, 2.75], [2, 2.75],
      [-2, 5.25], [-0.8, 5.25], [0.4, 5.25], [1.6, 5.25],
    ],
  },
  castle: {
    name: '月夜王城', desc: '城里的路会交叉一次', hp: 1.14, talk: -3.8, vault: [2.3, 6.6],
    routes: [[[-4.6, -6.4], [0, -6.4], [0, 3.9], [3.4, 3.9], [3.4, -3.8], [-3.4, -3.8], [-3.4, 6.5], [1.5, 6.5]]],
    pads: [
      [-2.6, -5.1], [-1.35, -5.1], [1.02, -5.1],
      [-2.3, -2.45], [-1.1, -2.45], [-2.3, 1.95], [-1.1, 1.95], [-2.3, 3.5], [-1.1, 3.5], [-2.3, 5.1], [-1.1, 5.2],
      [1.1, -2.45], [2.3, -2.45], [1.1, 0.05], [2.3, 0.05], [1.1, 2.55], [2.3, 2.55],
      [0.1, 5.2], [1.3, 5.2],
    ],
  },
};
export const FIRST_MAP = Object.keys(MAPS)[0];
export const MOST_PADS = Math.max(...Object.values(MAPS).map((m) => m.pads.length));

const segmentsOf = (route) => route.slice(1).map(([x, z], i) => {
  const [px, pz] = route[i];
  const len = Math.hypot(x - px, z - pz);
  return { px, pz, dx: (x - px) / len, dz: (z - pz) / len, len };
});

for (const m of Object.values(MAPS)) {
  m.tracks = m.routes.map((route) => { const segments = segmentsOf(route); return { segments, length: segments.reduce((sum, s) => sum + s.len, 0) }; });
  // 每个石台附近 2.7 以内有多长的路，从多到少排：位置越靠前越好用
  const reach = m.pads.map(([x, z]) => {
    let n = 0;
    m.tracks.forEach((track, i) => { for (let d = 1; d < track.length; d += 0.1) { const p = pointAt(m, i, d); if (Math.hypot(p.x - x, p.z - z) < 2.7) n += 1 / m.tracks.length; } });
    return n;
  });
  m.best = m.pads.map((_, i) => i).sort((a, b) => reach[b] - reach[a]);
}

// 第 route 条路上走了 d 之后在哪、朝哪。每个怪每一步都要算，所以可以直接写进 out，不新建对象
export function pointAt(map, route, d, out = {}) {
  const { segments } = map.tracks[route];
  let i = 0;
  let rest = Math.max(0, d);
  while (rest > segments[i].len && i < segments.length - 1) { rest -= segments[i].len; i += 1; }
  const s = segments[i];
  rest = Math.min(rest, s.len);
  out.x = s.px + s.dx * rest;
  out.z = s.pz + s.dz * rest;
  out.dx = s.dx;
  out.dz = s.dz;
  return out;
}

// 离路中间多远
export function roadDistance(map, x, z) {
  let best = Infinity;
  for (const { segments } of map.tracks) {
    for (const s of segments) {
      const k = Math.max(0, Math.min(s.len, (x - s.px) * s.dx + (z - s.pz) * s.dz));
      best = Math.min(best, Math.hypot(x - s.px - s.dx * k, z - s.pz - s.dz * k));
    }
  }
  return best;
}
export const padDistance = (map, x, z) => Math.min(...map.pads.map(([px, pz]) => Math.hypot(px - x, pz - z)));
