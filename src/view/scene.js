// 3D 场景：地图、单位、怪物、血条、镜头。只读游戏状态。
import {
  CanvasTexture, CircleGeometry, Color, DirectionalLight, DoubleSide, HemisphereLight, InstancedMesh, LinearFilter, Matrix4,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, OrthographicCamera, PerspectiveCamera, PlaneGeometry, RingGeometry, Scene, ShaderMaterial,
  SphereGeometry, SRGBColorSpace, Vector3, WebGLRenderer,
} from '../../vendor/three/three.module.js';
import { PADS, SPECIALS } from '../core/config.js';
import { UNITS, canPlace, isFused, maxLevel, rangeAt } from '../core/units.js';
import { MANA } from '../core/game.js';
import { Batch, castBigParts, flush, propMaterial, SHADOWS, SUN } from './actors.js';
import { createFx } from './fx.js';
import { buildAhead, createStudio, geometryFor, unitScale } from './portraits.js';
import { ARROW } from './letters.js';
import { Sculpt, ice } from './models/sculpt.js';
import { buildChest, buildPad, buildPortal, buildProps, buildVault, createGround, PORTAL, VAULT } from './models/world.js';

const CAMERA_DIR = new Vector3(0, Math.sin(0.93), Math.cos(0.93));
// 镜头必须装下的范围：路的四角，后排留出单位的高度
const CORNERS = [[-3.65, 0, -4.6], [3.05, 0, -4.6], [-3.05, 1.5, -4.2], [3.05, 1.5, -4.2], [-3.25, 0, 5.0], [3.05, 0, 5.0]].map((c) => new Vector3(...c));
const SHADOW_MAP = 768;
export const CHEST = { y: 1.5, z: 0.2 }; // 左右位置由界面的三块说明牌决定

const BAR = { boss: [1.7, 2.45], warlord: [1.15, 1.62], ogre: [0.72, 1.42], knight: [0.56, 1.22], wolf: [0.5, 0.95], grunt: [0.5, 1.0], imp: [0.42, 0.82],
  shade: [0.52, 1.24], shell: [0.62, 0.92], hare: [0.46, 1.12], boar: [0.9, 1.55], treant: [0.66, 1.4], crystal: [0.62, 1.3], slime: [0.6, 0.82], slimelet: [0.34, 0.46], bull: [0.72, 1.12] };
const ENEMY_SIZE = { boss: 1.12, warlord: 1.1, ogre: 1.05, knight: 0.98, wolf: 1.05, grunt: 1.08, imp: 1.05,
  shade: 1.1, shell: 1.12, hare: 1.12, boar: 1.12, treant: 1.08, crystal: 1.08, slime: 1.08, slimelet: 1.12, bull: 1.08 };
const AURA = { thief: 0xffc83a, kingdom: 0xffe27a, frost: 0x8fe4ff, flame: 0xff8a2a, storm: 0x8fc8ff, forest: 0x8aff6a }; // 满级单位脚下冒的光点
// 地狱难度：带特性的怪身上蒙一层特性的颜色。生命厚的个头大，分裂出来的个头小
const TRAIT_TINT = Object.fromEntries(Object.entries(SPECIALS).map(([id, { color }]) => { const c = new Color(color); return [id, [c.r, c.g, c.b, 0.3]]; }));
const sizeOf = (e) => (e.small ? 0.64 : e.trait === 'boar' ? 1.2 : 1);
const PORTAL_TURN = -0.85; // 门面朝镜头偏一点，不然只看得到侧边
const STRIDE = { boss: 3.4, warlord: 4.6, ogre: 4.6, wolf: 5.4, imp: 9.5, shade: 6, shell: 7.5, hare: 4.6, boar: 4.8, treant: 5, crystal: 5.4, slime: 5.2, slimelet: 7, bull: 5 };
const HOP = { hare: 0.2, slime: 0.15, slimelet: 0.14 }; // 走路时跳多高，没写的是 0.045

export function createScene(platform) {
  const renderer = new WebGLRenderer({ canvas: platform.canvas, antialias: true });
  renderer.autoClear = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = SHADOWS;
  renderer.shadowMap.autoUpdate = false;
  const studio = createStudio(renderer);

  const scene = new Scene();
  scene.background = new Color(0x5d9a42);
  scene.add(new HemisphereLight(0xdce8ff, 0x7d8a58, 1.55));
  const sun = new DirectionalLight(0xffeccc, 2.7);
  sun.position.copy(SUN).multiplyScalar(14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
  sun.shadow.bias = -0.0012;
  sun.shadow.normalBias = 0.022;
  Object.assign(sun.shadow.camera, { left: -6.2, right: 6.2, top: 7, bottom: -7, near: 2, far: 28 });
  scene.add(sun);
  const camera = new PerspectiveCamera(27, 1, 1, 80);

  // ---- 静态景物 ----
  const meadow = new Mesh(new PlaneGeometry(40, 44).rotateX(-Math.PI / 2), new MeshLambertMaterial({ color: 0x5d9a42 }));
  meadow.position.y = -0.03;
  scene.add(meadow, createGround(platform.createCanvas));
  const prop = (geometry, x = 0, z = 0, scale = 1) => {
    const mesh = new Mesh(geometry, propMaterial);
    mesh.position.set(x, 0, z);
    mesh.scale.setScalar(scale);
    mesh.castShadow = mesh.receiveShadow = true;
    castBigParts(mesh, geometry);
    scene.add(mesh);
    return mesh;
  };
  prop(buildProps());
  prop(buildPortal(), ...PORTAL, 0.92).rotation.y = PORTAL_TURN;
  const swirl = createSwirl(platform.createCanvas);
  swirl.position.set(PORTAL[0], 0.68, PORTAL[1]);
  scene.add(swirl);
  const vault = new Batch(buildVault(), 1, scene);
  const pads = new Batch(buildPad(), PADS.length, scene);
  // 宝箱单独一层：先把战场压暗，再画宝箱
  const chestScene = new Scene();
  const chestSun = new DirectionalLight(0xffeccc, 2.7);
  chestSun.position.copy(SUN).multiplyScalar(14);
  chestScene.add(new HemisphereLight(0xdce8ff, 0x7d8a58, 1.8), chestSun);
  const chests = new Batch(buildChest(), 3, chestScene, false);
  const dimScene = new Scene();
  const dim = new MeshBasicMaterial({ color: 0x140c1e, transparent: true, opacity: 0, depthTest: false });
  dimScene.add(new Mesh(new PlaneGeometry(2, 2), dim));

  const glowRing = (inner, outer, color) => new Mesh(new RingGeometry(inner, outer, 28).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color, transparent: true, side: DoubleSide, depthWrite: false }));
  const padMarks = PADS.map(([x, z]) => { const m = glowRing(0.42, 0.6, 0xffd23f); m.position.set(x, 0.13, z); scene.add(m); return m; });

  // ---- 会动的东西 ----
  const batches = {};
  const batchFor = (key, capacity) => (batches[key] ||= new Batch(geometryFor(key), capacity, scene));
  const frozen = new Batch(iceShell(), 40, scene, false);
  const units = PADS.map(() => null); // { type, punch, aim, turn, born }
  const seen = new Map(); // 怪物 id → { hp, flash, turn }
  const bubbles = createBubbles(scene); // 晶石卫士和“护盾”特性的护盾
  let corpses = [];

  const bars = (order, depth = false) => {
    const m = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ depthTest: depth, transparent: true }), 110);
    for (let i = 0; i < 110; i++) m.setColorAt(i, new Color(0xffffff));
    m.frustumCulled = false;
    m.renderOrder = order;
    scene.add(m);
    return m;
  };
  const barBack = bars(6);
  const barFill = bars(7);
  let barCount = 0;

  const fx = createFx(scene, camera, platform.createCanvas);

  // ---- 界面盖在最上层：分成几块画布，哪块变了只传哪块 ----
  const hudCamera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 5);
  hudCamera.position.z = 1;
  const hudScene = new Scene();

  let size = { w: 1, h: 1, dpr: 1 };
  let sharp = 2; // 每个逻辑像素画几个真像素，手机吃力时会调低
  let chestX = [];
  let clock = 0;
  let shake = 0;
  let swap = 0; // 换一批宝箱时从 1 降到 0：转一圈、跳一下
  let frames = 0;
  const v = new Vector3();
  const m4 = new Matrix4();
  const s3 = new Vector3();
  const tone = new Color();

  function project(x, y, z) {
    v.set(x, y, z).project(camera);
    return { x: (v.x + 1) / 2 * size.w, y: (1 - v.y) / 2 * size.h };
  }

  // 让地图正好填满界面留出来的区域
  function fitCamera(region) {
    camera.clearViewOffset();
    camera.aspect = size.w / size.h;
    const bounds = (dist) => {
      camera.position.copy(CAMERA_DIR).multiplyScalar(dist);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      const pts = CORNERS.map((c) => project(c.x, c.y, c.z));
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
    };
    let near = 8;
    let far = 70;
    for (let i = 0; i < 24; i++) {
      const mid = (near + far) / 2;
      const b = bounds(mid);
      if (b.r - b.l > region.right - region.left || b.b - b.t > region.bottom - region.top) near = mid;
      else far = mid;
    }
    const b = bounds(far);
    camera.setViewOffset(size.w, size.h, (b.l + b.r - region.left - region.right) / 2, (b.t + b.b - region.top - region.bottom) / 2, size.w, size.h);
    camera.updateProjectionMatrix();
  }

  function resize(next, region) {
    size = next;
    renderer.setPixelRatio(Math.min(next.dpr, platform.maxPixelRatio, sharp));
    renderer.setSize(next.w, next.h, false);
    fitCamera(region);
    // 宝箱对齐说明牌：同一高度和深度上，屏幕横坐标和世界横坐标是线性关系
    const x0 = project(0, CHEST.y, CHEST.z).x;
    const perUnit = project(1, CHEST.y, CHEST.z).x - x0;
    chestX = region.chests.map((x) => (x - x0) / perUnit);
  }

  // 界面的一层：一块画布贴在屏幕的某个矩形上。矩形用 0..1 的屏幕比例，左上角是原点
  function hudLayer(canvas) {
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.generateMipmaps = false;
    map.minFilter = LinearFilter;
    const mesh = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
    mesh.renderOrder = hudScene.children.length;
    mesh.visible = false;
    hudScene.add(mesh);
    return {
      changed() { map.needsUpdate = true; },
      show(on) { mesh.visible = on; },
      // grow：以 (px, py) 为中心缩放并淡入，弹出按钮用
      place({ x, y, w, h }, grow = 1, px = 0, py = 0) {
        const k = 0.6 + 0.4 * grow;
        mesh.position.set((px + (x + w / 2 - px) * k) * 2 - 1, 1 - (py + (y + h / 2 - py) * k) * 2, 0);
        mesh.scale.set(w * 2 * k, h * 2 * k, 1);
        mesh.material.opacity = grow;
      },
      dispose() { hudScene.remove(mesh); map.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); },
    };
  }

  function bar(x, y, z, w, k, color, h = 0.1) {
    if (barCount >= 108) return;
    barBack.setMatrixAt(barCount, m4.compose(v.set(x, y, z), camera.quaternion, s3.set(w + 0.06, h + 0.055, 1)));
    barBack.setColorAt(barCount, tone.set(0x1a121c));
    const fill = Math.max(0.02, Math.min(1, k));
    v.set(-(w * (1 - fill)) / 2, 0, 0.001).applyQuaternion(camera.quaternion);
    barFill.setMatrixAt(barCount, m4.compose(v.add(s3.set(x, y, z)), camera.quaternion, s3.set(w * fill, h, 1)));
    barFill.setColorAt(barCount, tone.set(color));
    barCount += 1;
  }

  const ease = (k) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
  function syncUnits(state, dt, selectedPad) {
    state.towers.forEach((t, i) => {
      if (!t) { units[i] = null; return; }
      if (!units[i] || units[i].type !== t.type) units[i] = { type: t.type, punch: 0, aim: 0, turn: 0, born: 0, idle: 9, seed: i * 1.7, morph: 0 };
      const u = units[i];
      u.punch = Math.max(0, u.punch - dt * 4.5);
      u.born = Math.min(1, u.born + dt * 2.6);
      u.idle += dt;
      const want = u.idle > 2 ? 0 : Math.max(-1.9, Math.min(1.9, u.aim)); // 不完全背对镜头，闲下来就转回正面
      u.turn += (want - u.turn) * Math.min(1, dt * (u.idle > 2 ? 4 : 12));
      const [x, z] = PADS[i];
      const def = UNITS[t.type];
      const top = t.level >= maxLevel(t.type);
      u.morph = Math.max(0, u.morph - dt * 1.7); // 刚升级：转一圈、发白光，换成新形态
      const pop = Math.sin(Math.min(1, u.morph) * Math.PI) * 0.2;
      const scale = unitScale(t.type, t.level) * (1 + pop);
      const drop = ease(u.born);
      const breath = 1 + Math.sin(clock * 2.4 + u.seed) * 0.012;
      const squash = Math.sin(Math.min(1, u.punch) * Math.PI) * 0.05;
      let tint;
      if (u.morph > 0) tint = [1.3, 1.2, 0.85, 0.95 * u.morph ** 1.4];
      else if (i === selectedPad) tint = [1, 0.95, 0.7, 0.16 + Math.sin(clock * 6) * 0.08];
      else if (state.buffs.dmg.t > 0) tint = [1, 0.62, 0.3, 0.16];
      batchFor(`${t.type}:${t.level}`, PADS.length).push({ x, y: 0.1 + (1 - Math.min(1, drop)) * 1.6 + pop * 1.2, z, turn: u.turn + u.morph ** 2 * 6.283, scale: scale * breath * (1 - squash) * Math.min(1.05, drop + 0.15), wide: scale * (1 + squash) * Math.min(1.05, drop + 0.15), hit: Math.sin(u.punch * Math.PI * 0.9), time: clock + u.seed, tint });
      if (def.skill.active) bar(x, 0.05, z + 0.62, 0.62, t.mana / MANA, t.mana >= MANA * 0.98 ? 0x9fe8ff : 0x3f8cff, 0.065);
      if (isFused(t)) fx.wings({ x, y: 0.1 + pop * 1.2, z, turn: u.turn + u.morph ** 2 * 6.283, scale, time: clock + u.seed }, dt);
      if (isFused(t) && Math.random() < dt * 8) fx.sparkle({ x: x + (Math.random() - 0.5) * 1.1, y: 0.2 + Math.random() * 1.3, z: z + (Math.random() - 0.5) * 0.6 }, Math.random() > 0.3 ? 0xffc83a : 0xff5a7a, 0.24);
      if (top && Math.random() < dt * 4) fx.sparkle({ x: x + (Math.random() - 0.5) * 0.9, y: 0.15, z: z + (Math.random() - 0.5) * 0.8 }, AURA[def.faction], 0.2);
      if ((def.rarity === 'red' || def.rarity === 'gold') && Math.random() < dt * (def.rarity === 'red' ? 5 : 2.5)) fx.sparkle({ x: x + (Math.random() - 0.5) * 0.8, y: 0.2, z: z + (Math.random() - 0.5) * 0.7 }, def.rarity === 'red' ? 0xff5a4a : 0xffc83a, 0.16);
    });
  }

  function syncEnemies(state, dt) {
    const alive = new Set();
    for (const e of state.enemies) {
      alive.add(e.id);
      let s = seen.get(e.id);
      if (!s) { s = { hp: e.hp, flash: 0, turn: Math.atan2(e.dx, e.dz), type: e.type, size: sizeOf(e) }; seen.set(e.id, s); }
      if (e.hp < s.hp - e.maxHp * 0.004) s.flash = 0.09;
      s.hp = e.hp;
      s.flash = Math.max(0, s.flash - dt);
      const want = Math.atan2(e.dx, e.dz);
      s.turn += Math.atan2(Math.sin(want - s.turn), Math.cos(want - s.turn)) * Math.min(1, dt * 9);
      const stuck = e.freezeT > 0;
      const phase = e.d * (STRIDE[e.type] || 6.6) + e.id;
      s.dodge = Math.max(0, (s.dodge || 0) - dt * 3.6); // 躲开攻击时往旁边闪一下
      const lane = ((e.id * 0.37) % 1 - 0.5) * (e.elite ? 0 : 0.32) + Math.sin(s.dodge * Math.PI) * (e.id % 2 ? 0.34 : -0.34); // 错开一点，不排成一条线
      Object.assign(s, { x: e.x + e.dz * lane, z: e.z + e.dx * lane });
      let tint;
      if (s.flash > 0) tint = [1, 1, 1, 0.55];
      else if (s.dodge > 0.1) tint = [0.75, 0.45, 1.3, 0.75 * s.dodge];
      else if (stuck) tint = [0.5, 0.85, 1.15, 0.72];
      else if (e.burnT > 0) tint = [1.15, 0.45, 0.15, 0.32 + Math.sin(clock * 14 + e.id) * 0.1];
      else if (e.poisonT > 0) tint = [0.45, 1, 0.25, 0.42];
      else if (e.slowT > 0) tint = [0.5, 0.8, 1.1, 0.42];
      else if (e.markT > 0 || e.breakT > 0) tint = [1, 0.4, 0.9, 0.22];
      else if (e.trait) tint = TRAIT_TINT[e.trait];
      const grown = Math.max(0.01, Math.min(1, (e.d - 0.95) * 2.5)); // 从传送门里长出来
      const k = ENEMY_SIZE[e.type] * s.size * grown;
      const jelly = HOP[e.type] && e.type.startsWith('slime') && !stuck ? 0.13 * Math.cos(phase * 2) : 0; // 果冻落地压扁、跳起拉长
      batchFor(`enemy:${e.type}`, 60).push({ x: s.x, y: stuck ? 0 : Math.abs(Math.sin(phase)) * (HOP[e.type] ?? 0.045) * k, z: s.z, turn: s.turn, scale: k * (1 - jelly), wide: k * (1 + jelly * 0.7), walk: stuck ? 0.35 : Math.sin(phase), time: clock, tint });
      if (e.shield > 0) { s.block = Math.max(0, (s.block || 0) - dt * 5); bubbles.push(s.x, 0.56 * k, s.z, 0.68 * k * (1 + s.block * 0.12), 0.45 + 0.55 * e.shield / e.shieldMax + s.block * 1.4); }
      if (e.regen && e.hp < e.maxHp && e.burnT <= 0 && e.poisonT <= 0 && Math.random() < dt * 8) fx.sparkle({ x: s.x + (Math.random() - 0.5) * 0.5, y: 0.2, z: s.z + (Math.random() - 0.5) * 0.4 }, 0x7dff6a, 0.24);
      if ((e.type === 'hare' || e.trait === 'hare') && !stuck && k > 0.5 && Math.random() < dt * (e.trait ? 9 : 22)) fx.streak({ x: s.x - e.dx * 0.25, y: 0.2 + Math.random() * 0.5, z: s.z - e.dz * 0.25 }, e, 0x9af6e6);
      if (stuck) frozen.push({ x: s.x, y: 0, z: s.z, scale: BAR[e.type][1] * s.size - 0.1, time: clock });
      if (e.burnT > 0 && Math.random() < dt * 9) fx.sparkle({ x: s.x, y: 0.4 * k, z: s.z }, 0xff7a2a, 0.3);
      if (e.poisonT > 0 && Math.random() < dt * 5) fx.sparkle({ x: s.x, y: 0.6 * k, z: s.z }, 0x7be03a, 0.2);
      if (grown > 0.5 && (e.type !== 'boss' || e.small) && (e.hp < e.maxHp || e.elite)) bar(s.x, BAR[e.type][1] * s.size, s.z, BAR[e.type][0] * s.size, e.hp / e.maxHp, e.elite ? 0xff8a2a : 0xf0483a, e.elite ? 0.15 : 0.085);
    }
    for (const [id, s] of seen) {
      if (alive.has(id)) continue;
      if (s.hp > 0) corpses.push({ ...s, t: 0 });
      seen.delete(id);
    }
    corpses = corpses.filter((c) => { c.t += dt * 3.2; return c.t < 1; });
    for (const c of corpses) { // 倒下时压扁变淡
      const k = ENEMY_SIZE[c.type] * c.size;
      batchFor(`enemy:${c.type}`, 60).push({ x: c.x, y: Math.sin(c.t * Math.PI) * 0.3, z: c.z, turn: c.turn + c.t * 2.5, scale: k * (1 - c.t), wide: k * (1 - c.t * 0.45), time: clock, tint: [1, 0.85, 0.75, 0.5] });
    }
  }

  const portraits = {};
  const photo = (key) => (portraits[key] ||= studio.photo(key, 224, platform.createCanvas));
  return {
    project, resize, hudLayer,
    portrait: (id, level = 0) => photo(`${id}:${level}`),
    mugshot: (enemy) => photo(`enemy:${enemy}`),
    // 提前备好一个模型和它的弹体，升级、开火时就不会卡。每次只做到 until 为止，全备好了返回 true
    prepare(key, until) {
      if (batches[key]) return true;
      if (!buildAhead(key, until)) return false;
      const [id, level] = key.split(':');
      if (id === 'enemy') { batchFor(key, 60); return false; }
      fx.prepare(id, Number(level) >= maxLevel(id));
      batchFor(key, PADS.length);
      return false; // 这一帧做得够多了，下一个等下一帧
    },
    // 头像同理：模型算好了才拍
    prepareFace(key, until) { if (portraits[key]) return true; if (buildAhead(key, until)) photo(key); return false; },
    // 手机跟不上时省一点：0 不省，1、2 依次降低清晰度、减少火花
    easeOff(level) { sharp = [2, 1.65, 1.35][level]; fx.thin([1, 0.7, 0.45][level]); renderer.setPixelRatio(Math.min(size.dpr, platform.maxPixelRatio, sharp)); },
    // 单位脚边的小标记：{ pad, text, color }；text 不填就是“钱够升级”的箭头
    label(list) {
      fx.label(list.map(({ pad, text, color }) => (text
        ? { text, color, size: 0.8, x: PADS[pad][0], y: 0.06, z: PADS[pad][1] + 0.78 }
        : { text: ARROW, color: 0x7dff6a, size: 0.85, x: PADS[pad][0] + 0.47, y: 0.1, z: PADS[pad][1] + 0.12 })));
    },
    onEvent(e) {
      fx.onEvent(e);
      const u = e.pad !== undefined && units[e.pad];
      const at = e.type === 'chain' ? e.points?.[0] : e.type === 'fire' || e.type === 'line' ? e : null;
      if (u && at) { u.punch = 1; u.idle = 0; u.aim = Math.atan2(at.x - PADS[e.pad][0], at.z - PADS[e.pad][1]); }
      if (u && e.type === 'cast') u.punch = 1;
      if (u && (e.type === 'upgrade' || e.type === 'fuse')) u.morph = 1;
      if (e.type === 'fuse') shake = 0.4;
      if (e.type === 'leak') shake = 0.35;
      if (e.type === 'dodge' || e.type === 'block') { const s = seen.get(e.id); if (s) s[e.type] = 1; }
      if (e.type === 'boss') shake = 0.6;
      if (e.type === 'relicReroll') swap = 1;
      if (e.type === 'blast' && e.look === 'meteor') shake = Math.max(shake, 0.12);
    },
    reset() {
      units.fill(null);
      seen.clear();
      corpses = [];
      fx.clear();
    },
    // focus：{ card: 单位 id, pad: 选中的单位位置, over: 卡拖到了哪个石台上 }
    render(state, dt, focus) {
      clock += dt;
      shake = Math.max(0, shake - dt);
      swap = Math.max(0, swap - dt * 2);
      const batchList = [...Object.values(batches), frozen, vault, pads, chests, bubbles];
      for (const b of batchList) b.begin();
      barCount = 0;
      vault.push({ x: VAULT[0], y: shake > 0 ? Math.sin(clock * 60) * 0.04 : 0, z: VAULT[1], scale: 0.92, time: clock });
      PADS.forEach(([x, z], i) => { if (!state.towers[i]) pads.push({ x, z, scale: 1 }); });
      syncUnits(state, dt, focus.pad);
      syncEnemies(state, dt);
      if (state.phase === 'relic') chestX.slice(0, state.relicOffer.length).forEach((x, i) => chests.push({ x, y: CHEST.y + Math.sin(clock * 2.6 + i) * 0.07 + Math.sin(swap * Math.PI) * 0.25, z: CHEST.z, scale: 1, turn: Math.sin(clock * 1.5 + i) * 0.18 + swap * swap * Math.PI * 2, time: clock }));
      for (const b of [...Object.values(batches), frozen, vault, pads, chests, bubbles]) b.end();
      barBack.count = barFill.count = barCount;
      for (const m of [barBack, barFill]) { m.visible = barCount > 0; if (barCount) { flush(m.instanceMatrix, barCount); flush(m.instanceColor, barCount); } }

      const chosen = focus.pad !== null && state.towers[focus.pad];
      const over = focus.card ? focus.over ?? null : null;
      const ring = chosen && chosen.s ? { at: focus.pad, r: chosen.s.range } : over !== null ? { at: over, r: rangeAt(focus.card, state.towers[over]?.type === focus.card ? Math.min(maxLevel(focus.card), state.towers[over].level + 1) : 0) } : null; // 拖到同名单位上是升级，画升级后的射程
      fx.range(ring && { x: PADS[ring.at][0], z: PADS[ring.at][1] }, ring?.r);
      fx.update(state.phase === 'play' ? dt : dt * 0.5, state, clock);
      padMarks.forEach((m, i) => {
        const t = state.towers[i];
        m.visible = !!focus.card && canPlace(state.towers, focus.card, i); // 黄圈能上阵，绿圈能升级
        m.material.color.set(t ? 0x6aff7a : 0xffd23f);
        m.material.opacity = i === over ? 1 : (t ? 0.5 : 0.75) + Math.sin(clock * 6) * 0.2;
        m.scale.setScalar(i === over ? 1.35 : 1);
      });
      swirl.rotation.z = -clock * 1.4;
      camera.position.x += Math.sin(clock * 70) * shake * 0.05;
      renderer.setClearColor(0x5d9a42, 1);
      renderer.clear();
      renderer.shadowMap.needsUpdate = (frames += 1) % 2 === 0; // 影子隔帧更新
      renderer.render(scene, camera);
      if (state.phase === 'relic') {
        dim.opacity = Math.min(0.55, dim.opacity + dt * 2.5);
        renderer.render(dimScene, hudCamera);
        renderer.clearDepth();
        renderer.render(chestScene, camera);
      } else dim.opacity = 0;
      camera.position.x -= Math.sin(clock * 70) * shake * 0.05;
      renderer.clearDepth();
      renderer.render(hudScene, hudCamera);
    },
    info: () => renderer.info,
  };
}

// 半透明的护盾球：边缘亮、中间透，挨打时整个亮一下
function createBubbles(scene, capacity = 60) {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vK;
      void main() {
        vec4 at = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); vV = normalize(-at.xyz); vK = instanceColor.r;
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; varying float vK;
      void main() {
        float rim = pow(1.0 - max(dot(normalize(vN), normalize(vV)), 0.0), 2.2);
        float shine = smoothstep(0.93, 0.99, dot(normalize(vN), normalize(vec3(-0.45, 0.7, 0.6))));
        gl_FragColor = vec4(mix(vec3(0.12, 0.55, 1.0), vec3(0.75, 0.97, 1.0), rim) + shine, clamp((0.14 + rim * 0.95) * vK + shine * 0.8, 0.0, 0.95));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new InstancedMesh(new SphereGeometry(1, 22, 16), material, capacity);
  for (let i = 0; i < capacity; i++) mesh.setColorAt(i, new Color(1, 1, 1));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  scene.add(mesh);
  const m = new Matrix4();
  const c = new Color();
  return {
    begin() { mesh.count = 0; },
    push(x, y, z, r, k) { const i = mesh.count; if (i >= capacity) return; mesh.setMatrixAt(i, m.makeScale(r, r, r).setPosition(x, y, z)); mesh.setColorAt(i, c.setRGB(k, k, k)); mesh.count = i + 1; },
    end() { mesh.visible = mesh.count > 0; if (mesh.visible) { flush(mesh.instanceMatrix, mesh.count); flush(mesh.instanceColor, mesh.count); } },
  };
}

// 传送门里的漩涡
function createSwirl(createCanvas) {
  const n = 256;
  const canvas = createCanvas(n, n);
  const g = canvas.getContext('2d');
  const f = g.createRadialGradient(n / 2, n / 2, 4, n / 2, n / 2, n / 2);
  for (const [k, c] of [[0, '#fff3ff'], [0.15, '#e8a0ff'], [0.5, '#8a2ae0'], [0.9, '#3a0f78'], [1, '#1c0640']]) f.addColorStop(k, c);
  g.fillStyle = f;
  g.fillRect(0, 0, n, n);
  g.lineCap = 'round';
  for (let arm = 0; arm < 5; arm++) {
    for (let i = 0; i < 40; i++) {
      const k = i / 40;
      const a = (arm / 5) * Math.PI * 2 + k * 4.4;
      g.fillStyle = `rgba(240,190,255,${0.5 * (1 - k)})`;
      g.beginPath();
      g.arc(n / 2 + Math.cos(a) * k * n * 0.48, n / 2 + Math.sin(a) * k * n * 0.48, 4 + k * 11, 0, Math.PI * 2);
      g.fill();
    }
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const mesh = new Mesh(new CircleGeometry(0.62, 32), new MeshBasicMaterial({ map, side: DoubleSide }));
  mesh.rotation.order = 'YXZ';
  mesh.rotation.y = Math.PI / 2 + PORTAL_TURN;
  return mesh;
}

// 冰冻时裹在怪身上的冰，高度按 1 做，用时按怪物身高缩放
function iceShell() {
  const b = new Sculpt(0.6);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const h = 0.42 + (i % 3) * 0.14;
    b.lathe([[0, 0], [0.09, 0.0], [0.11, h * 0.3], [0.08, h * 0.7], [0, h]], ice(0x7fd6ff, 0xf0fcff), [Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24], { sharp: true, seg: 6, r: [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35] });
  }
  return b.build();
}
