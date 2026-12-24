// 存档：打到一半存下来，重新打开接着打
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, loadGame } from '../src/core/game.js';
import { MAPS } from '../src/core/maps.js';
import { HIDDEN_IDS, UNITS, UNIT_IDS } from '../src/core/units.js';
import { BOTS } from '../tools/bots.mjs';

// 自动打到第 wave 波，中途每种状态都可能碰到
function play(seed, mode, map, wave, more = {}) {
  const g = createGame(seed, mode, map);
  Object.assign(g.state, { gold: 3e4, lives: 1e4, ...more });
  for (let i = 0; g.state.wave < wave && i < 2e4; i++) {
    if (g.state.phase === 'relic') BOTS.saints.chest(g);
    if (i % 5 === 0) BOTS.saints(g);
    g.update(0.1);
    g.takeEvents();
  }
  return g;
}
// 只比较该存下来的东西
const AWAY = ['shots', 'drops', 'zones', 'herds'];
function facts({ state }) {
  const pad = (t) => (t && state.towers.includes(t) ? t.pad : null);
  const rest = Object.fromEntries(Object.entries(state).filter(([k]) => !AWAY.includes(k)));
  return {
    ...rest,
    towers: state.towers.map((t) => t && { ...t, merging: null }),
    enemies: state.enemies.filter((e) => !e.dead).map((e) => ({ ...e, seeded: false, poisonBy: pad(e.poisonBy), burnBy: pad(e.burnBy) })),
  };
}

test('打到一半存下来再读出来：每一项都一样，之后的波次和抽到的卡也一样', () => {
  let seen = 0;
  for (const [mode, map, wave] of [['easy', 'forest', 9], ['hard', 'castle', 17], ['hell', 'forest', 23], ['hell', Object.keys(MAPS).at(-1), 40]]) {
    for (const seed of [3, 8]) {
      const g = play(seed, mode, map, wave);
      for (let i = 0; i < 30 + seed; i++) g.update(0.1); // 停在一波的中间
      if (!['play', 'relic'].includes(g.state.phase)) continue;
      seen += 1;
      const text = g.save();
      assert.ok(text.length < 2e5, `${(text.length / 1024).toFixed(0)} KB`);
      const back = loadGame(text);
      const wait = JSON.stringify(back.state.plan) === JSON.stringify(g.state.plan);
      assert.ok(wait, '之后每一波出什么怪');
      assert.deepEqual(facts(back), facts(g), `${mode} ${map} 第 ${wave} 波`);
      for (const o of [g, back]) Object.assign(o.state, { phase: 'play', relicOffer: null, gold: 1e6 });
      for (let i = 0; i < 6; i++) { g.refresh(); back.refresh(); assert.deepEqual(back.state.hand, g.state.hand, '退出重进刷不出更好的卡'); }
    }
  }
  assert.ok(seen >= 6);
});

test('在路上、中毒、着火、冰冻的怪都接得上，毒和火还算在原来那个单位头上', () => {
  const g = createGame(4, 'hell');
  Object.assign(g.state, { gold: 1e7, popCap: 99, lives: 1e6, relicTaken: 99 });
  const ids = UNIT_IDS.filter((id) => id !== 'thief');
  const pads = g.state.towers.length;
  ids.slice(0, pads).forEach((id, pad) => { g.state.hand[0] = id; g.build(pad, 0); g.upgrade(pad); g.upgrade(pad); });
  let checked = 0;
  for (let i = 0; i < 1200; i++) {
    for (const e of g.state.enemies) if (!e.tough) { e.tough = true; e.hp = e.maxHp *= 500; }
    g.update(0.1);
    if (i % 60) continue;
    const back = loadGame(g.save());
    assert.deepEqual(facts(back), facts(g));
    for (const [j, e] of g.state.enemies.entries()) for (const k of ['poisonBy', 'burnBy']) if (e[k]) { checked += 1; assert.equal(back.state.enemies[j][k], back.state.towers[e[k].pad]); }
    for (let n = 0; n < 20; n++) back.update(0.1); // 读出来的能接着打，不出错
    assert.ok(back.state.enemies.every((e) => Number.isFinite(e.hp) && Number.isFinite(e.d)));
  }
  assert.ok(checked > 20, `中毒、着火的怪：${checked}`);
});

test('融合、自动合成到一半存的，读出来不会卡住；隐藏卡和打倒数都在', () => {
  const g = createGame(2, 'hell');
  Object.assign(g.state, { gold: 1e7, popCap: 99, lives: 1e6 });
  const put = (pad, id, level) => { g.state.hand[0] = id; assert.ok(g.build(pad, 0).ok); for (let i = 0; i < level; i++) g.upgrade(pad); };
  const [a, b] = UNITS[HIDDEN_IDS[0]].parents;
  put(0, a, 2); put(1, b, 2);
  assert.ok(g.fuse(0, 1).ok);
  g.update(0.2);
  let back = loadGame(g.save());
  assert.equal(back.state.towers[0].merging, null);
  assert.ok(back.fuse(0, 1).ok, '没合完的可以再点一次');
  for (let i = 0; i < 12; i++) back.update(0.1);
  assert.equal(back.state.towers[0].type, HIDDEN_IDS[0]);
  back.state.towers[0].kills = 77;
  assert.equal(loadGame(back.save()).state.towers[0].kills, 77);
  g.state.relics.fusion = 1;
  for (const pad of [3, 4, 5]) put(pad, 'thief', 4);
  g.update(0.2);
  back = loadGame(g.save());
  for (let i = 0; i < 12; i++) back.update(0.1);
  assert.equal(back.state.towers.filter((t) => t?.type === 'thief' && t.level === 5).length, 1, '盗神自动合成');
});

test('正在开宝箱时存的，读出来还是那三个', () => {
  const g = createGame(1);
  Object.assign(g.state, { wave: 3, waveTimer: 0 });
  g.update(0.05);
  assert.equal(g.state.phase, 'relic');
  const back = loadGame(g.save());
  assert.deepEqual([back.state.phase, back.state.relicOffer, back.state.relicRerolls], ['relic', g.state.relicOffer, g.state.relicRerolls]);
  assert.ok(back.pickRelic(1).ok);
  assert.equal(back.state.phase, 'play');
});

test('存完以后接着打，不影响已经存下的内容', () => {
  const g = play(5, 'hard', 'forest', 5);
  const text = g.save();
  const before = facts(loadGame(text));
  for (let i = 0; i < 50; i++) g.update(0.1);
  assert.deepEqual(facts(loadGame(text)), before);
});

test('读不懂的存档一律不要：空的、坏的、旧格式、认不出的单位和地图、已经打完的', () => {
  const good = JSON.parse(play(5, 'hard', 'forest', 4).save());
  const bad = (change) => { const o = structuredClone(good); change(o); return JSON.stringify(o); };
  assert.ok(loadGame(JSON.stringify(good)));
  for (const text of [null, undefined, '', '{', 'null', '[]', '{}', bad((o) => { o.v = 0; }), bad((o) => { o.map = 'moon'; }), bad((o) => { o.mode = 'toString'; }),
    bad((o) => { o.state.hand[0] = 'dragonfly'; }), bad((o) => { o.state.towers.pop(); }), bad((o) => { o.state.towers.find(Boolean).type = 'nobody'; }), bad((o) => { o.state.towers.find(Boolean).level = 9; }),
    bad((o) => { o.state.gold = null; }), bad((o) => { o.state.relics.magic = 1; }), bad((o) => { o.state.phase = 'lost'; }), bad((o) => { o.state.lives = 0; }), bad((o) => { delete o.state.enemies; })]) assert.equal(loadGame(text), null, String(text).slice(0, 40));
});
