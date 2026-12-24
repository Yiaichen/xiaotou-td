// 抖音小站的入口：按平台给的位置挂信息流或详情页的界面，两边是同一局、同一个画面。
import { startApp } from './app.js';
import { createDouyinPlatform } from './platform/douyin.js';
import { createFeed } from './scenes/feed.js';
import { createLoading } from './scenes/loading.js';
import { useFont } from './view/font.js';

const ready = dy.deferFeedReady(); // 第一帧画好、能点了，再告诉平台
dy.setPreferredFramesPerSecond?.(60);
const platform = createDouyinPlatform(document.getElementById('game'));

// 手机上可能没有中文字体，用包里带的。手机上当场就能用；电脑上的模拟器要等一下，先用系统的字
const FONT = 'fonts/NotoSansSC-Subset.ttf';
const family = dy.loadFont?.(FONT);
if (family) useFont(family);
async function lateFont() {
  if (family || typeof FontFace !== 'function' || !document.fonts) return;
  try {
    const face = await new FontFace('TDSans', `url(${FONT})`).load();
    document.fonts.add(face);
    useFont('TDSans');
    app.resize();
  } catch (error) { console.warn('字体没加载出来', error); }
}

let app = null;
let detail = null;
let loading = null;
let failed = false;
function load() {
  failed = false;
  loading ||= import('./scenes/detail.js')
    .then((m) => { detail = m.createDetail; }, (error) => { failed = true; console.warn('详情页没加载出来', error); })
    .finally(() => { loading = null; });
  return loading;
}
function enter() {
  const make = platform.scene === 'feed' ? createFeed : detail || createLoading({ failed: () => failed, retry: enter });
  if (app) app.show(make); else app = startApp(platform, { hud: make });
  if (platform.scene === 'detail' && !detail) load().then(() => { if (platform.scene === 'detail' && detail) enter(); });
}

let frames = 0;
const { requestFrame } = platform;
platform.requestFrame = (fn) => { // 数前两帧：开始要第二帧时，第一帧已经画好了
  requestFrame(fn);
  frames += 1;
  if (frames !== 2) return;
  ready();
  setTimeout(() => { platform.restore(app.absorb); lateFont(); if (!detail) load(); }, 0); // 存档、字体和详情页的代码都等首屏出来再读
};
enter();
platform.onScene(enter);
