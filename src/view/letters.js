// 场上的小字：飘字、“升级/替换”标签、可升级的箭头。所有字共用一张字模图，一次就能画完，不用每句话传一张贴图。
import {
  CanvasTexture, Color, InstancedBufferAttribute, InstancedMesh, LinearFilter, Matrix4, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3,
} from '../../vendor/three/three.module.js';
import { flush } from './actors.js';
import { font } from './font.js';

const [COLS, ROWS, CELL, FONT] = [16, 14, 48, 34];
const UNIT = 0.3 / FONT; // 字号 1 时，字高大约 0.3
export const ARROW = '\u2191'; // 向上的箭头，自己画，不用字体里的

export function createLetters(scene, camera, createCanvas, capacity = 160) {
  const canvas = createCanvas(COLS * CELL, ROWS * CELL);
  const g = canvas.getContext('2d');
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = LinearFilter;
  const material = new MeshBasicMaterial({ map, depthTest: false, transparent: true });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = (uv + aCell) / vec2(${COLS}.0, ${ROWS}.0);`);
  };
  material.customProgramCacheKey = () => 'letters';
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1), material, capacity);
  const cells = new InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
  mesh.geometry.setAttribute('aCell', cells);
  const tone = new Color(1, 1, 1);
  mesh.setColorAt(0, tone);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  scene.add(mesh);

  // 字模：白字深边，画的时候再乘颜色。没见过的字现补一个
  const glyphs = new Map();
  function glyph(ch) {
    if (glyphs.has(ch)) return glyphs.get(ch);
    if (glyphs.size >= COLS * ROWS) return glyphs.get('?');
    const [cx, cy] = [glyphs.size % COLS, Math.floor(glyphs.size / COLS)];
    const [x, y] = [(cx + 0.5) * CELL, (cy + 0.5) * CELL];
    g.font = font(FONT);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 7;
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(20,12,24,0.92)';
    g.fillStyle = '#ffffff';
    let wide = g.measureText(ch).width;
    if (ch === ARROW) {
      wide = 30;
      g.beginPath();
      for (const [i, [dx, dy]] of [[0, -14], [14, 3], [5, 3], [5, 14], [-5, 14], [-5, 3], [-14, 3]].entries()) g[i ? 'lineTo' : 'moveTo'](x + dx, y + dy);
      g.closePath();
      g.stroke();
      g.fill();
    } else {
      g.strokeText(ch, x, y + 1);
      g.fillText(ch, x, y + 1);
    }
    const made = { u: cx, v: ROWS - 1 - cy, wide };
    glyphs.set(ch, made);
    map.needsUpdate = true;
    return made;
  }
  const lines = new Map(); // 一句话排好的位置，重复出现的不用再排
  function layout(text) {
    let line = lines.get(text);
    if (line) return line;
    const row = [...text].map(glyph);
    let x = -row.reduce((n, q) => n + q.wide, 0) / 2;
    line = row.map((q) => { const at = x + q.wide / 2; x += q.wide; return { u: q.u, v: q.v, x: at * UNIT }; });
    if (lines.size > 400) lines.clear();
    lines.set(text, line);
    return line;
  }

  let n = 0;
  const m = new Matrix4();
  const right = new Vector3();
  const s = new Vector3();
  const p = new Vector3();
  return {
    learn(text) { for (const ch of text) glyph(ch); },
    begin() { n = 0; right.set(1, 0, 0).applyQuaternion(camera.quaternion); },
    push(text, x, y, z, color, size) {
      tone.set(color);
      for (const q of layout(text)) {
        if (n >= capacity) return;
        p.set(x, y, z).addScaledVector(right, q.x * size);
        mesh.setMatrixAt(n, m.compose(p, camera.quaternion, s.setScalar(CELL * UNIT * size)));
        mesh.setColorAt(n, tone);
        cells.setXY(n, q.u, q.v);
        n += 1;
      }
    },
    end() {
      mesh.count = n;
      mesh.visible = n > 0;
      if (n) for (const a of [mesh.instanceMatrix, mesh.instanceColor, cells]) flush(a, n);
    },
  };
}
