// 宝箱：换一批，以及每种效果是不是真的照说明生效
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/core/game.js';
import { FIRST_MAP, MAPS, pointAt } from '../src/core/maps.js';
import { ENEMIES, RELICS, RULES, relicDesc } from '../src/core/config.js';
import { FUSED, HONOR, UNITS, describeSkill, nameAt, rangeAt } from '../src/core/units.js';
import { createCues, SOUNDS } from '../src/sounds.js';

const near = (a, b, note) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${note || ''} ${a} 应该是 ${b}`);
function take(g, ...ids) {
  for (const id of ids) {
    const { phase } = g.state;
    Object.assign(g.state, { phase: 'relic', relicOffer: [id, 'atk', 'crit'] });
    assert.ok(g.pickRelic(0).ok);
    g.state.phase = phase;
  }
  return g;
}
function put(g, pad, id, level = 0) {
  Object.assign(g.state, { gold: 1e6, popCap: 99 });
  g.state.hand[0] = id;
  assert.ok(g.build(pad, 0).ok);
  for (let i = 0; i < level; i++) g.upgrade(pad);
  return g.state.towers[pad];
}
// 只出指定的怪，不会自己开下一波
function field(groups, { relics = [], wave = 1, seed = 3, mode } = {}) {
  const g = take(createGame(seed, mode), ...relics);
  Object.assign(g.state, { wave: wave - 1, waveTimer: 0, relicTaken: 99, lives: 100 });
  g.state.plan[wave - 1] = { special: [], groups };
  return g;
}
function run(g, seconds, each) {
  const events = [];
  for (let t = 0; t < seconds; t += 0.05) { g.state.waveTimer = Math.max(g.state.waveTimer, t ? 5 : 0); g.update(0.05); events.push(...g.takeEvents()); each?.(); }
  return events;
}
const step = (g) => { g.update(0.034); g.takeEvents(); };

const { pads } = MAPS[FIRST_MAP];
function nearestTo(pad) {
  let best = null;
  for (let d = 0; d < MAPS[FIRST_MAP].tracks[0].length; d += 0.05) { const p = pointAt(MAPS[FIRST_MAP], 0, d); const far = Math.hypot(p.x - pads[pad][0], p.z - pads[pad][1]); if (!best || far < best.far) best = { d, far }; }
  return best.d;
}
const CLOSE = nearestTo(5); // 路上离 5 号石台最近的一处

test('换一批：每次开箱免费换一次，换出来的三个和刚才的都不同，下次开箱又能换', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const g = createGame(seed);
    assert.ok(!g.rerollRelics().ok, '没开箱时不能换');
    for (let n = 1; n <= 3; n++) {
      Object.assign(g.state, { wave: n * RULES.specialEvery, waveTimer: 0 });
      g.update(0.05);
      assert.equal(g.state.phase, 'relic');
      const [first, gold] = [g.state.relicOffer, g.state.gold];
      assert.ok(g.rerollRelics().ok);
      const second = g.state.relicOffer;
      assert.equal(new Set([...first, ...second]).size, 6);
      assert.ok(second.every((id) => RELICS[id]));
      assert.equal(g.state.gold, gold, '不花钱');
      assert.equal(g.rerollRelics().reason, '这次已经换过了');
      assert.equal(g.state.relicOffer, second);
      assert.ok(g.pickRelic(n - 1).ok);
      assert.equal(g.state.relics[second[n - 1]] >= 1, true);
      assert.ok(!g.rerollRelics().ok, '选完就不能换了');
    }
  }
});

test('不能叠加的拿过不再出现；人口买满以后不出招兵令；效果快拿光了也凑得齐三个', () => {
  const g = createGame(5);
  const single = Object.keys(RELICS).filter((id) => !RELICS[id].stack);
  take(g, ...single);
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    Object.assign(g.state, { phase: 'play', relicTaken: 0, wave: 3, waveTimer: 0 });
    g.update(0.05);
    g.state.relicOffer.forEach((id) => seen.add(id));
    g.rerollRelics();
    assert.equal(new Set(g.state.relicOffer.filter((id) => RELICS[id])).size, 3);
    g.state.relicOffer.forEach((id) => seen.add(id));
  }
  assert.deepEqual([...seen].sort(), Object.keys(RELICS).filter((id) => RELICS[id].stack).sort());
  // 能叠加但几率到头的（偷双倍、连击、暴击）拿满就不再出
  for (const [id, k] of [['steal', 25], ['combo', 15], ['crit', 10]]) { assert.ok(RELICS[id].desc.includes(`${k}%`) && RELICS[id].stack * k <= 100, id); g.state.relics[id] = RELICS[id].stack; }
  for (let i = 0; i < 100; i++) {
    Object.assign(g.state, { phase: 'play', relicTaken: 0, wave: 3, waveTimer: 0 });
    g.update(0.05);
    assert.ok(!g.state.relicOffer.some((id) => ['steal', 'combo', 'crit'].includes(id)));
  }
  const full = createGame(6);
  full.state.popBought = 99;
  for (let i = 0; i < 200; i++) {
    Object.assign(full.state, { phase: 'play', relicTaken: 0, wave: 3, waveTimer: 0 });
    full.update(0.05);
    assert.ok(!full.state.relicOffer.includes('cheapPop'));
  }
});

test('37 种效果名字不重复，说明都是两行、放得进牌子', () => {
  const list = Object.entries(RELICS);
  assert.equal(list.length, 37);
  assert.equal(new Set(list.map(([, r]) => r.name)).size, 37);
  const width = (s) => [...s].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : c === ' ' ? 0.28 : c === '%' ? 0.9 : 0.6), 0) * 26;
  for (const [id] of list) {
    const lines = relicDesc(id, { wave: 27, towers: [] }).split('\n');
    assert.equal(lines.length, 2, id);
    for (const s of lines) { assert.ok(width(s) <= 208.01, `${id}「${s}」太宽`); assert.doesNotMatch(s, /\{|undefined|NaN/); }
  }
});

test('金币袋：说明写多少就给多少，越晚越多', () => {
  const at = (wave) => { const g = createGame(1); g.state.wave = wave; const { gold } = g.state; const text = relicDesc('purse', g.state); take(g, 'purse'); assert.ok(text.includes(`${g.state.gold - gold} 金币`)); return g.state.gold - gold; };
  assert.ok(at(3) >= 200 && at(12) > at(3));
});

test('新面孔：先用掉开局那次免费，再用送的两次，都不让价格变贵', () => {
  const g = take(createGame(1), 'freeRefresh');
  g.state.gold = 1000;
  for (let i = 0; i < 3; i++) { assert.equal(g.refreshPrice(), 0); assert.ok(g.refresh().ok); }
  assert.deepEqual([g.state.gold, g.refreshPrice()], [1000, 100]);
  g.refresh();
  assert.equal(g.refreshPrice(), 200);
  take(g, 'freeRefresh', 'cheapRefresh');
  g.refresh(); g.refresh();
  assert.deepEqual([g.state.gold, g.refreshPrice()], [900, 100], '用完免费的，回到原来的价格（人脉减半）');
});

test('招兵令、巧匠、原价退换改的是价格', () => {
  const g = createGame(1);
  put(g, 5, 'knight');
  g.update(0.05);
  const [up, sell] = [g.upgradePrice(5), g.sellPrice(5)];
  assert.equal(g.popPrice(), 100);
  take(g, 'cheapPop', 'craft', 'refund');
  g.update(0.05);
  assert.deepEqual([g.popPrice(), g.upgradePrice(5), g.sellPrice(5)], [70, Math.round(up * 0.85), Math.floor(UNITS.knight.cost * 0.9)]);
  assert.ok(sell < g.sellPrice(5));
  g.state.gold = 70;
  assert.ok(g.buyPop().ok);
  assert.deepEqual([g.state.gold, g.popPrice()], [0, 140]);
});

test('巧手：每次多偷 1 枚，可以叠加', () => {
  const steal = (...relics) => { const g = field([['ogre', 3, 0.4]], { relics }); put(g, 5, 'thief'); return run(g, 14).find((e) => e.type === 'steal').gold; };
  assert.deepEqual([steal(), steal('extraCoin'), steal('extraCoin', 'extraCoin')], [2, 3, 4]);
});

test('平民英雄、团队精神、少而精、战利品墙按说明加攻击', () => {
  const atk = (relics, setup = () => {}) => {
    const g = take(createGame(1), ...relics);
    setup(g);
    const [white, blue, gold] = [put(g, 5, 'mushroom'), put(g, 0, 'lightning'), put(g, 11, 'dragonling')];
    step(g);
    return [white, blue, gold].map((t) => t.s.atk);
  };
  const base = atk([]);
  const ratio = (list) => list.map((v, i) => v / base[i]);
  const same = (list, want, note) => list.forEach((v, i) => near(v, want[i], note));
  same(ratio(atk(['plain'])), [1.35, 1.35, 1], '平民英雄');
  same(ratio(atk(['space'])), [1.24, 1.24, 1.24], '少而精，空 16 个石台');
  same(ratio(atk(['team'])), [1, 1, 1], '没有羁绊时不加');
  same(ratio(atk(['trophy'], (g) => { g.state.kills = 119; })), [1.06, 1.06, 1.06], '战利品墙，119 个');
  const g = take(createGame(1), 'team');
  const t = put(g, 5, 'mushroom'); put(g, 0, 'herbalist'); // 激活“森林”
  step(g);
  assert.equal(g.state.synergies.filter((s) => s.tier).length, 1);
  near(t.s.atk, UNITS.mushroom.dmg * 1.04, '团队精神');
});

test('战利品墙：打到第 40 个时当场变强', () => {
  const g = field([['grunt', 1, 1]], { relics: ['trophy'] });
  const t = put(g, 5, 'king', 2);
  g.state.kills = 39;
  run(g, 0.1);
  const before = t.s.atk;
  run(g, 12);
  assert.equal(g.state.kills, 40);
  near(t.s.atk, before * 1.03);
});

// 同一个怪、同一个单位，打第一下掉多少血
function firstHit(relics, { enemy = 'ogre', hp = 1, gold = 0 } = {}) {
  const g = field([[enemy, 1, 1]], { relics });
  put(g, 5, 'crossbow');
  run(g, 0.1);
  const [e] = g.state.enemies;
  Object.assign(e, { maxHp: 1e6, hp: 1e6 * hp });
  for (let i = 0; i < 600; i++) {
    g.state.gold = gold;
    g.state.waveTimer = 5;
    const was = e.hp;
    g.update(0.034);
    const crit = g.takeEvents().some((o) => o.type === 'crit');
    if (e.hp < was) return (was - e.hp) / (crit ? 2 : 1);
  }
  return assert.fail('一直没打中');
}
test('乘胜追击、擒王、财大气粗按说明加伤害', () => {
  const base = firstHit([]);
  near(firstHit(['finisher']), base, '生命还多时不加');
  near(firstHit(['finisher'], { hp: 0.25 }), base * 1.3, '乘胜追击');
  near(firstHit(['king']), base, '普通怪不加');
  const boss = firstHit([], { enemy: 'warlord' });
  near(firstHit(['king'], { enemy: 'warlord' }), boss * 1.3, '擒王');
  near(firstHit(['king', 'king'], { enemy: 'warlord' }), boss * 1.6, '擒王两个');
  near(firstHit(['rich'], { gold: 99 }), base, '不到 100 金币不加');
  near(firstHit(['rich'], { gold: 450 }), base * 1.12, '450 金币');
  near(firstHit(['rich'], { gold: 90000 }), base * 1.3, '最多三成');
});

test('连击：平均多打出一成半左右，叠两个更多', () => {
  const shots = (...relics) => {
    const g = field([['ogre', 1, 1]], { relics });
    put(g, 5, 'scout');
    run(g, 0.1);
    Object.assign(g.state.enemies[0], { hp: 1e9, maxHp: 1e9, speed: 0, d: CLOSE });
    return run(g, 240).filter((o) => o.type === 'fire').length;
  };
  const base = shots();
  const [one, two] = [shots('combo') / base, shots('combo', 'combo') / base];
  assert.ok(one > 1.08 && one < 1.25, `一个 ${one}`);
  assert.ok(two > one + 0.08 && two < 1.55, `两个 ${two}`);
});

test('连环爆竹：每第 5 个倒下的怪会炸，伤害看它有多少生命，不会误伤远处的', () => {
  const g = field([['ogre', 3, 0.1]], { relics: ['firecracker'] });
  put(g, 5, 'crossbow', 2);
  run(g, 0.5);
  const [a, b, far] = g.state.enemies;
  Object.assign(a, { hp: 1, d: CLOSE + 0.4, speed: 0 });
  Object.assign(b, { d: CLOSE, speed: 0, armor: 85, hp: 500, maxHp: 500, shield: 3 });
  Object.assign(far, { d: 0.5, speed: 0 });
  g.state.kills = 4;
  const was = far.hp;
  const events = run(g, 3, () => { b.shield = 3; });
  const boom = events.find((e) => e.type === 'blast' && e.pad === undefined);
  assert.ok(boom, '没有爆炸');
  near(b.hp, 500 - a.maxHp * 0.3, '旁边的怪，护盾和护甲都挡不住');
  assert.equal(far.hp, was);
});

test('泥泞小路：怪走得慢一成，免疫控制的蛮牛也一样', () => {
  for (const type of ['grunt', 'bull', 'warlord']) {
    const far = (...relics) => { const g = field([[type, 1, 1]], { relics }); run(g, 5); return g.state.enemies[0].d; };
    near(far('mud'), far() * 0.9, type);
  }
});

test('寒潮：大约每 20 秒冻住全场，蛮牛除外；没有怪时留着不放', () => {
  const g = field([['ogre', 4, 0.3], ['bull', 1, 0.3]], { relics: ['cold'] });
  const times = [];
  const frozen = new Set();
  for (let t = 0; t < 60; t += 0.05) {
    g.state.waveTimer = t ? 5 : 0;
    g.update(0.05);
    for (const e of g.state.enemies) { if (e.freezeT > 0) frozen.add(e.type); if (e.d > 10) e.d = 1; }
    for (const e of g.takeEvents()) if (e.type === 'cold') { times.push(t); assert.equal(e.points.length, 5); }
  }
  assert.ok(times.length === 3 && Math.abs(times[1] - times[0] - 20) < 0.2 && Math.abs(times[2] - times[1] - 20) < 0.2, times.join());
  assert.deepEqual([...frozen], ['ogre']);
  const empty = field([], { relics: ['cold'] });
  assert.ok(!run(empty, 30).some((e) => e.type === 'cold'));
});

test('蓄势待发、修补匠在每波开始时生效', () => {
  const g = field([], { relics: ['charge', 'mason'] });
  const t = put(g, 5, 'king');
  const plain = put(g, 0, 'archer');
  run(g, 0.1);
  assert.deepEqual([t.mana, plain.mana, g.state.lives], [100, 0, 101]);
});

test('大铁锁：每波挡住第一个漏进来的小怪，头领和大王挡不住', () => {
  const g = field([['ogre', 1, 1], ['grunt', 2, 1]], { relics: ['lock'] });
  const events = run(g, 60);
  assert.equal(events.filter((e) => e.type === 'guard').length, 1);
  assert.equal(events.filter((e) => e.type === 'leak').length, 2);
  assert.equal(g.state.lives, 100 - ENEMIES.grunt.leak - ENEMIES.ogre.leak, '跑得快的地精先到，被挡住');
  g.state.plan[g.state.wave] = { special: [], groups: [['grunt', 1, 1]] };
  g.state.waveTimer = 0;
  const again = run(g, 40);
  assert.deepEqual([again.filter((e) => e.type === 'guard').length, again.filter((e) => e.type === 'leak').length], [1, 0], '下一波又能挡一个');
  const boss = field([['boss', 1, 1]], { relics: ['lock'] });
  boss.state.lives = 50;
  run(boss, 120);
  assert.deepEqual([boss.state.phase, boss.state.lives], ['lost', 0]);
});

test('换一批、寒潮、大铁锁都有声音', () => {
  const cues = createCues();
  for (const e of [{ type: 'relicReroll' }, { type: 'cold', points: [] }, { type: 'guard', x: 0, z: 0 }]) {
    const list = cues(e, 0);
    assert.ok(list.length && list.every((c) => SOUNDS[c.name]), e.type);
  }
});

// ---- 三圣归一 ----
const thieves = (g) => g.state.towers.flatMap((t, pad) => (t?.type === 'thief' ? [`${pad}:${t.level}`] : []));
const calm = () => field([['ogre', 1, 1]], { wave: 1 }); // 一只慢怪，够时间合成
function fused({ relics = [], pad = 5, groups = [['ogre', 3, 0.4]], wave = 1 } = {}) {
  const g = field(groups, { relics, wave });
  put(g, pad, 'thief', 4).level = FUSED.level;
  return g;
}

test('三圣归一：有三个盗圣时开箱，自动合成一个盗神，站在打得最多的那个位置，人口退回两个', () => {
  const g = calm();
  for (const pad of [4, 5, 6]) put(g, pad, 'thief', 4);
  const spent = g.state.towers[5].spent;
  g.state.towers[6].dealt = 500;
  g.state.towers[4].dealt = 20;
  assert.equal(g.popUsed(), 3);
  assert.match(relicDesc('fusion', g.state), /现有 3 个/);
  take(g, 'fusion');
  const events = run(g, 1.2);
  assert.deepEqual(thieves(g), ['6:5']);
  assert.equal(g.popUsed(), 1);
  assert.equal(g.state.towers[6].spent, spent * 3, '卖价按三个的本钱算');
  assert.ok(g.state.towers[6].dealt >= 520);
  assert.deepEqual(events.filter((e) => e.type === 'fuse').map((e) => [e.pad, [...e.from].sort()]), [[6, [4, 5]]]);
  assert.equal(events.filter((e) => e.type === 'fusing').length, 1);
  assert.equal(nameAt('thief', FUSED.level), '盗神');
  assert.equal(g.upgradePrice(6), null);
  assert.ok(!g.upgrade(6).ok);
});

test('三圣归一：没凑齐不生效，之后凑齐了自动合成；没拿宝箱永远不合成', () => {
  const g = calm();
  put(g, 4, 'thief', 4); put(g, 5, 'thief', 4); put(g, 6, 'thief', 3);
  run(take(g, 'fusion'), 1.5);
  assert.deepEqual(thieves(g), ['4:4', '5:4', '6:3']);
  assert.ok(g.upgrade(6).ok);
  run(g, 1.2);
  assert.equal(thieves(g).length, 1);
  assert.match(thieves(g)[0], /:5$/);
  const plain = calm();
  for (const pad of [4, 5, 6]) put(plain, pad, 'thief', 4);
  run(plain, 2);
  assert.deepEqual(thieves(plain), ['4:4', '5:4', '6:4']);
});

test('三圣归一：合成的一瞬间卖掉一个就不合了，再凑齐照样合', () => {
  const g = calm();
  for (const pad of [4, 5, 6]) put(g, pad, 'thief', 4);
  take(g, 'fusion');
  run(g, 0.3);
  assert.ok(g.sell(5).ok);
  run(g, 1.2);
  assert.deepEqual(thieves(g), ['4:4', '6:4']);
  put(g, 7, 'thief', 4);
  run(g, 1.2);
  assert.equal(thieves(g).length, 1);
});

test('盗神也占小偷的名额：场上还能再造两个，两个盗圣不会和盗神合成', () => {
  const g = fused();
  take(g, 'fusion');
  put(g, 4, 'thief', 4); put(g, 6, 'thief', 4);
  g.state.hand[0] = 'thief';
  assert.ok(!g.build(7, 0).ok);
  run(g, 1.5);
  assert.deepEqual(thieves(g), ['4:4', '5:5', '6:4']);
});

// 停在一次攻击刚好射完的时候，数每个怪吃了几枚
function volley(count, relics = []) {
  const g = fused({ relics, groups: [['ogre', count, 0.12]], wave: 14 });
  g.state.gold = 0;
  const tower = g.state.towers[5];
  const aimed = new Map(); // 第几次攻击 → 怪 → 几枚
  const known = new Set();
  let most = 0;
  run(g, 20, () => {
    if (tower.s) most = Math.max(most, g.state.enemies.filter((e) => !e.dead && Math.hypot(e.x - pads[5][0], e.z - pads[5][1]) <= tower.s.range).length);
    for (const s of g.state.shots) {
      if (known.has(s.id)) continue;
      known.add(s.id);
      const one = aimed.get(tower.count) || aimed.set(tower.count, new Map()).get(tower.count);
      one.set(s.target.id, (one.get(s.target.id) || 0) + 1);
    }
  });
  return { g, most, attacks: [...aimed.values()] };
}

test('盗神：一次最多打五个怪，每个怪三枚，最多十五枚；怪不够就只打有的', () => {
  const crowd = volley(9);
  assert.ok(crowd.most > FUSED.targets, '射程里的怪要比五个多，才测得出上限');
  assert.equal(Math.max(...crowd.attacks.map((m) => m.size)), 5);
  assert.equal(Math.max(...crowd.attacks.map((m) => [...m.values()].reduce((x, y) => x + y, 0))), 15);
  for (const m of crowd.attacks.slice(0, -1)) for (const n of m.values()) assert.equal(n, 3);
  const alone = volley(1);
  assert.ok(alone.attacks.length > 3);
  for (const m of alone.attacks.slice(0, -1)) assert.deepEqual([...m.values()], [3]);
});

test('盗神：偷到的金币翻倍，和别的加成一起算；后几枚标成连发，画面从轻', () => {
  const gold = (...relics) => run(fused({ relics }), 14).find((e) => e.type === 'steal').gold;
  assert.equal(gold(), 10);
  assert.equal(gold('extraCoin'), 12);
  const g = fused({ groups: [['ogre', 9, 0.12]], wave: 14 });
  g.state.gold = 0;
  const events = run(g, 16);
  const hits = events.filter((e) => e.type === 'hit');
  const echo = hits.filter((e) => e.echo).length / hits.length;
  assert.ok(echo > 0.6 && echo <= 0.67, `三枚里有两枚是连发，怪先倒下时后几枚会落空：${echo}`);
  const attacks = events.filter((e) => e.type === 'fire' && !e.side).length;
  assert.ok(Math.abs(attacks - g.state.towers[5].count) <= 1, '一次攻击只放一次出手特效');
});

test('盗神：每枚金币追加持有金币 2% 的伤害，盗圣没有', () => {
  const lost = (level, gold) => {
    const g = field([['ogre', 1, 1]], { wave: 12 });
    put(g, 5, 'thief', 4).level = level;
    g.state.gold = gold;
    let first = 0;
    run(g, 14, () => { const e = g.state.enemies[0]; if (!first && e && e.hp < e.maxHp) first = e.maxHp - e.hp; if (!first) g.state.gold = gold; });
    return first;
  };
  const armor = 1 - ENEMIES.ogre.armor / 100;
  near(lost(FUSED.level, 2000) - lost(FUSED.level, 0), 2000 * FUSED.wealth / 100 * armor, '2000 金币');
  near(lost(4, 2000), lost(4, 0), '盗圣');
});

test('盗神的说明和实际数值一致', () => {
  const text = describeSkill('thief', FUSED.level);
  assert.ok(text.includes(`${FUSED.targets} 个怪`) && text.includes(`${FUSED.coins} 枚金币`) && text.includes('翻倍') && text.includes(`${FUSED.wealth}% 的伤害`));
  assert.equal(FUSED.gold, 2);
  assert.equal(FUSED.wealth, 2);
  near(UNITS.thief.power[FUSED.level], UNITS.thief.power[4] * FUSED.need, '基础攻击是三个盗圣之和');
  assert.ok(!describeSkill('thief', 4).includes('%'));
  const cues = createCues();
  for (const type of ['fusing', 'fuse']) for (const { name } of cues({ type }, 0)) assert.ok(SOUNDS[name], name);
});

// ---- 盗亦有道 ----
// 无尽模式第 wave 波，5 号石台是盗神，旁边 saints 个盗圣
function late(saints, { wave = HONOR.after + 1, groups = [['ogre', 1, 1]], relics = [] } = {}) {
  const g = field(groups, { wave, relics, mode: 'hell' });
  put(g, 5, 'thief', 4).level = FUSED.level;
  [4, 6].slice(0, saints).forEach((pad) => put(g, pad, 'thief', 4));
  return g;
}
const nextWave = (g) => { g.state.plan[g.state.wave] = { special: [], groups: [['ogre', 1, 1]] }; g.state.waveTimer = 0; };

test('盗亦有道：第 50 波还不合，一到第 51 波，盗神和两个盗圣自动合成，站在盗神的位置', () => {
  const g = late(2, { wave: 50 });
  assert.equal(run(g, 2).filter((e) => e.type === 'fusing').length, 0);
  assert.equal(g.state.wave, 50);
  assert.deepEqual(thieves(g), ['4:4', '5:5', '6:4']);
  const spent = [4, 5, 6].reduce((n, pad) => n + g.state.towers[pad].spent, 0);
  g.state.towers[4].dealt = 900; // 盗圣打得再多，也还是站在盗神的位置
  nextWave(g);
  const events = run(g, 1.2);
  assert.equal(g.state.wave, 51);
  assert.deepEqual(thieves(g), ['5:6']);
  assert.equal(g.state.towers[5].spent, spent, '卖价按三个的本钱算');
  assert.ok(g.state.towers[5].dealt >= 900);
  assert.equal(g.popUsed(), 1);
  assert.deepEqual(events.filter((e) => ['fusing', 'fuse'].includes(e.type)).map((e) => [e.type, e.pad, e.level, [...e.from].sort()]), [['fusing', 5, 6, [4, 6]], ['fuse', 5, 6, [4, 6]]]);
  assert.equal(nameAt('thief', HONOR.level), '盗亦有道');
  assert.equal(g.upgradePrice(5), null);
});

test('盗亦有道：盗圣不够就等，第二个盗圣升满时马上合成；没有盗神不合成', () => {
  const g = late(1);
  put(g, 6, 'thief', 3);
  run(g, 1.5);
  assert.deepEqual(thieves(g), ['4:4', '5:5', '6:3']);
  assert.ok(g.upgrade(6).ok);
  run(g, 1.2);
  assert.deepEqual(thieves(g), ['5:6']);
  const plain = field([['ogre', 1, 1]], { wave: 60, mode: 'hell' });
  for (const pad of [4, 5, 6]) put(plain, pad, 'thief', 4);
  run(plain, 2);
  assert.deepEqual(thieves(plain), ['4:4', '5:4', '6:4']);
});

test('盗亦有道：合成的一瞬间卖掉一个就不合了；合成以后还能再造两个小偷，不会再合', () => {
  const g = late(2);
  run(g, 0.3);
  assert.ok(g.sell(6).ok);
  run(g, 1.2);
  assert.deepEqual(thieves(g), ['4:4', '5:5']);
  put(g, 6, 'thief', 4);
  run(g, 1.2);
  assert.deepEqual(thieves(g), ['5:6']);
  take(g, 'fusion');
  put(g, 4, 'thief', 4); put(g, 6, 'thief', 4);
  g.state.hand[0] = 'thief';
  assert.ok(!g.build(7, 0).ok);
  run(g, 1.5);
  assert.deepEqual(thieves(g), ['4:4', '5:6', '6:4']);
});

test('盗亦有道：全队攻击 +30%，射程比 1 级多 60%，卖掉就没有了', () => {
  const g = late(0);
  put(g, 9, 'archer');
  step(g);
  const before = g.state.towers[9].s.atk;
  g.state.towers[5].level = HONOR.level;
  put(g, 10, 'archer'); // 场上有变化，重新算一遍数值
  step(g);
  near(g.state.towers[9].s.atk / before, 1 + HONOR.team / 100, '弓箭手的攻击');
  near(rangeAt('thief', HONOR.level) / rangeAt('thief', 0), 1.6, '射程');
  assert.ok(g.sell(5).ok);
  step(g);
  near(g.state.towers[9].s.atk, before, '卖掉以后');
});

test('盗亦有道：一次最多打八个怪，每个三枚；偷到的金币三倍；每枚追加持有金币 3% 的伤害', () => {
  const g = field([['ogre', 14, 0.12]], { wave: 14 });
  put(g, 5, 'thief', 4).level = HONOR.level;
  const known = new Set();
  const aimed = new Map();
  const events = run(g, 20, () => {
    for (const e of g.state.enemies) if (!e.tough) { e.tough = true; e.hp = e.maxHp *= 1e4; }
    for (const s of g.state.shots) if (!known.has(s.id)) { known.add(s.id); const n = g.state.towers[5].count; const one = aimed.get(n) || aimed.set(n, new Map()).get(n); one.set(s.target.id, (one.get(s.target.id) || 0) + 1); }
  });
  const full = [...aimed.values()].slice(0, -1);
  assert.equal(Math.max(...full.map((m) => m.size)), HONOR.targets);
  for (const m of full) for (const n of m.values()) assert.equal(n, HONOR.coins);
  assert.equal(events.find((e) => e.type === 'steal').gold, UNITS.thief.skill.v[HONOR.level] * HONOR.gold);
  const first = (gold) => {
    const one = field([['ogre', 1, 1]], { wave: 12 });
    put(one, 5, 'thief', 4).level = HONOR.level;
    one.state.gold = gold;
    let lost = 0;
    run(one, 14, () => { const e = one.state.enemies[0]; if (e && !e.tough) { e.tough = true; e.hp = e.maxHp *= 1e3; } if (!lost && e && e.hp < e.maxHp) lost = e.maxHp - e.hp; if (!lost) one.state.gold = gold; });
    return lost;
  };
  const hits = (first(2000) - first(0)) / (2000 * HONOR.wealth / 100 * (1 - ENEMIES.ogre.armor / 100));
  assert.ok(Math.abs(hits - Math.round(hits)) < 1e-6 && hits > 0.5, `追加的伤害是每枚 ${HONOR.wealth}%：${hits}`);
});

test('盗亦有道的说明和实际数值一致，基础攻击是盗神加两个盗圣之和', () => {
  const text = describeSkill('thief', HONOR.level);
  for (const part of [`${HONOR.targets} 个怪`, `${HONOR.coins} 枚金币`, `${HONOR.gold} 倍`, `${HONOR.wealth}% 的伤害`, `全队攻击 +${HONOR.team}%`]) assert.ok(text.includes(part), part);
  assert.notEqual(text, describeSkill('thief', FUSED.level));
  const { power } = UNITS.thief;
  near(power[HONOR.level], power[FUSED.level] + power[4] * HONOR.saints);
});
