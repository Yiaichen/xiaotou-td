// 建模工具：用旋转体、锥形肢体、倒角块等拼出一个角色，合并成一个网格。
// 每个顶点带颜色、材质（金属、光泽、自发光）和动作信息，动作在 actors.js 的着色器里算。
import {
  BufferAttribute, BufferGeometry, BoxGeometry, CatmullRomCurve3, Color, Euler, ExtrudeGeometry, Matrix3,
  Matrix4, OctahedronGeometry, IcosahedronGeometry, Path, Quaternion, Shape, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from '../../../vendor/three/three.module.js';

// ---- 材质 ----
// grain：表面纹理的种类，花纹在 actors.js 的着色器里叠加
export const GRAIN = { plain: 0, cloth: 1, leather: 2, metal: 3, wood: 4, stone: 5, hair: 6, scale: 7, crystal: 8, flow: 9 };
const paint = (metal, gloss, glow, grain) => (c, c2) => ({ c, c2, metal, gloss, glow, grain: GRAIN[grain] });
export const cloth = paint(0, 0.05, 0, 'cloth');
export const satin = paint(0.12, 0.45, 0, 'cloth'); // 绸缎，有光泽
export const skin = (c = 0xf2c39b, c2) => ({ ...paint(0, 0.16, 0, 'plain')(c, c2) });
export const leather = (c = 0x6b4527, c2) => paint(0, 0.28, 0, 'leather')(c, c2);
export const wood = (c = 0x8a5a33, c2) => paint(0, 0.1, 0, 'wood')(c, c2);
export const stone = (c = 0x8b909c, c2) => paint(0, 0.12, 0, 'stone')(c, c2);
export const steel = (c = 0xb9c2d0, c2) => paint(0.85, 0.85, 0, 'metal')(c, c2);
export const gold = (c = 0xf3b03a, c2 = 0xffd976) => paint(0.9, 0.9, 0.05, 'metal')(c, c2);
export const furry = paint(0, 0.08, 0, 'hair');
export const scaly = paint(0.15, 0.6, 0, 'scale');
export const glossy = paint(0.12, 0.8, 0, 'plain');
export const bone = (c = 0xd6cba8, c2 = 0xfbf4de) => paint(0.02, 0.3, 0, 'stone')(c, c2);
export const ice = (c = 0x9fe4ff, c2) => paint(0.3, 1, 0.22, 'crystal')(c, c2);
export const light = paint(0, 0, 1, 'plain');
// 流光：一道金光不停地从身体往外流过去，盗神的翅膀用
export const flowGold = paint(0.85, 0.9, 0.05, 'flow');
export const flowLight = paint(0, 0, 0.9, 'flow');

const KIND = { walk: 1, hit: 2, flap: 3, spin: 4, bob: 5, sway: 6 };

function smoothCurve(points, count) {
  const curve = new CatmullRomCurve3(points.map(([x, y, z = 0]) => new Vector3(x, y, z)), false, 'centripetal');
  return curve.getPoints(count);
}

// 去掉几乎在一条直线上的中间点。偏差不到 slack 的弯，在手机上还不到一个像素
function straighten(line, slack) {
  const far = (p, a, b) => { // 点到线段的距离，点可以是任意维
    const ab = b.map((v, i) => v - a[i]);
    const k = Math.max(0, Math.min(1, ab.reduce((n, v, i) => n + v * (p[i] - a[i]), 0) / (ab.reduce((n, v) => n + v * v, 0) || 1)));
    return Math.hypot(...p.map((v, i) => v - a[i] - ab[i] * k));
  };
  const keep = (from, to) => {
    let worst = slack;
    let at = 0;
    for (let i = from + 1; i < to; i++) { const d = far(line[i], line[from], line[to]); if (d > worst) { worst = d; at = i; } }
    return at ? [...keep(from, at), ...keep(at, to)] : [line[from]];
  };
  return [...keep(0, line.length - 1), line[line.length - 1]];
}
const SLACK = { body: 0.005, limb: 0.009 }; // 躯干上贴着腰带、盔甲，要准一些

// 封闭网格的三角形朝向统一成朝外
function outward(geometry) {
  const { array: p } = geometry.attributes.position;
  const index = geometry.index.array;
  let volume = 0;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3;
    const b = index[i + 1] * 3;
    const c = index[i + 2] * 3;
    volume += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  if (volume < 0) for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  geometry.computeVertexNormals();
  return geometry;
}

// 沿曲线变粗细的圆管，两头是圆的：手臂、尾巴、角、树枝。thin：细得看不出圆头，两头少一圈
function limbGeometry(points, radii, sides, rings, thin, slack) {
  const ends = thin ? [1.2] : [1.5, 1];
  const full = points.length > 2 ? smoothCurve(points, rings) : (radii.length > 2 ? [0, 0.5, 1] : [0, 1]).map((k) => new Vector3(...points[0]).lerp(new Vector3(...points[1]), k));
  const radius = (k) => { const f = k * (radii.length - 1); const i = Math.min(radii.length - 2, Math.floor(f)); return radii[i] + (radii[i + 1] - radii[i]) * (f - i); };
  const spine = straighten(full.map((c, i) => [c.x, c.y, c.z, radius(i / (full.length - 1))]), slack);
  const line = spine.map(([x, y, z]) => new Vector3(x, y, z));
  const n = line.length;
  const loops = [];
  const first = new Vector3().subVectors(line[1], line[0]).normalize();
  const last = new Vector3().subVectors(line[n - 1], line[n - 2]).normalize();
  const r0 = radius(0);
  const r1 = radius(1);
  for (const a of ends) loops.push({ c: line[0].clone().addScaledVector(first, -Math.sin(a) * r0), r: Math.cos(a) * r0, t: first });
  line.forEach((c, i) => {
    const t = i === 0 ? first : i === n - 1 ? last : new Vector3().subVectors(line[i + 1], line[i - 1]).normalize();
    loops.push({ c, r: spine[i][3], t });
  });
  for (const a of [...ends].reverse()) loops.push({ c: line[n - 1].clone().addScaledVector(last, Math.sin(a) * r1), r: Math.cos(a) * r1, t: last });
  let u = new Vector3(Math.abs(first.y) > 0.9 ? 1 : 0, Math.abs(first.y) > 0.9 ? 0 : 1, 0);
  const position = [];
  const index = [];
  loops.forEach(({ c, r, t }, j) => {
    u = u.clone().addScaledVector(t, -u.dot(t)).normalize();
    const w = new Vector3().crossVectors(t, u);
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      position.push(c.x + (u.x * Math.cos(a) + w.x * Math.sin(a)) * r, c.y + (u.y * Math.cos(a) + w.y * Math.sin(a)) * r, c.z + (u.z * Math.cos(a) + w.z * Math.sin(a)) * r);
      if (j) { const a0 = (j - 1) * sides + i; const b0 = (j - 1) * sides + ((i + 1) % sides); index.push(a0, a0 + sides, b0, b0, a0 + sides, b0 + sides); }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setIndex(index);
  return outward(g);
}

// 小块只切一刀倒角：每个角三个点，各朝一面，法线在倒角上自然过渡
function chamferGeometry(w, h, d, r) {
  const half = [w / 2, h / 2, d / 2];
  const k = Math.min(r, ...half);
  const position = [];
  const normal = [];
  const index = [];
  const id = (corner, axis) => corner * 3 + axis;
  for (let corner = 0; corner < 8; corner++) {
    const sign = [corner & 1 ? 1 : -1, corner & 2 ? 1 : -1, corner & 4 ? 1 : -1];
    for (let axis = 0; axis < 3; axis++) for (let i = 0; i < 3; i++) { position.push(sign[i] * (half[i] - (i === axis ? 0 : k))); normal.push(i === axis ? sign[i] : 0); }
    index.push(id(corner, 0), id(corner, 1), id(corner, 2));
  }
  const quad = (a, b, c, d) => index.push(a, b, c, c, b, d);
  for (let axis = 0; axis < 3; axis++) {
    const next = (axis + 1) % 3;
    const [self, u, v] = [1 << axis, 1 << next, 1 << ((axis + 2) % 3)];
    for (const side of [0, self]) {
      quad(id(side, axis), id(side | u, axis), id(side | v, axis), id(side | u | v, axis)); // 面
      for (const q of [0, u]) quad(id(side | q, axis), id(side | q | v, axis), id(side | q, next), id(side | q | v, next)); // 和下一面之间的棱
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute('edge', new BufferAttribute(new Float32Array(24).fill(0.3), 1));
  for (let i = 0; i < index.length; i += 3) { // 朝外：三角形的朝向和顶点法线一致
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    const e = [0, 1, 2].map((j) => position[b + j] - position[a + j]);
    const f = [0, 1, 2].map((j) => position[c + j] - position[a + j]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    if ([0, 1, 2].reduce((sum, j) => sum + n[j] * (normal[a + j] + normal[b + j] + normal[c + j]), 0) < 0) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  }
  g.setIndex(index);
  return g;
}

function blockGeometry(w, h, d, r) {
  const seg = 3;
  const g = new BoxGeometry(w, h, d, seg, seg, seg);
  const { position, normal } = g.attributes;
  const edge = new Float32Array(position.count);
  const v = new Vector3();
  const core = new Vector3();
  const k = Math.min(r, w / 2, h / 2, d / 2);
  const snap = (x, half) => { // 中间的细分点挪到倒角起点，大面保持平整
    const f = x / half;
    return Math.abs(f) > 0.99 || Math.abs(f) < 0.01 ? x : Math.sign(f) * (half - k);
  };
  for (let i = 0; i < position.count; i++) {
    v.set(snap(position.getX(i), w / 2), snap(position.getY(i), h / 2), snap(position.getZ(i), d / 2));
    core.set(Math.max(-w / 2 + k, Math.min(w / 2 - k, v.x)), Math.max(-h / 2 + k, Math.min(h / 2 - k, v.y)), Math.max(-d / 2 + k, Math.min(d / 2 - k, v.z)));
    v.sub(core).normalize();
    normal.setXYZ(i, v.x, v.y, v.z);
    position.setXYZ(i, core.x + v.x * k, core.y + v.y * k, core.z + v.z * k);
    edge[i] = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) < 0.9 ? 1 : 0; // 倒角的地方提亮
  }
  g.setAttribute('edge', new BufferAttribute(edge, 1));
  return g;
}

// 旋转体。sharp：轮廓的折角保持硬边；folds：[褶子数, 深度]，越往轮廓起点（下摆）越深，衣袍披风用
function latheGeometry(profile, seg, { from = 0, arc = Math.PI * 2, sharp, folds, edges = [] } = {}) {
  const n = profile.length;
  const flat = []; // 每一段的法线
  for (let j = 0; j < n - 1; j++) { const [dr, dy] = [profile[j + 1][0] - profile[j][0], profile[j + 1][1] - profile[j][1]]; const l = Math.hypot(dr, dy) || 1; flat.push([dy / l, -dr / l]); }
  const mean = (a, b) => { const x = a[0] + b[0]; const y = a[1] + b[1]; const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const at = (j, k) => { // 第 j 段在第 k 个点上的法线：折角大就用本段自己的
    const other = k === j ? flat[j - 1] : flat[j + 1];
    return other && (!sharp || flat[j][0] * other[0] + flat[j][1] * other[1] > 0.86) ? mean(flat[j], other) : flat[j];
  };
  const position = [];
  const normal = [];
  const edge = [];
  const index = [];
  const top = Math.max(...profile.map(([, y]) => y));
  const low = Math.min(...profile.map(([, y]) => y));
  const wave = (a, y) => (folds ? 1 + folds[1] * Math.cos(folds[0] * a + (folds[2] || 0)) * ((top - y) / (top - low)) ** 1.3 : 1);
  const ringOf = (k, [nr, ny], lit) => {
    const [r, y] = profile[k];
    for (let i = 0; i <= seg; i++) {
      const a = from + (i / seg) * arc;
      const w = wave(a, y);
      position.push(Math.sin(a) * r * w, y, Math.cos(a) * r * w);
      const slope = folds ? (wave(a + 0.01, y) - wave(a - 0.01, y)) / 0.02 / w : 0; // 褶子两侧的倾斜
      const nx = Math.sin(a) * nr - Math.cos(a) * nr * slope;
      const nz = Math.cos(a) * nr + Math.sin(a) * nr * slope;
      const l = Math.hypot(nx, ny, nz) || 1;
      normal.push(nx / l, ny / l, nz / l);
      edge.push(lit + (folds ? Math.max(0, Math.cos(folds[0] * a + (folds[2] || 0))) * 0.35 * ((top - y) / (top - low)) : 0));
    }
    return position.length / 3 - seg - 1;
  };
  let last = null;
  for (let j = 0; j < n - 1; j++) {
    const lit = edges.includes(j) ? 1 : 0;
    const shared = last !== null && !lit && !edges.includes(j - 1) && at(j, j) !== flat[j];
    const a = shared ? last : ringOf(j, at(j, j), lit);
    const b = ringOf(j + 1, at(j, j + 1), lit);
    for (let i = 0; i < seg; i++) {
      if (profile[j][0] > 1e-5) index.push(a + i, a + i + 1, b + i);
      if (profile[j + 1][0] > 1e-5) index.push(a + i + 1, b + i + 1, b + i);
    }
    last = b;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  g.setIndex(index);
  return g;
}

const S0 = new Vector3();
const SHADOW_SIZE = 0.16; // 比这小的零件不投影子，反正看不出来

export class Sculpt {
  constructor(detail = 1) {
    this.detail = detail;
    this.parts = [];
    this.matrix = new Matrix4();
    this.motion = null;
  }
  n(count, min = 5) { return Math.max(min, Math.round(count * this.detail)); }
  // 按零件实际大小给细分数：0.2 左右的用满，纽扣大的用几面就够，省下的面数手机上很要紧
  fine(count, size, min = 5) { return this.n(count * Math.min(1, Math.max(0.3, Math.sqrt(this.real(size) / 0.2))), min); }
  real(size) { return size * this.matrix.getMaxScaleOnAxis(); } // 算上各层缩放后的真实大小。场上 0.1 大约是 11 个像素

  // make：真正要用时才造网格，这样建模可以拆到好几帧里做
  add(make, paint, p = [0, 0, 0], o = {}) {
    const local = new Matrix4().compose(
      new Vector3(...p), new Quaternion().setFromEuler(new Euler(...(o.r || [0, 0, 0]))),
      typeof o.s === 'number' ? new Vector3(o.s, o.s, o.s) : new Vector3(...(o.s || [1, 1, 1])),
    );
    this.parts.push({ make, paint, matrix: new Matrix4().multiplyMatrices(this.matrix, local), motion: this.motion });
    return this;
  }

  // 一组零件共用位置和动作。swing: [动作, 幅度, 转轴点]
  group({ p = [0, 0, 0], r = [0, 0, 0], s = 1, swing }, build) {
    const { matrix, motion } = this;
    const scale = typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(...s);
    this.matrix = new Matrix4().multiplyMatrices(matrix, new Matrix4().compose(new Vector3(...p), new Quaternion().setFromEuler(new Euler(...r)), scale));
    if (swing) {
      const [kind, amp, at = [0, 0, 0]] = swing;
      const o = new Vector3(...at).applyMatrix4(this.matrix);
      const pair = { walk: [o.y, o.z], hit: [o.y, o.z], flap: [o.x, o.y], spin: [o.x, o.z], bob: [at[0] || 0, 0], sway: [o.y, o.x * 3] }[kind];
      this.motion = [...pair, amp, KIND[kind]];
    }
    build(this);
    this.matrix = matrix;
    this.motion = motion;
    return this;
  }

  // ---- 形状 ----
  ball(r, paint, p, o) { const [w, h] = [this.fine(14, r, 5), this.fine(9, r, 3)]; return this.add(() => new SphereGeometry(r, w, h), paint, p, o); }
  // 旋转体：[半径, 高度] 控制点，自动平滑
  lathe(points, paint, p, o = {}) {
    const wide = Math.max(...points.map(([q]) => q));
    const long = points.reduce((sum, [q, y], i) => (i ? sum + Math.hypot(q - points[i - 1][0], y - points[i - 1][1]) : 0), 0);
    let line = o.sharp ? points : smoothCurve(points, Math.max(points.length, this.fine((points.length - 1) * 2.4, long / 2))).map((v) => [Math.max(0, v.x), v.y]);
    if (!o.sharp) line = straighten(line, SLACK.body / this.real(1));
    if (line[0][1] > line[line.length - 1][1]) line = [...line].reverse(); // 统一从下往上，法线才朝外
    const seg = o.seg && o.seg <= 8 ? Math.min(o.seg, this.fine(16, wide, 4)) : Math.max(this.fine(o.seg || 16, wide, 5), o.folds ? Math.round(o.folds[0] * 3 * (o.arc || Math.PI * 2) / (Math.PI * 2)) : 0);
    return this.add(() => latheGeometry(line, seg, o), o.arc ? { ...paint, double: true } : paint, p, o);
  }
  cyl(r0, r1, h, paint, p, o = {}) { // r0 下半径，r1 上半径，边缘带小倒角
    const e = Math.min(0.018, h * 0.25, Math.max(r0, r1) * 0.25);
    return this.lathe([[0, -h / 2], [Math.max(0, r0 - e), -h / 2], [r0, -h / 2 + e], [r1, h / 2 - e], [Math.max(0, r1 - e), h / 2], [0, h / 2]], paint, p, { ...o, sharp: true, edges: [1, 3] });
  }
  cone(r, h, paint, p, o) { return this.lathe([[0, 0], [r * 0.92, 0], [r, h * 0.04], [r * 0.03, h], [0, h]], paint, p, { ...o, sharp: true }); }
  block(w, h, d, paint, p, o = {}) {
    const big = this.real(Math.max(w, h, d) * (typeof o.s === 'number' ? o.s : 1));
    const round = o.round ?? Math.min(w, h, d) * 0.22;
    return this.add(() => (big < 0.06 ? new BoxGeometry(w, h, d) : big < 0.3 ? chamferGeometry(w, h, d, round) : blockGeometry(w, h, d, round)), paint, p, o);
  }
  torus(r, tube, paint, p, o = {}) {
    const thick = this.real(tube);
    const [sides, seg] = [thick < 0.018 ? 3 : thick < 0.03 ? 4 : this.n(7), this.fine(o.seg || 18, r, 7)];
    return this.add(() => new TorusGeometry(r, tube, sides, seg, o.arc || Math.PI * 2), paint, p, o);
  }
  limb(points, radii, paint, o = {}) {
    const wide = Math.max(...radii);
    const thin = this.real(wide) < 0.045;
    const [sides, rings] = [thin ? 4 : this.fine(o.sides || 9, wide * 2.4), Math.max(points.length - 1, this.n((o.rings || 10) * (thin ? 0.5 : 0.62), 2))];
    const slack = SLACK.limb / this.real(1);
    return this.add(() => limbGeometry(points, radii, sides, rings, thin, slack), paint, [0, 0, 0], o);
  }
  gem(r, paint, p, o) { return this.add(() => new OctahedronGeometry(r), paint, p, o); }
  rock(r, paint, p, o) { return this.add(() => new IcosahedronGeometry(r, 0), paint, p, o); }
  // 平板：把 2D 轮廓挤出厚度并倒角，刀刃、旗子、翅膀用
  plate(points, depth, paint, p, o = {}) {
    const curves = this.n(5, 2);
    return this.add(() => {
      const shape = new Shape();
      if (o.smooth) { shape.moveTo(...points[0]); shape.splineThru(points.slice(1).map((q) => new Vector2(...q))); } else shape.setFromPoints(points.map((q) => new Vector2(...q)));
      if (o.hole) { const hole = new Path(); hole.absarc(o.hole[0], o.hole[1], o.hole[2], 0, Math.PI * 2, true); shape.holes.push(hole); }
      const bevel = o.bevel ?? depth * 0.5;
      const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: curves });
      g.translate(0, 0, -depth / 2);
      const nz = g.attributes.normal;
      const edge = new Float32Array(nz.count);
      for (let i = 0; i < nz.count; i++) { const k = Math.abs(nz.getZ(i)); edge[i] = k > 0.15 && k < 0.98 ? 1 : 0; } // 刀口、盾边提亮
      g.setAttribute('edge', new BufferAttribute(edge, 1));
      return g;
    }, paint, p, o);
  }

  build() {
    const steps = this.steps();
    let next = steps.next();
    while (!next.done) next = steps.next();
    return next.value;
  }

  // 一小步一小步地建，每个 yield 都可以停下来等下一帧
  * steps() {
    let vertices = 0;
    let indices = 0;
    for (const part of this.parts) {
      part.geometry = part.make();
      part.geometry.computeBoundingBox();
      const { min, max } = part.geometry.boundingBox;
      part.size = S0.subVectors(max, min).length() * part.matrix.getMaxScaleOnAxis();
      yield;
      const double = part.paint.double ? 2 : 1;
      part.count = part.geometry.attributes.position.count;
      vertices += part.count * double;
      indices += (part.geometry.index ? part.geometry.index.count : part.count) * double;
    }
    // 手机内存紧，顶点数据用整数存：法线 1 字节、颜色 2 字节、动作 2 字节（乘 SWING_SCALE 取整，着色器里除回来）
    const position = new Float32Array(vertices * 3);
    const normal = new Int8Array(vertices * 4);
    const color = new Uint16Array(vertices * 3);
    const mat = new Uint8Array(vertices * 4);
    const swing = new Int16Array(vertices * 4);
    const index = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
    const c0 = new Color();
    const c1 = new Color();
    let vi = 0;
    let ii = 0;
    let shadow = 0; // 大零件排在前面，画影子时只画它们
    this.parts.sort((a, b) => (b.size >= SHADOW_SIZE) - (a.size >= SHADOW_SIZE));
    for (const { geometry, paint, matrix, motion, count, size } of this.parts) { // 顶点很多，直接在数组上算，不经过向量对象
      const e = matrix.elements;
      const n = new Matrix3().getNormalMatrix(matrix).elements;
      const flip = matrix.determinant() < 0;
      const gp = geometry.attributes.position.array;
      const gn = geometry.attributes.normal.array;
      const ge = geometry.attributes.edge?.array;
      const low = geometry.boundingBox.min.y;
      const tall = Math.max(1e-5, geometry.boundingBox.max.y - low);
      const plain = paint.glow >= 0.5; // 自发光的不做明暗
      const shine = paint.metal > 0.5 ? 0.42 : 0.26;
      const stuff = [paint.metal * 255, paint.gloss * 255, paint.glow * 255, (paint.grain || 0) * 16];
      const move = motion && motion.map((v) => Math.max(-32767, Math.min(32767, Math.round(v * SWING_SCALE))));
      c0.set(paint.c);
      c1.set(paint.c2 ?? paint.c);
      const from = [c0.r, c0.g, c0.b];
      const to = [c1.r - c0.r, c1.g - c0.g, c1.b - c0.b];
      for (let side = 0; side < (paint.double ? 2 : 1); side++) {
        const base = vi;
        const out = side ? -127 : 127;
        for (let i = 0; i < count; i++, vi++) {
          const x = gp[i * 3];
          const y = gp[i * 3 + 1];
          const z = gp[i * 3 + 2];
          const p = vi * 3;
          const q = vi * 4;
          const high = e[1] * x + e[5] * y + e[9] * z + e[13];
          position[p] = e[0] * x + e[4] * y + e[8] * z + e[12];
          position[p + 1] = high;
          position[p + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          const a = gn[i * 3];
          const b = gn[i * 3 + 1];
          const c = gn[i * 3 + 2];
          const nx = n[0] * a + n[3] * b + n[6] * c;
          const ny = n[1] * a + n[4] * b + n[7] * c;
          const nz = n[2] * a + n[5] * b + n[8] * c;
          const k = out / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
          normal[q] = Math.round(nx * k); normal[q + 1] = Math.round(ny * k); normal[q + 2] = Math.round(nz * k);
          const up = (y - low) / tall;
          const dark = plain ? 1 : 0.8 + 0.2 * Math.min(1, Math.max(0, high / 0.75)); // 脚下偏暗，视线往上走
          const lit = plain || !ge ? 0 : ge[i] * shine;
          for (let j = 0; j < 3; j++) {
            let v = (from[j] + to[j] * up) * dark;
            if (lit) v += (1 - v) * lit * (0.35 + v);
            color[p + j] = Math.min(1, v) * 65535;
          }
          for (let j = 0; j < 4; j++) mat[q + j] = stuff[j];
          if (move) for (let j = 0; j < 4; j++) swing[q + j] = move[j];
        }
        const list = geometry.index?.array;
        const total = list ? list.length : count;
        const [second, third] = flip !== (side === 1) ? [2, 1] : [1, 2];
        for (let i = 0; i < total; i += 3) {
          index[ii++] = base + (list ? list[i] : i);
          index[ii++] = base + (list ? list[i + second] : i + second);
          index[ii++] = base + (list ? list[i + third] : i + third);
        }
        yield;
      }
      geometry.dispose();
      if (size >= SHADOW_SIZE) shadow = ii;
    }
    yield* occlude(position, normal, color, mat, index);
    const out = new BufferGeometry();
    out.setAttribute('position', new BufferAttribute(position, 3));
    out.setAttribute('normal', new BufferAttribute(normal, 4, true));
    out.setAttribute('color', new BufferAttribute(color, 3, true));
    out.setAttribute('aMat', new BufferAttribute(mat, 4, true));
    out.setAttribute('aSwing', new BufferAttribute(swing, 4));
    out.setIndex(new BufferAttribute(index, 1));
    out.computeBoundingBox();
    out.userData.shadow = shadow;
    return out;
  }
}

export const SWING_SCALE = 1000;

// 接缝阴影：把表面积撒进粗网格，顶点前方越“挤”就越暗。比逐条光线快得多，手机上也能现算。
function* occlude(position, normal, color, mat, index) {
  const cell = 0.075;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i += 3) { // 这几个循环都不用 [a, b] = […] 这种写法：没有编译加速时特别慢
    for (let j = 0; j < 3; j++) { const v = position[i + j]; if (v < lo[j]) lo[j] = v; if (v > hi[j]) hi[j] = v; }
    if (i % 6000 === 0) yield;
  }
  const dim = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 6);
  if (dim[0] * dim[1] * dim[2] > 400000) return;
  const [nx, ny] = [dim[0], dim[0] * dim[1]];
  const grid = new Float32Array(dim[0] * dim[1] * dim[2]);
  const [ox, oy, oz] = lo.map((l) => 3 - l / cell); // 坐标除以格子大小再加它，就是格子编号
  const most = cell * cell * 2;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3;
    const b = index[i + 1] * 3;
    const c = index[i + 2] * 3;
    const ax = position[a];
    const ay = position[a + 1];
    const az = position[a + 2];
    const ux = position[b] - ax;
    const uy = position[b + 1] - ay;
    const uz = position[b + 2] - az;
    const vx = position[c] - ax;
    const vy = position[c + 1] - ay;
    const vz = position[c + 2] - az;
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    const area = Math.sqrt(cx * cx + cy * cy + cz * cz) / 2;
    const at = Math.floor((ax + (ux + vx) / 3) / cell + ox) + Math.floor((ay + (uy + vy) / 3) / cell + oy) * nx + Math.floor((az + (uz + vz) / 3) / cell + oz) * ny;
    grid[at] += Math.min(area, most);
    if (i % 1500 === 0) yield;
  }
  const unit = cell * cell * 1.6;
  for (let i = 0; i < grid.length; i++) if (grid[i]) grid[i] = Math.min(1, grid[i] / unit);
  yield;
  for (let i = 0, q = 0; i < position.length; i += 3, q += 4) { // 沿法线往外两步，各看自己和上下左右前后共 7 格有多挤。这段最费时，所以展开写
    if (i % 900 === 0) yield;
    if (mat[q + 2] > 127) continue; // 自发光不压暗
    let dense = 0;
    for (let step = 0; step < 2; step++) {
      const d = (step ? 0.22 : 0.13) / 127;
      const x = (position[i] + normal[q] * d) / cell + ox;
      const y = (position[i + 1] + normal[q + 1] * d) / cell + oy;
      const z = (position[i + 2] + normal[q + 2] * d) / cell + oz;
      const ix = Math.floor(x);
      const iy = Math.floor(y) * nx;
      const iz = Math.floor(z) * ny;
      dense += (grid[ix + iy + iz] || 0) + (grid[Math.floor(x + 0.6) + iy + iz] || 0) + (grid[Math.floor(x - 0.6) + iy + iz] || 0)
        + (grid[ix + Math.floor(y + 0.6) * nx + iz] || 0) + (grid[ix + Math.floor(y - 0.6) * nx + iz] || 0)
        + (grid[ix + iy + Math.floor(z + 0.6) * ny] || 0) + (grid[ix + iy + Math.floor(z - 0.6) * ny] || 0);
    }
    const k = 1 - 0.62 * Math.min(1, dense / 7);
    color[i] *= k; color[i + 1] *= k; color[i + 2] = Math.min(65535, color[i + 2] * k * 1.02);
  }
}
