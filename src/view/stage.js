// 舞台：一张地图里不归玩法管的东西——地面、景物、灯光、传送门、宝库、空石台、空中飘的小东西。换地图就整套换掉。
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial, MeshLambertMaterial, NormalBlending,
  PlaneGeometry, Points, ShaderMaterial, SRGBColorSpace,
} from '../../vendor/three/three.module.js';
import { MAPS } from '../core/maps.js';
import { Batch, GRAIN_MAP } from './actors.js';
import { Sculpt } from './models/sculpt.js';
import { bakeGround, createGround } from './models/ground.js';
import { LOOKS, footprints, kitOf, placePieces } from './models/scenery.js';
import { buildPad, buildPortal, buildVault, gemOf } from './models/world.js';

const VAULT_SIZE = 0.92;
const GATE = { away: 1.05, lift: 0.68 }; // 传送门离路的起点多远，漩涡多高

const kits = {}; // 建过的景物模型留着，换回来不用再建
function kitGeometry(name) {
  if (!kits[name]) { const b = new Sculpt(0.62); kitOf(name).make(b); kits[name] = b.build(); }
  return kits[name];
}

// 把摆好的景物拼成一整块：几十件东西一次画完，手机上省得多。大零件仍然排在前面，画影子时只画它们
function mergeStill(list) {
  const total = { v: 0, i: 0, big: 0 };
  for (const { geometry: g } of list) { total.v += g.attributes.position.count; total.i += g.index.count; total.big += g.userData.shadow ?? g.index.count; }
  const out = { position: new Float32Array(total.v * 3), normal: new Int8Array(total.v * 4), color: new Uint16Array(total.v * 3), aMat: new Uint8Array(total.v * 4) };
  const index = total.v > 65535 ? new Uint32Array(total.i) : new Uint16Array(total.i);
  let at = 0;
  let big = 0;
  let small = total.big;
  for (const { geometry: { attributes: a, index: ids, userData }, x, z, scale, turn } of list) {
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    const [p, n, count] = [a.position.array, a.normal.array, a.position.count];
    for (let i = 0; i < count; i++) {
      const [p0, n0] = [i * 3, i * 4];
      const [p1, n1] = [(at + i) * 3, (at + i) * 4];
      out.position[p1] = x + (p[p0] * c + p[p0 + 2] * s) * scale;
      out.position[p1 + 1] = p[p0 + 1] * scale;
      out.position[p1 + 2] = z + (p[p0 + 2] * c - p[p0] * s) * scale;
      out.normal[n1] = n[n0] * c + n[n0 + 2] * s;
      out.normal[n1 + 1] = n[n0 + 1];
      out.normal[n1 + 2] = n[n0 + 2] * c - n[n0] * s;
    }
    out.color.set(a.color.array, at * 3);
    out.aMat.set(a.aMat.array, at * 4);
    const edge = userData.shadow ?? ids.count;
    for (let i = 0; i < edge; i++) index[big++] = ids.array[i] + at;
    for (let i = edge; i < ids.count; i++) index[small++] = ids.array[i] + at;
    at += count;
  }
  const merged = new BufferGeometry();
  merged.setAttribute('position', new BufferAttribute(out.position, 3));
  merged.setAttribute('normal', new BufferAttribute(out.normal, 4, true));
  merged.setAttribute('color', new BufferAttribute(out.color, 3, true));
  merged.setAttribute('aMat', new BufferAttribute(out.aMat, 4, true));
  merged.setAttribute('aSwing', new BufferAttribute(new Int16Array(total.v * 4), 4)); // 都不会动
  merged.setIndex(new BufferAttribute(index, 1));
  merged.userData.shadow = total.big;
  return merged;
}

export function createStage(renderer, scene, { hemi, sun }, createCanvas, area) {
  let parts = null;
  let current = null;

  function use(id) {
    if (id === current) return;
    const old = parts;
    current = id;
    const map = MAPS[id];
    const look = LOOKS[id];
    const pieces = placePieces(map, look);
    const ground = createGround(bakeGround(renderer, map, look, footprints(pieces), area), look, area);
    const meadow = new Mesh(new PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new MeshLambertMaterial({ color: look.ground.fade }));
    meadow.position.y = -0.03;
    scene.add(meadow, ground.mesh);
    scene.background = new Color(look.ground.fade);
    hemi.color.set(look.hemi[0]); hemi.groundColor.set(look.hemi[1]); hemi.intensity = look.hemi[2];
    sun.color.set(look.sun[0]); sun.intensity = look.sun[1];

    const gates = map.routes.map(([[ax, az], [bx, bz]]) => {
      const l = Math.hypot(bx - ax, bz - az);
      const [dx, dz] = [(bx - ax) / l, (bz - az) / l];
      const facing = Math.atan2(dx, dz); // 怪从门里走出来的方向
      const turn = facing + Math.sign(-facing) * Math.min(0.85, Math.abs(facing)); // 再往镜头这边偏一点，不然只看得到侧边
      return { x: ax + dx * GATE.away, z: az + dz * GATE.away - (dx ? 0.12 : 0), turn };
    });
    const door = buildPortal(id);
    const still = new Batch(mergeStill([
      ...pieces.map(({ kit, x, z, s, turn }) => ({ geometry: kitGeometry(kit), x, z, scale: s, turn })),
      ...gates.map(({ x, z, turn }) => ({ geometry: door, x, z, scale: VAULT_SIZE, turn: turn - Math.PI / 2 })),
    ]), 1, scene);
    still.begin();
    still.push({ x: 0, z: 0 });
    still.end();
    const swirlMap = swirlTexture(createCanvas, gemOf(id));
    const swirls = gates.map(({ x, z, turn }) => {
      const mesh = new Mesh(new CircleGeometry(0.62, 32), new MeshBasicMaterial({ map: swirlMap, side: DoubleSide }));
      mesh.rotation.order = 'YXZ';
      mesh.rotation.y = turn;
      mesh.position.set(x, GATE.lift, z);
      scene.add(mesh);
      return mesh;
    });
    const vault = new Batch(buildVault(id), 1, scene);
    const pads = new Batch(buildPad(id), map.pads.length, scene);
    const batches = [still, vault, pads];
    const air = createAir(look.air);
    scene.add(air.points);
    const fall = look.fall && createFall(look.fall, look.ground);
    if (fall) scene.add(fall.mesh);

    parts = {
      map, vault, pads, swirls, ground, air, fall,
      dispose() {
        for (const { mesh } of batches) { scene.remove(mesh); mesh.geometry.dispose(); mesh.dispose(); }
        for (const m of [meadow, ...swirls]) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
        scene.remove(ground.mesh, air.points);
        ground.dispose(); air.dispose();
        if (fall) { scene.remove(fall.mesh); fall.dispose(); }
        swirlMap.dispose();
      },
    };
    old?.dispose();
  }

  return {
    use,
    get map() { return parts.map; },
    get id() { return current; },
    // towers：哪些石台空着；shake：宝库挨了打，抖一下
    update(clock, towers, shake) {
      const { map, vault, pads, swirls, ground, air, fall } = parts;
      vault.begin();
      vault.push({ x: map.vault[0], y: shake > 0 ? Math.sin(clock * 60) * 0.04 : 0, z: map.vault[1], scale: VAULT_SIZE, time: clock });
      vault.end();
      pads.begin();
      map.pads.forEach(([x, z], i) => { if (!towers[i]) pads.push({ x, z }); });
      pads.end();
      for (const s of swirls) s.rotation.z = -clock * 1.4;
      ground.tick(clock);
      air.tick(clock);
      fall?.tick(clock);
    },
  };
}

// 空中飘的小东西：雪花、花瓣、沙尘、萤火虫。位置全在着色器里按时间算，不占脚本时间
const AIR = {
  leaf: { n: 26, size: 0.1, fall: 0.35, wind: 0.32, sway: 0.5, colors: [0xffe2ec, 0xffd27a, 0xb8e07a], alpha: 0.9 },
  snow: { n: 120, size: 0.075, fall: 0.75, wind: 0.22, sway: 0.25, colors: [0xffffff, 0xeaf4ff], alpha: 0.9 },
  dust: { n: 46, size: 0.07, fall: 0.05, wind: 0.9, sway: 0.3, colors: [0xffe6b4, 0xf4cc8a], alpha: 0.55 },
  firefly: { n: 44, size: 0.13, fall: -0.06, wind: 0.1, sway: 0.55, colors: [0xfff08a, 0xc8ff9a], alpha: 0.9, blink: true },
};
function createAir(kind) {
  const { n, size, fall, wind, sway, colors, alpha, blink } = AIR[kind];
  const position = new Float32Array(n * 3);
  const color = new Float32Array(n * 3);
  const c = new Color();
  for (let i = 0; i < n * 3; i++) position[i] = Math.random();
  for (let i = 0; i < n; i++) c.set(colors[i % colors.length]).toArray(color, i * 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('color', new BufferAttribute(color, 3));
  const uTime = { value: 0 };
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, vertexColors: true, blending: blink ? AdditiveBlending : NormalBlending,
    uniforms: { uTime },
    vertexShader: `uniform float uTime; varying vec3 vC; varying float vA; varying float vR;
      void main() {
        float k = 0.7 + 0.6 * position.x, tall = ${blink ? '1.6' : '5.0'};
        float y = fract(position.y - uTime * k * ${(fall / 5).toFixed(3)}) * tall;
        float x = (fract(position.x + uTime * k * ${(wind / 12).toFixed(4)}) - 0.5) * 12.0 + sin(uTime * (0.6 + k) + position.z * 40.0) * ${sway.toFixed(2)};
        float z = (position.z - 0.52) * 18.0 + cos(uTime * 0.7 * k + position.y * 30.0) * ${(sway * 0.6).toFixed(2)};
        vec4 at = modelViewMatrix * vec4(x, y + 0.1, z, 1.0);
        gl_Position = projectionMatrix * at;
        gl_PointSize = ${size.toFixed(3)} * (0.6 + 0.7 * k) * projectionMatrix[1][1] * 800.0 / -at.z;
        vC = color; vR = uTime * k * 1.7 + position.y * 9.0;
        vA = ${alpha.toFixed(2)} * smoothstep(0.0, 0.1, y / tall) * smoothstep(1.0, 0.85, y / tall)${blink ? ' * (0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * 1.7 * k + position.x * 50.0), 2.0))' : ''};
      }`,
    fragmentShader: `varying vec3 vC; varying float vA; varying float vR;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        ${kind === 'leaf' ? 'float s = sin(vR), c = cos(vR); p = mat2(c, s, -s, c) * p; p.y *= 1.6 + 1.2 * abs(sin(vR * 0.8));' : ''}
        float l = length(p) * 2.0;
        float a = ${blink ? 'pow(max(0.0, 1.0 - l), 2.2) + smoothstep(0.3, 0.12, l)' : 'smoothstep(1.0, 0.45, l)'};
        if (a < 0.02) discard;
        gl_FragColor = vec4(vC, a * vA);
        #include <colorspace_fragment>
      }`,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 4;
  return { points, tick(t) { uTime.value = t; }, dispose() { geometry.dispose(); material.dispose(); } };
}

// 瀑布：一块竖着的水帘，水纹往下流
function createFall({ x, z, w, h }, { shallow, deep }) {
  const uTime = { value: 0 };
  const material = new ShaderMaterial({
    transparent: true, side: DoubleSide,
    uniforms: { uTime, uGrain: GRAIN_MAP, uShallow: { value: new Color(shallow) }, uDeep: { value: new Color(deep) } },
    vertexShader: 'varying vec2 vU; void main() { vU = uv; vec3 p = position; p.z += pow(1.0 - uv.y, 2.0) * 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
    fragmentShader: `uniform float uTime; uniform sampler2D uGrain; uniform vec3 uShallow; uniform vec3 uDeep; varying vec2 vU;
      void main() {
        float a = texture2D(uGrain, vec2(vU.x * 0.9, vU.y * 0.5 + uTime * 0.55)).b, b = texture2D(uGrain, vec2(vU.x * 1.7 + 0.3, vU.y * 0.8 + uTime * 0.8)).g;
        float side = abs(vU.x - 0.5) * 2.0 + (b - 0.5) * 0.3;
        float foam = smoothstep(0.42, 0.75, a * 0.6 + b * 0.5) + smoothstep(0.2, 0.0, vU.y) * 0.9 + smoothstep(0.9, 1.0, vU.y) * 0.4;
        gl_FragColor = vec4(mix(mix(uDeep, uShallow, 0.55 + 0.4 * b), vec3(0.9, 0.97, 1.0), clamp(foam, 0.0, 0.92)), smoothstep(1.0, 0.8, side));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(w, h, 1, 10).translate(0, h / 2, 0), material);
  mesh.position.set(x, 0, z);
  return { mesh, tick(t) { uTime.value = t; }, dispose() { mesh.geometry.dispose(); material.dispose(); } };
}

// 传送门里的漩涡，颜色和门上的水晶一致
function swirlTexture(createCanvas, [deep, pale]) {
  const css = (c, k, a = 1) => { const v = new Color(c).lerp(new Color(k > 0 ? 0xffffff : 0x080410), Math.abs(k)).convertLinearToSRGB(); return `rgba(${[v.r, v.g, v.b].map((q) => Math.round(q * 255)).join(',')},${a})`; };
  const n = 256;
  const canvas = createCanvas(n, n);
  const g = canvas.getContext('2d');
  const f = g.createRadialGradient(n / 2, n / 2, 4, n / 2, n / 2, n / 2);
  for (const [k, c] of [[0, css(pale, 0.8)], [0.15, css(pale, 0.05)], [0.5, css(deep, 0.02)], [0.9, css(deep, -0.7)], [1, css(deep, -0.9)]]) f.addColorStop(k, c);
  g.fillStyle = f;
  g.fillRect(0, 0, n, n);
  for (let arm = 0; arm < 5; arm++) {
    for (let i = 0; i < 40; i++) {
      const k = i / 40;
      const a = (arm / 5) * Math.PI * 2 + k * 4.4;
      g.fillStyle = css(pale, 0.25, (0.5 * (1 - k)).toFixed(3));
      g.beginPath();
      g.arc(n / 2 + Math.cos(a) * k * n * 0.48, n / 2 + Math.sin(a) * k * n * 0.48, 4 + k * 11, 0, Math.PI * 2);
      g.fill();
    }
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}
