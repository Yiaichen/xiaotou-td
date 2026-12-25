// 假手机：用假显卡跑整个应用，能点屏幕、切后台、关掉重开。测试整套流程用
import { fakeStage } from './fake-gpu.mjs';
import { startApp } from '../src/app.js';
import { createHud } from '../src/view/hud.js';
import { MAPS } from '../src/core/maps.js';

export const SIZE = { w: 390, h: 844, dpr: 2 };

// disk：手机里存着的东西 { saved 纪录和设置, run 打到一半的一局 }。同一个 disk 再开一次，就是关掉重开
// world：全服榜，不给就没有
export function phone(saved = null, { disk = { saved, run: null }, seed = 3, world = null } = {}) {
  const box = { disk, frames: [], point: null, see: null, writes: [], get saved() { return disk.saved; } };
  const platform = fakeStage({
    size: () => SIZE, onPointer: (fn) => { box.point = fn; }, onResize() {}, onVisibility: (fn) => { box.see = fn; }, vibrate() {}, friends: null, world,
    requestFrame: (fn) => { box.frames.push(fn); }, load: () => disk.saved, save: (data) => { disk.saved = JSON.parse(JSON.stringify(data)); },
    loadRun: () => disk.run, saveRun: (text, now) => { disk.run = text; box.writes.push(text ? (now ? 'now' : 'later') : 'none'); },
    audio: { open: () => { throw new Error('测试里不放声音'); }, read: async () => null },
  });
  const hud = (...a) => { // 记下每次画的时候选中了什么，找按钮要用
    const made = createHud(...a);
    return { ...made, draw(game, ui) { box.ui = ui; made.draw(game, ui); } };
  };
  box.pick = (x, y) => box.hud.pick({ x, y }, box.app.game.state, box.ui.screen, box.ui.focus, box.ui.rank, box.ui.help);
  box.app = startApp(platform, { hud: (...a) => (box.hud = hud(...a)), seed });
  let now = 0;
  box.wait = (seconds) => { for (let t = 0; t < seconds; t += 1 / 30) { now += 1000 / 30; const list = box.frames; box.frames = []; for (const fn of list) fn(now); } };
  box.tap = (x, y) => { box.point('down', x, y); box.point('up', x, y); box.wait(0.4); };
  box.press = (kind) => { const at = find(box, kind); if (!at) throw new Error(`屏幕上没有 ${kind}`); box.tap(...at); };
  box.wait(0.2);
  return box;
}
// 在屏幕上找一个按钮，给出它的中间；没有就是 null
export function find(box, kind) {
  let hit = null;
  for (let y = 4; y < SIZE.h; y += 6) for (let x = 4; x < SIZE.w; x += 6) {
    if (box.pick(x, y)?.kind === kind) { hit ||= { l: x, r: x, t: y, b: y }; hit.l = Math.min(hit.l, x); hit.r = Math.max(hit.r, x); hit.b = y; }
  }
  return hit && [(hit.l + hit.r) / 2, (hit.t + hit.b) / 2];
}
export const spot = (app, pad) => { const [px, pz] = MAPS.forest.pads[pad]; const { x, y } = app.scene.project(px, 0.3, pz); return [x, y]; };
