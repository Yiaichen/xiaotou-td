// 地面：让显卡把整张地图算成一张贴图（凹凸、光影、石板、草叶、水岸都在里面），之后每帧只是贴上去，不费电。
// 四种风格共用一套工具函数，各写一段“高低”和“颜色”。颜色按屏幕上看到的样子写，用的时候再换算成线性的。
import {
  Color, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshLambertMaterial, NoBlending, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget,
} from '../../../vendor/three/three.module.js';
import { GRAIN_MAP, SUN } from '../actors.js';

export const AREA = { w: 13, d: 20, z: -0.5, density: 98 }; // 贴图盖住的范围，中心在 (0, z)；density 是每 1 格多少像素，比手机屏幕略细

const TOOLS = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s / 0.9375; }
float bell(float x, float w) { return exp(-x * x / (w * w)); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float segment(vec2 p, vec2 a, vec2 b) { vec2 ab = b - a; return length(p - a - ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0)); }

uniform vec4 uSeg[SEGS];
uniform vec2 uPad[PADS];
uniform vec4 uBlob[BLOBS];  // 景物脚下的阴影：x, z, 半径, 深浅
uniform vec4 uFlow[FLOWS];  // 溪流：一段一段
uniform vec4 uPool[POOLS];  // 水塘：x, z, 横半径, 纵半径
uniform vec3 uGlow[GLOWS];  // 灯光：x, z, 半径
uniform vec2 uHeart;        // 喷泉、绿洲这类中心
uniform vec3 uSunDir;
varying vec2 vP;

float road(vec2 p) { float d = 9.0; for (int i = 0; i < SEGS; i++) d = smin(d, segment(p, uSeg[i].xy, uSeg[i].zw), 0.3); return d; }
float pads(vec2 p) { float d = 9.0; for (int i = 0; i < PADS; i++) d = min(d, distance(p, uPad[i])); return d; }
// 到水边的距离，水里是负的
float shore(vec2 p) {
  float d = 9.0;
  for (int i = 0; i < FLOWS; i++) if (uFlow[i].x < 90.0) d = smin(d, segment(p, uFlow[i].xy, uFlow[i].zw) - 0.36, 0.5);
  for (int i = 0; i < POOLS; i++) if (uPool[i].z > 0.0) d = smin(d, (length((p - uPool[i].xy) / uPool[i].zw) - 1.0) * min(uPool[i].z, uPool[i].w), 0.35);
  return d + (noise(p * 2.3 + 7.0) - 0.5) * 0.2 + (noise(p * 7.0) - 0.5) * 0.05;
}
// 碎块拼花：x 离缝多远，yz 是哪一块。loose 越大越不规整
vec3 cells(vec2 p, float loose) {
  vec2 n = floor(p), f = fract(p), mg = vec2(0), mr = vec2(0);
  float md = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(i, j), r = g + 0.5 + (hash2(n + g) - 0.5) * loose - f;
    float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  md = 9.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(i, j), r = g + 0.5 + (hash2(n + g) - 0.5) * loose - f;
    if (dot(mr - r, mr - r) > 0.00001) md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
  }
  return vec3(md, n + mg);
}
// 草叶：x 有没有，y 从根到尖，z 随机
vec3 blades(vec2 p, float n, float len, float sd) {
  vec2 q = p * n, c = floor(q);
  vec3 best = vec3(0);
  float front = -999.0;
  for (int j = 0; j <= 3; j++) for (int i = -1; i <= 1; i++) {
    vec2 id = c + vec2(i, j), root = id + hash2(id + sd);
    float up = (root.y - q.y) / len;
    if (up < 0.0 || up > 1.0) continue;
    float lean = (hash(id + sd + 3.1) - 0.5) * 1.5;
    float w = 0.17 * (1.0 - up * up) + 0.02;
    float a = smoothstep(w + 0.07, w - 0.05, abs(q.x - root.x - lean * up * up * len * 0.6));
    if (a > 0.3 && root.y > front) { front = root.y; best = vec3(a, up, hash(id + sd + 9.7)); }
  }
  return best;
}
// 小花：xyz 颜色，w 有没有
vec4 flowers(vec2 p, float n, float rare, vec3 a, vec3 b, vec3 c) {
  vec2 q = p * n, id = floor(q), r = hash2(id + 41.0);
  if (hash(id + 5.0) > rare) return vec4(0);
  vec2 d = (q - id - 0.25 - r * 0.5) / n;
  float size = 0.04 + 0.028 * hash(id + 8.0), l = length(d), t = atan(d.y, d.x) + r.x * 6.0;
  float petal = size * (0.72 + 0.28 * cos(t * 5.0));
  float k = hash(id + 2.0);
  vec3 col = k < 0.4 ? a : k < 0.72 ? b : c;
  col = mix(col * 0.78, col, smoothstep(0.0, size, l));
  col = mix(vec3(0.97, 0.72, 0.2), col, smoothstep(size * 0.3, size * 0.4, l));
  return vec4(col, smoothstep(petal + 0.007, petal - 0.007, l));
}
// 散落的小石子：x 有没有，y 高低，z 随机
vec3 pebbles(vec2 p, float n, float much) {
  vec2 q = p * n, id = floor(q);
  if (hash(id + 17.0) > much) return vec3(0);
  vec2 d = q - id - 0.3 - hash2(id + 23.0) * 0.4;
  float a = hash(id) * 3.14, r = 0.14 + 0.13 * hash(id + 3.0);
  d = mat2(cos(a), sin(a), -sin(a), cos(a)) * d; d.y *= 1.4;
  float l = length(d) / r;
  return vec3(smoothstep(1.1, 0.85, l), sqrt(max(0.0, 1.0 - l * l)), hash(id + 31.0));
}
`;

const STYLES = {
  // ---- 林地：泥路嵌着石头，草叶、野花，小溪两岸露着湿泥和卵石 ----
  forest: `
float edgeOf(vec2 p) { return road(p) + (noise(p * 2.6) - 0.5) * 0.15 + (noise(p * 8.0) - 0.5) * 0.07; }
float height(vec2 p) {
  float d = edgeOf(p), w = shore(p);
  float h = fbm(p * 1.1) * 0.2 + fbm(p * 6.0) * 0.05 + bell(d - 0.6, 0.08) * 0.045;
  vec3 v = cells(p * 2.7, 0.85);
  float on = step(0.46, hash(v.yz + 4.0));
  float path = -0.07 + fbm(p * 7.0) * 0.035 + on * smoothstep(0.03, 0.2, v.x) * (0.035 + 0.02 * hash(v.yz)) + pebbles(p, 8.0, 0.4).y * 0.018;
  h = mix(h, path, smoothstep(0.56, 0.44, d));
  h = mix(h, -0.02 + fbm(p * 9.0) * 0.03, smoothstep(0.72, 0.56, pads(p)));
  h += bell(w - 0.1, 0.07) * 0.03;
  return mix(h, -0.2 + pebbles(p, 6.0, 0.7).y * 0.05, smoothstep(0.08, -0.14, w));
}
vec3 colorAt(vec2 p, float h) {
  float d = edgeOf(p), w = shore(p), pd = pads(p), big = fbm(p * 0.55 + 3.0), mid = fbm(p * 2.2);
  vec3 grass = mix(vec3(0.27, 0.47, 0.20), vec3(0.42, 0.62, 0.25), smoothstep(0.3, 0.7, big));
  grass = mix(grass, vec3(0.55, 0.68, 0.29), smoothstep(0.5, 0.8, mid) * 0.5);
  grass = mix(grass, vec3(0.22, 0.42, 0.24), smoothstep(0.55, 0.3, fbm(p * 1.3 + 20.0)) * 0.45);
  for (int i = 0; i < 3; i++) {
    float n = 6.5 + float(i) * 1.6;
    vec3 b = blades(p + float(i) * 3.3, n, 1.9, float(i) * 11.0);
    vec3 tone = mix(grass * 0.66, mix(grass * 1.18, vec3(0.70, 0.80, 0.36), b.z * 0.45), b.y);
    grass = mix(grass, tone, b.x * 0.8);
  }
  float lush = smoothstep(0.48, 0.62, fbm(p * 0.9 + 9.0)) * smoothstep(0.7, 0.85, d) * smoothstep(0.62, 0.72, pd) * smoothstep(0.2, 0.35, w);
  vec4 f = flowers(p, 3.2, 0.62, vec3(1.0, 0.97, 0.88), vec3(1.0, 0.83, 0.32), vec3(0.98, 0.62, 0.76));
  grass = mix(grass, f.rgb, f.a * lush);
  vec4 f2 = flowers(p + 0.17, 2.6, 0.1, vec3(1.0, 0.97, 0.88), vec3(0.74, 0.68, 1.0), vec3(1.0, 0.83, 0.32));
  grass = mix(grass, f2.rgb, f2.a * smoothstep(0.7, 0.85, d) * smoothstep(0.62, 0.72, pd) * step(0.3, w));

  vec3 dirt = mix(vec3(0.55, 0.40, 0.25), vec3(0.74, 0.58, 0.38), smoothstep(0.42, 0.1, d + (mid - 0.5) * 0.3));
  dirt *= 0.9 + 0.2 * fbm(p * 11.0);
  vec3 v = cells(p * 2.7, 0.85);
  float on = step(0.46, hash(v.yz + 4.0)) * smoothstep(0.03, 0.09, v.x), k = hash(v.yz + 1.0);
  vec3 rock = mix(vec3(0.74, 0.65, 0.51), vec3(0.85, 0.76, 0.60), k);
  rock = mix(rock, vec3(0.70, 0.68, 0.62), step(0.8, k)) * (0.92 + 0.16 * fbm(p * 14.0 + k * 9.0));
  rock = mix(rock, vec3(0.50, 0.60, 0.30), smoothstep(0.56, 0.7, fbm(p * 5.0 + 2.0)) * smoothstep(0.25, 0.42, d) * 0.7);
  dirt = mix(dirt, rock, on * smoothstep(0.52, 0.42, d));
  vec3 q = pebbles(p, 8.0, 0.4);
  dirt = mix(dirt, mix(vec3(0.62, 0.52, 0.40), vec3(0.9, 0.84, 0.7), q.z), q.x * 0.8 * (1.0 - on));
  vec3 col = mix(grass, dirt, smoothstep(0.58, 0.46, d));
  col = mix(col, vec3(0.36, 0.30, 0.17), bell(d - 0.55, 0.05) * 0.55);
  vec3 fringe = blades(p, 7.5, 2.2, 77.0); // 盖到路边上的草
  col = mix(col, mix(vec3(0.30, 0.48, 0.18), vec3(0.62, 0.76, 0.32), fringe.y), fringe.x * smoothstep(0.42, 0.52, d) * smoothstep(0.72, 0.6, d));
  col = mix(col, mix(vec3(0.46, 0.44, 0.28), vec3(0.58, 0.54, 0.36), mid), smoothstep(0.74, 0.55, pd + (mid - 0.5) * 0.2) * 0.75);
  vec3 bed = mix(vec3(0.50, 0.43, 0.30), vec3(0.34, 0.33, 0.28), smoothstep(0.05, -0.2, w));
  vec3 e = pebbles(p, 6.0, 0.7);
  bed = mix(bed, mix(vec3(0.55, 0.55, 0.52), vec3(0.82, 0.78, 0.68), e.z), e.x);
  return mix(col, bed, smoothstep(0.17, 0.05, w));
}`,

  // ---- 雪岭：压实的雪路，两侧堆雪，冰面有裂纹和反光 ----
  snow: `
float edgeOf(vec2 p) { return road(p) + (noise(p * 1.9) - 0.5) * 0.16 + (noise(p * 6.0) - 0.5) * 0.05; }
float height(vec2 p) {
  float d = edgeOf(p), w = shore(p);
  float h = fbm(p * 0.8) * 0.42 + fbm(p * 2.8 + vec2(p.y, 0.0)) * 0.1 + fbm(p * 16.0) * 0.012;
  h += bell(d - 0.66, 0.13) * 0.13;
  vec3 v = cells(p * 2.5, 0.75);
  float bare = smoothstep(0.46, 0.6, fbm(p * 1.7 + 5.0)) * smoothstep(0.4, 0.25, d);
  float path = -0.08 + fbm(p * 5.0) * 0.05 - bell(d - 0.2, 0.05) * 0.02 + bare * smoothstep(0.02, 0.14, v.x) * 0.05;
  h = mix(h, path, smoothstep(0.62, 0.4, d));
  h = mix(h, 0.02 + fbm(p * 5.0) * 0.03, smoothstep(0.74, 0.56, pads(p)));
  h += bell(w - 0.14, 0.12) * 0.1;
  vec3 crack = cells(p * 1.5 + fbm(p * 3.0) * 0.4, 0.95);
  return mix(h, -0.12 - smoothstep(0.03, 0.0, crack.x) * 0.02, smoothstep(0.06, -0.04, w));
}
vec3 colorAt(vec2 p, float h) {
  float d = edgeOf(p), w = shore(p), pd = pads(p), mid = fbm(p * 2.4);
  vec3 snow = mix(vec3(0.74, 0.83, 0.93), vec3(0.93, 0.965, 1.0), smoothstep(0.2, 0.72, fbm(p * 0.8) * 0.75 + mid * 0.25));
  snow += step(0.985, hash(floor(p * 60.0))) * 0.08; // 雪地上的闪光
  vec3 tuft = blades(p, 5.0, 1.8, 3.0);
  snow = mix(snow, mix(vec3(0.52, 0.50, 0.36), vec3(0.80, 0.74, 0.52), tuft.y), tuft.x * smoothstep(0.6, 0.72, fbm(p * 1.4 + 30.0)) * smoothstep(0.66, 0.8, d) * 0.85);
  vec3 path = mix(vec3(0.66, 0.74, 0.83), vec3(0.82, 0.88, 0.94), smoothstep(0.3, 0.7, mid)) * (0.95 + 0.1 * fbm(p * 12.0));
  path = mix(path, vec3(0.55, 0.63, 0.73), bell(d - 0.2, 0.05) * 0.4);
  vec3 v = cells(p * 2.5, 0.75);
  float bare = smoothstep(0.46, 0.6, fbm(p * 1.7 + 5.0)) * smoothstep(0.4, 0.25, d) * smoothstep(0.02, 0.07, v.x);
  path = mix(path, mix(vec3(0.44, 0.50, 0.60), vec3(0.60, 0.66, 0.74), hash(v.yz)) * (0.9 + 0.2 * fbm(p * 12.0)), bare * 0.85);
  vec3 q = pebbles(p, 7.0, 0.2);
  path = mix(path, mix(vec3(0.42, 0.48, 0.58), vec3(0.62, 0.68, 0.76), q.z), q.x * 0.7);
  vec3 col = mix(snow, path, smoothstep(0.6, 0.42, d));
  col = mix(col, vec3(0.60, 0.70, 0.82), bell(d - 0.5, 0.06) * 0.4);
  col = mix(col, vec3(0.72, 0.79, 0.87), smoothstep(0.74, 0.58, pd) * 0.7);
  float deep = smoothstep(0.0, -0.6, w);
  vec3 ice = mix(vec3(0.70, 0.89, 0.97), vec3(0.27, 0.60, 0.82), deep);
  vec2 bent = p + fbm(p * 3.0) * 0.27;
  float crack = max(smoothstep(0.035, 0.0, cells(bent * 1.5, 0.95).x), smoothstep(0.022, 0.0, cells(bent * 3.7 + 9.0, 0.95).x) * 0.45);
  ice = mix(ice, vec3(0.95, 0.99, 1.0), crack * 0.8);
  ice += smoothstep(0.62, 0.8, noise(vec2((p.x + p.y) * 2.1, (p.x - p.y) * 0.35 + 4.0))) * 0.17; // 斜斜的反光
  ice = mix(ice, vec3(0.93, 0.97, 1.0), smoothstep(0.55, 0.75, fbm(p * 2.0 + 13.0)) * 0.55); // 冰上的薄雪
  return mix(col, ice, smoothstep(0.05, -0.03, w));
}`,

  // ---- 沙漠：沙纹、半埋的石板路，绿洲边上长草 ----
  desert: `
float edgeOf(vec2 p) { return road(p) + (noise(p * 2.0) - 0.5) * 0.2 + (noise(p * 7.0) - 0.5) * 0.06; }
float ripple(vec2 p) { float s = sin(dot(p, vec2(5.0, 13.0)) + fbm(p * 1.2) * 12.0); return s * 0.5 + 0.5; }
float sandOver(vec2 p) { return smoothstep(0.52, 0.72, fbm(p * 1.9 + 11.0)); }
float height(vec2 p) {
  float d = edgeOf(p), w = shore(p);
  float h = fbm(p * 0.65) * 0.5 + ripple(p) * 0.02 * smoothstep(0.6, 0.85, d) + fbm(p * 12.0) * 0.012;
  vec3 v = cells(p * 2.15, 0.42);
  float slab = smoothstep(0.02, 0.1, v.x) * (0.025 + 0.025 * hash(v.yz)) - smoothstep(0.02, 0.0, cells(p * 5.0 + 3.0, 0.95).x) * step(0.72, hash(v.yz + 6.0)) * 0.015;
  float path = -0.05 + mix(slab, 0.05 + ripple(p * 1.3) * 0.01, sandOver(p)) + fbm(p * 9.0) * 0.012;
  h = mix(h, path, smoothstep(0.6, 0.44, d)) + bell(d - 0.66, 0.1) * 0.05;
  h = mix(h, 0.02 + fbm(p * 6.0) * 0.02, smoothstep(0.74, 0.56, pads(p)));
  h += pebbles(p, 4.0, 0.1).y * 0.05 * smoothstep(0.6, 0.7, d);
  return mix(h, -0.2, smoothstep(0.12, -0.12, w));
}
vec3 colorAt(vec2 p, float h) {
  float d = edgeOf(p), w = shore(p), pd = pads(p), mid = fbm(p * 2.2);
  vec3 sand = mix(vec3(0.80, 0.60, 0.36), vec3(0.94, 0.78, 0.51), smoothstep(0.25, 0.7, fbm(p * 0.65) * 0.7 + mid * 0.3));
  sand *= 0.93 + 0.11 * ripple(p) * smoothstep(0.6, 0.85, d) + 0.05 * fbm(p * 14.0);
  vec3 q = pebbles(p, 4.0, 0.1);
  sand = mix(sand, mix(vec3(0.62, 0.44, 0.30), vec3(0.84, 0.66, 0.46), q.z), q.x);
  vec3 dry = blades(p, 5.5, 2.0, 5.0);
  sand = mix(sand, mix(vec3(0.56, 0.48, 0.24), vec3(0.84, 0.76, 0.42), dry.y), dry.x * smoothstep(0.6, 0.72, fbm(p * 1.3 + 40.0)) * smoothstep(0.66, 0.8, d));
  vec3 v = cells(p * 2.15, 0.42);
  float k = hash(v.yz + 1.0);
  vec3 slab = mix(vec3(0.66, 0.53, 0.41), vec3(0.82, 0.69, 0.53), k);
  slab = mix(slab, vec3(0.70, 0.48, 0.38), step(0.84, k)) * (0.9 + 0.2 * fbm(p * 10.0 + k * 7.0));
  float line = smoothstep(0.02, 0.0, cells(p * 5.0 + 3.0, 0.95).x) * step(0.72, hash(v.yz + 6.0));
  slab = mix(slab, vec3(0.42, 0.30, 0.22), line * 0.7);
  slab = mix(vec3(0.66, 0.50, 0.33), slab, smoothstep(0.01, 0.055, v.x));
  slab = mix(slab, vec3(0.90, 0.74, 0.49), sandOver(p) * 0.92);
  vec3 col = mix(sand, slab, smoothstep(0.58, 0.46, d));
  col = mix(col, vec3(0.62, 0.45, 0.28), bell(d - 0.53, 0.05) * 0.35);
  col = mix(col, vec3(0.76, 0.60, 0.40), smoothstep(0.74, 0.56, pd) * 0.6);
  float green = smoothstep(0.75, 0.3, w + (mid - 0.5) * 0.5) * smoothstep(0.5, 0.62, d) * smoothstep(0.56, 0.7, pd); // 水边的草
  vec3 grass = mix(vec3(0.36, 0.52, 0.22), vec3(0.56, 0.68, 0.30), mid);
  for (int i = 0; i < 2; i++) { vec3 b = blades(p + float(i) * 2.7, 6.0 + float(i) * 2.0, 2.0, float(i) * 13.0 + 1.0); grass = mix(grass, mix(grass * 0.66, vec3(0.76, 0.82, 0.38), b.y), b.x * 0.8); }
  vec4 f = flowers(p, 3.0, 0.4, vec3(1.0, 0.95, 0.85), vec3(1.0, 0.55, 0.45), vec3(1.0, 0.8, 0.3));
  grass = mix(grass, f.rgb, f.a);
  col = mix(col, grass, green);
  return mix(col, mix(vec3(0.74, 0.58, 0.37), vec3(0.45, 0.50, 0.42), smoothstep(0.05, -0.25, w)), smoothstep(0.16, 0.04, w));
}`,

  // ---- 王城：方石板大路带路沿，修剪过的草坪，喷泉广场，路灯照出暖光 ----
  castle: `
float edgeOf(vec2 p) { return road(p); }
float plaza(vec2 p) { return distance(p, uHeart) - 1.06; } // 喷泉周围的圆形广场
float curb(vec2 p, float d) { return smoothstep(0.075, 0.055, abs(d - 0.565)); }
float joint(vec2 p) { float k = abs(fract((p.x + p.y) * 2.3) - 0.5); return smoothstep(0.44, 0.48, k); }
vec3 ring(vec2 p) { // 广场的环形砖：x 离缝多远，yz 哪一块
  vec2 q = p - uHeart; float l = length(q) * 4.2, r = floor(l), n = max(5.0, floor(r * 5.2)), a = (atan(q.y, q.x) / 6.2832 + 0.5) * n + r * 0.5;
  return vec3(min(min(fract(l), 1.0 - fract(l)), min(fract(a), 1.0 - fract(a)) * l * 6.2832 / n * 0.9), r, floor(a));
}
float height(vec2 p) {
  float d = edgeOf(p), z = plaza(p);
  float h = fbm(p * 1.0) * 0.08 + fbm(p * 9.0) * 0.03;
  vec3 v = cells(p * 2.35, 0.3), s = cells(p * 5.2, 0.4), c = ring(p);
  float tiles = smoothstep(0.015, 0.07, s.x) * 0.03 * (0.6 + 0.4 * hash(s.yz));
  h = mix(h, tiles, smoothstep(0.80, 0.76, pads(p)));
  h = mix(h, smoothstep(0.02, 0.14, c.x) * 0.035, smoothstep(0.02, -0.02, z));
  float path = -0.03 + smoothstep(0.012, 0.07, v.x) * (0.035 + 0.02 * hash(v.yz)) + fbm(p * 8.0) * 0.012;
  h = mix(h, path, smoothstep(0.52, 0.49, d));
  return h + curb(p, d) * (0.09 - joint(p) * 0.05);
}
vec3 colorAt(vec2 p, float h) {
  float d = edgeOf(p), z = plaza(p), pd = pads(p), mid = fbm(p * 2.0);
  float mow = smoothstep(-0.25, 0.25, sin((p.x + p.y) * 4.4)); // 割草留下的深浅条
  vec3 lawn = mix(vec3(0.27, 0.45, 0.30), vec3(0.34, 0.53, 0.33), mow * 0.6 + mid * 0.4);
  for (int i = 0; i < 2; i++) { vec3 b = blades(p + float(i) * 3.1, 8.0 + float(i) * 2.0, 1.4, float(i) * 11.0); lawn = mix(lawn, mix(lawn * 0.72, vec3(0.55, 0.70, 0.44), b.y), b.x * 0.55); }
  float bed = smoothstep(0.92, 0.86, d) * smoothstep(0.66, 0.70, d) * smoothstep(0.86, 0.9, pd) * smoothstep(0.03, 0.07, z) * smoothstep(0.45, 0.5, noise(p * 0.9 + 3.0)); // 路边的花坛
  vec4 f = flowers(p, 7.0, 0.8, vec3(0.98, 0.93, 0.95), vec3(0.93, 0.38, 0.46), vec3(0.99, 0.78, 0.36));
  lawn = mix(lawn, vec3(0.17, 0.30, 0.18), bed * 0.7);
  lawn = mix(lawn, f.rgb, f.a * bed);
  vec3 s = cells(p * 5.2, 0.4), c = ring(p), v = cells(p * 2.35, 0.3);
  vec3 tiles = mix(vec3(0.46, 0.47, 0.57), vec3(0.60, 0.60, 0.69), hash(s.yz)) * mix(0.62, 1.0, smoothstep(0.01, 0.06, s.x));
  vec3 disc = mix(vec3(0.62, 0.60, 0.68), vec3(0.76, 0.72, 0.76), hash(c.yz)) * mix(0.6, 1.0, smoothstep(0.02, 0.1, c.x));
  disc = mix(disc, vec3(0.80, 0.52, 0.42) * (0.85 + 0.3 * hash(c.yz)) * mix(0.6, 1.0, smoothstep(0.02, 0.1, c.x)), step(0.5, fract(c.y * 0.5)) * 0.75);
  vec3 col = mix(lawn, tiles, smoothstep(0.80, 0.77, pd));
  col = mix(col, disc, smoothstep(0.01, -0.01, z));
  float k = hash(v.yz + 1.0);
  vec3 slab = mix(vec3(0.51, 0.51, 0.60), vec3(0.66, 0.65, 0.71), k);
  slab = mix(slab, vec3(0.60, 0.54, 0.55), step(0.8, k)) * (0.92 + 0.16 * fbm(p * 9.0 + k * 9.0));
  slab = mix(slab, vec3(0.40, 0.48, 0.42), smoothstep(0.6, 0.75, fbm(p * 3.0 + 6.0)) * smoothstep(0.08, 0.02, v.x) * 0.8); // 缝里的青苔
  slab *= mix(0.6, 1.0, smoothstep(0.01, 0.05, v.x));
  col = mix(col, slab, smoothstep(0.52, 0.5, d));
  return mix(col, vec3(0.74, 0.73, 0.80) * mix(1.0, 0.62, joint(p)), curb(p, d));
}`,
};

const BAKE = (style) => `${TOOLS}${STYLES[style]}
void main() {
  vec2 p = vP;
  float e = 0.014, r = 0.07;
  float h = height(p), hx = height(p + vec2(e, 0)), hz = height(p + vec2(0, e));
  float around = (height(p + vec2(r, 0)) + height(p - vec2(r, 0)) + height(p + vec2(0, r)) + height(p - vec2(0, r))) * 0.25;
  vec3 n = normalize(vec3(h - hx, e, h - hz));
  float shade = 1.0 + clamp((dot(n, uSunDir) / uSunDir.y - 1.0) * SHADE, -0.42, 0.34);
  shade *= 1.0 - clamp((around - h) * 5.0, -0.1, 0.34); // 凹进去的地方暗一点
  vec3 col = colorAt(p, h) * shade;
  col *= 0.92 + 0.16 * fbm(p * 0.45 + 31.0);
  float dim = 1.0 - 0.34 * smoothstep(0.72, 0.44, pads(p - vec2(0.05, -0.05)));
  for (int i = 0; i < BLOBS; i++) dim *= 1.0 - uBlob[i].w * smoothstep(1.0, 0.25, distance(p, uBlob[i].xy + vec2(0.12, -0.1) * uBlob[i].z) / max(uBlob[i].z, 0.001));
  col *= mix(vec3(0.72, 0.80, 0.95), vec3(1.0), dim) * dim;
  for (int i = 0; i < GLOWS; i++) if (uGlow[i].z > 0.0) { float g = bell(distance(p, uGlow[i].xy), uGlow[i].z); col = mix(col, col * vec3(1.65, 1.22, 0.72) + vec3(0.09, 0.045, 0.0), g * SHINE); }
  vec2 far = vec2(max(0.0, abs(p.x) - 4.3) / 2.2, max(0.0, max(FAR.x - p.y, p.y - FAR.y)) / 2.6);
  col = mix(col, FADE, clamp(length(far), 0.0, 1.0));
  float w = WATER == 1 ? shore(p) : 1.0;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), w > 0.0 ? 1.0 : 0.85 * (1.0 - clamp(-w / 0.42, 0.0, 1.0)));
}`;

const rgb = (hex) => { const c = new Color(hex).convertLinearToSRGB(); return [c.r, c.g, c.b]; };
const glsl = (hex) => `vec3(${rgb(hex).map((v) => v.toFixed(3)).join(',')})`;

// 把一张地图烘成贴图。look：风格的参数；blobs：景物脚下的阴影
// area：见 AREA，平台可以另给一份
export function bakeGround(renderer, map, look, blobs, area = AREA) {
  const { style, flow = [], pools = [], glows = [], shine = 1, heart = [99, 99], fade, shade = 0.62, water = false } = look.ground;
  const segs = [];
  for (const route of map.routes) {
    route.slice(1).forEach(([x, z], i) => {
      let [a, b] = route[i];
      if (!i) { const l = Math.hypot(x - a, z - b); a -= (x - a) / l * 4; b -= (z - b) / l * 4; } // 画面外的那一头接着画出去
      if (!segs.some((s) => s.x === a && s.y === b && s.z === x && s.w === z)) segs.push(new Vector4(a, b, x, z));
    });
  }
  const fill = (list, make, empty) => (list.length ? list.map(make) : [empty]);
  const parts = {
    uSeg: segs,
    uPad: map.pads.map(([x, z]) => new Vector2(x, z)),
    uBlob: fill(blobs, ([x, z, r, k]) => new Vector4(x, z, r, k), new Vector4(99, 99, 0, 0)),
    uFlow: fill(flow.slice(1), ([x, z], i) => new Vector4(...flow[i], x, z), new Vector4(99, 99, 99, 98)),
    uPool: fill(pools, (p) => new Vector4(...p), new Vector4(0, 0, 0, 0)),
    uGlow: fill(glows, ([x, z, r]) => ({ x, y: z, z: r }), { x: 0, y: 0, z: 0 }),
  };
  const uniforms = { uHeart: { value: new Vector2(...heart) }, uSunDir: { value: SUN } };
  for (const [name, value] of Object.entries(parts)) uniforms[name] = { value: name === 'uGlow' ? new Float32Array(value.flatMap(({ x, y, z }) => [x, y, z])) : value };
  const count = { SEGS: 'uSeg', PADS: 'uPad', BLOBS: 'uBlob', FLOWS: 'uFlow', POOLS: 'uPool', GLOWS: 'uGlow' };
  const material = new ShaderMaterial({
    uniforms, blending: NoBlending, depthTest: false, depthWrite: false,
    defines: { ...Object.fromEntries(Object.entries(count).map(([k, name]) => [k, parts[name].length])), SHADE: shade.toFixed(2), SHINE: shine.toFixed(2), WATER: water ? 1 : 0, FADE: glsl(fade), FAR: `vec2(${(area.z - area.d / 2 + 2.9).toFixed(2)}, ${(area.z + area.d / 2 - 2.1).toFixed(2)})` },
    vertexShader: `varying vec2 vP; void main() { vP = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: BAKE(style),
  });
  const [w, h] = [Math.round(area.w * area.density / 4) * 4, Math.round(area.d * area.density / 4) * 4];
  const target = new WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
  target.texture.anisotropy = 4;
  const scene = new Scene();
  const camera = new OrthographicCamera(-area.w / 2, area.w / 2, area.d / 2 - area.z, -area.d / 2 - area.z, -1, 1);
  const STRIPS = 10; // 分成几条画，慢的手机不会因为一次画太久被系统打断
  const quad = new Mesh(new PlaneGeometry(area.w, area.d / STRIPS), material);
  scene.add(quad);
  const { autoClear } = renderer;
  renderer.autoClear = false;
  renderer.setRenderTarget(target);
  for (let i = 0; i < STRIPS; i++) {
    quad.geometry.dispose();
    quad.geometry = new PlaneGeometry(area.w, area.d / STRIPS).translate(0, area.d / 2 - area.z - area.d / STRIPS * (i + 0.5), 0);
    target.texture.generateMipmaps = i === STRIPS - 1;
    renderer.render(scene, camera);
  }
  renderer.setRenderTarget(null);
  renderer.autoClear = autoClear;
  quad.geometry.dispose();
  material.dispose();
  return target;
}

// 贴在场景里的地面。水面、云影每帧在这里动，其余都是贴图里现成的
export function createGround(target, look, area = AREA) {
  const { shallow = 0x7fd8d8, deep = 0x2a86b0, cloud = 0.16, drift = [0.05, -0.1] } = look.ground;
  const uTime = { value: 0 };
  const material = new MeshLambertMaterial({ map: target.texture });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime, uGrain: GRAIN_MAP, uShallow: { value: new Color(shallow) }, uDeep: { value: new Color(deep) }, uCloud: { value: cloud }, uDrift: { value: new Vector2(...drift) } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vXZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvXZ = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vXZ; uniform float uTime; uniform float uCloud; uniform vec2 uDrift; uniform vec3 uShallow; uniform vec3 uDeep; uniform sampler2D uGrain;')
      .replace('#include <map_fragment>', `
        vec4 baked = texture2D(map, vMapUv);
        diffuseColor.rgb = pow(baked.rgb, vec3(2.2));
        float wet = smoothstep(0.95, 0.86, baked.a);
        if (wet > 0.0) {
          float depth = 1.0 - baked.a / 0.85;
          float wave = texture2D(uGrain, vXZ * 0.36 - uDrift * uTime).g + texture2D(uGrain, vXZ * 0.5 - (uDrift.yx * 0.7 + uDrift * 0.4) * uTime + 0.37).g;
          vec3 water = mix(uShallow, uDeep, smoothstep(0.05, 0.95, depth + (wave - 1.0) * 0.35));
          water += vec3(0.75, 0.9, 1.0) * smoothstep(1.13, 1.3, wave) * 0.4;
          water = mix(water, vec3(0.88, 0.96, 1.0), smoothstep(0.24, 0.1, depth + (wave - 1.0) * 0.45) * 0.72);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, water, 0.86), wet);
        }
        diffuseColor.rgb *= 1.0 - uCloud * smoothstep(0.5, 0.64, texture2D(uGrain, vXZ * 0.03 + uTime * vec2(0.006, 0.002)).g);`);
  };
  material.customProgramCacheKey = () => 'ground';
  const mesh = new Mesh(new PlaneGeometry(area.w, area.d).rotateX(-Math.PI / 2).translate(0, 0, area.z), material);
  mesh.receiveShadow = true;
  return { mesh, tick(time) { uTime.value = time; }, dispose() { mesh.geometry.dispose(); material.dispose(); target.dispose(); } };
}
