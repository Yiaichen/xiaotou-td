// 详情页的代码还没下载完时的画面：地图照常显示，中间一行字。没下载成就请玩家点一下重试
import { W, createLayers } from '../view/layers.js';
import { createPen, inside } from '../view/pen.js';

export const createLoading = ({ failed, retry }) => (platform, scene) => {
  const pen = createPen();
  const layers = createLayers(platform, scene);
  let box = null;
  return {
    resize(size) {
      const safe = platform.safeArea();
      const { k, H } = layers.setup(size, safe);
      box = { x: 110, y: H / 2 - 60, w: W - 220, h: 120 };
      layers.add('box', box);
      return { left: 2, right: size.w - 2, top: safe.top + 60, bottom: size.h - safe.bottom - 60, chests: [0, 1, 2].map((i) => layers.toScreen(W / 2 + (i - 1) * 238)), k };
    },
    dispose: () => layers.clear(),
    tips: () => [],
    before: () => false, // 看不到界面时先别打
    draw() {
      const words = failed() ? '没加载出来，点这里重试' : '正在打开完整玩法…';
      layers.paint('box', words, (g) => { pen.use(g); pen.plate(box, 'rgba(22,16,32,0.8)', 24); pen.fit(words, W / 2, box.y + box.h / 2 + 2, 38, box.w - 40, '#ffe9a0', 'center'); });
    },
    pick(point) { const p = layers.toDesign(point); if (failed() && inside(box, p.x, p.y)) retry(); return null; },
    padAt: () => null,
  };
};
