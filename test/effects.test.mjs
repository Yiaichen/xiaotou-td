// 用假显卡跑真的画面代码，从点屏幕开始走完整个流程：融合、隐藏卡的攻击和技能、图鉴
import test from 'node:test';
import assert from 'node:assert/strict';
import { count, fakeStage } from '../tools/fake-gpu.mjs';
import { SIZE, find, phone, spot } from '../tools/fake-phone.mjs';
import { createHud } from '../src/view/hud.js';
import { createScene } from '../src/view/scene.js';
import { createGame } from '../src/core/game.js';
import { FUSED, HONOR, GROW, HIDDEN_IDS, UNITS } from '../src/core/units.js';

console.warn = () => {}; // 假显卡会让 Three.js 唠叨几句

test('点一张满级红卡、点“融合”、再点另一张，就合成隐藏卡；记进存档，下次还在图鉴里', () => {
  const box = phone({ guided: true });
  const { app } = box;
  app.play('easy', 'forest');
  box.wait(0.3);
  const s = app.game.state;
  Object.assign(s, { gold: 1e6, popCap: 99, lives: 1e6 });
  for (const [pad, id] of [[5, 'king'], [8, 'thunderlord'], [2, 'archer']]) { s.hand[0] = id; app.game.build(pad, 0); app.game.upgrade(pad); app.game.upgrade(pad); }
  box.wait(0.5);
  box.tap(...spot(app, 2));
  assert.equal(find(box, 'fuse'), null, '白卡没有融合按钮');
  box.tap(...spot(app, 5));
  const button = find(box, 'fuse');
  assert.ok(button, '有融合按钮');
  box.tap(...button);
  box.tap(...spot(app, 8));
  assert.equal(s.towers[5].merging, 'stormlion');
  box.wait(1.5);
  assert.equal(s.towers[5].type, 'stormlion');
  assert.equal(s.towers[8], null);
  assert.deepEqual(box.saved.found, ['stormlion']);
  box.tap(...spot(app, 5));
  assert.equal(find(box, 'fuse'), null, '隐藏卡不能再融合');
  s.gold = 1e6;
  box.tap(...find(box, 'upgrade')); // 按钮写的是“成长”，点了只说明怎么变强
  assert.deepEqual([s.towers[5].level, s.gold], [0, 1e6]);
  assert.ok(find(box, 'sell') && find(box, 'move'));
  const again = phone(box.saved);
  again.wait(0.3);
  again.app.play('easy', 'forest');
  assert.deepEqual(again.saved?.found, ['stormlion']);
});

test('选另一张的时候点别处就取消，不会误合', () => {
  const box = phone({ guided: true });
  const { app } = box;
  app.play('easy', 'forest');
  const s = app.game.state;
  Object.assign(s, { gold: 1e6, popCap: 99, lives: 1e6 });
  for (const [pad, id] of [[5, 'king'], [8, 'thunderlord'], [2, 'archer']]) { s.hand[0] = id; app.game.build(pad, 0); app.game.upgrade(pad); app.game.upgrade(pad); }
  box.wait(0.5);
  for (const other of [2, 11]) { // 点白卡、点空石台
    box.tap(...spot(app, 5));
    box.tap(...find(box, 'fuse'));
    box.tap(...spot(app, other));
    box.wait(1.5);
    assert.deepEqual([s.towers[5].type, s.towers[8].type], ['king', 'thunderlord']);
    box.tap(4, 400);
  }
  box.tap(...spot(app, 5)); // 没按融合，直接点另一张：只是改看那一张
  box.tap(...spot(app, 8));
  box.wait(1.5);
  assert.equal(s.towers[8].type, 'thunderlord');
});

// 每张隐藏卡站在场上打一阵子：攻击、放技能、变强，每个事件都交给画面
test('十张隐藏卡从融合到攻击、放技能、变强，画面都画得出来，不出错', () => {
  const platform = fakeStage();
  const scene = createScene(platform);
  const hud = createHud(platform, scene);
  scene.resize(SIZE, hud.resize(SIZE));
  const looks = new Set();
  for (const id of HIDDEN_IDS) {
    scene.reset('forest');
    const g = createGame(5, 'hard');
    const s = g.state;
    Object.assign(s, { gold: 1e6, popCap: 99, lives: 1e6 });
    UNITS[id].parents.forEach((type, i) => { s.hand[0] = type; g.build(5 + i, 0); g.upgrade(5 + i); g.upgrade(5 + i); });
    assert.ok(g.fuse(5, 6).ok);
    const seen = new Set();
    let drawn = 0;
    for (let i = 0; i < 30 * 26; i++) {
      if (s.phase === 'relic') g.pickRelic(0);
      if (s.enemies.length < 6 && i % 10 === 0) s.spawns.push({ type: 'grunt', wave: 1, at: 0, d: 3 }); // 一直有怪可打
      for (const e of s.enemies) if (!e.tough) { e.tough = true; if (e.id % 4) e.hp = e.maxHp *= 600; }
      const t = s.towers[5];
      if (i === 60) { assert.equal(t.type, id); t.kills = GROW.every - 1; }
      if (i % 200 === 150) t.mana = 100;
      g.update(1 / 30);
      for (const e of g.takeEvents()) { seen.add(e.type); if (e.look) looks.add(e.look); scene.onEvent(e); }
      count.tris = 0;
      scene.render(s, 1 / 30, { pad: null, card: null });
      if (i > 60) drawn = Math.max(drawn, count.tris);
    }
    for (const type of ['fusing', 'fuse', 'cast', 'grow']) assert.ok(seen.has(type), `${UNITS[id].name} 没有 ${type}`);
    assert.ok(drawn > 0);
  }
  for (const look of ['lance', 'claw', 'sun', 'gale', 'rime', 'star', 'lava', 'seed', 'sunfall', 'starfall', 'zap', 'breath', 'flame']) assert.ok(looks.has(look), `没见到 ${look}`);
});

test('三个盗圣合成盗神，画面照旧不出错', () => {
  const platform = fakeStage();
  const scene = createScene(platform);
  const g = createGame(5, 'hard');
  Object.assign(g.state, { gold: 1e7, popCap: 99, lives: 1e6 });
  g.state.relics.fusion = 1;
  for (const pad of [4, 5, 6]) { g.state.hand[0] = FUSED.id; g.build(pad, 0); for (let i = 0; i < 4; i++) g.upgrade(pad); }
  const seen = new Set();
  for (let i = 0; i < 30 * 6; i++) { g.update(1 / 30); for (const e of g.takeEvents()) { seen.add(e.type); scene.onEvent(e); } scene.render(g.state, 1 / 30, { pad: null, card: null }); }
  assert.ok(seen.has('fusing') && seen.has('fuse'));
  assert.equal(g.state.towers.filter(Boolean).length, 1);
});

test('盗神和两个盗圣合成盗亦有道，合成和攻击的画面都不出错', () => {
  const platform = fakeStage();
  const scene = createScene(platform);
  const g = createGame(5, 'hell');
  const s = g.state;
  Object.assign(s, { gold: 1e7, popCap: 99, lives: 1e6 });
  for (const pad of [4, 5, 6, 9]) { s.hand[0] = pad === 9 ? 'archer' : FUSED.id; g.build(pad, 0); if (pad < 9) for (let i = 0; i < 4; i++) g.upgrade(pad); }
  s.towers[5].level = FUSED.level;
  Object.assign(s, { wave: HONOR.after, relicTaken: 99, waveTimer: 0 });
  const seen = new Set();
  for (let i = 0; i < 30 * 12; i++) {
    if (s.phase === 'relic') g.pickRelic(0);
    if (s.enemies.length < 9 && i % 6 === 0) s.spawns.push({ type: 'grunt', wave: 1, at: 0, d: 3 });
    for (const e of s.enemies) if (!e.tough) { e.tough = true; if (e.id % 3) e.hp = e.maxHp *= 1e5; }
    g.update(1 / 30);
    for (const e of g.takeEvents()) { seen.add(`${e.type}${e.level === HONOR.level ? ':honor' : ''}`); scene.onEvent(e); }
    scene.render(s, 1 / 30, { pad: null, card: null });
  }
  for (const type of ['fusing:honor', 'fuse:honor', 'fire', 'hit', 'steal']) assert.ok(seen.has(type), type);
  assert.equal(s.towers[5].level, HONOR.level);
});
