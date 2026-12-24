// 拍照棚：把任意角色渲染成一张透明底的头像，卡面和图鉴共用。
import {
  AmbientLight, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer, WebGLRenderTarget,
} from '../../vendor/three/three.module.js';
import { Batch, setPortraitMode, SUN } from './actors.js';
import { sculptUnit, RARITY_SCALE } from './models/units.js';
import { sculptEnemy } from './models/enemies.js';
import { UNITS, maxLevel } from '../core/units.js';

// 模型都是现算的，手机上一个要算 0.1 秒左右。所以趁空闲一点点先算好，用到时才不会卡
const ready = {};
const jobs = {};
// key：怪物是 enemy:名字，单位是 名字:等级（0 起）
const start = (key) => { const [a, b] = key.split(':'); return (a === 'enemy' ? sculptEnemy(b) : sculptUnit(a, Number(b))).steps(); };
function advance(key, until) {
  const job = (jobs[key] ||= start(key));
  let step;
  do step = job.next(); while (!step.done && Date.now() < until);
  if (!step.done) return false;
  delete jobs[key];
  ready[key] = step.value;
  return true;
}
// 马上要用：没算完就一口气算完
export function geometryFor(key) {
  if (!ready[key]) advance(key, Infinity);
  return ready[key];
}
// 提前算，到点就停。算好了返回 true
export const buildAhead = (key, until) => !!ready[key] || advance(key, until);

// 卡面镜头取到多高。法杖比人高一大截的，按人的头顶来取，不然人会显得很小
const CLOSE_TOP = { 'stormcaller:0': 1.22, 'meteor:0': 1.36, 'sunkeeper:0': 1.42, 'lightning:0': 1.44, 'fox:0': 1.5, 'forestlord:2': 1.95, 'beastlord:0': 1.78, 'grovedragon:0': 1.86, 'starmage:0': 1.72, 'thunderstag:0': 1.98, 'stormdragon:0': 1.7, 'lavatree:0': 1.76 };

export function createStudio(main) {
  let renderer = main;
  const scene = new Scene();
  scene.add(new HemisphereLight(0xe6eeff, 0x8a7a90, 1.7), new AmbientLight(0xffffff, 0.35));
  const key = new DirectionalLight(0xfff2dc, 2.6);
  key.position.copy(SUN);
  scene.add(key);
  const back = new DirectionalLight(0x9fb8ff, 1.2);
  back.position.set(0.6, 0.5, -1);
  scene.add(back);
  const camera = new PerspectiveCamera(24, 1, 0.1, 30);

  function draw(key, { turn = 0.35, time = 0.6, hit = 0, close = false } = {}) {
    const geometry = geometryFor(key);
    const batch = new Batch(geometry, 1, scene, false);
    const { max } = geometry.boundingBox;
    // close：卡面用，镜头推近到上半身
    const top = Math.min(max.y, close ? CLOSE_TOP[key] ?? 1.62 : 9);
    const low = close ? 0.3 : 0;
    const dist = (top - low) / (2 * Math.tan((camera.fov / 2) * Math.PI / 180)) * (close ? 1.16 : 1.22) + 0.35;
    const mid = (top + low) / 2;
    camera.position.set(0, mid + dist * 0.22, dist * 0.976);
    camera.lookAt(0, mid, 0);
    batch.begin();
    batch.push({ x: 0, z: 0, turn, time, hit, walk: Math.sin(time * 6) * 0.6 });
    batch.end();
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    scene.remove(batch.mesh);
    batch.mesh.geometry.dispose();
    batch.mesh.dispose();
  }

  // 渲染到离屏贴图再读回像素：微信里不能把 WebGL 画布直接画到 2D 画布上
  function shoot(key, size) {
    const target = new WebGLRenderTarget(size, size);
    renderer.setRenderTarget(target);
    setPortraitMode(true);
    draw(key, { close: true });
    const pixels = new Uint8Array(size * size * 4);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
    setPortraitMode(false);
    renderer.setRenderTarget(null);
    target.dispose();
    return pixels;
  }
  function photo(key, size, createCanvas) {
    let pixels = shoot(key, size);
    // 有好友榜的小游戏，老版本微信不让读主屏的像素，读出来全是空的。换一块不上屏的画布拍
    if (renderer === main && !pixels.some(Boolean)) {
      renderer = new WebGLRenderer({ canvas: createCanvas(size, size), alpha: true });
      pixels = shoot(key, size);
    }
    const canvas = createCanvas(size, size);
    const g = canvas.getContext('2d');
    const image = g.createImageData(size, size);
    for (let y = 0; y < size; y++) image.data.set(pixels.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    g.putImageData(image, 0, 0);
    return canvas;
  }
  return { draw, photo };
}
// 场上的大小：品质越高越大，升级再长一截
// 合成出来的终极形态比谁都大
export const unitScale = (id, level = 0) => RARITY_SCALE[UNITS[id].rarity] * (level > maxLevel(id) ? 1.12 + 0.1 * (level - maxLevel(id)) : 0.83 + 0.15 * (level >= maxLevel(id) ? 1 : level / maxLevel(id)));
