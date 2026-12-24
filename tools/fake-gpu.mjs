// 假画布、假显卡：不画东西，只记次数和传了多少数据。量性能（perf.mjs）和测试（test/effects.test.mjs）都用它跑真的画面代码。
export const count = { draws: 0, tris: 0, shadowTris: 0, gl: 0, upload: 0, texture: 0, text: 0 };
let shadowPass = false;
const NAMES = { 7936: 'fake', 7937: 'fake', 7938: 'WebGL 2.0', 35724: 'WebGL GLSL ES 3.00' };
function fakeGl(canvas) {
  const known = {
    canvas, getContextAttributes: () => ({ alpha: true, antialias: true, depth: true }), isContextLost: () => false, getExtension: () => null, getSupportedExtensions: () => [],
    getParameter: (p) => NAMES[p] ?? (p === 3088 || p === 2978 ? new Int32Array([0, 0, 780, 1688]) : 4096),
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getProgramParameter: (program, p) => (p === 35718 ? uniformsOf(program).length : p === 35721 ? 0 : true), getActiveUniform: (program, i) => uniformsOf(program)[i], getShaderParameter: () => true, getShaderInfoLog: () => '', getProgramInfoLog: () => '',
    createProgram: () => ({ source: '' }), createShader: () => ({}), shaderSource: (shader, source) => { shader.source = source; }, attachShader: (program, shader) => { program.source += shader.source; },
    getAttribLocation: () => 0, getUniformLocation: () => ({}), checkFramebufferStatus: () => 36053,
    bindFramebuffer: (_, f) => { shadowPass = !!f; },
    drawElementsInstanced: (_, n, t, o, i) => { count.draws += 1; count[shadowPass ? 'shadowTris' : 'tris'] += (n / 3) * i; },
    drawElements: (_, n) => { count.draws += 1; count[shadowPass ? 'shadowTris' : 'tris'] += n / 3; },
    bufferSubData: (...a) => { count.upload += a.length > 3 && a[4] ? a[4] * a[2].BYTES_PER_ELEMENT : a[2].byteLength; },
    bufferData: (_, d) => { count.upload += d.byteLength || 0; },
    texSubImage2D: (...a) => { const img = a[a.length - 1]; if (img?.width) count.texture += img.width * img.height * 4; },
    texImage2D: (...a) => { const img = a[a.length - 1]; if (img?.width) count.texture += img.width * img.height * 4; },
  };
  return new Proxy(known, { get(t, k) {
    if (typeof k === 'symbol') return undefined;
    if (k === 'constructor') return { name: 'WebGL2RenderingContext' };
    if (k in t) { const v = t[k]; return typeof v === 'function' ? (...a) => { count.gl += 1; return v(...a); } : v; }
    if (/^[A-Z0-9_]+$/.test(k)) return CONST[k] ?? hash(k);
    return (t[k] = k.startsWith('create') ? () => ({}) : () => null);
  } });
}
// 常用的几个着色器变量，贴图上传靠它们触发
const TYPES = { modelMatrix: 35676, modelViewMatrix: 35676, projectionMatrix: 35676, viewMatrix: 35676, normalMatrix: 35675, diffuse: 35665, emissive: 35665, opacity: 5126, uSun: 35665, uGamma: 5126, uGrain: 35678, map: 35678 };
const uniformsOf = (program) => (program.uniforms ||= Object.entries(TYPES).filter(([name]) => (name === 'map' ? program.source.includes('#define USE_MAP\n') : new RegExp(`uniform [\\w ]+ ${name};`).test(program.source))).map(([name, type]) => ({ name, type, size: 1 })));
const CONST = { VERSION: 7938, SHADING_LANGUAGE_VERSION: 35724, SCISSOR_BOX: 3088, VIEWPORT: 2978, ACTIVE_UNIFORMS: 35718, ACTIVE_ATTRIBUTES: 35721, FRAMEBUFFER: 36160, HIGH_FLOAT: 36338, FRAMEBUFFER_COMPLETE: 36053 };
const hash = (s) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 60000, 7);
const ink = () => new Proxy({ font: '20px' }, { get(t, k) {
  if (k in t) return t[k];
  if (k === 'measureText') return (s) => ({ width: String(s).length * 14 });
  if (k === 'fillText' || k === 'strokeText') return () => { count.text += 1; };
  if (k === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
  if (String(k).startsWith('create')) return () => ({ addColorStop() {} });
  return () => {};
} });
export const canvasOf = (width, height) => { const c = { width, height, style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {}, getContext: (kind) => (kind === '2d' ? (c.g ||= ink()) : (c.gl ||= fakeGl(c))) }; return c; };
globalThis.WebGL2RenderingContext ||= class {};
globalThis.self ||= globalThis;

// 跑整个画面要的平台，比 src/platform/web.js 少了声音和手指
export const fakeStage = (about = {}) => ({ canvas: canvasOf(780, 1688), title: '小偷塔防', maxPixelRatio: 2, muteButton: true, safeArea: () => ({ top: 47, bottom: 34, topRight: 252 }), createCanvas: canvasOf, ...about });
