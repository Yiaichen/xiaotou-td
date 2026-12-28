// 对局规则。不依赖画面和平台：画面读 state、消费 events，操作走返回的方法。
import { STEP, RULES, ODDS, ENEMIES, SPECIALS, TRAITS, MODES, lastWaveOf, waveBeyond } from './config.js';
import { HONOR_CARDS, HONOR_CHANCE, INTEREST_CAP, QUALITIES, RELICS, canLearn, isStrong } from './relics.js';
import { FIRST_MAP, MAPS, pointAt } from './maps.js';
import { UNITS, UNIT_IDS, SYNERGIES, THRESHOLDS, FUSED, GROW, HONOR, fusedOf, grown, maxLevel, rangeAt, atLimit, isHonor, isHidden, isRipe, fusionOf, partnersOf, saintsIn } from './units.js';
import { ACTIVES, AURAS, PASSIVES } from './skills.js';

export const MANA = 100;
const SAVE = 1; // 存档格式的版本。改了存档里的内容就加 1，旧存档不再接着打，只把成绩记下来
const SHOT_SPEED = 7.5;
const MELEE = ['slash', 'lance', 'claw']; // 不飞弹体，出手就打中
const MERGE = 0.8; // 融合时先飞过去再合成，要几秒
const HERD = { speed: 9, reach: 0.55, push: 1 }; // 兽群：每秒跑多远、多近算撞上、撞退多远
const MOST = 0.4; // 一帧最多往前算几秒。4 倍速、一秒 10 帧时刚好够，再慢就让对局跟着慢，不越欠越多
const HOP = 0.4; // 移动时跳过去要几秒，落地才出手
const AHEAD = 6; // 无尽模式总是提前排好几波，界面要预告
const TROPHY_EVERY = 40; // 战利品墙：每打倒几个怪算一次
const TIP = { every: 10, gold: 20 }; // 拾金：每打倒几个怪给多少
const SECOND_LIFE = 20; // 东山再起：恢复到多少生命
const RARITIES = ['white', 'blue', 'gold', 'red'];

export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.at = () => a; // 抽到哪了，存档要用
  next.jump = (to) => { a = to >>> 0; };
  return next;
}

const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const ok = (extra) => ({ ok: true, ...extra });
const fail = (reason, more) => ({ ok: false, reason, ...more }); // more：need 缺 gold 还是 pop，lack 缺多少，界面靠它指给玩家看

// 羁绊：同名单位只算一个。隐藏卡顶替融合进去的两个，两边的阵营和职业都算
export function countSynergies(ids) {
  const counts = {};
  for (const id of new Set(ids)) {
    for (const tag of [...UNITS[id].factions, ...UNITS[id].roles]) counts[tag] = (counts[tag] || 0) + 1;
  }
  return Object.keys(SYNERGIES).filter((tag) => counts[tag])
    .map((tag) => ({ tag, count: counts[tag], tier: THRESHOLDS.filter((n) => counts[tag] >= n).length }))
    .sort((a, b) => b.tier - a.tier || b.count - a.count);
}

// 一局的波次：plan 是 [{ groups, special, trait }]，reach(n) 保证至少排到第 n 波（无尽模式边打边往后排）。
// 特殊怪每组打乱顺序依次出场，抽完再从全部里随机。
// 无尽模式每波都有一个特性，8 种轮一遍再重新打乱，连着两波不会一样；特殊关出的就是带这个特性的特殊怪
export function createPlan(mode, seed) {
  const rng = makeRng(seed ^ 0x51f15e);
  const shuffle = (list) => { const from = [...list]; const out = []; while (from.length) out.push(...from.splice(Math.floor(rng() * from.length), 1)); return out; };
  const { waves, specials, traits } = MODES[mode];
  let queue = specials.flatMap(shuffle);
  let last = null;
  const plan = [];
  const add = () => {
    const i = plan.length;
    const groups = waves[i] || waveBeyond(i + 1, i + 1 - waves.length);
    const count = groups.filter((q) => q === 'special').length;
    const need = traits ? 1 : count;
    if (queue.length < need) do queue = shuffle(specials.flat()); while (traits && queue[0] === last);
    const drawn = queue.splice(0, need);
    const special = drawn.slice(0, count);
    last = drawn[0];
    let n = 0;
    plan.push({
      special,
      trait: traits ? drawn[0] : null,
      groups: groups.map((q) => {
        if (q !== 'special') return q;
        const type = special[n++];
        const { count: base, gap } = SPECIALS[type];
        const more = 1 + Math.min(i - 2, 14) * 0.13; // 越往后越多，到第 17 波为止
        return [type, Math.max(1, Math.round(base * more / (count > 1 ? 1.4 : 1))), gap / Math.min(1.7, more)];
      }),
    });
  };
  return { plan, reach(wave) { while (plan.length < Math.min(wave, lastWaveOf(mode))) add(); } };
}
export function planWaves(mode, seed, waves = MODES[mode].waves.length) {
  const { plan, reach } = createPlan(mode, seed);
  reach(waves);
  return plan;
}

// 存档里的东西现在还认不认得：以后改了单位、怪物、地图，旧存档可能对不上
function fits({ v, mode, map, state: s }) {
  const known = (table, ids) => ids.every((id) => Object.hasOwn(table, id));
  return v === SAVE && known(MODES, [mode]) && known(MAPS, [map]) && ['play', 'relic'].includes(s.phase)
    && [s.gold, s.stolen, s.kills, s.lives, s.wave, s.waveTimer, s.time, s.popCap].every(Number.isFinite) && s.lives > 0
    && s.towers.length === MAPS[map].pads.length && s.towers.every((t, pad) => !t || (known(UNITS, [t.type]) && t.pad === pad && t.level < UNITS[t.type].power.length))
    && known(UNITS, s.hand) && s.hand.length === RULES.handSize && known(ENEMIES, [...s.enemies, ...s.spawns].map((e) => e.type)) && known(RELICS, [...Object.keys(s.relics), ...(s.relicOffer || [])]);
}
// 把 save() 存下的文字变回能接着打的一局，读不出来就是 null
export function loadGame(text) {
  try {
    const saved = JSON.parse(text);
    return fits(saved) ? createGame(saved.seed, saved.mode, saved.map, saved) : null;
  } catch { return null; }
}

export function createGame(seed = 1, mode = 'easy', mapId = FIRST_MAP, saved = null) {
  const map = MAPS[mapId];
  const rng = makeRng(seed);
  const { plan, reach } = createPlan(mode, seed);
  const lastWave = lastWaveOf(mode); // 无尽模式是 Infinity
  const { length: written } = MODES[mode].waves;
  reach(written);
  let nextId = 1;
  let acc = 0;
  let dirty = true;
  let tasks = []; // 延时执行的技能效果
  let fusing = false; // 三个盗圣正在合成
  let events = [];

  const state = {
    phase: 'play', // play | relic | won | lost
    mode, // easy | hard | hell（无尽模式）
    map: mapId, // 在哪张地图上打，见 maps.js
    plan, // 每一波出什么怪。无尽模式边打边往后加，总比当前多排几波
    time: 0,
    gold: RULES.startGold,
    stolen: 0,
    kills: 0,
    damage: {}, // 每种卡一共打了多少伤害：单位 id → 数值。同名的算在一起，卖掉也保留
    lives: RULES.lives,
    wave: 0, // 已经开始的波数
    waveTimer: RULES.firstWaveDelay,
    popCap: RULES.popStart,
    popBought: 0,
    hand: [], // 单位 id。卡牌不消耗，刷新才换
    refreshes: 0, // 整局花钱刷新过几次（含第一次免费）
    freeRefreshes: 0, // 宝箱送的免费刷新，用掉不会让价格变贵
    moves: 0, // 整局移动过几次单位
    towers: map.pads.map(() => null),
    synergies: [],
    enemies: [],
    shots: [],
    drops: [], // 正在落下的火球、陨石
    zones: [], // 地面持续伤害
    herds: [], // 正从宝库往传送门跑的兽群
    spawns: [],
    buffs: { dmg: { k: 0, t: 0 } },
    relics: {},
    relicOffer: null,
    relicRerolls: 0, // 这次开宝箱还能换几批
    relicTaken: 0, // 打完特殊怪送的开过几个
    relicBought: false, // 正在开的这个是不是花钱买的
    chestsBought: 0, // 整局买过几个宝箱
    coldT: 0, // 寒潮：离下次冰冻还有几秒
    lockWave: 0, // 大铁锁：最近一次用掉是第几波
    comebacks: 0, // 东山再起用掉了几次
  };
  let hush = false; // 正在冲关：画面跟不上，只报要紧的事
  const emit = (type, data) => { if (!hush || ['end', 'relic', 'fuse'].includes(type)) events.push({ type, ...data }); };
  const relic = (id) => state.relics[id] || 0;
  // 拿到的卡给某一项一共加多少。kind：add 是全队的，own 是盗亦有道自己的
  const bonus = (stat, kind = 'add') => Object.keys(state.relics).reduce((n, id) => n + (RELICS[id][kind]?.[stat] || 0) * relic(id), 0);
  const at = (t) => ({ x: map.pads[t.pad][0], z: map.pads[t.pad][1] });
  const togo = (e) => map.tracks[e.route].length - e.d; // 离宝库还有多远
  const nearest = (a, b) => togo(a) - togo(b);
  const units = () => state.towers.filter(Boolean);
  const valueOf = (t, skill) => (skill ? skill.v[Math.min(t.level, skill.v.length - 1)] : 0);
  const talentOf = (t) => PASSIVES[UNITS[t.type].passive?.id]; // 被动技能的实现
  const talentValue = (t) => valueOf(t, UNITS[t.type].passive);

  // ---- 塔卡 ----
  // 现在各品质的出卡概率（百分比）：[白, 蓝, 金, 红]
  function odds() {
    const progress = Math.min(ODDS[ODDS.length - 1][0], state.wave + state.popBought * RULES.oddsPerPop);
    const next = Math.max(1, ODDS.findIndex(([from]) => from >= progress));
    const [a, b] = [ODDS[next - 1], ODDS[next]];
    const k = (progress - a[0]) / (b[0] - a[0]);
    const row = a.slice(1).map((v, i) => v + (b[i + 1] - v) * k);
    const weights = relic('luck') ? [row[0] * 0.6, row[1], row[2] * 1.5 + 4, row[3] * 1.8 + 3] : row;
    const sum = weights.reduce((x, y) => x + y, 0);
    return weights.map((v) => (v / sum) * 100);
  }
  function drawCard(taken) {
    const weights = odds();
    let r = rng() * 100;
    let rank = Math.max(0, weights.findIndex((w) => (r -= w) < 0));
    const left = () => UNIT_IDS.filter((id) => UNITS[id].rarity === RARITIES[rank] && !taken.includes(id));
    while (rank > 0 && !left().length) rank -= 1; // 红卡只有 5 张，一手里抽完了就往下一档抽
    const list = left();
    return list[Math.floor(rng() * list.length)];
  }
  function dealHand(hand = []) {
    while (hand.length < RULES.handSize) hand.push(drawCard(hand));
    state.hand = hand;
  }
  // 开局第一手一定有小偷，放在随机位置；其余 5 张全随机
  dealHand([RULES.firstHand]);
  const seat = Math.floor(rng() * RULES.handSize);
  [state.hand[0], state.hand[seat]] = [state.hand[seat], state.hand[0]];

  // ---- 属性 ----
  function synergy(tag) {
    const s = state.synergies.find((o) => o.tag === tag);
    return s && s.tier ? SYNERGIES[tag].v[s.tier - 1] : 0;
  }

  function compute() {
    dirty = false;
    state.synergies = countSynergies(units().map((t) => t.type));
    const auraK = 1 + synergy('support') / 100;
    const team = Object.fromEntries(['atk', 'haste', 'range', 'crit', 'critDamage', 'splash', 'mana', 'discount'].map((stat) => [stat, bonus(stat)]));
    const own = Object.fromEntries(['atk', 'haste', 'range'].map((stat) => [stat, bonus(stat, 'own')]));
    const teamAtk = team.atk + (state.towers.some(isHonor) ? HONOR.team : 0)
      + 4 * relic('team') * state.synergies.filter((s) => s.tier).length
      + 3 * relic('space') * Math.floor(state.towers.filter((t) => !t).length / 2)
      + 3 * relic('trophy') * Math.floor(state.kills / TROPHY_EVERY);
    for (const t of units()) {
      const def = UNITS[t.type];
      const best = {}; // 同名光环只取最高的一个
      for (const o of units()) {
        const stat = AURAS[UNITS[o.type].passive?.id];
        if (!stat || o === t || dist2(at(o), at(t)) > RULES.auraRadius ** 2) continue;
        best[stat] = Math.max(best[stat] || 0, talentValue(o) * auraK);
      }
      const pct = (...list) => 1 + list.reduce((a, b) => a + (b || 0), 0) / 100;
      const mine = isHonor(t) ? own : {}; // 专属卡在别的加成上面再乘，写多少就是多少
      t.s = {
        atk: def.dmg * def.power[t.level] * pct(best.atk, synergy('kingdom'), teamAtk, def.pop <= 2 ? 35 * relic('plain') : 0, isStrong(t.type) ? 25 * relic('elite') : 0) * pct(mine.atk),
        haste: pct(best.haste, team.haste) * pct(mine.haste),
        range: rangeAt(t.type, t.level) * pct(team.range) * pct(mine.range),
        crit: (RULES.critChance + (best.crit || 0) + team.crit + (def.roles.includes('archer') ? synergy('archer') : 0)) / 100,
        critDamage: RULES.critDamage + (synergy('assassin') + team.critDamage) / 100,
        splash: pct(synergy('gunner'), team.splash),
        mana: pct(synergy('mage'), team.mana),
        discount: Math.min(0.6, ((best.discount || 0) + team.discount) / 100),
      };
    }
  }
  const refreshStats = () => { if (dirty) compute(); };

  // ---- 查询 ----
  const popUsed = () => units().reduce((n, t) => n + UNITS[t.type].pop, 0);
  const popPrice = () => (RULES.popStart + state.popBought >= MODES[mode].popMax ? null : Math.round(RULES.popStep * (state.popBought + 1) * (relic('cheapPop') ? 0.7 : 1)));
  const paidRefresh = () => RULES.refreshStep * state.refreshes * (relic('cheapRefresh') ? 0.5 : 1); // 第一次是 0
  const refreshPrice = () => (state.freeRefreshes ? 0 : paidRefresh());
  const sellPrice = (pad) => (state.towers[pad] ? Math.floor(state.towers[pad].spent * (relic('refund') ? 0.9 : RULES.refund)) : 0);
  function upgradePrice(pad) {
    refreshStats();
    const t = state.towers[pad];
    if (!t || t.level >= maxLevel(t.type)) return null;
    return Math.round(UNITS[t.type].up[t.level] * (1 - t.s.discount));
  }

  // ---- 操作 ----
  const playing = () => state.phase === 'play';
  const poor = (cost) => fail('金币不够', { need: 'gold', lack: Math.ceil(cost - state.gold) });
  function pay(amount) {
    if (state.gold < amount) return false;
    state.gold -= amount;
    return true;
  }

  function levelUp(pad, price) {
    const t = state.towers[pad];
    t.level += 1;
    t.spent += price;
    dirty = true;
    emit('upgrade', { pad, unit: t.type, level: t.level, top: t.level >= maxLevel(t.type) });
    tryFuse();
  }

  // 小偷的两次自动合成。main 留在原地变身，rest 的石台空出来
  function recipe() {
    const saints = saintsIn(state.towers).sort((a, b) => (b.dealt || 0) - (a.dealt || 0)); // 打得最多的排前面
    const god = state.wave > HONOR.after && state.towers.find((t) => t && t.type === FUSED.id && t.level === FUSED.level);
    if (god && saints.length >= HONOR.saints) return { main: god, rest: saints.slice(0, HONOR.saints), level: HONOR.level }; // 盗亦有道
    if (relic('fusion') && saints.length >= FUSED.need) return { main: saints[0], rest: saints.slice(1, FUSED.need), level: FUSED.level }; // 三圣归一：盗神
    return null;
  }
  // 凑齐了就合。中间留一点时间给画面，这时卖掉一个就不合了
  function tryFuse() {
    const found = !fusing && recipe();
    if (!found) return;
    fusing = true;
    emit('fusing', { pad: found.main.pad, from: found.rest.map((t) => t.pad), level: found.level });
    later(MERGE, () => {
      fusing = false;
      const group = recipe();
      if (!group) return;
      const { main, rest, level } = group;
      for (const t of rest) {
        main.spent += t.spent;
        main.dealt = (main.dealt || 0) + (t.dealt || 0);
        state.towers[t.pad] = null;
      }
      main.level = level;
      dirty = true;
      refreshStats();
      emit('fuse', { pad: main.pad, from: rest.map((t) => t.pad), unit: main.type, level });
    });
  }

  // 两张不同的满级红卡融合成隐藏卡，站在 pad 上，other 腾出来。飞过去的时候卖掉或移走一个就不合了
  function mayFuse(pad) {
    if (!playing()) return fail('现在不能融合');
    const t = state.towers[pad];
    if (!t) return fail('这里没有单位');
    if (t.merging) return fail('正在融合');
    if (!isRipe(t)) return fail('满级的红卡才能融合');
    return partnersOf(state.towers, pad).length ? ok() : fail(state.towers.some((o) => isRipe(o) && o.type !== t.type) ? '这种隐藏卡场上已经有了' : '还缺一张不同的满级红卡');
  }
  function fuse(pad, other) {
    const may = mayFuse(pad);
    if (!may.ok) return may;
    if (!partnersOf(state.towers, pad).includes(other)) return fail('这两张不能融合');
    const [a, b] = [state.towers[pad], state.towers[other]];
    const type = fusionOf(a.type, b.type);
    a.merging = b.merging = type;
    emit('fusing', { pad, from: [other], unit: type });
    later(MERGE, () => {
      a.merging = b.merging = null;
      if (state.towers[pad] !== a || state.towers[other] !== b) return;
      const before = tiers();
      state.towers[other] = null;
      state.towers[pad] = {
        ...newTower(type, pad, a.spent + b.spent), mana: Math.max(a.mana, b.mana), moveAt: a.moveAt,
      };
      compute();
      emit('fuse', { pad, from: [other], unit: type, level: 0 });
      announceTiers(before);
    });
    return ok({ unit: type });
  }
  const tiers = () => new Map(state.synergies.map((s) => [s.tag, s.tier]));
  const announceTiers = (before) => { for (const s of state.synergies) if (s.tier > (before.get(s.tag) || 0)) emit('synergy', { tag: s.tag, tier: s.tier }); };
  const newTower = (type, pad, spent) => ({
    type, pad, level: 0, spent, cooldown: 0.25, mana: 0, count: 0, stack: 0, focus: 0, kills: 0, s: null, moveAt: 0, // moveAt：到这个时刻才能再移动；kills：自己打倒了几个
  });

  function build(pad, slot) {
    if (!playing()) return fail('现在不能上阵');
    const type = state.hand[slot];
    if (!type) return fail('没有这张卡');
    const def = UNITS[type];
    const old = state.towers[pad];
    if (old && old.type === type) return upgrade(pad); // 同名卡点到自己身上就是升级，价格一样
    if (old) return fail('这里有单位了，先卖出再放');
    if (atLimit(state.towers, type)) return fail(`${def.name}最多上 ${def.limit} 个`);
    if (popUsed() + def.pop > state.popCap) return fail(`人口不够，${def.name}要占 ${def.pop} 人口`, { need: 'pop' });
    if (!pay(def.cost)) return poor(def.cost);
    state.towers[pad] = newTower(type, pad, def.cost);
    const before = tiers();
    compute();
    emit('build', { pad, unit: type, rarity: def.rarity });
    announceTiers(before);
    return ok({ action: 'build' });
  }

  function upgrade(pad) {
    if (!playing()) return fail('现在不能升级');
    if (!state.towers[pad]) return fail('先选一张卡');
    const price = upgradePrice(pad);
    if (price === null) return fail(isHidden(state.towers[pad].type) ? '隐藏卡不用升级，打倒怪就会变强' : '已经满级');
    if (!pay(price)) return poor(price);
    levelUp(pad, price);
    return ok({ action: 'upgrade' });
  }

  function sell(pad) {
    if (!playing()) return fail('现在不能卖出');
    if (!state.towers[pad]) return fail('这里没有单位');
    state.gold += sellPrice(pad);
    state.towers[pad] = null;
    dirty = true;
    refreshStats();
    emit('sell', { pad });
    return ok();
  }

  // 移动：只能移到空石台，等级、蓝量、伤害都带着走。同一个单位隔 RULES.moveEvery 秒才能再移一次
  const moveWait = (pad) => Math.max(0, Math.ceil((state.towers[pad]?.moveAt || 0) - state.time - 1e-6));
  function mayMove(pad) {
    if (!playing()) return fail('现在不能移动');
    if (!state.towers[pad]) return fail('这里没有单位');
    if (state.towers[pad].merging) return fail('正在融合');
    if (moveWait(pad)) return fail(`刚移动过，${moveWait(pad)} 秒后才能再移`);
    if (state.towers.every(Boolean)) return fail('没有空石台了');
    return ok();
  }
  function move(from, to) {
    const may = mayMove(from);
    if (!may.ok) return may;
    if (!(to in state.towers) || state.towers[to]) return fail('只能移到空石台上');
    const t = state.towers[from];
    state.towers[from] = null;
    state.towers[to] = t;
    Object.assign(t, { pad: to, moveAt: state.time + RULES.moveEvery, cooldown: Math.max(t.cooldown, HOP) });
    state.moves += 1;
    compute(); // 光环按新位置重新算
    emit('move', { pad: to, from, unit: t.type });
    return ok();
  }

  function refresh() {
    if (!playing()) return fail('现在不能刷新');
    if (!pay(refreshPrice())) return poor(refreshPrice());
    if (state.freeRefreshes && paidRefresh()) state.freeRefreshes -= 1; else state.refreshes += 1; // 开局那次本来就免费，先用它
    dealHand();
    emit('refresh', {});
    return ok();
  }

  function buyPop() {
    if (!playing()) return fail('现在不能扩充人口');
    const price = popPrice();
    if (price === null) return fail('人口已到上限');
    if (!pay(price)) return poor(price);
    state.popBought += 1;
    state.popCap += 1;
    emit('pop', {});
    return ok();
  }

  const chestPrice = () => RULES.chestPrice * 2 ** state.chestsBought;
  function buyChest() {
    if (!playing()) return fail('现在不能买宝箱');
    const price = chestPrice();
    if (!pay(price)) return poor(price);
    state.chestsBought += 1;
    offerRelics(true);
    return ok();
  }

  // 抽一张效果卡：先按固定的概率抽质量，再在这一档里随机。拿满的、现在用不上的不出
  function drawRelic(taken) {
    const useful = (id) => !taken.includes(id) && relic(id) < (RELICS[id].stack || 1) && (RELICS[id].when?.(state) ?? true) && (id !== 'cheapPop' || popPrice() !== null);
    const any = (ids) => {
      let r = rng() * ids.reduce((n, id) => n + (RELICS[id].often || 1), 0);
      return ids.find((id) => (r -= RELICS[id].often || 1) < 0) ?? ids.at(-1);
    };
    const own = HONOR_CARDS.filter(useful); // 盗亦有道在场才有
    if (own.length && rng() * 100 < HONOR_CHANCE) return any(own);
    const ranks = Object.keys(QUALITIES);
    let r = rng() * ranks.reduce((n, q) => n + QUALITIES[q].weight, 0);
    const rank = Math.max(0, ranks.findIndex((q) => (r -= QUALITIES[q].weight) < 0));
    // 这一档拿光了就往下一档找，再没有才往上找
    for (const q of [...ranks.slice(0, rank + 1).reverse(), ...ranks.slice(rank + 1)]) {
      const list = Object.keys(RELICS).filter((id) => RELICS[id].quality === q && !RELICS[id].own && useful(id));
      if (list.length) return any(list);
    }
    return null;
  }
  function drawRelics(skip = []) {
    const out = [];
    while (out.length < 3) out.push(drawRelic([...skip, ...out]));
    return out;
  }
  const bestOf = (ids) => Math.max(...ids.map((id) => Object.keys(QUALITIES).indexOf(RELICS[id].quality))); // 最好的一张是第几档，0 是白
  function offerRelics(bought = false) {
    state.relicOffer = drawRelics();
    state.relicBought = bought;
    state.relicRerolls = bought ? 0 : RULES.relicRerolls;
    state.phase = 'relic';
    emit('relicOffer', { best: bestOf(state.relicOffer), bought });
  }
  // 三个都不想要就换一批，换出来的和刚才的不重复
  function rerollRelics() {
    if (state.phase !== 'relic') return fail('现在没有宝箱');
    if (!state.relicRerolls) return fail(state.relicBought ? '买来的宝箱不能换' : '这次已经换过了');
    state.relicRerolls -= 1;
    state.relicOffer = drawRelics(state.relicOffer);
    emit('relicReroll', { best: bestOf(state.relicOffer) });
    return ok();
  }
  // 随机几个没满级的单位免费升一级
  function teach(count) {
    const list = units().filter(canLearn);
    for (let n = Math.min(count, list.length); n > 0; n--) levelUp(list.splice(Math.floor(rng() * list.length), 1)[0].pad, 0);
  }
  // 拿到时立刻生效的，其余的在用到的地方看 relic(id)
  const ON_TAKE = {
    snack() { state.popCap += 1; },
    popPlus() { state.popCap += 2; },
    army() { state.popCap += 4; },
    legion() { state.popCap += 8; },
    repair() { state.lives += 5; },
    purse() { state.gold += RELICS.purse.v(state); },
    treasure() { state.gold += RELICS.treasure.v(state); },
    mentor: () => teach(2),
    drill: () => teach(Infinity),
    freeRefresh() { state.freeRefreshes += 2; },
    cold() { state.coldT = 8; }, // 第一次等怪出来得差不多了再冻
    fusion: () => tryFuse(),
  };

  function pickRelic(index) {
    if (state.phase !== 'relic' || !state.relicOffer[index]) return fail('现在没有宝箱');
    const id = state.relicOffer[index];
    state.relics[id] = relic(id) + 1;
    if (!state.relicBought) state.relicTaken += 1; // 买的不占送的那一次
    ON_TAKE[id]?.();
    state.relicOffer = null;
    state.phase = 'play';
    dirty = true;
    emit('relic', { id, index });
    return ok({ id });
  }

  // ---- 战斗接口（给 skills.js 用）----
  const alive = () => state.enemies.filter((e) => !e.dead);
  const around = (p, radius) => state.enemies.filter((e) => !e.dead && dist2(e, p) <= radius * radius);
  const inRange = (t) => around(at(t), t.s.range);
  const later = (delay, run) => tasks.push({ at: state.time + delay, run });
  const chilled = (e) => e.slowT > 0 || e.freezeT > 0;

  function earn(base, kind) {
    const k = 1 + synergy('thief') / 100 + (kind === 'kill' ? 0.4 * relic('bounty') : 0);
    const gold = Math.round(base * k);
    state.gold += gold;
    return gold;
  }
  function steal(t, e, base) {
    const twice = rng() < 0.25 * relic('steal');
    const gold = earn((base + relic('extraCoin')) * (twice ? 2 : 1) * (relic('goldrain') ? 2 : 1) * (fusedOf(t)?.gold || 1), 'steal');
    state.stolen += gold;
    emit('steal', { pad: t.pad, x: e.x, z: e.z, gold, twice });
  }

  // 记伤害：只算真正打掉的生命，打过头的不算
  function credit(t, amount) {
    if (!t || amount <= 0) return;
    t.dealt = (t.dealt || 0) + amount;
    state.damage[t.type] = (state.damage[t.type] || 0) + amount;
  }

  function slay(e, by) {
    if (e.dead) return;
    credit(by, e.hp); // 直接打倒的技能，剩下的生命也算它打的
    e.dead = true;
    e.hp = 0;
    state.kills += 1;
    if (by) grow(by);
    const tip = state.kills % TIP.every === 0 ? TIP.gold * relic('tip') : 0;
    state.gold += tip;
    const gold = tip + (e.gold ? earn(e.gold, 'kill') : 0);
    emit('die', { x: e.x, z: e.z, enemy: e.type, gold });
    if (relic('trophy') && state.kills % TROPHY_EVERY === 0) dirty = true;
    if (relic('firecracker') && state.kills % 5 === 0) later(0.1, () => boom(e));
    if (e.split) {
      const [type, count, part] = e.split;
      for (let i = 0; i < count; i++) spawn(type, e.wave, { d: Math.max(0, e.d - 0.22 * i), part, route: e.route });
      emit('split', { x: e.x, z: e.z });
    }
    for (const t of units()) {
      const p = talentOf(t);
      if (!(p?.nearbyFall || p?.fall) || !t.s || dist2(at(t), e) > (t.s.range + 0.8) ** 2) continue;
      p.nearbyFall?.(t);
      p.fall?.(api, t, e, talentValue(t));
    }
    if (e.poisonT > 0 && e.itch) {
      for (const o of around(e, 1.1).slice(0, 4)) poison(o, e.poisonDps, 3, e.poisonBy, true);
    }
  }

  // 隐藏卡靠打倒怪成长，每多一层提醒一下
  function grow(t) {
    t.kills += 1;
    const { active } = UNITS[t.type];
    if (isHidden(t.type) && t.kills % GROW.every === 0 && t.kills / GROW.every <= active.n[2] && state.towers[t.pad] === t) emit('grow', { pad: t.pad, unit: t.type, kills: t.kills });
  }

  // 连环爆竹：伤害看倒下的怪有多少生命，后期照样有用
  function boom({ x, z, maxHp }) {
    emit('blast', { x, z, radius: 1.3, look: 'fire' });
    for (const o of around({ x, z }, 1.3)) hurt(o, maxHp * 0.3, { pure: true });
  }

  // pure：固定伤害，不吃护甲和加成；pierceArmor：无视护甲
  function hurt(e, amount, { by, pure, pierceArmor } = {}) {
    if (e.dead) return;
    if (e.shield > 0 && !pure) { e.shield -= 1; emit('block', { id: e.id, x: e.x, z: e.z, left: e.shield }); return; }
    let dmg = amount;
    if (!pure) {
      if (state.buffs.dmg.t > 0) dmg *= 1 + state.buffs.dmg.k;
      if (e.markT > 0) dmg *= 1 + e.markK;
      if (relic('frostbite') && chilled(e)) dmg *= 1.25;
      if (relic('opener') && e.hp >= e.maxHp) dmg *= 1.4;
      if (e.hp < e.maxHp * 0.3) dmg *= 1 + 0.3 * relic('finisher');
      if (e.elite) dmg *= 1 + 0.3 * relic('king');
      if (relic('rich')) dmg *= 1 + Math.min(30, Math.floor(state.gold / 100) * 3) / 100;
      if (by && e.elite && UNITS[by.type].roles.includes('warrior')) dmg *= 1 + synergy('warrior') / 100;
      if (!pierceArmor) {
        const armor = e.armor - (e.breakT > 0 ? e.breakK : 0) - synergy('forest') - 15 * relic('pierce');
        dmg *= 1 - Math.max(-50, Math.min(85, armor)) / 100;
      }
      if (by?.s && rng() < by.s.crit) { dmg *= by.s.critDamage; emit('crit', { x: e.x, z: e.z, amount: Math.round(dmg) }); }
    }
    wound(e, dmg, by);
  }
  // 扣生命。一网打尽：小怪剩得不多就直接倒下
  function wound(e, dmg, by) {
    credit(by, Math.min(dmg, e.hp));
    e.hp -= dmg;
    if (e.hp <= 0 || (relic('sweep') && !e.elite && e.hp < e.maxHp * 0.15)) slay(e, by);
  }

  function slow(e, k, time) {
    if (e.steady) return;
    const power = Math.min(0.75, k * (1 + synergy('frost') / 100)) * (e.elite ? 0.5 : 1);
    e.slowK = e.slowT > 0 ? Math.max(e.slowK, power) : power;
    e.slowT = Math.max(e.slowT, time);
  }
  // 控制结束后有短暂免疫，避免一直定住
  function freeze(e, time, look = 'ice') { // look：画面上是冻在冰里，还是被藤蔓缠着
    if (e.dead || e.steady || e.freezeT > 0 || e.immuneT > 0) return;
    e.held = look;
    e.freezeT = time * (1 + synergy('frost') / 100) * (e.elite ? 0.35 : 1);
  }
  function push(e, distance) {
    if (e.steady || e.pushT > 0) return;
    e.d = Math.max(0, e.d - distance * (e.elite ? 0.3 : 1));
    e.pushT = 1;
  }
  function poison(e, dps, time, by, itch) {
    if (e.dead) return;
    e.poisonDps = e.poisonT > 0 ? Math.max(e.poisonDps, dps) : dps;
    e.poisonT = time; e.poisonBy = by; e.itch = itch;
  }
  function burn(e, dps, time, by) {
    if (e.dead) return;
    e.burnDps = e.burnT > 0 ? Math.max(e.burnDps, dps) : dps;
    e.burnT = time; e.burnBy = by;
  }
  function breakArmor(e, k, time) { e.breakK = e.breakT > 0 ? Math.max(e.breakK, k) : k; e.breakT = time; }

  // 一次普通命中：算倍数、触发被动和羁绊
  function strike(t, e, power = 1, skill = false, look) {
    if (e.dead) return;
    if (e.dodge && !skill && e.freezeT <= 0 && rng() * 100 < e.dodge) { emit('dodge', { id: e.id, x: e.x, z: e.z }); return; }
    const p = talentOf(t);
    const v = talentValue(t);
    const dmg = t.s.atk * power * (p?.power && !skill ? p.power(api, t, e, v) : 1) + (p?.extra && !skill ? p.extra(api, t) : 0);
    if (p?.hit && !skill) p.hit(api, t, e, v, dmg, look);
    const flame = synergy('flame') + 20 * relic('blaze');
    if (flame) burn(e, dmg * flame / 100, 2, t);
    hurt(e, dmg, { by: t });
    const storm = synergy('storm') + 8 * relic('spark');
    if (storm && !skill && rng() < storm / 100) chainLightning(t, e, 3, 0.8, true);
  }

  function blast(t, p, radius, dmg, look) {
    emit('blast', { pad: t.pad, x: p.x, z: p.z, radius, look });
    for (const e of around(p, radius)) hurt(e, dmg, { by: t });
  }

  function chainLightning(t, first, jumps, power, fromEnemy) {
    const hits = [first];
    while (hits.length < jumps) {
      const last = hits[hits.length - 1];
      const next = around(last, 1.8).filter((e) => !hits.includes(e)).sort((a, b) => dist2(a, last) - dist2(b, last))[0];
      if (!next) break;
      hits.push(next);
    }
    emit('chain', { pad: fromEnemy ? undefined : t.pad, points: hits.map((e) => ({ x: e.x, z: e.z })) });
    hits.forEach((e, i) => {
      if (fromEnemy) hurt(e, t.s.atk * power, { by: t });
      else strike(t, e, power * 0.85 ** i);
    });
  }

  // side：同一次攻击里多出来的那几发，画面上不再重复放出手特效
  // echo：对同一个怪连发的后几枚，画面上用轻一点的拖尾和命中
  function launch(t, target, { power = 1, skill, side, echo, delay = 0, look: shot = UNITS[t.type].shot } = {}) {
    const def = UNITS[t.type];
    const flight = MELEE.includes(shot) ? 0 : Math.sqrt(dist2(at(t), target)) / SHOT_SPEED * (def.splash ? 1.4 : 1);
    const go = () => {
      emit('fire', { pad: t.pad, unit: t.type, look: shot, top: api.maxed(t), side, x: target.x, z: target.z });
      const s = { id: nextId++, pad: t.pad, by: t, look: shot, target, t: 0, flight, power, skill, echo };
      if (flight) state.shots.push(s); else impact(s);
    };
    if (delay) later(delay, go); else go();
  }

  function impact({ by: t, target, power, skill, look, echo }) {
    const def = UNITS[t.type];
    const p = { x: target.x, z: target.z };
    if (def.splash) {
      const radius = def.splash * t.s.splash;
      emit('blast', { pad: t.pad, ...p, radius, look });
      for (const e of around(p, radius)) strike(t, e, power, skill, look);
    } else if (!target.dead) {
      emit('hit', { pad: t.pad, ...p, look, echo });
      strike(t, target, power, skill, look);
    }
    talentOf(t)?.land?.(api, t, p, talentValue(t));
  }

  const api = {
    rng, emit, at, nearest, alive, around, inRange, later, steal, slay, hurt, slow, freeze, push, poison, burn, breakArmor,
    strike, blast, chainLightning, launch,
    maxed: (t) => t.level >= maxLevel(t.type),
    gold: () => state.gold,
    now: () => state.time,
    herd(t, dmg) { map.routes.forEach((_, route) => state.herds.push({ id: nextId++, by: t, dmg, route, d: map.tracks[route].length, hit: new Set() })); },
    // 路上怪最多的几处，彼此隔开 gap；怪不够多，就接着往领头那个的前面排
    spots(n, gap) {
      const list = alive().map((e) => ({ x: e.x, z: e.z, n: around(e, 1.2).length + (e.elite ? 2 : 0) })).sort((a, b) => b.n - a.n);
      const out = [];
      const clear = (p) => out.every((o) => dist2(o, p) >= gap * gap);
      for (const p of list) if (out.length < n && clear(p)) out.push({ x: p.x, z: p.z });
      const [lead] = alive().sort(nearest);
      for (let i = 1; lead && out.length < n && i < 9; i++) {
        const d = lead.d + gap * i;
        if (d > map.tracks[lead.route].length - 0.6) break;
        const p = pointAt(map, lead.route, d);
        if (clear(p)) out.push({ x: p.x, z: p.z });
      }
      return out;
    },
    buff(kind, k, time) { state.buffs[kind] = { k, t: time }; },
    zone(z) { state.zones.push({ id: nextId++, t: 0, ...z }); },
    drop(d) { state.drops.push({ id: nextId++, t: 0, ...d }); },
    // 射程内怪最密集的位置
    crowd(t, radius) {
      let best = null;
      for (const e of inRange(t)) {
        const n = around(e, radius).length + (e.elite ? 2 : 0);
        if (!best || n > best.n) best = { x: e.x, z: e.z, n };
      }
      return best && { x: best.x, z: best.z };
    },
    inLine(t, target, length, width) {
      const o = at(t);
      const len = Math.sqrt(dist2(o, target)) || 1;
      const dx = (target.x - o.x) / len;
      const dz = (target.z - o.z) / len;
      const enemies = alive().filter((e) => {
        const along = (e.x - o.x) * dx + (e.z - o.z) * dz;
        return along >= 0 && along <= length && Math.abs((e.x - o.x) * dz - (e.z - o.z) * dx) <= width;
      });
      return { x: o.x + dx * length, z: o.z + dz * length, enemies };
    },
  };

  // ---- 每帧 ----
  function stepTowers() {
    const busy = state.enemies.length > 0;
    for (const t of units()) {
      const def = UNITS[t.type];
      const { active: skill } = def;
      const p = talentOf(t);
      const v = talentValue(t);
      p?.tick?.(api, t, v, STEP);
      if (skill && busy) {
        t.mana = Math.min(MANA, t.mana + (MANA / skill.cd) * t.s.mana * STEP);
        const { v: force, n } = isHidden(t.type) ? grown(skill, t.kills) : { v: valueOf(t, skill) };
        if (t.mana >= MANA && ACTIVES[skill.id](api, t, force, n) !== false) {
          t.mana = relic('encore') && rng() < 0.4 ? MANA : 0;
          emit('cast', { pad: t.pad, unit: t.type, name: skill.name });
        }
      }
      t.cooldown -= STEP * (t.s.haste + (p?.haste ? p.haste(t, v) : 0));
      if (t.cooldown > 0) continue;
      const target = inRange(t).sort(nearest)[0]; // 打离宝库最近的怪
      if (!target) { t.cooldown = 0; continue; }
      t.cooldown += 1 / def.rate;
      t.count += 1;
      if (p?.attack?.(api, t, target, v) === true) emit('fire', { pad: t.pad, unit: t.type, look: 'none', x: target.x, z: target.z });
      else launch(t, target);
      if (relic('combo') && rng() < 0.15 * relic('combo')) t.cooldown = Math.min(t.cooldown, 0.12); // 连击：马上再打一次
    }
  }

  function stepEffects() {
    const due = tasks.filter((k) => k.at <= state.time);
    tasks = tasks.filter((k) => k.at > state.time);
    for (const k of due) k.run();
    for (const s of state.shots) { s.t += STEP; if (s.t >= s.flight) { s.done = true; impact(s); } }
    state.shots = state.shots.filter((s) => !s.done);
    for (const d of state.drops) { d.t += STEP; if (d.t >= d.delay) { d.done = true; blast(d.by, d, d.radius, d.dmg, d.look); d.land?.(); } }
    state.drops = state.drops.filter((d) => !d.done);
    for (const z of state.zones) {
      z.t += STEP;
      for (const e of around(z, z.r)) {
        if (z.armor) breakArmor(e, z.armor, 0.3);
        if (z.slow) slow(e, z.slow, 0.3);
        if (z.trap && !(z.caught ||= new Set()).has(e.id)) { z.caught.add(e.id); freeze(e, z.trap); } // 踩到冻一次
        dot(e, z.dps, z.by);
      }
    }
    state.zones = state.zones.filter((z) => z.t < z.time);
    for (const h of state.herds) { // 从宝库往回跑，每个怪撞一次
      h.d -= HERD.speed * STEP;
      Object.assign(h, pointAt(map, h.route, Math.max(0, h.d)));
      for (const e of alive()) {
        if (e.route !== h.route || Math.abs(e.d - h.d) > HERD.reach || h.hit.has(e.id)) continue;
        h.hit.add(e.id);
        emit('trample', { x: e.x, z: e.z });
        push(e, HERD.push);
        hurt(e, h.dmg, { by: h.by });
      }
    }
    state.herds = state.herds.filter((h) => h.d > 0.6);
    for (const b of Object.values(state.buffs)) b.t = Math.max(0, b.t - STEP);
    if (relic('cold')) {
      state.coldT -= STEP;
      const list = state.coldT <= 0 ? alive() : [];
      if (list.length) {
        state.coldT = 20;
        for (const e of list) freeze(e, 1.5);
        emit('cold', { points: list.map((e) => ({ x: e.x, z: e.z })) });
      }
    }
  }

  function dot(e, dps, by) {
    if (e.dead) return;
    wound(e, dps * STEP * (relic('venom') ? 1.5 : 1), by);
  }

  function stepEnemies() {
    const pace = (1 - 0.1 * relic('mud') - 0.18 * relic('hourglass')) * STEP;
    for (const e of state.enemies) {
      if (e.dead) continue;
      if (e.slowT > 0) e.slowT -= STEP;
      if (e.markT > 0) e.markT -= STEP;
      if (e.breakT > 0) e.breakT -= STEP;
      if (e.pushT > 0) e.pushT -= STEP;
      if (e.immuneT > 0) e.immuneT -= STEP;
      if (e.poisonT > 0) { e.poisonT -= STEP; dot(e, e.poisonDps, e.poisonBy); }
      if (e.burnT > 0) { e.burnT -= STEP; dot(e, e.burnDps, e.burnBy); }
      if (e.dead) continue;
      if (e.regen && e.burnT <= 0 && e.poisonT <= 0) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * e.regen / 100 * STEP);
      if (e.freezeT > 0) {
        e.freezeT -= STEP;
        if (e.freezeT <= 0) e.immuneT = 1.2;
        continue;
      }
      e.d += e.speed * (e.slowT > 0 ? 1 - e.slowK : 1) * pace;
      pointAt(map, e.route, e.d, e);
      if (togo(e) <= 0) {
        e.dead = true;
        if (relic('lock') && !e.elite && state.lockWave !== state.wave) { state.lockWave = state.wave; emit('guard', { x: e.x, z: e.z }); continue; }
        state.lives = Math.max(0, state.lives - e.leak);
        emit('leak', { enemy: e.type });
      }
    }
    state.enemies = state.enemies.filter((e) => !e.dead);
  }

  const scales = []; // 第几波 → 怪物生命是第 1 波的几倍
  function hpScale(wave) {
    if (scales[wave]) return scales[wave];
    const { hp, hpBeyond } = MODES[mode];
    let k = 1;
    let from = 1;
    for (const [to, rate] of hp) { k *= rate ** Math.max(0, Math.min(to, wave) - from); from = to; }
    if (hpBeyond) for (let w = from + 1; w <= wave; w++) k *= hpBeyond.rate * (w % hpBeyond.every === 1 ? hpBeyond.extra : 1);
    return scales[wave] = k;
  }
  const goldScale = (wave) => 1 + RULES.goldGrowth * (Math.min(wave, RULES.goldGrowthUntil) - 1);
  // part：分裂出来的小怪有几成生命。小怪不再带特性，也不再分裂
  function spawn(type, wave, { d = 0, part = 0, route = 0 } = {}) {
    const def = ENEMIES[type];
    const small = part > 0 && part < 1; // 和原来同一种，只是缩小了
    const elite = !!def.elite && !small;
    const trait = part || SPECIALS[type] ? null : plan[wave - 1]?.trait || null;
    const more = trait ? { ...TRAITS[trait], ...(elite && TRAITS[trait].elite) } : {};
    const hp = def.hp * map.hp * hpScale(wave) * (more.hp || 1) * (part || 1);
    const shield = def.shield || more.shield || 0;
    state.enemies.push({
      id: nextId++, type, trait, small, hp, maxHp: hp, elite, wave, d, route, dead: false,
      speed: def.speed * (more.speed || 1), armor: more.armor ? Math.max(def.armor, Math.min(75, def.armor + more.armor)) : def.armor,
      gold: Math.round(def.gold * goldScale(wave) * (small ? 0.2 : 1)), leak: small ? 1 : def.leak,
      dodge: def.dodge || more.dodge || 0, shield, shieldMax: shield, regen: def.regen || more.regen || 0, steady: !!(def.steady || more.steady),
      split: def.split ? [...def.split, 1] : more.split ? [type, ...more.split] : null,
      slowT: 0, slowK: 0, freezeT: 0, immuneT: 0, markT: 0, markK: 0, breakT: 0, breakK: 0,
      pushT: 0, poisonT: 0, poisonDps: 0, burnT: 0, burnDps: 0, ...pointAt(map, route, d),
    });
    if (elite) emit('boss', { enemy: type });
  }

  function startWave() {
    state.wave += 1;
    reach(state.wave + AHEAD);
    state.waveTimer = RULES.waveInterval;
    if (relic('interest')) state.gold += Math.min(INTEREST_CAP, Math.floor(state.gold * 0.1));
    state.gold += 40 * relic('wage');
    state.lives += relic('mason');
    for (const t of units()) {
      talentOf(t)?.wave?.(t);
      if (relic('charge') && UNITS[t.type].active) t.mana = MANA;
    }
    let delay = 0;
    let n = 0; // 有几条路就轮流走
    for (const [type, count, gap] of plan[state.wave - 1].groups) {
      for (let i = 0; i < count; i++) { state.spawns.push({ type, wave: state.wave, at: delay, route: n++ % map.routes.length }); delay += gap; }
    }
    emit('wave', { wave: state.wave, special: plan[state.wave - 1].special });
    tryFuse(); // 过了第 50 波，盗神等着的那一次合成就能开始了
  }

  function stepWaves() {
    for (const s of state.spawns) s.at -= STEP;
    state.spawns.sort((a, b) => a.at - b.at);
    while (state.spawns.length && state.spawns[0].at <= 0) {
      const s = state.spawns.shift();
      spawn(s.type, s.wave, s);
    }
    if (state.wave >= lastWave) return;
    state.waveTimer -= STEP;
    if (state.waveTimer > 0) return;
    const due = Math.floor(state.wave / RULES.specialEvery);
    if (due > state.relicTaken) offerRelics();
    else startWave();
  }

  // 东山再起：场上的怪都赶回传送门，宝库重新有了生命
  function comeback() {
    state.comebacks += 1;
    state.lives = SECOND_LIFE;
    for (const e of state.enemies) { e.d = 0; pointAt(map, e.route, 0, e); }
    emit('comeback', {});
  }

  function step() {
    state.time += STEP;
    refreshStats();
    stepWaves();
    if (!playing()) return;
    stepTowers();
    stepEffects();
    stepEnemies();
    if (state.lives <= 0 && relic('comeback') > state.comebacks) comeback();
    if (state.lives <= 0) { state.phase = 'lost'; emit('end', { won: false }); }
    else if (state.wave >= lastWave && !state.spawns.length && !state.enemies.length) {
      state.phase = 'won';
      emit('end', { won: true });
    }
  }

  // 自己收手：按现在的波次结算。无尽模式没有通关，想走的时候成绩也要留下
  function settle() {
    if (!playing() && state.phase !== 'relic') return fail('这一局已经结束了');
    state.phase = 'lost';
    state.relicOffer = null;
    emit('end', { won: false });
    return ok();
  }

  // 存成一段文字，随时能存。飞着的弹体、放到一半的技能不存，接着打的时候重新出手；波次安排用种子重新排，抽卡接着原来的往下抽
  function save() {
    const { plan: _, shots, drops, zones, herds, ...rest } = state;
    const padOf = (t) => (t && state.towers[t.pad] === t ? t.pad : null); // 已经卖掉的就不记了
    return JSON.stringify({
      v: SAVE, seed, mode, map: mapId, rng: rng.at(), nextId,
      state: {
        ...rest,
        towers: state.towers.map((t) => t && { ...t, s: null, merging: null }),
        enemies: alive().map((e) => ({ ...e, seeded: false, poisonBy: padOf(e.poisonBy), burnBy: padOf(e.burnBy) })), // 谁下的毒、谁点的火，记成几号石台
      },
    });
  }
  function restore() {
    Object.assign(state, saved.state);
    for (const e of state.enemies) { e.poisonBy = state.towers[e.poisonBy] || null; e.burnBy = state.towers[e.burnBy] || null; }
    reach(state.wave + AHEAD);
    rng.jump(saved.rng);
    nextId = saved.nextId;
    compute();
    tryFuse(); // 自动合成到一半存的，重新合
  }
  if (saved) restore();

  function update(dt) {
    if (!playing()) return;
    acc += Math.min(dt, MOST);
    while (acc >= STEP && playing()) { acc -= STEP; step(); }
  }

  // 冲关：不等画面，一口气往前算这么多秒，中间碰到宝箱就随便拿一个。规则和自己打完全一样，守不住就结束
  function rush(seconds) {
    hush = true;
    for (let n = Math.round(seconds / STEP); n > 0; n--) {
      if (state.phase === 'relic') pickRelic(Math.floor(rng() * state.relicOffer.length));
      if (!playing()) break;
      step();
    }
    hush = false;
  }

  return {
    state, update, rush, settle, save, build, upgrade, sell, fuse, mayFuse, move, mayMove, moveWait, refresh, buyPop, buyChest, pickRelic, rerollRelics,
    popUsed, popPrice, refreshPrice, chestPrice, odds, upgradePrice, sellPrice,
    takeEvents() { const out = events; events = []; return out; },
  };
}
