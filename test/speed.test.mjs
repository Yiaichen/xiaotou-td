// 加速：1、2、4 倍
import test from 'node:test';
import assert from 'node:assert/strict';
import { phone } from '../tools/fake-phone.mjs';
import { createGame } from '../src/core/game.js';
import { STEP } from '../src/core/config.js';

console.warn = () => {}; // 假显卡会让 Three.js 唠叨几句
const OLD = { guided: true, runs: [] };
const TEAM = [[5, 'king'], [8, 'archer'], [6, 'meteor'], [9, 'frostmage']];
function field(game) {
  Object.assign(game.state, { gold: 1e5, popCap: 60, lives: 1e6, relicTaken: 999 });
  for (const [pad, id] of TEAM) { game.state.hand[0] = id; assert.ok(game.build(pad, 0).ok, id); }
}
function battle(saved = OLD) {
  const box = phone(saved);
  box.app.play('hell', 'forest');
  field(box.app.game);
  box.wait(0.2);
  return box;
}

test('每点一下快一档：1、2、4，再点回到 1；关掉重开还记得，认不出的数当 1', () => {
  const box = battle();
  const seen = [box.ui.speed];
  for (let i = 0; i < 3; i++) { box.press('speed'); seen.push(box.ui.speed); assert.equal(box.disk.saved.speed, seen.at(-1)); }
  assert.deepEqual(seen, [1, 2, 4, 1]);
  for (const [stored, speed] of [[2, 2], [4, 4], [8, 1], [3, 1], [40, 1], ['4', 1], [undefined, 1]]) assert.equal(battle({ ...OLD, speed: stored }).ui.speed, speed, String(stored));
});

test('对局真的快这么多；背景动画和飘字最多快两倍', () => {
  for (const speed of [1, 2, 4]) {
    const box = battle({ ...OLD, speed });
    const { scene, game } = box.app;
    const sum = { dt: 0, calm: 0 };
    const { render } = scene;
    scene.render = (state, dt, focus, calm) => { sum.dt += dt; sum.calm += calm; render(state, dt, focus, calm); };
    const from = game.state.time;
    box.wait(5);
    const real = sum.dt / speed;
    assert.ok(Math.abs(real - 5) < 0.1, `${speed} 倍 画面 ${real}`);
    assert.ok(Math.abs(game.state.time - from - 5 * speed) < 0.1 * speed, `${speed} 倍 对局走了 ${game.state.time - from}`);
    assert.ok(Math.abs(sum.calm / real - Math.min(speed, 2)) < 0.01, `${speed} 倍 背景 ${sum.calm / real}`);
  }
});

test('快慢不影响胜负：同一局按 1 倍和 4 倍打，每一步都一样', () => {
  const [slow, fast] = [1, 4].map(() => { const g = createGame(9, 'hell'); field(g); return g; });
  while (fast.state.time < 240) fast.update(STEP * 4);
  while (slow.state.time < fast.state.time) slow.update(STEP);
  assert.ok(fast.state.wave > 10 && fast.state.kills > 50);
  assert.equal(slow.save(), fast.save());
});

test('手机慢到一秒 10 帧也能跑满 4 倍；更慢就让对局跟着慢，不会越欠越多', () => {
  const g = createGame(9, 'hell');
  field(g);
  for (let i = 0; i < 100; i++) g.update(4 / 10);
  assert.ok(Math.abs(g.state.time - 40) < 0.1, String(g.state.time));
  const { time } = g.state;
  g.update(60);
  assert.ok(g.state.time - time < 0.5);
  const later = g.state.time;
  g.update(STEP);
  assert.ok(g.state.time - later < STEP * 2.5, '没算完的不留到下一帧');
});

test('4 倍速只报特殊关和头领，横幅很快收起，伤害面板大半时间看得见', () => {
  for (const speed of [1, 4]) {
    const box = battle({ ...OLD, speed });
    const s = box.app.game.state;
    const shown = {};
    let frames = 0;
    let up = 0;
    while (s.wave < 13) {
      box.wait(1 / 30);
      frames += 1;
      if (!box.ui.banner) continue;
      up += 1;
      (shown[s.wave] ||= new Set()).add(box.ui.banner.text);
    }
    const plain = s.plan.slice(1, 12).map((w, i) => [i + 2, w]).filter(([, w]) => !w.special.length && !w.groups.some(([type]) => type === 'boss' || type === 'warlord'));
    const special = s.plan.slice(1, 12).map((w, i) => [i + 2, w]).filter(([, w]) => w.special.length);
    assert.ok(plain.length > 3 && special.length > 2);
    for (const [n] of special) assert.ok(shown[n], `${speed} 倍 第 ${n} 波特殊关没报`);
    for (const [n] of plain) assert.equal(!!shown[n], speed === 1, `${speed} 倍 第 ${n} 波`);
    assert.ok(up / frames < 0.35, `${speed} 倍 横幅占了 ${up / frames}`);
  }
});
