// 渲染 logo：把灯光抖动几百次取平均，得到柔和的阴影和缝隙里的暗部，再合成背景和标题。由 tools/logo.mjs 在无界面浏览器里运行。
import {
  BufferAttribute, Color, DirectionalLight, DoubleSide, FloatType, FrontSide, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NearestFilter,
  NoToneMapping, OrthographicCamera, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderer, WebGLRenderTarget,
} from '../../vendor/three/three.module.js';
import { buildThief, buildWall, FLYING } from './model.js';
import { drawTitle } from './title.js';

const { size: SIZE = 2048, passes: PASSES = 220, title = true } = window.LOGO;
const create = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
let k = 7;
const rnd = () => { k = (k * 16807) % 2147483647; return k / 2147483647; };

// ---- 3D ----
const glCanvas = create(SIZE, SIZE);
const renderer = new WebGLRenderer({ canvas: glCanvas, alpha: true, antialias: false, preserveDrawingBuffer: true });
renderer.setSize(SIZE, SIZE, false);
renderer.toneMapping = NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFSoftShadowMap;

function studio() { // 给金属反射用的摄影棚：几块柔光板
  const s = new Scene();
  s.add(new Mesh(new SphereGeometry(20, 32, 16), new MeshBasicMaterial({ color: 0x8a6a58, side: DoubleSide })));
  for (const [x, y, z, w, h, c, power] of [[-6, 7, 6, 7, 5, 0xfff4dc, 7], [8, 3, 4, 3, 9, 0xbfd8ff, 4], [0, -9, 4, 14, 5, 0xffa04a, 1.6], [0, 9, -6, 12, 4, 0xffffff, 4], [-9, -1, 1, 3, 8, 0xffc87a, 2], [-1, 2.5, 13, 13, 9, 0xfff0c8, 1.9]]) {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(c).multiplyScalar(power), side: DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  }
  return new PMREMGenerator(renderer).fromScene(s, 0.02).texture;
}
const env = studio();
const scene = new Scene();

function meshes(parts) {
  const group = new Group();
  for (const { make, paint, matrix } of parts) {
    const geometry = make();
    const p = geometry.attributes.position;
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    const [a, b, c] = [new Color(paint.c), new Color(paint.c2 ?? paint.c), new Color()];
    const color = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.lerpColors(a, b, (p.getY(i) - min.y) / Math.max(1e-5, max.y - min.y)).toArray(color, i * 3);
    geometry.setAttribute('color', new BufferAttribute(color, 3));
    const metal = paint.metal > 0.5;
    const material = paint.glow > 0.9 ? new MeshBasicMaterial({ vertexColors: true }) : new MeshPhysicalMaterial({
      vertexColors: true, side: paint.double ? DoubleSide : FrontSide, metalness: metal ? 1 : 0, roughness: metal ? 0.2 : paint.gloss > 0.7 ? 0.16 : 0.62 - paint.gloss * 0.5,
      envMap: env, envMapIntensity: metal ? 1.15 : 0.32, sheen: metal || paint.gloss > 0.3 ? 0 : 0.5, sheenRoughness: 0.5, sheenColor: new Color(paint.c2 ?? paint.c).lerp(new Color(0xffffff), 0.35),
    });
    const m = new Mesh(geometry, material);
    m.matrixAutoUpdate = false;
    m.matrix.copy(matrix);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
  scene.add(group);
  return group;
}
const hero = meshes(buildThief());
const wall = meshes(buildWall());
meshes(FLYING);
if (title) { hero.position.set(0, 0.12, 0); wall.position.y = 0.3; } else { hero.position.set(0, -0.12, 0); wall.position.y = -0.12; }

const lamp = (color) => {
  const l = new DirectionalLight(color, 1);
  l.castShadow = true;
  l.shadow.mapSize.set(2048, 2048);
  Object.assign(l.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 1, far: 30 });
  l.shadow.bias = -0.0006;
  l.shadow.normalBias = 0.02;
  scene.add(l, l.target);
  return l;
};
const key = lamp(0xfff0d8);
const dome = lamp(0xffffff);
const rim = lamp(0xffd9a0);
const cold = lamp(0x8fd0ff);
key.intensity = 2.5; rim.intensity = 2.6; cold.intensity = 1.7;

const camera = new PerspectiveCamera(24, 1, 1, 60);
camera.position.set(0.1, title ? -0.3 : 0, title ? 12.9 : 12.1);
camera.lookAt(0.05, title ? -0.74 : -0.42, 0);

const target = () => new WebGLRenderTarget(SIZE, SIZE, { type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter });
const shot = target();
let sum = target();
let next = target();
const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quad = (fragmentShader, uniforms) => {
  const s = new Scene();
  const material = new ShaderMaterial({ uniforms, fragmentShader, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', depthTest: false, depthWrite: false });
  s.add(new Mesh(new PlaneGeometry(2, 2), material));
  return { s, u: uniforms };
};
const blend = quad('uniform sampler2D a, b; uniform float w; varying vec2 v; void main(){ gl_FragColor = mix(texture2D(a, v), texture2D(b, v), w); }', { a: { value: null }, b: { value: null }, w: { value: 1 } });
const D = new Vector3();
renderer.setClearColor(0x000000, 0);
for (let i = 0; i < PASSES; i++) {
  key.position.set(-4.2 + (rnd() - 0.5) * 2.4, 7.2 + (rnd() - 0.5) * 2.4, 7.5 + (rnd() - 0.5) * 2.4);
  rim.position.set(5.5 + (rnd() - 0.5) * 2, 5.5 + (rnd() - 0.5) * 2, -6.5);
  cold.position.set(-7 + (rnd() - 0.5) * 2, 1.5 + (rnd() - 0.5) * 2, -5);
  do D.set(rnd() * 2 - 1, rnd() * 1.5 - 0.5, rnd() * 2 - 1); while (D.lengthSq() > 1 || D.lengthSq() < 0.05 || D.z < -0.35);
  D.normalize();
  dome.position.copy(D).multiplyScalar(12);
  dome.color.set(0xffc49a).lerp(new Color(0xdfe6ff), Math.min(1, Math.max(0, D.y * 1.1 + 0.42)));
  dome.intensity = 3;
  camera.setViewOffset(SIZE, SIZE, rnd() - 0.5, rnd() - 0.5, SIZE, SIZE);
  renderer.setRenderTarget(shot);
  renderer.clear();
  renderer.render(scene, camera);
  blend.u.a.value = sum.texture; blend.u.b.value = shot.texture; blend.u.w.value = 1 / (i + 1);
  renderer.setRenderTarget(next);
  renderer.render(blend.s, flat);
  [sum, next] = [next, sum];
}
const develop = quad(`uniform sampler2D a; varying vec2 v;
  vec3 curve(vec3 x){ x *= 0.92; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0., 1.); }
  void main(){ vec4 t = texture2D(a, v); vec3 c = t.a > 0. ? t.rgb / t.a : vec3(0.); c = curve(c); float l = dot(c, vec3(.3, .59, .11)); c = clamp(mix(vec3(l), c, 1.22), 0., 1.); c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); gl_FragColor = vec4(c * t.a, t.a); }`, { a: { value: sum.texture } });
renderer.setRenderTarget(null);
renderer.clear();
renderer.render(develop.s, flat);

if (window.LOGO.bare) document.body.textContent = glCanvas.toDataURL('image/png'); // 封面只要透明底的人物
else compose();

// ---- 合成 ----
function compose() {
const out = create(SIZE, SIZE);
const g = out.getContext('2d');
const u = SIZE / 1024;
const center = [512 * u, (title ? 400 : 450) * u];
const bg = g.createRadialGradient(...center, 20 * u, ...center, 760 * u);
for (const [q, c] of window.LOGO.sky ?? [[0, '#fff3a6'], [0.28, '#5fe3e8'], [0.62, '#1f8fe0'], [1, '#1a3fa6']]) bg.addColorStop(q, c);
g.fillStyle = bg;
g.fillRect(0, 0, SIZE, SIZE);
g.save(); // 放射光
g.translate(...center);
const ray = g.createRadialGradient(0, 0, 60 * u, 0, 0, 800 * u);
ray.addColorStop(0, 'rgba(255,255,220,0.55)'); ray.addColorStop(1, 'rgba(255,255,255,0.06)');
g.fillStyle = ray;
for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + 0.11; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a - 0.105) * 1100 * u, Math.sin(a - 0.105) * 1100 * u); g.lineTo(Math.cos(a + 0.105) * 1100 * u, Math.sin(a + 0.105) * 1100 * u); g.fill(); }
g.restore();

g.save(); // 人物背后一圈暗影，和背景拉开
g.shadowColor = 'rgba(16,20,80,0.55)';
g.shadowBlur = 46 * u;
g.shadowOffsetY = 12 * u;
g.drawImage(glCanvas, 0, 0);
g.restore();
g.drawImage(glCanvas, 0, 0);

function sparkle(x, y, r) { // 四角星闪光
  g.save();
  g.translate(x * u, y * u);
  g.globalCompositeOperation = 'lighter';
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, r * 0.9 * u);
  glow.addColorStop(0, 'rgba(255,250,210,0.75)'); glow.addColorStop(1, 'rgba(255,220,120,0)');
  g.fillStyle = glow; g.fillRect(-r * u, -r * u, 2 * r * u, 2 * r * u);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#fffef2';
  g.beginPath();
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; const b = a + Math.PI / 4; g.lineTo(Math.cos(a) * r * u, Math.sin(a) * r * u); g.lineTo(Math.cos(b) * r * 0.16 * u, Math.sin(b) * r * 0.16 * u); }
  g.fill();
  g.restore();
}
for (const s of window.LOGO.sparkles ?? []) sparkle(...s);
if (title) drawTitle(g, { x: 512 * u, y: 850 * u, size: 218 * u, create });

// 大图逐级缩小到最终尺寸，边缘更细腻
const final = create(1024, 1024);
const f = final.getContext('2d');
f.imageSmoothingQuality = 'high';
f.drawImage(out, 0, 0, 1024, 1024);
document.body.textContent = final.toDataURL('image/png');
}
