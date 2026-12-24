// 切出去、被系统关掉、回来接着打：用假手机走完整套流程
import test from 'node:test';
import assert from 'node:assert/strict';
import { find, phone } from '../tools/fake-phone.mjs';
import { createGame, loadGame } from '../src/core/game.js';

console.warn = () => {}; // 假显卡会让 Three.js 唠叨几句
const OLD = { guided: true, runs: [] };
// 开一局，放两个单位，打到第 wave 波
function battle(box, mode = 'hell', wave = 4) {
  box.app.play(mode, 'forest');
  const s = box.app.game.state;
  Object.assign(s, { gold: 1e5, popCap: 60, lives: 500, relicTaken: 99 });
  for (const [pad, id] of [[5, 'king'], [8, 'archer']]) { s.hand[0] = id; box.app.game.build(pad, 0); }
  while (s.wave < wave) { s.waveTimer = Math.min(s.waveTimer, 0.1); box.wait(0.4); }
  box.wait(1);
  return s;
}
const mark = (s) => ({ mode: s.mode, wave: s.wave, gold: s.gold, lives: s.lives, stolen: s.stolen, units: s.towers.map((t) => t && `${t.type}:${t.level}`), foes: s.enemies.map((e) => [e.id, e.hp, e.d]), relics: s.relics });

test('切出去一会儿：自动暂停、存档；回来停在暂停画面，点继续倒数三秒才开打', () => {
  const box = phone(OLD);
  const s = battle(box);
  box.see(false);
  assert.equal(box.writes.at(-1), 'now', '当场写完，不能等');
  const before = mark(s);
  assert.deepEqual(mark(loadGame(box.disk.run).state), before);
  box.see(true);
  box.wait(3);
  assert.deepEqual([box.ui.screen, box.ui.away], ['pause', true]);
  assert.deepEqual(mark(s), before, '停着的时候什么都没变');
  box.press('resume');
  assert.equal(box.ui.screen, 'play');
  assert.ok(box.ui.ready > 2 && box.ui.ready < 3);
  assert.deepEqual(mark(s), before, '倒数时还没开始');
  assert.ok(box.app.game.upgrade(5).ok, '倒数时可以先布置');
  box.wait(3);
  assert.equal(box.ui.ready, 0);
  assert.notDeepEqual(mark(s).foes, before.foes);
  box.press('pause'); // 自己按的暂停不用倒数
  assert.equal(box.ui.away, false);
  box.press('resume');
  assert.equal(box.ui.ready, 0);
});

test('被系统关掉再打开：首页有“继续上一局”，点了从切出去那一刻接着打', () => {
  const first = phone(OLD);
  const before = mark(battle(first, 'hell', 6));
  first.see(false); // 之后进程没了
  const box = phone(null, { disk: first.disk });
  assert.equal(box.ui.screen, 'menu');
  assert.deepEqual([box.ui.half.mode, box.ui.half.wave], ['hell', 6]);
  const { render } = box.app.scene;
  const steps = [];
  box.app.scene.render = (state, dt, ...rest) => { steps.push(dt); render(state, dt, ...rest); };
  box.press('goon');
  assert.ok(steps[0] === 1 && steps.at(-1) > 0, '单位一开始就站好，倒数时画面照常动');
  assert.equal(box.ui.message ?? null, null, '倒数时不弹新手提示');
  const s = box.app.game.state;
  assert.equal(box.ui.screen, 'play');
  assert.deepEqual(mark(s), before);
  box.wait(4);
  assert.ok(s.time > 0 && box.ui.ready === 0);
  assert.notDeepEqual(mark(s).foes, before.foes);
  assert.equal(box.disk.saved?.runs?.length ?? 0, 0, '还没打完，不记成绩');
  s.lives = 0.5;
  box.app.game.settle();
  box.wait(0.3);
  assert.equal(box.disk.run, null, '打完了就没有存档了');
  assert.equal(box.disk.saved.runs.length, 1);
  assert.equal(phone(null, { disk: box.disk }).ui.half, null);
});

test('闪退没来得及存：退回最近一波的开头', () => {
  const first = phone(OLD);
  battle(first, 'hard', 5);
  assert.ok(first.writes.length >= 5 && first.writes.every((w) => w === 'later'), '每波开始存一次，不卡画面');
  const box = phone(null, { disk: first.disk });
  assert.deepEqual([box.ui.half.mode, box.ui.half.wave], ['hard', 5]);
});

test('上一局没打完就开新的：先问一句；点旁边是取消，选结算就把成绩记下来', () => {
  const first = phone(OLD);
  const { stolen } = Object.assign(battle(first, 'hell', 7), { stolen: 4321 });
  first.see(false);
  const box = phone(null, { disk: first.disk });
  box.press('mode');
  assert.deepEqual([box.ui.screen, !!box.ui.asking], ['ask', true]);
  assert.equal(find(box, 'mode'), null, '问的时候点不到后面的按钮');
  assert.equal(box.pick(200, 330), null, '点在框里的空白处没反应');
  box.tap(200, 40);
  assert.deepEqual([box.ui.screen, box.ui.asking, !!box.ui.half, !!box.disk.run], ['menu', null, true, true]);
  box.press('mode');
  box.press('fresh');
  assert.equal(box.ui.screen, 'play');
  assert.equal(box.app.game.state.wave, 0);
  assert.equal(box.disk.run, null);
  assert.deepEqual(box.disk.saved.runs.map((r) => [r.mode, r.stolen, r.wave, r.won]), [['hell', stolen, 7, false]]);
  assert.equal(box.disk.saved.records.hell.wave, 7);
});

test('问的时候也能选继续上一局', () => {
  const first = phone(OLD);
  battle(first, 'easy', 3);
  first.see(false);
  const box = phone(null, { disk: first.disk });
  box.press('mode');
  box.press('goon');
  assert.deepEqual([box.ui.screen, box.app.game.state.wave, box.ui.asking], ['play', 3, null]);
});

test('简单和困难：从暂停回首页，这一局留着，点继续接着打；还没开打的不留', () => {
  const box = phone(OLD);
  battle(box, 'hard', 4);
  box.press('pause');
  box.press('quit');
  assert.deepEqual([box.ui.screen, box.ui.half.wave], ['menu', 4]);
  assert.equal(loadGame(box.disk.run).state.wave, 4);
  box.see(false); // 停在首页时切出去，背后的演示不能盖掉存档
  box.see(true);
  box.wait(1);
  assert.equal(loadGame(box.disk.run).state.wave, 4);
  assert.equal(box.ui.screen, 'menu');
  box.press('goon');
  assert.deepEqual([box.ui.screen, box.app.game.state.mode, box.app.game.state.wave], ['play', 'hard', 4]);
  const early = phone(OLD);
  early.app.play('easy', 'forest');
  early.wait(0.3);
  early.see(false);
  early.see(true);
  early.wait(0.3);
  early.press('quit');
  assert.deepEqual([early.ui.half, early.disk.run], [null, null]);
});

test('开宝箱时切出去再回来，还在选宝箱；重新打开也一样', () => {
  const first = phone(OLD);
  const s = battle(first, 'hard', 3);
  Object.assign(s, { relicTaken: 0, waveTimer: 0 });
  first.wait(0.2);
  assert.equal(s.phase, 'relic');
  first.see(false);
  first.see(true);
  first.wait(0.2);
  assert.equal(first.ui.screen, 'play');
  const box = phone(null, { disk: first.disk });
  box.press('goon');
  assert.equal(box.app.game.state.phase, 'relic');
  assert.deepEqual(box.app.game.state.relicOffer, s.relicOffer);
  box.press('relic');
  assert.equal(box.app.game.state.phase, 'play');
});

test('更新以后读不出来的旧存档：成绩记进排行榜，不出现“继续”；坏掉的直接丢掉', () => {
  const g = createGame(1, 'hell');
  Object.assign(g.state, { wave: 31, stolen: 9000 });
  const old = { ...JSON.parse(g.save()), v: 0 };
  const box = phone(null, { disk: { saved: OLD, run: JSON.stringify(old) } });
  assert.equal(box.ui.half, null);
  assert.equal(box.disk.run, null);
  assert.deepEqual(box.disk.saved.runs.map((r) => [r.mode, r.stolen, r.wave]), [['hell', 9000, 31]]);
  const broken = phone(null, { disk: { saved: OLD, run: '{"v":1,' } });
  assert.deepEqual([broken.ui.half, broken.disk.run, broken.disk.saved.runs], [null, null, []]);
});
