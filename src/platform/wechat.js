// 微信小游戏适配。只有这个文件、wechat-board.js 和 wechat-friends.js 能出现 wx。
const KEY = 'thief-td-best';
const RUN = 'thief-td-run'; // 打到一半的那一局
const FRIENDS = 'scope.WxFriendInteraction'; // 授权名：使用你的微信朋友信息

// Three.js 会在画布上调用这几个网页方法，微信的画布不一定有
function patch(canvas) {
  for (const name of ['addEventListener', 'removeEventListener', 'setAttribute']) canvas[name] ||= () => {};
  return canvas;
}
const atLeast = (version, want) => {
  const [a, b] = [version, want].map((v) => String(v).split('.').map(Number));
  const i = b.findIndex((n, at) => (a[at] || 0) !== n);
  return i < 0 || (a[i] || 0) > b[i];
};

// 好友榜。数据和画面都在 friends/index.js 里（微信规定要隔离），这里只管授权、摆位置、发消息。
// 基础库 3.6.6 起，榜单可以是盖在游戏上面的一块独立画布；更老的版本只能画进主屏，而且不让游戏读像素（卡面头像靠它），就不做好友榜
export function createFriends(info) {
  const version = (wx.getAppBaseInfo?.() || wx.getSystemInfoSync?.() || {}).SDKVersion;
  if (!wx.getOpenDataContext || !atLeast(version || 0, '3.6.6')) return null;
  const domain = wx.getOpenDataContext({ sharedCanvasMode: 'screenCanvas' });
  const sheet = domain.canvas;
  const put = (w, h, left, top) => Object.assign(sheet.style, { width: `${w}px`, height: `${h}px`, left: `${left}px`, top: `${top}px` });
  let area = null; // 正显示在哪，null 是没在显示
  let refused = false; // 拒绝过授权，微信就不再弹窗，只能去设置里打开
  const hide = () => { area = null; put(1, 1, -10, -10); domain.postMessage({ type: 'hide' }); };
  hide();
  return {
    // area：{ x, y, w, h, scale }，逻辑像素。best：自己最好的一局。done：ok 显示了 | denied 没授权 | failed 暂时看不了
    show(want, best, done) {
      area = want;
      wx.authorize({
        scope: FRIENDS,
        success() {
          refused = false;
          if (area !== want) return;
          const dpr = Math.min(info().pixelRatio, 3);
          sheet.width = Math.round(want.w * dpr);
          sheet.height = Math.round(want.h * dpr);
          put(want.w, want.h, want.x, want.y);
          domain.postMessage({ type: 'show', width: want.w / want.scale, height: want.h / want.scale, scale: want.scale * dpr, best });
          done('ok');
        },
        fail(e) {
          refused = /auth den/.test(e?.errMsg);
          done(refused || e?.errno === 104 || /privacy permission/.test(e?.errMsg) ? 'denied' : 'failed'); // 104：没同意隐私政策
        },
      });
    },
    // 点了“去允许”。then 之后会再 show 一次
    ask(then) { if (refused && wx.openSetting) wx.openSetting({ complete: () => then() }); else then(); },
    scroll(dy) { if (area) domain.postMessage({ type: 'scroll', by: dy / area.scale }); },
    hide,
    // 破纪录时上报。没授权过就不做，不在打完一局时弹窗
    report(best) { wx.getSetting?.({ success: (r) => { if (r.authSetting?.[FRIENDS]) domain.postMessage({ type: 'report', best }); } }); },
  };
}

// friends：传 createFriends 就带好友榜；world：createBoard 做好的全服榜。都不传就只有自己的战绩
export function createWechatPlatform({ friends = null, world = null } = {}) {
  const canvas = patch(wx.createCanvas()); // 第一块画布就是屏幕
  const info = () => (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync());
  let latest = null; // 最后一次交来的那一局
  // now：马上要切到后台，当场写完；平时慢慢写，不卡画面。慢的写完时要是已经有更新的，再写一次更新的
  function saveRun(text, now = false) {
    latest = text;
    try {
      if (!text) wx.removeStorageSync(RUN);
      else if (now) wx.setStorageSync(RUN, text);
      else wx.setStorage({ key: RUN, data: text, fail() {}, complete() { if (latest !== text) saveRun(latest, true); } });
    } catch { /* 手机存满了，就只能不存 */ }
  }
  return {
    canvas,
    title: '小偷塔防',
    maxPixelRatio: 2,
    createCanvas(w, h) { const c = patch(wx.createCanvas()); c.width = w; c.height = h; return c; },
    size() { const i = info(); return { w: i.windowWidth, h: i.windowHeight, dpr: i.pixelRatio }; },
    safeArea() {
      const i = info();
      const menu = wx.getMenuButtonBoundingClientRect?.(); // 右上角胶囊按钮
      const top = menu?.top || i.safeArea?.top || i.statusBarHeight || 20;
      const left = menu?.left || i.windowWidth - 98; // 有的开发者工具版本只返回空对象，按标准胶囊估算
      const bottom = i.safeArea ? Math.max(0, i.windowHeight - i.safeArea.bottom) : 0;
      return { top: top - 4, bottom, topRight: left - 44 }; // 胶囊左边还有一个手柄图标，一起让开
    },
    onPointer(fn) {
      let id = null; // 只认第一根手指
      const find = (e) => e.changedTouches.find((t) => t.identifier === id);
      wx.onTouchStart((e) => {
        if (id !== null) return;
        const t = e.changedTouches[0];
        id = t.identifier;
        fn('down', t.clientX, t.clientY);
      });
      wx.onTouchMove?.((e) => { const t = find(e); if (t) fn('move', t.clientX, t.clientY); });
      wx.onTouchEnd((e) => { const t = find(e); if (t) { id = null; fn('up', t.clientX, t.clientY); } });
      wx.onTouchCancel(() => { id = null; fn('cancel', 0, 0); });
    },
    onResize: (fn) => wx.onWindowResize?.(fn),
    onVisibility(fn) { wx.onShow(() => fn(true)); wx.onHide(() => fn(false)); },
    // 微信各版本回调里的时间戳口径不一致，统一用 Date.now
    requestFrame: (fn) => requestAnimationFrame(() => fn(Date.now())),
    audio: wx.createWebAudioContext ? {
      open: () => wx.createWebAudioContext(),
      read: (name) => new Promise((done, fail) => wx.getFileSystemManager().readFile({ filePath: `audio/${name}.mp3`, success: (r) => done(r.data), fail })),
      onBack: (fn) => wx.onAudioInterruptionEnd?.(fn), // 来电、闹钟结束
      // iOS 高性能模式切回来后，原来的音频放不出声，要重新打开
      reopen: () => typeof GameGlobal !== 'undefined' && !!GameGlobal.isIOSHighPerformanceMode,
    } : null, // 基础库低于 2.19.0 没有这个接口，静默运行
    muteButton: true,
    friends: friends && friends(info),
    world,
    advice: true, // 首页写《健康游戏忠告》，微信要求
    vibrate() { wx.vibrateShort?.({ type: 'light', fail() {} }); },
    load() { try { return wx.getStorageSync(KEY) || null; } catch { return null; } },
    save(data) { wx.setStorage({ key: KEY, data, fail() {} }); },
    loadRun() { try { return wx.getStorageSync(RUN) || null; } catch { return null; } },
    saveRun,
  };
}
