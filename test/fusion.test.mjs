// 红卡融合成隐藏卡：怎么融合、怎么成长、每张卡的被动和主动
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, countSynergies } from '../src/core/game.js';
import { RULES } from '../src/core/config.js';
import { MAPS, pointAt } from '../src/core/maps.js';
import { GROW, HIDDEN_IDS, RARITY, UNITS, UNIT_IDS, describeHidden, fusionOf, grown, isHidden, partnersOf } from '../src/core/units.js';
import { benchUnit } from '../tools/bots.mjs';

const REDS = UNIT_IDS.filter((id) => UNITS[id].rarity === 'red');
const name = (id) => UNITS[id].name;
const MID = 5;
const NEAR = 6;
function put(g, pad, id, level = 2) {
  Object.assign(g.state, { gold: 1e6, popCap: 99 });
  g.state.hand[0] = id;
  assert.ok(g.build(pad, 0).ok, name(id));
  for (let i = 0; i < level; i++) assert.ok(g.upgrade(pad).ok);
}
const run = (g, seconds) => { const list = []; for (let t = 0; t < seconds; t += 0.05) { g.update(0.05); list.push(...g.takeEvents()); } return list; };
// 场上直接站好一张隐藏卡，不刷怪；怪由 foe 放
function arena(id, { kills = 0, pad = MID } = {}) {
  const g = createGame(7);
  g.state.lives = 1e6;
  const [a, b] = UNITS[id].parents;
  put(g, pad, a); put(g, pad + 1, b);
  assert.ok(g.fuse(pad, pad + 1).ok);
  run(g, 1);
  g.state.waveTimer = 1e9;
  g.state.spawns.length = 0;
  g.state.enemies.length = 0;
  g.state.gold = 0;
  const t = g.state.towers[pad];
  assert.equal(t.type, id);
  t.kills = kills;
  t.mana = 0;
  return { g, t, pad };
}
// 在离 t 最近的路上放一个怪，站着不动。ahead：再往前挪一点
function foe(g, t, { type = 'ogre', hp = 1e9, ahead = 0 } = {}) {
  const map = MAPS[g.state.map];
  const [x, z] = map.pads[t.pad];
  const away = (d) => { const p = pointAt(map, 0, d); return Math.hypot(p.x - x, p.z - z); };
  let d = 0.5;
  for (let at = 0.5; at < roadLength(map); at += 0.25) if (away(at) < away(d)) d = at;
  t.cooldown = Math.max(t.cooldown, 0.1); // 先站好再挨打
  g.state.spawns.push({ type, wave: 1, at: 0, d: d + ahead });
  g.update(0.05);
  return Object.assign(g.state.enemies.at(-1), { hp, maxHp: hp, armor: 0, speed: 0 });
}
const roadLength = (map) => map.tracks[0].length;

test('5 张红卡两两融合，正好 10 种隐藏卡，和放的先后没关系；同一种红卡融不了', () => {
  assert.equal(REDS.length, 5);
  assert.equal(HIDDEN_IDS.length, 10);
  const got = new Set();
  for (const a of REDS) for (const b of REDS) {
    const id = fusionOf(a, b);
    assert.equal(id, fusionOf(b, a));
    if (a === b) assert.equal(id, null, name(a)); else got.add(id);
  }
  assert.deepEqual([...got].sort(), [...HIDDEN_IDS].sort());
});

test('隐藏卡刷不出来，也不算进出卡概率', () => {
  assert.ok(!UNIT_IDS.some(isHidden));
  const g = createGame(3, 'hell');
  Object.assign(g.state, { gold: 1e9, popCap: 60, wave: 40, lives: 1e9 });
  assert.ok(!('hidden' in g.odds()));
  for (let i = 0; i < 300; i++) { g.state.gold = 1e9; g.refresh(); assert.ok(g.state.hand.every((id) => !id || UNIT_IDS.includes(id))); }
});

test('两张不同的满级红卡才能融合；不收钱，人口少占 2，空出一个石台，花过的钱都算在新卡上', () => {
  const g = createGame(1);
  put(g, MID, 'king', 1); put(g, NEAR, 'meteor');
  assert.ok(!g.mayFuse(MID).ok && !g.mayFuse(NEAR).ok, '有一张没满级');
  assert.ok(!g.fuse(MID, NEAR).ok);
  put(g, 7, 'meteor');
  assert.ok(!g.fuse(NEAR, 7).ok, '两张一样');
  put(g, 8, 'fox');
  assert.ok(!g.mayFuse(8).ok, '金卡不行');
  assert.ok(!g.mayFuse(9).ok, '空石台');
  assert.ok(g.upgrade(MID).ok);
  assert.deepEqual(partnersOf(g.state.towers, MID), [NEAR, 7]);
  g.state.gold = 77;
  const pop = g.popUsed();
  const spent = g.state.towers[MID].spent + g.state.towers[NEAR].spent;
  assert.ok(g.fuse(MID, NEAR).ok);
  const events = run(g, 1);
  assert.deepEqual(events.filter((e) => e.type === 'fusing' || e.type === 'fuse').map((e) => [e.type, e.unit, e.pad, ...e.from]), [['fusing', 'sunking', MID, NEAR], ['fuse', 'sunking', MID, NEAR]]);
  assert.equal(g.state.towers[MID].type, 'sunking');
  assert.equal(g.state.towers[NEAR], null);
  assert.equal(g.state.gold, 77);
  assert.equal(g.popUsed(), pop - 2);
  assert.equal(g.state.towers[MID].spent, spent);
  assert.equal(g.sellPrice(MID), Math.floor(spent * RULES.refund));
});

test('融合以后两边的羁绊都还在', () => {
  for (const id of HIDDEN_IDS) {
    const count = (ids) => Object.fromEntries(countSynergies(ids).map((s) => [s.tag, s.count]));
    assert.deepEqual(count([id]), count(UNITS[id].parents), name(id));
  }
});

test('隐藏卡不能升级，不能再融合，能移动能卖；场上每种只能有一张', () => {
  const { g } = arena('sunking');
  assert.equal(g.upgradePrice(MID), null);
  g.state.gold = 1e6;
  assert.match(g.upgrade(MID).reason, /隐藏卡/);
  put(g, 10, 'forestlord');
  assert.ok(!g.mayFuse(MID).ok && !partnersOf(g.state.towers, 10).length);
  put(g, 11, 'king'); put(g, 12, 'meteor');
  assert.deepEqual(partnersOf(g.state.towers, 11), [10], '第二张烈日战王融不出来，圣林兽王可以');
  assert.ok(!g.fuse(11, 12).ok);
  assert.ok(g.move(MID, 13).ok);
  assert.equal(g.state.towers[13].type, 'sunking');
  assert.ok(g.sell(13).ok);
  assert.ok(partnersOf(g.state.towers, 11).includes(12), '卖掉以后又能融合了');
});

test('飞过去的时候卖掉一张就不合了，另一张还在；同一种不会同时合出两张', () => {
  const g = createGame(1);
  for (const [pad, id] of [[4, 'king'], [5, 'meteor'], [6, 'king'], [7, 'meteor']]) put(g, pad, id);
  assert.ok(g.fuse(4, 5).ok);
  assert.ok(!g.fuse(6, 7).ok && !g.mayFuse(6).ok, '正在合一张，不能再合一张一样的');
  assert.ok(!g.mayFuse(4).ok, '正在融合');
  assert.ok(g.sell(5).ok);
  const events = run(g, 1);
  assert.ok(!events.some((e) => e.type === 'fuse'));
  assert.equal(g.state.towers[4].type, 'king');
  assert.ok(g.fuse(4, 7).ok, '没合成就还能再合');
  run(g, 1);
  assert.equal(g.state.towers.filter((t) => t?.type === 'sunking').length, 1);
});

test('成长：每打倒 1 个主动伤害 +1%，不封顶；每 50 个多一层，层数有上限；说明里写的就是现在的数值', () => {
  assert.deepEqual(GROW, { each: 1, every: 50 });
  for (const id of HIDDEN_IDS) {
    const { active } = UNITS[id];
    const [start, step, most] = active.n;
    assert.equal(grown(active, 0).v, active.v[0]);
    assert.equal(grown(active, 100).v, active.v[0] * 2);
    assert.equal(grown(active, 1000).v, active.v[0] * 11);
    assert.deepEqual([49, 50, 50 * most, 50 * most + 500].map((k) => grown(active, k).layers), [0, 1, most, most]);
    assert.ok(Math.abs(grown(active, 1e4).n - (start + step * most)) < 1e-9);
    for (const kills of [0, 50, 137, 5000]) {
      const [passive, skill] = describeHidden(id, kills);
      const now = grown(active, kills);
      assert.ok(skill.words.includes(`${now.v}%`) && !/[{}]|NaN|undefined/.test(skill.words + passive.words), skill.words);
      if (/\{n\}/.test(active.desc)) assert.ok(skill.words.includes(String(now.n)), skill.words);
    }
  }
});

test('自己打倒的怪才算数，到 50 个提醒一次，升满层以后不再提醒', () => {
  const { g, t } = arena('stormlion', { kills: 48 });
  foe(g, t, { hp: 1 });
  let events = run(g, 2.5);
  assert.equal(t.kills, 49);
  assert.ok(!events.some((e) => e.type === 'grow'));
  foe(g, t, { hp: 1 });
  events = run(g, 2.5);
  assert.equal(t.kills, 50);
  assert.deepEqual(events.filter((e) => e.type === 'grow').map((e) => [e.pad, e.unit, e.kills]), [[MID, 'stormlion', 50]]);
  t.kills = 50 * UNITS.stormlion.active.n[2] + 49;
  foe(g, t, { hp: 1 });
  assert.ok(!run(g, 2.5).some((e) => e.type === 'grow'));
});

// 每张卡站着打一会儿，看被动有没有生效
const PASSIVE = {
  frosthunt(g, t) {
    const e = foe(g, t);
    e.steady = true; // 减速不了的怪打不出加成
    run(g, 3);
    const plain = 1e9 - e.hp;
    const o = foe(g, t);
    e.d = 0.1; e.hp = e.maxHp;
    t.cooldown = 0;
    run(g, 3);
    assert.ok(o.slowT > 0 && 1e9 - o.hp > plain * 1.25, `${plain} ${1e9 - o.hp}`);
  },
  sunfire(g, t) {
    const [a, b] = [foe(g, t), foe(g, t, { ahead: 0.5 })];
    run(g, 2.5);
    assert.ok(a.burnT > 0 && b.burnT > 0 && b.hp < 1e9);
  },
  stormclaw(g, t) {
    const list = [0, 0.4, 0.8, -0.4].map((ahead) => foe(g, t, { ahead }));
    const events = run(g, 2);
    assert.ok(events.some((e) => e.type === 'chain') && list.every((e) => e.hp < 1e9));
  },
  wildcall(g, t) {
    put(g, NEAR, 'archer', 0);
    g.update(0.05);
    const near = g.state.towers[NEAR].s.haste;
    g.state.towers[t.pad] = null;
    g.sell(12); put(g, 12, 'thief', 0);
    g.update(0.05);
    assert.ok(near >= g.state.towers[NEAR].s.haste + 0.24, `${near} ${g.state.towers[NEAR].s.haste}`);
  },
  twinflame(g, t) {
    const e = foe(g, t);
    const looks = run(g, 4).filter((o) => o.type === 'fire' && o.look !== 'none').map((o) => o.look);
    assert.ok(looks.length > 2 && looks.every((l, i) => !i || l !== looks[i - 1]) && looks.every((l) => ['ice', 'fire'].includes(l)), looks.join());
    assert.ok(e.markT > 0 && Math.abs(e.markK - 0.4) < 1e-9);
  },
  frostbolt(g, t) {
    const e = foe(g, t);
    let frozen = 0;
    for (let i = 0; i < 400; i++) { g.update(0.05); if (e.freezeT > 0) frozen += 1; }
    assert.ok(frozen > 0);
  },
  rimebark(g, t) {
    const e = foe(g, t);
    run(g, 2);
    assert.ok(e.slowT > 0 && Math.abs(e.breakK - 30) < 1e-9 && e.breakT > 0);
  },
  starfall(g, t) {
    foe(g, t);
    const events = run(g, 8);
    const [shots, stars] = ['fire', 'blast'].map((type) => events.filter((o) => o.type === type && (type === 'fire' || o.look === 'meteor')).length);
    assert.ok(stars >= 1 && Math.abs(stars - shots / 5) <= 1.2, `${shots} ${stars}`);
  },
  wildfire(g, t) {
    const b = foe(g, t, { ahead: 0.6 });
    const a = foe(g, t, { hp: 1 });
    a.burnT = 3;
    const events = run(g, 2);
    assert.ok(a.dead && events.some((o) => o.type === 'blast' && o.look === 'fire') && b.burnT > 0);
  },
  thunderseed(g, t) {
    const e = foe(g, t);
    const events = run(g, 5);
    assert.ok(events.some((o) => o.type === 'seed') && events.some((o) => o.type === 'blast' && o.look === 'zap') && e.hp < 1e9);
  },
};
test('十个被动都起作用', () => {
  for (const id of HIDDEN_IDS) {
    const { g, t } = arena(id);
    t.mana = -1e9; // 先不放技能
    PASSIVE[UNITS[id].passive.id](g, t);
  }
});

// 放一次技能，数一数放了几下。n：打倒 0 个和层数加满时各该有几下
const CASTS = {
  dragoon: (events) => events.filter((e) => e.type === 'charge').length,
  sunfall: (events) => events.find((e) => e.type === 'blast' && e.look === 'sunfall').radius,
  blink: (events) => events.filter((e) => e.type === 'blink').length,
  stampede: (events, seen) => seen.herds.size / seen.routes,
  twinbreath: (events) => { const wide = events.filter((e) => e.type === 'line').map((e) => [e.look, e.wide]); assert.deepEqual(wide.map(([l]) => l), ['breath', 'flame']); return wide[0][1]; },
  blizzard: (events, seen) => seen.longest.blizzard,
  icethorns: (events, seen) => seen.thorns.size,
  starstorm: (events) => events.filter((e) => e.type === 'blast' && e.look === 'starfall').length,
  volcano: (events) => events.filter((e) => e.type === 'blast' && e.look === 'lava').length,
  vinebind: (events) => events.filter((e) => e.type === 'bind' && e.first).length,
};
test('十个主动都放得出来：下数和说明一致，伤害随打倒数涨，层数加满后更多', () => {
  for (const id of HIDDEN_IDS) {
    const { active } = UNITS[id];
    const cast = (kills) => {
      const { g, t } = arena(id, { kills });
      t.cooldown = 1e9; // 只看技能的伤害
      const list = Array.from({ length: 14 }, (_, i) => foe(g, t, { ahead: (i - 7) * 0.45 }));
      t.mana = 100;
      const seen = { herds: new Set(), thorns: new Set(), longest: {}, routes: MAPS[g.state.map].routes.length };
      const events = [];
      for (let s = 0; s < 11; s += 0.05) {
        g.update(0.05);
        t.mana = -1e9;
        for (const h of g.state.herds) seen.herds.add(h.id);
        for (const z of g.state.zones) { if (z.look === 'icethorn') seen.thorns.add(z); seen.longest[z.look] = z.time; }
        events.push(...g.takeEvents());
      }
      const [first] = events.filter((e) => e.type === 'cast');
      assert.ok(first?.unit === id && events.filter((e) => e.type === 'cast').length === 1, name(id));
      return { n: CASTS[active.id](events, seen), hurt: list.reduce((sum, e) => sum + 1e9 - e.hp, 0) };
    };
    const [fresh, wise] = [cast(0), cast(GROW.every * active.n[2])];
    const splash = active.id === 'sunfall' ? fresh.n / active.n[0] : 1;
    assert.ok(Math.abs(fresh.n - active.n[0] * splash) < 1e-6, `${active.name} ${fresh.n}`);
    assert.ok(Math.abs(wise.n - (active.n[0] + active.n[1] * active.n[2]) * splash) < 1e-6, `${active.name} 加满 ${wise.n}`);
    assert.ok(fresh.hurt > 0 && wise.hurt > fresh.hurt * (1 + GROW.every * active.n[2] / 100) * 0.8, `${active.name} ${fresh.hurt} → ${wise.hurt}`);
  }
});

test('兽群把怪往传送门撞退，每个怪只撞一次；藤蔓和冰都能定住怪', () => {
  const { g, t } = arena('beastlord');
  t.cooldown = 1e9;
  const e = foe(g, t);
  const was = e.d;
  t.mana = 100;
  g.update(0.05);
  t.mana = -1e9;
  const events = run(g, 9);
  assert.ok(e.d < was, `${was} → ${e.d}`);
  assert.equal(events.filter((o) => o.type === 'trample').length, UNITS.beastlord.active.n[0]);
  assert.equal(g.state.herds.length, 0);
  const vine = arena('thunderstag');
  vine.t.cooldown = 1e9;
  const o = foe(vine.g, vine.t, { type: 'grunt' });
  vine.t.mana = 100;
  run(vine.g, 0.3);
  assert.ok(o.freezeT > 2 && o.held === 'vine');
});

test('刚融合出来不比那两张红卡弱，也不强太多；打倒 150 个以后明显更强', () => {
  for (const id of HIDDEN_IDS) {
    const both = benchUnit(id, 0, { pair: true }).own;
    const [fresh, wise] = [0, 150].map((kills) => benchUnit(id, 0, { kills }).own / both);
    assert.ok(fresh >= 0.9 && fresh <= 1.8, `${name(id)} 刚融合 ${fresh.toFixed(2)} 倍`);
    assert.ok(wise >= fresh * 1.25, `${name(id)} ${fresh.toFixed(2)} → ${wise.toFixed(2)} 倍`);
  }
  assert.equal(RARITY.hidden.pop, RARITY.red.pop * 2 - 2);
});
