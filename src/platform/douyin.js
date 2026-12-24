// 抖音小站适配。只有这个文件和 entry-douyin.js 能出现 dy。
// 画面分两处：信息流（feed，刷到时）和详情页（detail，点进来后），同一个实例来回切，安全区各不一样。
const SAVE_EVERY = 3000; // 两次写云存档至少隔几毫秒，平台会限频
const CORNER = { w: 52, h: 82 }; // 详情页右下角的音乐开关占的地方，平台没把它报进避让区

// 平台还没给安全区时先这么留，数值来自官方文档的兜底建议（按 720×1560 折算）
function fallback(scene, w, h) {
  const side = Math.round(w * 0.078);
  return scene === 'detail'
    ? { safeArea: { left: side, top: Math.round(h * 0.13), right: w - side, bottom: Math.round(h * 0.95) }, avoidAreas: [] }
    : { safeArea: { left: side, top: Math.round(h * 0.155), right: w - side, bottom: Math.round(h * 0.78) }, avoidAreas: [{ left: Math.round(w * 0.8), top: Math.round(h * 0.45), right: w, bottom: Math.round(h * 0.88) }] };
}

export function createDouyinPlatform(canvas) {
  const size = () => ({ w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 });
  let scene = 'feed';
  let area = null; // 平台给的安全区
  let visible = true;
  let queued = null; // 切到后台时没画的那一帧，回来接着画
  const listeners = { resize: [], visibility: [], scene: [] };
  const tell = (name, value) => { for (const fn of listeners[name]) fn(value); };

  function region() {
    const { w, h } = size();
    const { safeArea, avoidAreas } = area || fallback(scene, w, h);
    return { ...safeArea, avoid: avoidAreas || [] };
  }
  const point = (e) => { const r = canvas.getBoundingClientRect(); const { w, h } = size(); return [(e.clientX - r.left) / (r.width || w) * w, (e.clientY - r.top) / (r.height || h) * h]; };
  // 从安全区外面开始的手指归抖音：左右滑返回、进主页，底部的系统手势
  const ours = (x, y) => { const r = region(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && !r.avoid.some((a) => x >= a.left && x <= a.right && y >= a.top && y <= a.bottom); };

  // ---- 云存档：读成功之前不写，免得用空的盖掉老成绩；写的时候交完整的一份 ----
  let loaded = false;
  let pending = null;
  let timer = null;
  let onLoaded = null;
  let reading = false;
  async function read() {
    if (loaded || reading || !dy.loadArchive) return;
    reading = true;
    try {
      const res = await dy.loadArchive();
      if (!res?.ok) { console.warn('云存档没读到', res?.code, res?.logid); return; }
      const data = res.exist && res.archive ? JSON.parse(res.archive) : null; // 读坏了会抛错，这次就不写
      loaded = true;
      if (data) onLoaded?.(data);
      flush();
    } catch (error) { console.warn('云存档没读到', error); } finally { reading = false; }
  }
  function flush() {
    if (!loaded || !pending || timer !== null) return;
    const text = pending;
    pending = null;
    timer = setTimeout(() => { timer = null; flush(); }, SAVE_EVERY);
    const again = (why) => { console.warn('云存档没存上', why); pending ??= text; };
    Promise.resolve(dy.saveArchive(text)).then((res) => { if (!res?.ok) again(res?.code); }, again);
  }

  dy.watchSafeArea?.((next) => { area = next; tell('resize'); });
  window.addEventListener('resize', () => { area = dy.refreshSafeArea?.() ?? area; tell('resize'); });
  // 前后台、信息流和详情页的切换都从这一个地方来
  dy.onLifecycleChange((state) => {
    const next = state.scene ?? 'feed';
    const moved = next !== scene;
    const back = state.visible !== visible;
    scene = next;
    visible = state.visible;
    if (back) tell('visibility', visible);
    if (visible && !loaded && state.type === 'show') read();
    if (moved) tell('scene', scene);
    if (visible && queued) { const fn = queued; queued = null; window.requestAnimationFrame(fn); }
  });

  return {
    canvas,
    title: '小偷TD',
    inline: true, // 不许有弹窗、浮层和底栏，见 view/hud.js
    maxPixelRatio: 1.5, // 平台建议的上限
    ground: { w: 13, d: 33, z: -0.5, density: 72 }, // 地图上下露出来的地方多，地面铺长一点；地图显示得小，不用那么细
    get scene() { return scene; },
    onScene: (fn) => listeners.scene.push(fn),
    createCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; },
    freeCanvas(c) { c.width = 0; c.height = 0; }, // 换界面时旧画布马上放掉，不等系统回收
    size,
    // left、right：左右要让开的宽度；avoid：抖音自己的按钮盖住的矩形；corner：右下角音乐开关占多大
    safeArea() {
      const { w, h } = size();
      const r = region();
      return { top: r.top, bottom: h - r.bottom, left: r.left, right: w - r.right, topRight: r.right, avoid: r.avoid, corner: scene === 'detail' ? CORNER : null };
    },
    onPointer(fn) {
      let id = null; // 只认第一根手指
      canvas.addEventListener('pointerdown', (e) => { const [x, y] = point(e); if (id !== null) fn('cancel', 0, 0); id = null; if (ours(x, y)) { id = e.pointerId; fn('down', x, y); } });
      canvas.addEventListener('pointermove', (e) => { if (e.pointerId === id) fn('move', ...point(e)); });
      canvas.addEventListener('pointerup', (e) => { if (e.pointerId === id) { id = null; fn('up', ...point(e)); } });
      canvas.addEventListener('pointercancel', (e) => { if (e.pointerId === id) { id = null; fn('cancel', 0, 0); } });
    },
    onResize: (fn) => listeners.resize.push(fn),
    onVisibility(fn) { listeners.visibility.push(fn); if (!visible) fn(false); },
    requestFrame(fn) { if (visible) window.requestAnimationFrame(fn); else queued = fn; },
    vibrate() { try { dy.vibrateShort?.({ fail() {} }); } catch { /* 有的机型没有振动 */ } },
    audio: {
      open: () => new AudioContext(),
      async read(name) {
        const res = await fetch(`audio/${name}.mp3`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      },
    },
    muteButton: false, // 声音归抖音的音乐开关管，不能自己再做一个
    friends: null,
    load: () => null, // 云存档要等，读到了交给 onLoaded
    restore(fn) { onLoaded = fn; read(); },
    save(data) { pending = JSON.stringify(data); flush(); },
  };
}
