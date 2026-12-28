// 界面分成几块画布，哪块变了只重画哪块、只传哪块。坐标用设计尺寸：主要内容占 720 宽，高度随屏幕变化。
export const W = 720;
const MARGIN = 10; // 内容离左右边至少这么远（设计尺寸）

export function createLayers(platform, scene) {
  let list = {}; // 名字 → { rect, box, g, key, view }，后面的盖住前面的
  let k = 1; // 设计尺寸 → 屏幕逻辑像素
  let dots = 2; // 设计尺寸 → 真像素
  let off = 0; // 左边让出来的宽度（设计尺寸），平台没要求就是 0
  let full = { w: W, h: 1560 }; // 整个屏幕有多大（设计尺寸）

  // 边缘对齐到真像素，字才不会糊
  function snap({ x, y, w, h }) {
    const [l, t] = [Math.floor((x + off) * dots), Math.floor(y * dots)];
    return { l, t, w: Math.ceil(w * dots) + 1, h: Math.ceil(h * dots) + 1 };
  }
  // grow：以 (x, y) 为中心缩放并淡入
  function put(name, grow, x = 0, y = 0) {
    const { box, view } = list[name];
    const [w, h] = [full.w * dots, full.h * dots];
    view.place({ x: box.l / w, y: box.t / h, w: box.w / w, h: box.h / h }, grow, (x + off) / full.w, y / full.h);
  }
  function move(name, at, ...grow) {
    const l = list[name];
    const { l: x, t: y } = snap({ ...l.rect, ...at });
    l.box = { ...l.box, l: x, t: y };
    put(name, ...grow);
  }
  // 以 (x, y) 为中心：横着压扁到 wide 倍，整体放大 size 倍，往下挪 down，淡到 alpha。翻牌用
  function pose(name, { x, y, wide = 1, size = 1, down = 0, alpha = 1 }) {
    const { box, view } = list[name];
    const [w, h] = [full.w * dots, full.h * dots];
    const [cx, cy] = [(x + off) / full.w, y / full.h];
    view.place({ x: cx + (box.l / w - cx) * wide * size, y: cy + (box.t / h - cy) * size + down / full.h, w: box.w / w * wide * size, h: box.h / h * size }, 1, 0, 0, alpha);
  }
  function clear() { for (const l of Object.values(list)) { l.view.dispose(); platform.freeCanvas?.(l.g.canvas); } list = {}; }
  const toDesign = (p) => ({ x: p.x / k - off, y: p.y / k });

  return {
    // 换了屏幕大小：全部重来。left、right 是左右要让开的宽度（逻辑像素）。返回设计尺寸下的屏幕
    setup(size, { left = 0, right = 0 } = {}) {
      k = left || right ? (size.w - left - right) / (W - MARGIN * 2) : size.w / W;
      off = left || right ? left / k - MARGIN : 0;
      full = { w: size.w / k, h: size.h / k };
      dots = k * Math.min(size.dpr, platform.maxPixelRatio || 2);
      clear();
      return { k, H: full.h, screen: { x: -off, y: 0, w: full.w, h: full.h } };
    },
    add(name, rect) {
      const box = snap(rect);
      const canvas = platform.createCanvas(box.w, box.h);
      list[name] = { rect, box, g: canvas.getContext('2d'), key: null, view: scene.hudLayer(canvas) };
      put(name);
    },
    // key 和上次一样就不重画；null 表示这一层现在不显示。fn 收到画笔。at：这一层挪到哪
    paint(name, key, fn, at) {
      const l = list[name];
      if (key === l.key) return;
      l.key = key;
      l.view.show(key !== null);
      if (key === null) return;
      if (at) move(name, at);
      const { g } = l;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, l.box.w, l.box.h);
      g.setTransform(dots, 0, 0, dots, off * dots - l.box.l, -l.box.t);
      fn(g);
      l.view.changed();
    },
    put, move, pose, clear, toDesign,
    sharp: () => dots,
    keyOf: (name) => list[name].key,
    rectOf: (name) => list[name].rect,
    spot: (x, y, z) => toDesign(scene.project(x, y, z)), // 世界坐标落在界面的哪里
    toScreen: (x) => (x + off) * k,
  };
}
