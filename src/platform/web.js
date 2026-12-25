// 浏览器适配，本地试玩用。新平台照着实现同样的字段。
const KEY = 'thief-td-best';
const RUN = 'thief-td-run';

export function createWebPlatform(canvas) {
  const point = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  return {
    canvas,
    title: '小偷塔防', // 抖音版叫《小偷TD》，在它的适配文件里写
    maxPixelRatio: 2,
    createCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; },
    size: () => ({ w: canvas.clientWidth, h: canvas.clientHeight, dpr: window.devicePixelRatio || 1 }),
    // top/bottom：上下要让开的高度；topRight：顶部一行能用到的最右位置
    safeArea: () => ({ top: 8, bottom: 8, topRight: canvas.clientWidth - 8 }),
    onPointer(fn) {
      canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture?.(e.pointerId); fn('down', ...point(e)); });
      canvas.addEventListener('pointermove', (e) => { if (e.buttons) fn('move', ...point(e)); });
      canvas.addEventListener('pointerup', (e) => fn('up', ...point(e)));
      canvas.addEventListener('pointercancel', () => fn('cancel', 0, 0));
    },
    onResize: (fn) => window.addEventListener('resize', fn),
    onVisibility: (fn) => document.addEventListener('visibilitychange', () => fn(!document.hidden)),
    requestFrame: (fn) => window.requestAnimationFrame(fn),
    vibrate() {},
    // 声音：open 打开音频，read 读一个文件；muteButton 为 false 时不画音效和音乐开关（抖音由宿主控制声音，不能自己再做一个）
    audio: {
      open: () => new AudioContext(),
      async read(name) {
        const res = await fetch(`audio/${name}.mp3`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      },
    },
    muteButton: true,
    friends: null, // 好友排行榜，要平台有好友关系才能做，字段见 wechat.js
    world: null, // 全服排行榜，要有云端，字段见 wechat-board.js。两个榜都没有就只显示自己的战绩
    load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } },
    save(data) { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* 存不了就只留在本局 */ } },
    // 打到一半的一局，一段文字；null 是不要了。now：马上要切走，必须当场写完。没有这两个就不做存档续玩（抖音）
    loadRun() { try { return localStorage.getItem(RUN); } catch { return null; } },
    saveRun(text) { try { if (text) localStorage.setItem(RUN, text); else localStorage.removeItem(RUN); } catch { /* 存不了就算了 */ } },
  };
}
