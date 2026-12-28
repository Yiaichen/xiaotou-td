// 冲关：无尽模式里不再动手，用现在的阵容一口气打到守不住，宝箱随机拿
import test from 'node:test';
import assert from 'node:assert/strict';
import { find, phone } from '../tools/fake-phone.mjs';
import { createGame, loadGame } from '../src/core/game.js';
import { RULES, STEP } from '../src/core/config.js';
import { RELICS } from '../src/core/relics.js';

console.warn = () => {}; // 假显卡会让 Three.js 唠叨几句
const OLD = { guided: true, runs: [] };
const TEAM = [[5, 'king'], [8, 'archer'], [6, 'meteor'], [9, 'frostmage'], [2, 'thief']];
function field(game, more = {}) {
  Object.assign(game.state, { gold: 1e5, popCap: 60, ...more });
  for (const [pad, id] of TEAM) { game.state.hand[0] = id; assert.ok(game.build(pad, 0).ok, id); game.upgrade(pad); }
  return game;
}
function battle({ mode = 'hell', saved = OLD, more, ...rest } = {}) {
  const box = phone(saved, rest);
  box.app.play(mode, 'forest');
  field(box.app.game, { waveTimer: 0.1, ...more });
  box.wait(0.4);
  return box;
}
const dash = (box) => { box.press('pause'); box.press('rush'); box.press('rush'); };
const until = (box, done, most = 60) => { for (let t = 0; t < most && !done(); t += 0.2) box.wait(0.2); assert.ok(done(), '等太久了'); };

test('规则：一直打到守不住；宝箱随机拿，阵容和金币不去动；同一局怎么切着算，结果都一样', () => {
  const [a, b] = [0, 1].map(() => field(createGame(9, 'hell')));
  const units = a.state.towers.map((t) => t && `${t.type}:${t.level}`);
  a.takeEvents();
  a.rush(1e5);
  while (b.state.phase === 'play' || b.state.phase === 'relic') b.rush(0.7);
  assert.equal(a.state.phase, 'lost');
  assert.ok(a.state.wave > 6, String(a.state.wave));
  assert.equal(a.state.wave, b.state.wave);
  assert.equal(a.save(), b.save());
  assert.deepEqual(a.state.towers.map((t) => t && `${t.type}:${t.level}`), units, '阵容没变');
  assert.equal(a.state.refreshes + a.state.popBought + a.state.moves, 0);
  const due = Math.floor(a.state.wave / RULES.specialEvery); // 最后那一箱，怪没打完就输了，可能还没出
  assert.ok(a.state.relicTaken >= due - 1 && a.state.relicTaken <= due && due > 1, `第 ${a.state.wave} 波，开了 ${a.state.relicTaken} 箱`);
  const events = a.takeEvents();
  assert.deepEqual([...new Set(events.map((e) => e.type))].sort(), ['end', 'relic'], '只报要紧的事，不然几万条堆在内存里');
  assert.ok(events.filter((e) => e.type === 'relic').every((e) => RELICS[e.id]));
});

test('规则：不开宝箱的话，冲关和自己一步步打完全一样', () => {
  const [rush, own] = [0, 1].map(() => field(createGame(4, 'hell'), { relicTaken: 999 }));
  rush.rush(200);
  for (let i = 0; i < Math.round(200 / STEP); i++) own.update(STEP);
  assert.ok(own.state.wave > 5);
  assert.equal(rush.save(), own.save());
});

test('随机拿：不同的局拿到的不一样，三个位置都会拿到', () => {
  const at = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const g = field(createGame(seed, 'hell'), { lives: 1e6 });
    g.rush(400);
    for (const e of g.takeEvents()) if (e.type === 'relic') at.add(e.index);
  }
  assert.deepEqual([...at].sort(), [0, 1, 2]);
});

test('按钮只在无尽模式、场上有单位时出现；要点两次才开始，点了别的就重来', () => {
  for (const mode of ['easy', 'hard']) { const box = battle({ mode }); box.press('pause'); assert.equal(find(box, 'rush'), null, mode); }
  const empty = phone(OLD);
  empty.app.play('hell', 'forest');
  empty.wait(0.2);
  empty.press('pause');
  assert.equal(find(empty, 'rush'), null, '还没放单位');
  const box = battle();
  box.press('pause');
  const { time } = box.app.game.state;
  box.press('rush');
  assert.deepEqual([box.ui.screen, box.ui.daring], ['pause', true]);
  box.press('quit');
  assert.deepEqual([box.ui.daring, box.ui.leaving], [false, true], '改点了结束');
  box.press('rush');
  assert.deepEqual([box.ui.daring, box.ui.leaving], [true, false]);
  box.press('resume');
  box.press('pause');
  assert.equal(box.ui.daring, false, '回去打过，就重新点两次');
  assert.ok(box.app.game.state.time - time < 2, '没有偷偷往前走');
});

test('冲到守不住：进结算，写从第几波冲来，记进纪录，存档清掉；再来一局不会留着冲关的字', () => {
  const box = battle();
  const s = box.app.game.state;
  dash(box);
  assert.equal(box.ui.screen, 'rush');
  assert.ok(box.disk.run, '开始前先存了一次');
  assert.equal(box.disk.saved.dared, true);
  const seen = new Set();
  until(box, () => { seen.add(s.wave); return box.ui.screen === 'play'; });
  assert.ok(seen.size > 3, `波数是一点点跳上去的 ${[...seen]}`);
  assert.equal(s.phase, 'lost');
  assert.equal(box.ui.dash.from, 1);
  assert.ok(box.ui.far);
  assert.equal(box.disk.saved.records.hell.wave, s.wave);
  assert.equal(box.disk.saved.runs[0].wave, s.wave);
  assert.equal(box.disk.run, null);
  box.wait(2);
  box.press('again');
  assert.equal(box.ui.dash, null);
  assert.equal(box.app.game.state.wave, 0);
});

test('中途停下：停在那一波，自己接着打；存档也是那一波', () => {
  const box = battle({ more: { lives: 1e6 } });
  const s = box.app.game.state;
  dash(box);
  until(box, () => s.wave >= 5);
  box.press('halt');
  assert.deepEqual([box.ui.screen, box.ui.dash, box.ui.away], ['pause', null, false]);
  const { wave, time } = s;
  assert.equal(loadGame(box.disk.run).state.time, time);
  box.wait(1);
  assert.equal(s.time, time, '停住了');
  box.press('resume');
  if (s.phase === 'relic') box.press('relic');
  box.wait(1);
  assert.ok(s.time > time && s.time < time + 3 && s.wave <= wave + 1, '回到平时的速度');
});

test('冲到一半切出去：停住、存好；回来停在暂停画面', () => {
  const box = battle({ more: { lives: 1e6 } });
  const s = box.app.game.state;
  dash(box);
  until(box, () => s.wave >= 5);
  box.see(false);
  assert.equal(box.writes.at(-1), 'now');
  const { time } = s;
  box.wait(3);
  box.see(true);
  box.wait(1);
  assert.deepEqual([box.ui.screen, box.ui.away, s.time], ['pause', true, time]);
  const again = phone(null, { disk: box.disk }); // 被系统关掉，重开
  again.press('goon');
  assert.equal(again.app.game.state.time, time);
});

test('刚点完融合就冲关：合出来的隐藏卡照样记进图鉴', () => {
  const box = battle({ more: { lives: 1e6 } });
  const { game } = box.app;
  for (const [pad, id] of [[0, 'king'], [1, 'meteor']]) { if (!game.state.towers[pad]) { game.state.hand[0] = id; assert.ok(game.build(pad, 0).ok); } while (game.upgrade(pad).ok); }
  assert.ok(game.fuse(0, 1).ok);
  dash(box);
  until(box, () => game.state.wave >= 3);
  assert.equal(box.disk.saved.found.length, 1);
});

test('上过榜的，冲关的成绩也报上全服榜', () => {
  const sent = [];
  const world = { limit: { name: 8, words: 10 }, ask: (q, then) => { sent.push(q); then({ ok: true, name: '小明', list: [], mine: { rank: 2 } }); }, agree: (then) => then(true), type() {}, stop() {} };
  const box = battle({ saved: { ...OLD, nick: '小明' }, world });
  dash(box);
  until(box, () => box.ui.screen === 'play');
  assert.equal(sent.at(-1).map, 'forest');
  assert.equal(sent.at(-1).runs.forest.wave, box.app.game.state.wave);
});

test('还没冲过关的，打到后面提示一次有这个功能；冲过就不再提示', () => {
  for (const [dared, want] of [[false, true], [true, false]]) {
    const box = battle({ saved: { ...OLD, dared }, more: { lives: 1e6, wave: 16, relicTaken: 999, popCap: 200 } });
    let shown = false;
    for (let i = 0; i < 200 && !shown; i++) { box.wait(0.2); shown = box.ui.message?.id === 'rush'; }
    assert.equal(shown, want);
  }
});
