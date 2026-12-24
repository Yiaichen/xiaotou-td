// 角色材质和合批绘制。同一种角色共用一个实例化网格，动作、受击变色都在着色器里完成。
import {
  BasicShadowMap, BufferGeometry, DataTexture, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4,
  MeshDepthMaterial, MeshLambertMaterial, Quaternion, RepeatWrapping, RGBADepthPacking, ShaderChunk, Vector3,
} from '../../vendor/three/three.module.js';
import { SWING_SCALE } from './models/sculpt.js';

// 影子：每个像素查 4 次影子图再按距离混合。原来的柔边要查 16 次，铺满全屏的草地上很费电
const HARD = 'shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );';
if (!ShaderChunk.shadowmap_pars_fragment.includes(HARD)) throw new Error('Three.js 的影子代码变了，要跟着改');
ShaderChunk.shadowmap_pars_fragment = ShaderChunk.shadowmap_pars_fragment.replace(HARD, `
  vec2 cell = shadowCoord.xy * shadowMapSize - 0.5;
  vec2 k = fract( cell );
  vec2 one = 1.0 / shadowMapSize;
  vec2 uv = ( floor( cell ) + 0.5 ) * one;
  shadow = mix(
    mix( texture2DCompare( shadowMap, uv, shadowCoord.z ), texture2DCompare( shadowMap, uv + vec2( one.x, 0.0 ), shadowCoord.z ), k.x ),
    mix( texture2DCompare( shadowMap, uv + vec2( 0.0, one.y ), shadowCoord.z ), texture2DCompare( shadowMap, uv + one, shadowCoord.z ), k.x ), k.y );`);
export const SHADOWS = BasicShadowMap;
// 画影子时只画大零件（建模时已经排在最前面）
export function castBigParts(mesh, geometry) {
  const { shadow } = geometry.userData;
  if (shadow === undefined) return;
  mesh.onBeforeShadow = (r, o, c, s, g) => g.setDrawRange(0, shadow);
  mesh.onAfterShadow = (r, o, c, s, g) => g.setDrawRange(0, Infinity);
}
// 只把用到的前 count 个传给显卡
export function flush(attribute, count) {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

export const SUN = new Vector3(-0.52, 0.72, 0.46).normalize();

// 表面纹理：一张可以无缝拼接的小图，四个通道分别是 布纹、斑驳、拉丝、鳞片裂纹。用代码算出来，不占包体
function grainTexture(n = 128) {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const lattice = Array.from({ length: 64 * 64 }, rnd);
  const smooth = (t) => t * t * (3 - 2 * t);
  const noise = (x, y, wx, wy) => { // 周期 wx、wy 的平滑噪声
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [smooth(x - ix), smooth(y - iy)];
    const at = (i, j) => lattice[(((j % wy) + wy) % wy) * 64 + (((i % wx) + wx) % wx)];
    return (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy;
  };
  const cells = 7; // 错开排列的鳞片
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const [u, v] = [x / n, y / n];
      const fbm = noise(u * 4, v * 4, 4, 4) * 0.5 + noise(u * 9, v * 9, 9, 9) * 0.3 + noise(u * 21, v * 21, 21, 21) * 0.2;
      const weave = 0.5 + 0.25 * Math.sin((u * 26 + Math.floor(v * 26) * 0.5) * Math.PI * 2) + 0.25 * Math.sin(v * 26 * Math.PI * 2);
      const streak = noise(u * 32, v * 3, 32, 3) * 0.6 + noise(u * 60, v * 5, 60, 5) * 0.4;
      const row = Math.floor(v * cells * 2 / 2);
      let near = 9;
      for (let j = row - 1; j <= row + 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const cx = Math.floor(u * cells) + i + (j % 2 ? 0.5 : 0);
          near = Math.min(near, Math.hypot(u * cells - cx - 0.25, (v * cells - j - 0.5) * 1.15));
        }
      }
      data.set([weave * 255, fbm * 255, streak * 255, Math.max(0, Math.min(1, near * 1.35)) * 255], (y * n + x) * 4);
    }
  }
  const map = new DataTexture(data, n, n);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
const uniforms = { uSun: { value: SUN }, uGamma: { value: 0 }, uGrain: { value: grainTexture() } };
export const GRAIN_MAP = uniforms.uGrain; // 地面的水波、云影也用这张噪声图

const MOTION = `
attribute vec4 aSwing;
attribute vec4 iAnim; // 走路摆动, 攻击挥动, 时间, 备用
void animate(inout vec3 p, inout vec3 n) {
  vec4 swing = aSwing / ${SWING_SCALE.toFixed(1)};
  float kind = swing.w;
  if (kind < 0.5) return;
  if (kind < 2.5) {
    float a = swing.z * (kind < 1.5 ? iAnim.x : iAnim.y);
    float s = sin(a), c = cos(a);
    vec2 q = p.yz - swing.xy;
    p.yz = swing.xy + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
    n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c);
  } else if (kind < 3.5) {
    float a = swing.z * sin(iAnim.z * 5.0);
    float s = sin(a), c = cos(a);
    vec2 q = p.xy - swing.xy;
    p.xy = swing.xy + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
    n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c);
  } else if (kind < 4.5) {
    float a = swing.z * iAnim.z;
    float s = sin(a), c = cos(a);
    vec2 q = p.xz - swing.xy;
    p.xz = swing.xy + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
    n.xz = vec2(n.x * c - n.z * s, n.x * s + n.z * c);
  } else if (kind < 5.5) p.y += swing.z * sin(iAnim.z * 2.2 + swing.x);
  else { // 披风、头发随风摆，离固定点越远摆得越大
    float far = max(0.0, swing.x - p.y);
    float w = sin(iAnim.z * 2.6 + swing.y + far * 5.0);
    p.z -= swing.z * far * (0.55 + 0.45 * w) + abs(iAnim.y) * swing.z * far * 0.8;
    p.x += swing.z * far * 0.35 * sin(iAnim.z * 1.9 + swing.y);
  }
}`;

// 在 Lambert 上加：金属反射（假的天空和地面）、高光、轮廓光、自发光、状态染色
function patch(shader, instanced) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nattribute vec4 aMat;\nvarying vec4 vMat;\nvarying vec4 vRaw; // xyz 模型里的位置，w 时间（流光用）\nvarying vec3 vRawN;\nvarying vec4 vTint;\n${instanced ? `attribute vec4 iTint;${MOTION}` : ''}`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nvec3 posed = position;\nvMat = aMat;\nvRawN = normal;\n${instanced ? 'vRaw = vec4(position, mod(iAnim.z, 60.0));\nvTint = iTint; animate(posed, objectNormal);' : 'vRaw = vec4(position, 0.0);\nvTint = vec4(0.0);'}`)
    .replace('#include <begin_vertex>', 'vec3 transformed = posed;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec4 vMat;\nvarying vec4 vTint;\nvarying vec4 vRaw;\nvarying vec3 vRawN;\nuniform vec3 uSun;\nuniform float uGamma;\nuniform sampler2D uGrain;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      float grain = floor(vMat.w * 15.94 + 0.5);
      vec3 aN = abs(vRawN);
      vec2 gUv = aN.y > max(aN.x, aN.z) ? vRaw.xz : aN.x > aN.z ? vRaw.zy : vRaw.xy;
      vec4 g4 = texture2D(uGrain, gUv * (grain > 6.5 && grain < 7.5 ? 1.7 : 2.1));
      float blot = g4.g - 0.5;
      float shade = 1.0 + blot * 0.16;
      if (grain > 0.5 && grain < 1.5) shade += (g4.r - 0.5) * 0.13 + blot * 0.24;
      else if (grain < 2.5 && grain > 1.5) shade += blot * 0.6;
      else if (grain < 3.5 && grain > 2.5) shade += (g4.b - 0.5) * 0.36 + blot * 0.2;
      else if (grain < 4.5 && grain > 3.5) shade += (g4.b - 0.5) * 0.85;
      else if (grain < 5.5 && grain > 4.5) shade += blot * 0.75;
      else if (grain < 6.5 && grain > 5.5) shade += (g4.b - 0.45) * 1.0;
      else if (grain < 7.5 && grain > 6.5) shade += 0.12 - smoothstep(0.45, 0.85, g4.a) * 0.42;
      else if (grain > 7.5 && grain < 8.5) shade += (g4.b - 0.5) * 0.3 + blot * 0.5;
      else if (grain > 8.5) shade += (g4.b - 0.5) * 0.3;
      diffuseColor.rgb *= mix(shade, 1.0, vMat.z);
      float shine = vMat.y * clamp(shade * 1.6 - 0.6, 0.35, 1.4);`)
    .replace('#include <opaque_fragment>', `
      vec3 N = normalize(normal);
      vec3 V = normalize(vViewPosition);
      vec3 R = inverseTransformDirection(reflect(-V, N), viewMatrix);
      vec3 wN = inverseTransformDirection(N, viewMatrix);
      float facing = max(dot(N, V), 0.0);
      float hot = max(dot(R, uSun), 0.0);
      vec3 sky = mix(vec3(0.20, 0.16, 0.16), vec3(0.50, 0.62, 0.86), smoothstep(-0.30, 0.10, R.y));
      sky = mix(sky, vec3(1.45, 1.38, 1.22), smoothstep(0.30, 0.90, R.y));
      sky *= 1.0 - 0.45 * smoothstep(0.16, 0.0, abs(R.y - 0.02));
      outgoingLight = mix(outgoingLight, diffuseColor.rgb * sky * 1.3 + outgoingLight * 0.3, vMat.x);
      outgoingLight += (mix(vec3(1.0), diffuseColor.rgb * 1.8, vMat.x)) * shine * (pow(hot, 10.0) * 0.2 + pow(hot, 70.0) * 1.1);
      float up = smoothstep(-0.15, 0.6, wN.y);
      float side = 1.0 - facing;
      outgoingLight *= 1.0 - 0.55 * smoothstep(0.62, 0.98, side) * (1.0 - up);
      outgoingLight += (diffuseColor.rgb * 0.85 + 0.1) * vec3(0.78, 0.92, 1.15) * smoothstep(0.55, 0.95, side) * up * 0.75;
      float grey = dot(outgoingLight, vec3(0.3, 0.59, 0.11));
      outgoingLight = max(vec3(0.0), mix(vec3(grey), outgoingLight, 1.14));
      outgoingLight = mix(outgoingLight, diffuseColor.rgb * (1.15 + 0.45 * facing), vMat.z);
      if (grain > 8.5) { // 流光：前沿最亮，后面拖一段渐暗的尾巴；再叠一层细碎的亮丝
        float run = abs(vRaw.x) + vRaw.y * 0.45 + (g4.g - 0.5) * 0.16;
        float p = fract(vRaw.w * 1.1 - run * 1.75);
        float band = exp(-p * 5.5) * smoothstep(0.0, 0.05, p) + 0.8 * smoothstep(0.86, 1.0, p);
        band *= 0.55 + 0.9 * g4.b; // 顺着羽丝一道亮一道暗
        float q = fract(vRaw.w * 1.6 - run * 3.4 + g4.b * 1.3);
        float silk = pow(1.0 - q, 7.0) * 0.45;
        outgoingLight = outgoingLight * 0.85 + vec3(1.0, 0.56, 0.08) * (band * 0.85 + silk) + vec3(1.0, 0.92, 0.6) * band * band * band * 0.8;
      }
      float lum = dot(outgoingLight, vec3(0.3, 0.55, 0.15));
      outgoingLight = mix(outgoingLight, vTint.rgb * (0.35 + lum * 1.3), vTint.a);
      #include <opaque_fragment>`)
    .replace('#include <colorspace_fragment>', '#include <colorspace_fragment>\nif (uGamma > 0.5) gl_FragColor.rgb = pow(gl_FragColor.rgb, vec3(0.4545));');
}

const actorMaterial = new MeshLambertMaterial({ vertexColors: true });
actorMaterial.onBeforeCompile = (shader) => patch(shader, true);
actorMaterial.customProgramCacheKey = () => 'actor';
export const propMaterial = new MeshLambertMaterial({ vertexColors: true });
propMaterial.onBeforeCompile = (shader) => patch(shader, false);
propMaterial.customProgramCacheKey = () => 'prop';

const depthMaterial = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
depthMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>${MOTION}`)
    .replace('#include <begin_vertex>', 'vec3 transformed = position;\nvec3 unusedN = vec3(0.0, 1.0, 0.0);\nanimate(transformed, unusedN);');
};
depthMaterial.customProgramCacheKey = () => 'actor-depth';

export const setPortraitMode = (on) => { uniforms.uGamma.value = on ? 1 : 0; };

const M = new Matrix4();
const P = new Vector3();
const Q = new Quaternion();
const Y = new Vector3(0, 1, 0);
const S = new Vector3();

// 一种角色一批。每帧 begin → push… → end
export class Batch {
  constructor(geometry, capacity, parent, shadows = true) {
    const own = new BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) own.setAttribute(name, attribute);
    own.setIndex(geometry.index);
    this.anim = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
    this.tint = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
    own.setAttribute('iAnim', this.anim);
    own.setAttribute('iTint', this.tint);
    this.mesh = new InstancedMesh(own, actorMaterial, capacity);
    this.mesh.customDepthMaterial = depthMaterial;
    this.mesh.castShadow = this.mesh.receiveShadow = shadows;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    castBigParts(this.mesh, geometry);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.capacity = capacity;
    parent.add(this.mesh);
  }
  begin() { this.mesh.count = 0; }
  push({ x, y = 0, z, turn = 0, scale = 1, wide = scale, walk = 0, hit = 0, time = 0, tint }) {
    const i = this.mesh.count;
    if (i >= this.capacity) return;
    this.mesh.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromAxisAngle(Y, turn), S.set(wide, scale, wide)));
    this.anim.setXYZW(i, walk, hit, time, 0);
    if (tint) this.tint.setXYZW(i, tint[0], tint[1], tint[2], tint[3]); else this.tint.setXYZW(i, 0, 0, 0, 0);
    this.mesh.count = i + 1;
  }
  end() {
    this.mesh.visible = this.mesh.count > 0;
    if (!this.mesh.count) return;
    for (const a of [this.mesh.instanceMatrix, this.anim, this.tint]) flush(a, this.mesh.count);
  }
}
