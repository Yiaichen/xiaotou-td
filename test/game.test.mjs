import test from 'node:test';
import assert from 'node:assert/strict';
import { MANA, createGame, countSynergies, createPlan, planWaves } from '../src/core/game.js';
import { FIRST_MAP, MAPS, padDistance, pointAt, roadDistance } from '../src/core/maps.js';
import { LOOKS, kitOf, placePieces } from '../src/view/models/scenery.js';
import { RULES, MODES, SPECIALS, TRAITS, ENEMIES, lastWaveOf, nextTitle, titleFor } from '../src/core/config.js';
import { RELICS } from '../src/core/relics.js';
import { FUSED, UNITS, UNIT_IDS, RARITY, SYNERGIES, THRESHOLDS, describeSkill, maxLevel, nameAt, rangeAt } from '../src/core/units.js';
import { PASSIVES, ACTIVES, AURAS } from '../src/core/skills.js';

function run(g, seconds, onStep) {
  const events = [];
  for (let t = 0; t < seconds; t += 0.05) {
    if (g.state.phase === 'relic') g.pickRelic(0);
    g.update(0.05);
    events.push(...g.takeEvents());
    if (onStep?.(events)) break;
  }
  return events;
}
function put(g, pad, id, level = 0) {
  g.state.gold = 1e6;
  g.state.popCap = 99;
  g.state.hand[0] = id;
  assert.ok(g.build(pad, 0).ok, `${id} 上阵失败`);
  for (let i = 0; i < level; i++) g.upgrade(pad);
  return g.state.towers[pad];
}
// 新出来的怪加厚血，避免一下就死、看不到控制效果
const toughen = (g, k = 25) => { for (const e of g.state.enemies) if (!e.tough) { e.tough = true; e.hp *= k; e.maxHp *= k; } };
const arena = (seed = 7) => { const g = createGame(seed); g.state.lives = 1e6; return g; };

test('一共 26 个单位：白 8、蓝 7、金 6、红 5，人口 1/2/3/4', () => {
  assert.equal(UNIT_IDS.length, 26);
  const count = (r) => UNIT_IDS.filter((id) => UNITS[id].rarity === r).length;
  assert.deepEqual(['white', 'blue', 'gold', 'red'].map(count), [8, 7, 6, 5]);
  assert.deepEqual(['white', 'blue', 'gold', 'red'].map((r) => RARITY[r].pop), [1, 2, 3, 4]);
});

test('每个单位都有自己独有的技能，而且都已实现', () => {
  const skills = UNIT_IDS.map((id) => UNITS[id].skill);
  assert.equal(new Set(skills.map((s) => s.id)).size, 26);
  assert.equal(new Set(skills.map((s) => s.name)).size, 26);
  assert.equal(new Set(UNIT_IDS.map((id) => UNITS[id].name)).size, 26);
  for (const s of skills) {
    if (s.active) assert.ok(ACTIVES[s.id], `主动 ${s.id} 没实现`);
    else assert.ok(PASSIVES[s.id] || AURAS[s.id], `被动 ${s.id} 没实现`);
  }
  for (const id of UNIT_IDS) {
    assert.ok(SYNERGIES[UNITS[id].faction] && SYNERGIES[UNITS[id].role], id);
    for (let lv = 0; lv <= maxLevel(id); lv++) assert.doesNotMatch(describeSkill(id, lv), /\{v\}|undefined|NaN/);
  }
});

test('每张地图：路通到宝库，石台不压路、不互相挤，也不压在宝库上', () => {
  assert.ok(Object.keys(MAPS).length >= 4);
  assert.equal(new Set(Object.values(MAPS).map((m) => m.name)).size, Object.keys(MAPS).length);
  for (const [id, m] of Object.entries(MAPS)) {
    m.routes.forEach((route, i) => {
      const { length } = m.tracks[i];
      const [first, last] = [pointAt(m, i, 0), pointAt(m, i, length)];
      assert.deepEqual([first.x, first.z], route[0], id);
      assert.ok(Math.hypot(last.x - route.at(-1)[0], last.z - route.at(-1)[1]) < 1e-9, id);
      assert.ok(Math.hypot(last.x - m.vault[0], last.z - m.vault[1]) < 1, `${id} 路要走到宝库门口`);
      assert.ok(length > 28.3, `${id} 要比旧地图的路长`);
    });
    assert.ok(m.pads.length > 12, `${id} 石台比旧地图多`);
    assert.deepEqual([...m.best].sort((a, b) => a - b), m.pads.map((_, i) => i), id);
    m.pads.forEach(([x, z], i) => {
      assert.ok(roadDistance(m, x, z) >= 0.94, `${id} 石台 ${i} 压在路上`);
      assert.ok(Math.hypot(x - m.vault[0], z - m.vault[1]) > 1.25, `${id} 石台 ${i} 压在宝库上`);
      m.pads.slice(0, i).forEach(([px, pz], j) => assert.ok(Math.hypot(px - x, pz - z) >= 1.15, `${id} 石台 ${i} 和 ${j} 挤在一起`));
    });
  }
});

test('每张地图都有一套景物，除了桥，都不压在路上和石台上', () => {
  for (const [id, m] of Object.entries(MAPS)) {
    assert.ok(LOOKS[id], id);
    const pieces = placePieces(m, LOOKS[id]);
    assert.ok(pieces.length > 40, `${id} 只有 ${pieces.length} 件景物`);
    for (const { kit, x, z } of pieces) {
      assert.ok(kitOf(kit).make, kit);
      if (kit === 'bridge') { assert.ok(roadDistance(m, x, z) < 0.05, '桥要架在路上'); continue; }
      assert.ok(roadDistance(m, x, z) > 0.62, `${id} ${kit} (${x}, ${z}) 压在路上`);
      assert.ok(padDistance(m, x, z) > 0.62, `${id} ${kit} (${x}, ${z}) 压在石台上`);
    }
  }
});

test('有两条路的地图，怪两边轮流来，都能走到宝库', () => {
  const g = createGame(3, 'easy', 'desert');
  const seen = new Set();
  for (let t = 0; t < 70; t += 0.05) { g.update(0.05); for (const e of g.state.enemies) seen.add(e.route); }
  assert.deepEqual([...seen].sort(), [0, 1]);
  assert.ok(g.state.lives < RULES.lives, '没有塔时怪会走进宝库');
  const one = createGame(3, 'easy', FIRST_MAP);
  for (let t = 0; t < 20; t += 0.05) one.update(0.05);
  assert.ok(one.state.enemies.length && one.state.enemies.every((e) => e.route === 0));
});

test('开局手牌一定有小偷，另外 5 张随机，还送一次免费刷新', () => {
  const others = new Set();
  const slots = new Set();
  let again = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const g = createGame(seed);
    const { hand } = g.state;
    assert.equal(new Set(hand).size, 6);
    assert.ok(hand.includes('thief'));
    slots.add(hand.indexOf('thief'));
    hand.forEach((id) => others.add(id));
    const { gold } = g.state;
    assert.equal(g.refreshPrice(), 0);
    assert.ok(g.refresh().ok);
    assert.equal(g.state.gold, gold);
    assert.ok(g.refreshPrice() > 0, '只免费一次');
    again += g.state.hand.includes('thief');
  }
  assert.equal(slots.size, 6, '小偷的位置也是随机的');
  assert.ok(others.size > 18);
  assert.ok(again < 100, '保底只管第一手，刷新后不保证');
});

test('波次越往后、人口买得越多，金卡和红卡越容易出', () => {
  const g = createGame(1);
  const high = () => { const [, , gold, red] = g.odds(); return gold + red; };
  assert.ok(Math.abs(g.odds().reduce((a, b) => a + b, 0) - 100) < 1e-6);
  assert.equal(g.odds()[3], 0, '开局没有红卡');
  let last = high();
  for (let wave = 1; wave <= g.state.plan.length; wave++) { g.state.wave = wave; assert.ok(high() > last, `第 ${wave} 波没有变高`); last = high(); }

  for (const wave of [0, 5, 10]) { // 每买一个人口都涨一点，但比过一波涨得少
    const h = createGame(2);
    h.state.wave = wave;
    h.state.gold = 1e6;
    const sum = () => h.odds()[2] + h.odds()[3];
    const before = sum();
    h.buyPop();
    const step = sum() - before;
    h.state.popBought = 0;
    h.state.wave += 1;
    assert.ok(step > 0.2 && step < (sum() - before) / 2, `第 ${wave} 波买人口涨 ${step}`);
  }
});

test('实际抽到的品质符合显示的概率', () => {
  const g = createGame(3);
  g.state.wave = 7;
  const n = { white: 0, blue: 0, gold: 0, red: 0 };
  for (let i = 0; i < 3000; i++) { g.state.gold = 1e9; g.refresh(); g.state.hand.forEach((id) => { n[UNITS[id].rarity] += 1; }); }
  Object.values(n).forEach((c, i) => assert.ok(Math.abs(c / 180 - g.odds()[i]) < 2, `${c / 180} 对 ${g.odds()[i]}`));
});

test('26 张卡都能刷到，前期没有红卡', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const g = createGame(seed);
    g.state.gold = 1e9;
    for (let i = 0; i < 5; i++) { assert.ok(!g.state.hand.some((id) => UNITS[id].rarity === 'red')); g.refresh(); }
    g.state.wave = 12;
    for (let i = 0; i < 40; i++) { g.refresh(); g.state.hand.forEach((id) => seen.add(id)); }
  }
  assert.equal(seen.size, 26);
});

test('人口按品质占用，超了不能上阵；石台上有别的单位时放不了，卖出后才行', () => {
  const g = createGame(1);
  g.state.gold = 1000;
  g.state.hand = ['king', 'forestlord', 'archer', 'knight', 'alchemist', 'thief'];
  assert.ok(g.build(0, 0).ok);
  assert.equal(g.popUsed(), 4);
  assert.match(g.build(1, 1).reason, /人口不够/);
  assert.ok(g.build(1, 2).ok);
  assert.match(g.build(2, 5).reason, /人口不够/);
  const { gold } = g.state;
  g.takeEvents();
  assert.match(g.build(0, 3).reason, /先卖出/); // 骑士放到狮心王身上
  assert.deepEqual([g.state.towers[0].type, g.state.gold, g.popUsed(), g.takeEvents().length], ['king', gold, 5, 0], '什么都没变');
  const back = g.sellPrice(0);
  assert.ok(g.sell(0).ok && g.build(0, 3).ok);
  assert.equal(g.popUsed(), 3);
  assert.equal(g.state.gold, gold + back - UNITS.knight.cost);
});

test('钱不够时说明差多少，人口不够时说明缺的是人口', () => {
  const g = createGame(1);
  const need = (r) => [r.ok, r.need, r.lack];
  g.state.gold = 90.5;
  g.state.hand = ['king', 'archer', 'archer', 'archer', 'archer', 'archer'];
  assert.deepEqual(need(g.build(0, 0)), [false, 'gold', 410]);
  assert.deepEqual(need(g.buyPop()), [false, 'gold', 10]);
  g.refresh();
  assert.deepEqual(need(g.refresh()), [false, 'gold', 10]);
  g.state.popCap = 0;
  g.state.gold = 1000;
  assert.deepEqual(need(g.build(0, 0)), [false, 'pop', undefined]);
});

test('卖出退还六成花费', () => {
  const g = createGame(1);
  put(g, 0, 'archer', 1);
  const spent = UNITS.archer.cost + UNITS.archer.up[0];
  const gold = g.state.gold;
  assert.ok(g.sell(0).ok);
  assert.equal(g.state.gold, gold + Math.floor(spent * 0.6));
  assert.equal(g.state.towers[0], null);
  assert.ok(!g.sell(0).ok);
});

test('同名卡点在自己身上会升级，价格和升级按钮一样', () => {
  const g = createGame(1);
  put(g, 0, 'archer');
  g.state.hand[1] = 'archer';
  const { gold } = g.state;
  const price = g.upgradePrice(0);
  const r = g.build(0, 1);
  assert.equal(r.action, 'upgrade');
  assert.equal(g.state.towers[0].level, 1);
  assert.equal(g.state.gold, gold - price);
});

test('卡牌不消耗，同一张卡可以一直建造，直到人口或金币不够', () => {
  const g = createGame(1);
  g.state.hand = ['archer', 'knight', 'king', 'alchemist', 'drummer', 'thief'];
  g.state.gold = 170;
  for (let pad = 0; pad < 4; pad++) assert.ok(g.build(pad, 0).ok);
  assert.deepEqual(g.state.hand, ['archer', 'knight', 'king', 'alchemist', 'drummer', 'thief']);
  assert.equal(g.state.gold, 10);
  assert.match(g.build(4, 0).reason, /金币不够/);
  g.state.gold = 1000;
  assert.ok(g.build(4, 0).ok);
  assert.match(g.build(5, 0).reason, /人口不够/);
  assert.equal(g.state.synergies.find((s) => s.tag === 'archer').count, 1, '同名只算一种');
});

test('小偷场上最多 3 个，卖掉一个才能再上', () => {
  const g = createGame(1);
  for (let pad = 0; pad < 3; pad++) put(g, pad, 'thief');
  put(g, 3, 'archer');
  g.state.hand = ['thief', 'archer', 'king', 'alchemist', 'drummer', 'scout'];
  const { gold } = g.state;
  assert.match(g.build(4, 0).reason, /最多.*3/);
  assert.match(g.build(3, 0).reason, /先卖出/);
  assert.equal(g.state.towers[3].type, 'archer');
  assert.equal(g.state.gold, gold, '失败不扣钱');
  assert.equal(g.build(0, 0).action, 'upgrade', '满了仍然可以升级');
  assert.ok(g.sell(1).ok && g.build(1, 1).ok); // 卖掉小偷放弓箭手，空出一个名额
  assert.ok(g.build(4, 0).ok);
  assert.match(g.build(6, 0).reason, /最多.*3/);
  g.sell(4);
  assert.ok(g.build(6, 0).ok);
  assert.equal(g.state.towers.filter((t) => t?.type === 'thief').length, 3);
});

test('刷新：整局只有第一次免费，之后 100、200、300 一路涨，过波不重置', () => {
  const g = createGame(1);
  g.state.gold = 1e5;
  const paid = [];
  for (let i = 0; i < 5; i++) {
    const before = g.state.gold;
    assert.ok(g.refresh().ok);
    paid.push(before - g.state.gold);
  }
  assert.deepEqual(paid, [0, 100, 200, 300, 400]);
  g.state.waveTimer = 0;
  run(g, 0.2);
  assert.equal(g.state.wave, 1);
  assert.equal(g.refreshPrice(), 500);
  g.state.gold = 499;
  const hand = [...g.state.hand];
  assert.ok(!g.refresh().ok);
  assert.deepEqual([g.state.gold, g.refreshPrice(), g.state.hand], [499, 500, hand], '钱不够时什么都不变');
});

test('人脉宝箱让刷新价减半，但不会再送免费次数', () => {
  const g = createGame(1);
  Object.assign(g.state, { gold: 1e4, phase: 'relic', relicOffer: ['cheapRefresh', 'atk', 'crit'] });
  g.pickRelic(0);
  g.refresh();
  assert.equal(g.refreshPrice(), 50);
  g.refresh();
  assert.equal(g.refreshPrice(), 100);
});

test('怪物掉的金币每波涨一点，涨到第 15 波为止', () => {
  const drop = (wave) => { const g = createGame(1, 'hard'); Object.assign(g.state, { wave: wave - 1, relicTaken: 99, waveTimer: 0 }); g.state.plan[wave - 1] = { special: [], groups: [['ogre', 1, 1]] }; g.update(0.2); return g.state.enemies[0].gold; };
  assert.equal(drop(1), ENEMIES.ogre.gold);
  assert.ok(drop(8) > drop(1) && drop(15) > drop(8));
  assert.equal(drop(30), drop(15));
});

test('买人口：100、200、300 一路涨，过波不重置，有上限', () => {
  const g = createGame(1);
  g.state.gold = 1e6;
  const paid = [];
  for (let i = 0; i < 4; i++) {
    const before = g.state.gold;
    assert.ok(g.buyPop().ok);
    paid.push(before - g.state.gold);
  }
  assert.deepEqual(paid, [100, 200, 300, 400]);
  assert.equal(g.state.popCap, RULES.popStart + 4);
  g.state.waveTimer = 0;
  run(g, 0.2);
  assert.equal(g.popPrice(), 500);
  g.state.gold = 499;
  assert.ok(!g.buyPop().ok);
  assert.deepEqual([g.state.gold, g.state.popCap, g.popPrice()], [499, RULES.popStart + 4, 500], '钱不够时什么都不变');
  g.state.gold = 1e6;
  while (g.popPrice() !== null) g.buyPop();
  assert.equal(g.state.popCap, MODES.easy.popMax);
  assert.ok(!g.buyPop().ok);
});

test('羁绊：同名只算一个，2/3/4 个激活', () => {
  assert.deepEqual(THRESHOLDS, [2, 3, 4]);
  const tier = (...ids) => countSynergies(ids).find((s) => s.tag === 'kingdom').tier;
  assert.equal(tier('archer', 'archer'), 0);
  assert.equal(tier('archer', 'knight'), 1);
  assert.equal(tier('archer', 'knight', 'sunkeeper'), 2);
  assert.equal(tier('archer', 'knight', 'sunkeeper', 'crossbow'), 3);
  assert.equal(tier('archer', 'knight', 'sunkeeper', 'crossbow', 'king'), 3);
});

test('每种羁绊都能凑到最高档', () => {
  for (const tag of Object.keys(SYNERGIES)) {
    const n = UNIT_IDS.filter((id) => UNITS[id].faction === tag || UNITS[id].role === tag).length;
    assert.ok(n >= THRESHOLDS.at(-1), `${tag} 只有 ${n} 个`);
  }
});

test('羁绊激活后属性真的变了，拆掉就没了', () => {
  const g = createGame(1);
  const t = put(g, 0, 'archer');
  const { atk, mana, splash, crit } = t.s;
  put(g, 3, 'knight');
  assert.ok(Math.abs(t.s.atk / atk - 1 - SYNERGIES.kingdom.v[0] / 100) < 1e-9);
  g.sell(3);
  assert.equal(t.s.atk, atk);
  put(g, 8, 'lightning'); put(g, 11, 'frostmage');
  assert.ok(t.s.mana > mana, '法师羁绊加回蓝');
  put(g, 9, 'snowman'); put(g, 10, 'alchemist');
  assert.ok(t.s.splash > splash, '炮手羁绊加爆炸范围');
  put(g, 7, 'scout');
  assert.ok(t.s.crit > crit, '射手羁绊加暴击');
});

test('光环只影响附近单位，辅助不给自己加', () => {
  const g = createGame(1);
  const near = put(g, 5, 'frostmage');
  const far = put(g, 8, 'frostmage');
  const before = near.s.atk;
  const sunkeeper = put(g, 6, 'sunkeeper');
  assert.ok(near.s.atk > before * 1.17);
  assert.equal(far.s.atk, before);
  assert.equal(sunkeeper.s.atk, UNITS.sunkeeper.dmg);
  const g2 = createGame(1);
  const t = put(g2, 5, 'frostmage');
  const { crit } = t.s;
  put(g2, 6, 'drummer');
  assert.ok(t.s.crit > crit, '雷鼓手没有增加暴击');
  const g3 = createGame(1);
  put(g3, 5, 'frostmage');
  const price = g3.upgradePrice(5);
  put(g3, 6, 'jeweler');
  assert.ok(g3.upgradePrice(5) < price, '珠宝商没有打折');
});

test('小偷命中就偷钱，偷到的钱会累计', () => {
  const g = arena();
  put(g, 5, 'thief');
  g.state.gold = 0;
  const events = run(g, 25);
  const steals = events.filter((e) => e.type === 'steal');
  assert.ok(steals.length > 5);
  assert.equal(g.state.stolen, steals.reduce((n, e) => n + e.gold, 0));
});

test('小偷一路升到盗圣：每级换名号，满级一次射出三枚金币', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((lv) => nameAt('thief', lv)), ['小偷', '飞侠', '侠盗', '神偷', '盗圣']);
  assert.equal(nameAt('archer', 2), '弓箭手');
  assert.equal(UNITS.thief.shot, 'coin');
  assert.equal(maxLevel('thief'), 4);
  assert.match(describeSkill('thief', 4), /3 枚金币/);
  const volley = (level) => { // 每次出手射几枚
    const g = arena();
    const t = put(g, 5, 'thief', level);
    const events = run(g, 30, () => toughen(g, 1e4));
    const fired = events.filter((e) => e.type === 'fire');
    assert.ok(fired.every((e) => e.look === 'coin' && e.top === (level === 4)));
    return fired.length / t.count;
  };
  assert.equal(volley(3), 1);
  assert.ok(Math.abs(volley(4) - 3) < 0.15);
});

test('升到满级的事件会带上标记，特效和声音靠它加强', () => {
  const g = createGame(1);
  put(g, 5, 'thief', 4);
  put(g, 6, 'archer', 2);
  const ups = g.takeEvents().filter((e) => e.type === 'upgrade').map((e) => [e.unit, e.level, e.top]);
  assert.deepEqual(ups, [['thief', 1, false], ['thief', 2, false], ['thief', 3, false], ['thief', 4, true], ['archer', 1, false], ['archer', 2, true]]);
  assert.ok(!g.upgrade(5).ok, '满级不能再升');
});

// 每个单位单独上场，确认技能真的起作用
const EFFECT = {
  mark: (e) => e.markT > 0, slowSplash: (e) => e.slowT > 0, field: (e) => e.slowT > 0, itch: (e) => e.poisonT > 0, armorBreak: (e) => e.breakT > 0,
  frostNova: (e) => e.freezeT > 0, breath: (e) => e.freezeT > 0, bramble: (e) => e.breakT > 0, everyN: (e) => e.pushT > 0,
};
for (const id of UNIT_IDS) {
  const { skill, name } = UNITS[id];
  test(`${name}·${skill.name}：能上阵、能攻击、技能生效`, () => {
    const g = arena(11);
    const t = put(g, 5, id, 1);
    put(g, 6, 'king');
    let seen = false;
    let stack = 0;
    const needsKills = skill.id === 'rally';
    const events = run(g, 75, () => {
      if (!needsKills) toughen(g);
      stack = Math.max(stack, t.stack);
      if (EFFECT[skill.id] && g.state.enemies.some(EFFECT[skill.id])) seen = true;
      assert.ok(g.state.enemies.every((e) => Number.isFinite(e.hp) && Number.isFinite(e.d) && e.d >= 0));
      return false;
    });
    assert.ok(t.dealt > 0, '没有造成伤害');
    if (skill.active) assert.ok(events.some((e) => e.type === 'cast' && e.unit === id), '主动技能没有释放');
    if (EFFECT[skill.id]) assert.ok(seen, '技能效果没有出现');
    if (skill.id === 'firePatch') assert.ok(t.dealt > 0 && events.some((e) => e.type === 'blast'));
    if (skill.id === 'chain') assert.ok(events.some((e) => e.type === 'chain'));
    if (skill.id === 'rally') assert.ok(stack > 0, '层数没有增加');
    if (skill.id === 'steal') assert.ok(g.state.stolen > 0, '没有偷到钱');
  });
}

test('多重射：一次攻击射 2 / 3 / 4 个不同的怪，怪不够就少射，射程外的不打', () => {
  const volley = (level, distances) => {
    const g = arena(5);
    const t = put(g, 5, 'archer', level);
    g.state.plan[0] = { special: [], groups: [['grunt', distances.length, 0.01]] };
    g.state.waveTimer = 0;
    t.cooldown = 1;
    g.update(0.3);
    g.takeEvents();
    const [x] = MAPS[FIRST_MAP].pads[5];
    const near = 4.4 + 2.5 + 3.5 + 2.6 + (3.3 - x) - 0.75; // 走到弓箭手正下方那段路
    g.state.enemies.forEach((e, i) => Object.assign(e, { hp: 1e6, maxHp: 1e6, speed: 0, d: near + distances[i] }));
    g.update(1 / 30);
    t.cooldown = 0;
    g.update(1 / 30);
    const fired = g.takeEvents().filter((e) => e.type === 'fire' && e.pad === 5);
    run(g, 0.6, () => { t.cooldown = 1; return false; });
    return { fired: fired.length, main: fired.filter((e) => !e.side).length, hurt: g.state.enemies.map((e) => e.hp < e.maxHp) };
  };
  const crowd = [0, 0.3, 0.6, 0.9, 1.2, 1.5];
  for (const [level, arrows] of [[0, 2], [1, 3], [2, 4]]) {
    const { fired, main, hurt } = volley(level, crowd);
    assert.deepEqual([fired, main, hurt.filter(Boolean).length], [arrows, 1, arrows], `${level + 1} 级`);
    assert.ok(hurt.slice(-arrows).every(Boolean), '优先打走得远的');
  }
  assert.equal(volley(2, [0]).fired, 1, '只有一个怪就射一箭');
  assert.deepEqual(volley(2, [0, 0.4, -15]).hurt, [true, true, false]);
});

test('主动技能蓝满才放，回蓝越快放得越勤', () => {
  const casts = (mages) => {
    const g = arena(3);
    put(g, 5, 'dragonling');
    mages.forEach((id, i) => put(g, i, id));
    return run(g, 70, () => toughen(g, 1e4)).filter((e) => e.type === 'cast' && e.pad === 5).length; // 怪够厚，全程都有目标
  };
  const base = casts([]);
  assert.ok(base >= 3);
  assert.ok(casts(['lightning', 'frostmage', 'meteor', 'forestlord']) > base);
});

test('铁甲兵有护甲，减防后掉血更多', () => {
  assert.ok(ENEMIES.knight.armor > 0);
  const dealt = (broken) => {
    const g = arena(5);
    put(g, 5, 'crossbow');
    run(g, RULES.firstWaveDelay + 3);
    let before = 0;
    let after = 0;
    for (let i = 0; i < 300 && after === before; i++) {
      for (const e of g.state.enemies) Object.assign(e, { hp: 1e6, armor: 45, breakK: broken ? 40 : 0, breakT: broken ? 9 : 0 });
      before = g.state.towers[5].dealt || 0;
      g.update(1 / 30);
      after = g.state.towers[5].dealt || 0;
    }
    return after - before;
  };
  assert.ok(dealt(true) > dealt(false) * 1.3);
});

test('控制有免疫时间，Boss 和督军受控更短', () => {
  const g = arena(4);
  put(g, 5, 'frostdragon', 2);
  put(g, 6, 'frostmage', 2);
  let longest = 0;
  let still = 0;
  let last = null;
  run(g, 100, () => {
    const e = g.state.enemies.find((o) => o.elite);
    if (!e) { last = null; return; }
    still = last === e.d ? still + 0.05 : 0;
    longest = Math.max(longest, still);
    last = e.d;
  });
  assert.ok(longest < 1.6, `督军被连续定住 ${longest.toFixed(1)} 秒`);
});

test('漏怪扣血，扣完就输；游戏结束后不能操作', () => {
  const g = createGame(2);
  const events = run(g, 120, () => g.state.phase === 'lost');
  assert.equal(g.state.phase, 'lost');
  assert.equal(g.state.lives, 0);
  assert.deepEqual(events.filter((e) => e.type === 'end').map((e) => e.won), [false]);
  assert.ok(!g.build(0, 0).ok && !g.refresh().ok && !g.buyPop().ok && !g.sell(0).ok);
});

test('宝箱：第 3 波后停下来三选一，选完继续', () => {
  const g = arena(6);
  for (const pad of [2, 5, 6, 10]) put(g, pad, 'king', 2);
  for (let i = 0; i < 4000 && g.state.phase !== 'relic'; i++) g.update(0.05);
  assert.equal(g.state.wave, 3);
  assert.equal(new Set(g.state.relicOffer).size, 3);
  const { time } = g.state;
  g.update(1);
  assert.equal(g.state.time, time, '选宝箱时要暂停');
  assert.ok(g.state.relicOffer.every((id) => RELICS[id]));
  assert.ok(g.pickRelic(1).ok);
  assert.equal(g.state.phase, 'play');
});

test('伤害按卡牌累计：同名合并，卖掉也保留', () => {
  const g = arena(4);
  for (const [pad, id, level] of [[5, 'king', 0], [4, 'archer', 1], [6, 'archer', 0], [2, 'herbalist', 1], [10, 'alchemist', 1], [1, 'fox', 0], [9, 'thief', 0]]) put(g, pad, id, level);
  run(g, 60, () => toughen(g)); // 加厚血，后面的单位才轮得到出手
  const { damage, towers } = g.state;
  const sum = {};
  for (const t of towers) if (t?.dealt) sum[t.type] = (sum[t.type] || 0) + t.dealt;
  assert.deepEqual(Object.keys(damage).sort(), Object.keys(sum).sort());
  for (const id of Object.keys(sum)) assert.ok(Math.abs(damage[id] - sum[id]) < 1e-6 * sum[id], id);
  assert.ok(damage.archer > 0 && damage.herbalist > 0 && damage.alchemist > 0);
  const before = damage.archer;
  g.sell(4); g.sell(6);
  assert.equal(damage.archer, before);
});

test('打过头的伤害不算，直接打倒的技能把剩下的生命算进去', () => {
  for (const [id, hp] of [['king', 40], ['fox', 12], ['herbalist', 9], ['meteor', 25]]) {
    const g = arena(3);
    g.state.plan[0] = { special: [], groups: [['grunt', 5, 0.4]] };
    g.state.waveTimer = 0;
    put(g, 5, id, 1);
    let total = 0;
    const seen = new Set();
    run(g, 17, () => { for (const e of g.state.enemies) if (!seen.has(e.id)) { seen.add(e.id); e.armor = 0; e.hp = e.maxHp = hp; total += hp; } });
    assert.equal(g.state.kills, 5, id);
    assert.ok(Math.abs(g.state.damage[id] - total) < 1e-6, `${id} ${g.state.damage[id]} 应该是 ${total}`);
  }
});

test('扩编宝箱立刻加人口', () => {
  const g = createGame(1);
  g.state.phase = 'relic';
  g.state.relicOffer = ['popPlus', 'atk', 'crit'];
  g.pickRelic(0);
  assert.equal(g.state.popCap, RULES.popStart + 2);
});

// ---- 难度和特殊关 ----
test('简单 15 波、困难 30 波，每 3 波一个特殊关，最后一波是怪兽大王', () => {
  for (const [mode, total] of [['easy', 15], ['hard', 30]]) {
    const { plan } = createGame(3, mode).state;
    assert.deepEqual([plan.length, lastWaveOf(mode)], [total, total]);
    plan.forEach((w, i) => {
      const special = (i + 1) % 3 === 0 && i + 1 < total;
      assert.equal(w.special.length > 0, special, `${mode} 第 ${i + 1} 波`);
      assert.ok(w.groups.every(([type, n, gap]) => ENEMIES[type] && n > 0 && gap > 0));
      assert.ok(w.groups.reduce((sum, [, n, gap]) => sum + n * gap, 0) < RULES.waveInterval, `${mode} 第 ${i + 1} 波出怪太久`);
    });
    assert.ok(plan.at(-1).groups.some(([type]) => type === 'boss'));
    assert.ok(plan.slice(0, -1).some((w) => w.groups.some(([type]) => type === 'warlord')));
  }
});

test('特殊怪的顺序每局不同，同一局里先全部轮一遍再重复', () => {
  const orders = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const easy = planWaves('easy', seed).flatMap((w) => w.special);
    assert.deepEqual([...easy].sort(), ['boar', 'hare', 'shade', 'shell']);
    orders.add(easy.join());
    const hard = planWaves('hard', seed).flatMap((w) => w.special);
    assert.deepEqual([...hard.slice(0, 4)].sort(), ['boar', 'hare', 'shade', 'shell']);
    assert.deepEqual([...hard.slice(4, 8)].sort(), ['bull', 'crystal', 'slime', 'treant']);
    assert.equal(planWaves('hard', seed)[26].special.length, 2, '第 27 波两种一起来');
    assert.notEqual(hard[8], hard[9]);
  }
  assert.ok(orders.size > 10);
  assert.deepEqual(planWaves('hard', 5), planWaves('hard', 5));
  for (const id of Object.keys(SPECIALS)) assert.ok(SPECIALS[id].trait && SPECIALS[id].desc && SPECIALS[id].tip && ENEMIES[id], id);
});

test('每高一个难度多 10 个人口上限；困难的怪比简单的厚，一波比一波高', () => {
  assert.deepEqual(Object.values(MODES).map((m) => m.popMax), [26, 36, 46]);
  const g = arena(1);
  const h = createGame(1, 'hard');
  const hp = (game, wave) => { game.state.wave = wave - 1; game.state.relicTaken = 99; game.state.enemies.length = 0; game.state.spawns.length = 0; game.state.waveTimer = 0; game.state.plan[wave - 1] = { special: [], groups: [['grunt', 1, 1]] }; game.update(0.2); return game.state.enemies[0].maxHp; };
  let last = 0;
  for (let w = 1; w <= 30; w++) { const v = hp(h, w); assert.ok(v > last * 1.04, `第 ${w} 波`); if (w > 1 && w <= 15) assert.ok(v > hp(g, w), `第 ${w} 波`); last = v; }
  const top = createGame(1, 'hell');
  last = 0;
  for (let w = 1; w <= 50; w++) { const v = hp(top, w); assert.ok(v > last * 1.04, `无尽第 ${w} 波`); last = v; }
});

// 放一群指定的特殊怪，全部加厚血，看特性是否起作用
function herd(type, team, seconds = 12, watch) {
  const g = arena(8);
  for (const [pad, id, level] of team) put(g, pad, id, level);
  g.state.plan[0] = { special: [type], groups: [[type, 6, 0.5]] };
  g.state.waveTimer = 0;
  const events = run(g, seconds, () => { toughen(g, 1e3); watch?.(g); return false; });
  return { g, events, list: g.state.enemies.filter((e) => e.type === type) };
}

test('影子怪：约一半攻击打空，冻住就躲不开', () => {
  const { events } = herd('shade', [[2, 'archer', 2], [3, 'scout', 2]], 17);
  const miss = events.filter((e) => e.type === 'dodge').length;
  const hit = events.filter((e) => e.type === 'hit').length; // 弹体到了才算，躲开的也在内
  assert.ok(hit > 40 && miss / hit > 0.35 && miss / hit < 0.65, `${miss}/${hit}`);
  const cold = herd('shade', [[2, 'archer', 2]], 15, (g) => { for (const e of g.state.enemies) e.freezeT = 1; });
  assert.equal(cold.events.filter((e) => e.type === 'dodge').length, 0);
});

test('铁甲龟掉血少，疾风兔跑得快，肉山猪血厚', () => {
  const lost = (type) => { const { g } = herd(type, [[2, 'archer', 0]], 10); return g.state.towers[2].dealt; };
  assert.ok(lost('shell') < lost('grunt') * 0.45);
  const far = (type) => Math.max(...herd(type, [], 6).g.state.enemies.map((e) => e.d));
  assert.ok(far('hare') > far('grunt') * 2);
  assert.ok(ENEMIES.boar.hp > ENEMIES.grunt.hp * 4);
});

test('树精会回血，中毒或灼烧时停下', () => {
  const heal = (burning) => { let e; herd('treant', [], 4, (g) => { [e] = g.state.enemies; if (!e) return; if (!e.cut) { e.cut = true; e.hp = e.maxHp / 2; } if (burning) Object.assign(e, { burnT: 1, burnDps: 0 }); }); return e.hp / e.maxHp; };
  assert.ok(heal(false) > 0.7);
  assert.ok(Math.abs(heal(true) - 0.5) < 0.02);
});

test('晶石卫士挡住前 6 次攻击，持续伤害能穿过护盾', () => {
  const { events, list } = herd('crystal', [[2, 'archer', 2]], 14);
  const blocks = events.filter((e) => e.type === 'block');
  assert.ok(blocks.some((e) => e.left === 0));
  for (const e of list.filter((o) => o.shield > 0)) assert.equal(e.hp, e.maxHp);
  let e;
  herd('crystal', [], 4, (g) => { [e] = g.state.enemies; if (e) Object.assign(e, { poisonT: 1, poisonDps: 10 }); });
  assert.ok(e.shield === 6 && e.hp < e.maxHp);
});

test('史莱姆倒下后裂成 3 只小的，小的不再分裂，原地出现', () => {
  const g = arena(8);
  g.state.plan[0] = { special: ['slime'], groups: [['slime', 1, 1]] };
  g.state.waveTimer = 0;
  run(g, 3);
  const [big] = g.state.enemies;
  Object.assign(big, { hp: 0.01, poisonT: 1, poisonDps: 100 });
  g.update(0.05);
  const small = g.state.enemies;
  assert.deepEqual(small.map((e) => e.type), ['slimelet', 'slimelet', 'slimelet']);
  assert.ok(small.every((e) => e.d <= big.d + 0.2 && e.d > big.d - 1));
  assert.ok(g.takeEvents().some((e) => e.type === 'split'));
  for (const e of small) Object.assign(e, { hp: 0.01, poisonT: 1, poisonDps: 100 });
  g.update(0.05);
  assert.equal(g.state.enemies.length, 0);
});

test('蛮牛不吃减速、冰冻和击退', () => {
  const { list } = herd('bull', [[2, 'frostmage', 2], [3, 'snowman', 2], [5, 'iceguard', 2], [6, 'knight', 2]], 14, (g) => {
    for (const e of g.state.enemies) assert.ok(e.slowT <= 0 && e.freezeT <= 0 && e.pushT <= 0);
  });
  assert.ok(list.length > 0);
});

test('困难打满 30 波才算赢，中间每 3 波开一次宝箱', () => {
  const g = createGame(2, 'hard');
  Object.assign(g.state, { lives: 1e6, wave: 29, relicTaken: 9, waveTimer: 0 });
  run(g, 1);
  assert.equal(g.state.wave, 30);
  assert.equal(g.state.phase, 'play');
  run(g, 25, () => { g.state.enemies.forEach((e) => { e.hp = 0.01; e.poisonT = 1; e.poisonDps = 1e9; }); return g.state.phase !== 'play'; });
  assert.equal(g.state.phase, 'won');
  const h = createGame(2, 'hard');
  Object.assign(h.state, { wave: 27, relicTaken: 8, waveTimer: 0 });
  h.update(0.05);
  assert.equal(h.state.phase, 'relic');
});

test('无尽模式每波随机带一个特性：8 种都会轮到，连着两波不一样，每局顺序不同', () => {
  const orders = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const plan = planWaves('hell', seed, 90);
    const list = plan.map((w) => w.trait);
    assert.ok(list.every((id) => TRAITS[id]));
    list.forEach((id, i) => assert.notEqual(id, list[i + 1], `第 ${i + 1} 波`));
    for (const id of Object.keys(TRAITS)) assert.ok(list.filter((o) => o === id).length >= 6, id);
    for (const w of plan) if (w.special.length) assert.deepEqual(w.special, [w.trait]); // 特殊关出的就是带这个特性的怪
    orders.add(list.join());
  }
  assert.equal(orders.size, 40);
  assert.deepEqual(planWaves('hell', 5), planWaves('hell', 5));
  for (const mode of ['easy', 'hard']) assert.ok(planWaves(mode, 3).every((w) => w.trait === null));
  assert.deepEqual(Object.keys(TRAITS), Object.keys(SPECIALS));
});

// 无尽模式第一波换成指定的怪和特性
function cursed(trait, groups, seconds, team = [], watch) {
  const g = createGame(8, 'hell');
  g.state.lives = 1e6;
  for (const [pad, id, level] of team) put(g, pad, id, level);
  g.state.plan[0] = { special: [], trait, groups };
  g.state.plan[1] = { special: [], trait: null, groups: [] };
  g.state.waveTimer = 0;
  const events = run(g, seconds, () => { watch?.(g); return false; });
  return { g, events, list: g.state.enemies };
}
test('无尽模式：整波怪都带上特性，头领和大王也不例外', () => {
  const groups = [['grunt', 3, 0.1], ['knight', 1, 0.1], ['warlord', 1, 0.1], ['boss', 1, 0.1]];
  const look = (trait) => cursed(trait, groups, 1).list;
  const plain = look(null);
  assert.equal(plain.length, 6);
  for (const trait of Object.keys(TRAITS)) {
    const list = look(trait);
    assert.ok(list.every((e) => e.trait === trait), trait);
    list.forEach((e, i) => {
      const p = plain[i];
      const changed = { shade: () => e.dodge === 40, shell: () => e.armor > p.armor && e.armor <= 75, hare: () => Math.abs(e.speed / p.speed - 1.35) < 1e-9, boar: () => Math.abs(e.maxHp / p.maxHp - 1.8) < 1e-9, treant: () => e.regen === (e.elite ? 1 : 5), crystal: () => e.shield === (e.elite ? 20 : 5) && e.shieldMax === e.shield, slime: () => e.split[0] === e.type && e.split[1] === 2, bull: () => e.steady };
      assert.ok(changed[trait](), `${trait} ${e.type}`);
    });
  }
  // 说明里写的数值和实际用的一致
  const says = { shade: ['40%'], shell: ['+40'], hare: ['+35%'], boar: ['+80%'], treant: ['5%', '1%'], crystal: ['5 次', '20 次'], slime: ['2 只'] };
  for (const [id, words] of Object.entries(says)) for (const w of words) assert.ok(TRAITS[id].desc.includes(w), id);
});

test('无尽模式：特殊怪不再叠加特性，史莱姆的小崽子也不会一直裂下去', () => {
  for (const trait of Object.keys(TRAITS)) {
    const [e] = cursed(trait, [[trait, 1, 1]], 1).list;
    const def = ENEMIES[trait];
    assert.deepEqual([e.trait, e.dodge, e.armor, e.speed, e.regen, e.shield, e.steady], [null, def.dodge || 0, def.armor, def.speed, def.regen || 0, def.shield || 0, !!def.steady]);
  }
  const { g } = cursed('slime', [['slime', 1, 1]], 2);
  const down = () => { for (const e of g.state.enemies) Object.assign(e, { hp: 0.01, poisonT: 1, poisonDps: 1e6 }); g.update(0.05); };
  down();
  assert.deepEqual(g.state.enemies.map((e) => e.type), ['slimelet', 'slimelet', 'slimelet']);
  down();
  assert.equal(g.state.enemies.length, 0);
});

test('无尽模式的分裂：裂成 2 只小的，血少、钱少、漏了只扣 1 点，不再分裂；大王裂开也一样', () => {
  const { g } = cursed('slime', [['ogre', 1, 0.1], ['boss', 1, 0.1]], 2);
  const [ogre, boss] = g.state.enemies.map((e) => ({ ...e }));
  const down = () => { for (const e of g.state.enemies) Object.assign(e, { hp: 0.01, poisonT: 1, poisonDps: 1e9 }); g.update(0.05); };
  g.takeEvents();
  down();
  const small = g.state.enemies;
  assert.deepEqual(small.map((e) => e.type), ['ogre', 'ogre', 'boss', 'boss']);
  for (const e of small) {
    const from = e.type === 'ogre' ? ogre : boss;
    assert.ok(e.small && !e.elite && !e.trait && !e.split && e.leak === 1 && e.gold < Math.max(1, from.gold));
    assert.ok(Math.abs(e.maxHp / from.maxHp - 0.35) < 1e-9);
  }
  assert.ok(!g.takeEvents().some((e) => e.type === 'boss'), '小的不再播大王登场');
  down();
  assert.equal(g.state.enemies.length, 0);
});

test('无尽模式没有最后一波：波次一直往后排，每 3 波特殊关、每 10 波大王，只数有数；生命每波涨 5%，每满 10 波再额外涨 10%', () => {
  const { endless, waves } = MODES.hell;
  assert.ok(endless && MODES.hell.name === '无尽' && lastWaveOf('hell') === Infinity);
  const plan = planWaves('hell', 3, 160);
  assert.equal(plan.length, 160);
  const bosses = plan.map((w) => w.groups.filter(([type]) => type === 'boss').reduce((n, [, count]) => n + count, 0));
  plan.forEach((w, i) => {
    assert.equal(w.special.length > 0, (i + 1) % 3 === 0, `第 ${i + 1} 波`);
    assert.ok(TRAITS[w.trait] && w.groups.every(([type, n, gap]) => ENEMIES[type] && n > 0 && gap > 0));
    assert.ok(w.groups.reduce((sum, [, n]) => sum + n, 0) <= 60, `第 ${i + 1} 波怪太多，手机画不动`);
    assert.ok(w.groups.reduce((sum, [, n, gap]) => sum + n * gap, 0) < RULES.waveInterval + 6, `第 ${i + 1} 波出怪太久`);
    if (i >= waves.length) assert.equal(bosses[i] > 0, (i + 1) % 10 === 0, `第 ${i + 1} 波大王`);
  });
  assert.ok(bosses[59] < bosses[159], '越往后大王来得越多');
  // 边打边往后排和一次排好的一样，换一局就不一样
  const part = createPlan('hell', 3);
  for (let n = 1; n <= 160; n += 7) part.reach(n);
  part.reach(160);
  assert.deepEqual(part.plan, plan);
  assert.notDeepEqual(planWaves('hell', 4, 160), plan);
  // 生命：用户定的，第 50 波以后每波 ×1.05，第 51、61、71……波再 ×1.1
  const hp = [];
  const g = createGame(3, 'hell');
  for (let w = 1; w <= 140; w++) {
    Object.assign(g.state, { wave: w - 1, relicTaken: 999, waveTimer: 0, enemies: [], spawns: [] });
    g.state.plan[w - 1] = { special: [], groups: [['grunt', 1, 1]] };
    g.update(0.2);
    hp[w] = g.state.enemies[0].maxHp;
  }
  const rate = (w) => hp[w] / hp[w - 1];
  for (let w = waves.length + 1; w <= 140; w++) assert.ok(Math.abs(rate(w) - (w % 10 === 1 ? 1.05 * 1.1 : 1.05)) < 1e-9, `第 ${w} 波`);
});

test('无尽模式：打过第 50 波接着来，不会赢；预告一直有，扣完生命才结束；也能自己收手结算', () => {
  const g = createGame(2, 'hell');
  Object.assign(g.state, { lives: 1e6, wave: 48, relicTaken: 15, waveTimer: 0 });
  for (const [id, { stack }] of Object.entries(RELICS)) g.state.relics[id] = stack === Infinity ? 1 : stack || 1; // 有上限的全拿满了
  g.update(0.05);
  assert.equal(g.state.phase, 'relic');
  assert.ok(g.state.relicOffer.length === 3 && g.state.relicOffer.every((id) => RELICS[id].stack === Infinity));
  const down = () => { for (const e of g.state.enemies) Object.assign(e, { hp: 0.01, poisonT: 1, poisonDps: 1e12 }); };
  run(g, 20, down);
  assert.equal(g.state.phase, 'play');
  const events = run(g, 400, () => { down(); assert.ok(g.state.plan.length > g.state.wave + 3); return g.state.wave >= 66; });
  assert.equal(g.state.wave, 66);
  assert.ok(!events.some((e) => e.type === 'end'));
  g.state.lives = 1;
  run(g, 200, () => g.state.phase === 'lost');
  assert.equal(g.state.phase, 'lost');
  assert.ok(!g.settle().ok, '已经结束的不能再结算');
  const quit = createGame(2, 'hell');
  run(quit, 30);
  quit.takeEvents();
  assert.ok(quit.settle().ok);
  assert.deepEqual([quit.state.phase, quit.takeEvents().map((e) => [e.type, e.won])], ['lost', [['end', false]]]);
});

test('单位能移到空石台：等级、蓝量、伤害都带着，不花钱，光环跟着新位置算', () => {
  const g = arena();
  const { pads } = MAPS[FIRST_MAP];
  const gap = (a, b) => Math.hypot(pads[a][0] - pads[b][0], pads[a][1] - pads[b][1]);
  const order = pads.map((_, i) => i).sort((a, b) => gap(0, a) - gap(0, b));
  const [near, far] = [order[1], order.at(-1)];
  assert.ok(gap(0, near) <= RULES.auraRadius && gap(0, far) > RULES.auraRadius);
  put(g, 0, 'sunkeeper', 1);
  const t = put(g, far, 'archer', 1);
  Object.assign(t, { mana: 33, dealt: 77 });
  g.update(0.05);
  const [alone, gold, spent] = [t.s.atk, g.state.gold, t.spent];
  g.takeEvents();
  assert.deepEqual(g.move(far, near), { ok: true });
  assert.ok(g.state.towers[far] === null && g.state.towers[near] === t && t.pad === near);
  assert.deepEqual([t.level, t.mana, t.dealt, t.spent, g.state.gold, g.state.moves], [1, 33, 77, spent, gold, 1]);
  assert.ok(t.s.atk > alone, '挨着圣光使者，攻击变高');
  assert.deepEqual(g.takeEvents(), [{ type: 'move', pad: near, from: far, unit: 'archer' }]);
  g.state.towers[near].moveAt = 0;
  g.move(near, far);
  assert.equal(t.s.atk, alone, '走远了就没有加成');
  assert.ok(g.upgrade(far).ok && g.sell(far).ok, '移过之后照样能升级、卖出');
});

test('每个单位一分钟只能移一次，各算各的；有单位的石台、空石台、暂停时都不能乱移', () => {
  assert.equal(RULES.moveEvery, 60);
  const g = arena();
  put(g, 1, 'archer');
  put(g, 2, 'knight');
  assert.equal(g.moveWait(1), 0, '刚放下的可以马上移');
  assert.ok(!g.move(1, 2).ok && !g.move(3, 4).ok && !g.move(1, 99).ok && !g.move(1, null).ok && !g.move(1, 1).ok);
  assert.equal(g.moveWait(1), 0, '没移成不算');
  assert.ok(g.move(1, 3).ok);
  assert.equal(g.moveWait(3), 60);
  assert.match(g.move(3, 1).reason, /60 秒/);
  assert.ok(g.move(2, 1).ok, '别的单位不受影响');
  run(g, 30);
  assert.ok(g.moveWait(3) > 28 && g.moveWait(3) <= 31 && !g.mayMove(3).ok);
  run(g, 31);
  assert.ok(g.moveWait(3) === 0 && g.mayMove(3).ok && g.move(3, 2).ok);
  // 卖掉再放是新单位，不带着原来的等待
  g.sell(2);
  put(g, 2, 'archer');
  assert.equal(g.moveWait(2), 0);
  g.state.towers.forEach((t, pad) => { if (!t) put(g, pad, 'archer'); });
  assert.match(g.mayMove(2).reason, /没有空石台/);
  g.sell(5);
  Object.assign(g.state, { wave: 3, relicTaken: 0, waveTimer: 0 });
  g.update(0.05);
  assert.ok(g.state.phase === 'relic' && !g.move(2, 5).ok, '开宝箱时不能移');
});

test('移动不能用来占便宜：落地前不出手，蓝不会多；三个盗圣合成的时候移开一个，照样合成', () => {
  const g = arena(3);
  const t = put(g, 6, 'archer');
  t.cooldown = 0;
  g.move(6, 5);
  assert.ok(t.cooldown >= 0.3);
  assert.ok(t.mana <= MANA);
  const h = arena(4);
  for (const pad of [1, 2, 3]) put(h, pad, 'thief', 4);
  h.state.relicOffer = ['fusion'];
  h.state.phase = 'relic';
  h.pickRelic(0);
  h.update(0.3);
  assert.ok(h.move(1, 7).ok);
  run(h, 1.5);
  const left = h.state.towers.filter(Boolean);
  assert.deepEqual([left.length, left[0].level], [1, FUSED.level]);
  assert.equal(h.state.towers[left[0].pad], left[0]);
});

test('相同种子结果一致', () => {
  const snap = () => { const g = arena(9); put(g, 5, 'meteor'); run(g, 60); return JSON.stringify([g.state.gold, g.state.kills, g.state.enemies.map((e) => e.hp)]); };
  assert.equal(snap(), snap());
});

test('称号按偷到的钱给', () => {
  const steps = [[0, '见习小偷'], [1000, '机灵小偷'], [5000, '飞侠'], [10000, '侠盗'], [30000, '神偷'], [50000, '盗圣'], [100000, '盗神']];
  steps.forEach(([min, name], i) => {
    assert.equal(titleFor(min).name, name);
    if (i) { assert.equal(titleFor(min - 1).name, steps[i - 1][1]); assert.deepEqual([nextTitle(min - 1).min, nextTitle(min - 1).name], [min, name]); }
  });
  assert.equal(titleFor(1e7).name, '盗神');
  assert.equal(nextTitle(100000), undefined);
});

test('每升一级射程多 10%：按 1 级射程算，和“鹰眼”叠乘，盗神再多一级；真的能打到更远的怪', () => {
  for (const [id, u] of Object.entries(UNITS)) for (let lv = 0; lv <= maxLevel(id); lv++) assert.ok(Math.abs(rangeAt(id, lv) - u.range * (1 + 0.1 * lv)) < 1e-9, id);
  assert.ok(Math.abs(rangeAt('thief', FUSED.level) - UNITS.thief.range * 1.5) < 1e-9);
  const g = createGame(1);
  const s = g.state;
  Object.assign(s, { gold: 1e6, popCap: 99 });
  s.hand[0] = 'archer';
  g.build(5, 0);
  const reach = () => { g.update(0.05); return s.towers[5].s.range; };
  const first = reach();
  g.upgrade(5);
  assert.ok(Math.abs(reach() / first - 1.1) < 1e-9);
  g.upgrade(5);
  assert.ok(Math.abs(reach() / first - 1.2) < 1e-9);
  // 站在 1 级够不着、满级够得着的地方
  const shots = (level) => {
    const q = createGame(1);
    Object.assign(q.state, { gold: 1e6, popCap: 99, wave: 1, waveTimer: 99 });
    q.state.plan[0] = { special: [], groups: [['ogre', 1, 1]] };
    q.state.hand[0] = 'archer';
    q.build(5, 0);
    for (let i = 0; i < level; i++) q.upgrade(5);
    q.state.wave = 0; q.state.waveTimer = 0;
    let far = 0;
    for (let t = 0; t < 40; t += 0.05) {
      q.state.waveTimer = Math.max(q.state.waveTimer, t ? 5 : 0);
      q.update(0.05);
      for (const e of q.takeEvents()) if (e.type === 'fire') far = Math.max(far, Math.hypot(e.x - MAPS[FIRST_MAP].pads[5][0], e.z - MAPS[FIRST_MAP].pads[5][1]));
    }
    return far;
  };
  const [low, high] = [shots(0), shots(2)];
  assert.ok(low > 0 && low <= first + 1e-9, `1 级最远打到 ${low}`);
  assert.ok(high > first && high <= first * 1.2 + 1e-9, `满级最远打到 ${high}`);
});

test('蓝卡 100、金卡 300、红卡 500，每次升级和上阵同价；白卡价格不变', () => {
  const price = { white: [40, 60, 130], blue: [100, 100, 100], gold: [300, 300, 300], red: [500, 500, 500] };
  for (const id of UNIT_IDS) {
    const u = UNITS[id];
    if (id === 'thief') { assert.deepEqual([u.cost, ...u.up], [40, 45, 85, 150, 240]); continue; }
    const g = createGame(1);
    Object.assign(g.state, { gold: 1e4, popCap: 99 });
    g.state.hand[0] = id;
    const paid = [];
    let left = 1e4;
    const pay = (r) => { assert.ok(r.ok); paid.push(left - g.state.gold); left = g.state.gold; };
    pay(g.build(5, 0)); pay(g.upgrade(5)); pay(g.upgrade(5));
    assert.deepEqual(paid, price[u.rarity], u.name);
    assert.equal(g.upgradePrice(5), null);
  }
});
