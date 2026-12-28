// 自动玩家：用几种打法批量跑局，看数值是否平衡。
//   node tools/bots.mjs [局数] [难度] [地图]   各打法的通关率，难度 easy、hard 或 hell（无尽模式），地图见 maps.js
//   node tools/bots.mjs units           每个单位单独的强度
//   node tools/bots.mjs hidden          每张隐藏卡和融合它的两张满级红卡比，打倒 0 / 50 / 150 / 300 个怪以后各有多强
import { pathToFileURL } from 'node:url';
import { createGame, countSynergies } from '../src/core/game.js';
import { ENEMIES, MODES, RULES, lastWaveOf } from '../src/core/config.js';
import { FIRST_MAP, MAPS } from '../src/core/maps.js';
import { UNITS, UNIT_IDS, HIDDEN_IDS, partnersOf } from '../src/core/units.js';

const padsOf = (g) => MAPS[g.state.map].best; // 好位置在前
const WORTH = { white: 1, blue: 2.4, gold: 4.1, red: 7.8, hidden: 75 }; // 各品质 1 级的大致战力
export const TUNE = { synergy: 0.05, thieves: 3, refresh: 1.04, save: 1.12, ahead: 3, patience: 0.75 };
const towers = (g) => g.state.towers.filter(Boolean);
const tierSum = (ids) => countSynergies(ids).reduce((n, s) => n + s.tier + s.count * 0.1, 0);

// 石台上有别的单位，要先卖出再放
function place(g, pad, slot) {
  if (g.state.towers[pad]) g.sell(pad);
  return g.build(pad, slot);
}

// 凑得出隐藏卡就融合，留在靠前的好位置上
function fuseAny(g) {
  for (const pad of padsOf(g)) {
    const [other] = partnersOf(g.state.towers, pad);
    if (other !== undefined) g.fuse(pad, other);
  }
}

// 再买 need 个人口一共要多少钱
function popCost(state, need, bought = state.popBought) {
  if (need <= 0) return 0;
  if (RULES.popStart + bought + need > MODES[state.mode].popMax) return Infinity;
  let sum = 0;
  for (let i = 1; i <= need; i++) sum += RULES.popStep * (bought + i);
  return sum * (state.relics.cheapPop ? 0.7 : 1);
}

// 接下来 waves 波怪一共掉多少钱
function killIncome({ plan, wave }, waves) {
  const coins = plan.slice(wave, wave + waves).flatMap((w) => w.groups).reduce((n, [type, count]) => n + ENEMIES[type].gold * count, 0);
  return coins * (1 + RULES.goldGrowth * Math.min(wave, RULES.goldGrowthUntil));
}

// 估一估：拿这手牌、花这么多钱，全队战力能涨多少（每次挑每块钱涨得最多的）
function potential(g, hand, budget, cards) {
  const { state } = g;
  const team = towers(g).filter((t) => t.type !== 'thief').map((t) => ({ u: UNITS[t.type], level: t.level, spent: t.spent }));
  const picks = hand.map((id) => UNITS[id]).filter((u) => u.id !== 'thief' && u.role !== 'support' && cards(u));
  let room = state.popCap - g.popUsed();
  let bought = state.popBought;
  let empty = g.state.towers.length - towers(g).length;
  let total = 0;
  const power = (t) => WORTH[t.u.rarity] * t.u.power[t.level];
  for (;;) {
    let best = null;
    const offer = (gain, price, run) => { if (gain > 0 && price <= budget && (!best || gain / price > best.rate)) best = { rate: gain / Math.max(price, 1), gain, price, run }; };
    for (const t of team) if (t.level < t.u.up.length) offer(WORTH[t.u.rarity] * (t.u.power[t.level + 1] - t.u.power[t.level]), t.u.up[t.level], () => { t.spent += t.u.up[t.level]; t.level += 1; });
    const weakest = empty ? null : team.reduce((a, b) => (a && power(a) <= power(b) ? a : b), null);
    if (empty || weakest) for (const u of picks) {
      const need = Math.max(0, u.pop - (weakest?.u.pop || 0) - room);
      let price = u.cost + popCost(state, need, bought) - Math.floor((weakest?.spent || 0) * RULES.refund);
      let spent = u.cost;
      for (let level = 0; level <= u.up.length; level++) {
        const at = level;
        const paid = spent;
        offer(WORTH[u.rarity] * u.power[level] - (weakest ? power(weakest) : 0), price, () => {
          room += need + (weakest?.u.pop || 0) - u.pop; bought += need;
          if (weakest) team.splice(team.indexOf(weakest), 1); else empty -= 1;
          team.push({ u, level: at, spent: paid });
        });
        price += u.up[level]; spent += u.up[level];
      }
    }
    if (!best) return total;
    budget -= best.price; total += best.gain; best.run();
  }
}

// 该不该刷新：把手头的钱加上接下来几波的收入，比较“用现在这手”和“付钱换一手”哪个涨得多。
// 整局刷新越来越贵，所以要挑时候。返回 'go'、'save'（攒钱）或空
const thought = new WeakMap();
function wantRefresh(g, cards) {
  const { state } = g;
  const key = `${state.wave}:${state.refreshes}:${Math.floor(state.gold / 50)}`;
  if (thought.get(state)?.key === key) return thought.get(state).answer;
  const price = g.refreshPrice();
  const income = killIncome(state, TUNE.ahead);
  const odds = g.odds();
  let r = state.wave * 131 + state.refreshes * 17 + 7;
  const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (let i = 0; i < 5; i++) rnd();
  const deal = () => Array.from({ length: RULES.handSize }, () => {
    let x = rnd() * 100;
    const rank = Math.max(0, odds.findIndex((w) => (x -= w) < 0));
    const list = UNIT_IDS.filter((id) => WORTH[UNITS[id].rarity] === Object.values(WORTH)[rank]);
    return list[Math.floor(rnd() * list.length)];
  });
  const budget = state.gold + income;
  const now = potential(g, state.hand, budget, cards) + 0.01;
  let later = 0;
  if (price < budget) for (let i = 0; i < 6; i++) later += potential(g, deal(), budget - price, cards) / 6;
  let answer = '';
  if (later > now * TUNE.refresh && state.gold >= price) answer = 'go';
  else if (later > now * TUNE.save && state.wave >= 4 && price - state.gold < income / TUNE.ahead) answer = 'save';
  thought.set(state, { key, answer });
  return answer;
}

// 每次从“上阵、替换、升级”里挑每块钱战力涨得最多的一个；人口不够就把人口钱算进去；换一手更划算就刷新
function invest(g, { synergy, cards = () => true, hold = false }) {
  const { state } = g;
  const want = hold ? '' : wantRefresh(g, cards);
  if (want === 'go') g.refresh();
  if (want) return;
  const have = towers(g).map((t) => t.type);
  const attackers = have.filter((id) => UNITS[id].role !== 'support').length;
  const base = synergy ? tierSum(have) : 0;
  const options = [];
  const value = (id, without) => {
    const u = UNITS[id];
    if (u.role === 'support' && (attackers < 3 || have.includes(id))) return 0; // 同名光环不叠加
    let v = WORTH[u.rarity];
    if (synergy) v += (tierSum([...have.filter((o) => o !== without), id]) - base) * TUNE.synergy * (1 + have.length * 0.2);
    return v;
  };
  state.hand.forEach((id, slot) => {
    if (!id || !cards(UNITS[id])) return;
    const u = UNITS[id];
    if (id === 'thief' && have.includes(id)) return; // 小偷由各打法自己决定造几个
    for (const pad of padsOf(g)) {
      const old = state.towers[pad];
      const need = g.popUsed() - (old ? UNITS[old.type].pop : 0) + u.pop - state.popCap;
      const gain = value(id, old?.type) - (old ? value(old.type) * u.power[Math.min(2, old.level)] : 0);
      const back = Math.min(g.sellPrice(pad), old ? old.spent * RULES.refund : 0); // 有“原价退换”也按平时的退款估，不然会来回换个不停
      const price = u.cost - back + popCost(state, need); // 人口不够就连人口钱一起算
      if (old && (old.type === 'thief' || old.type === id)) continue;
      // 换上去以后还会接着升，所以看升到哪一级时最划算，不只看刚放下的那一刻
      let rate = 0;
      for (let level = 0, total = price; level <= Math.min(2, u.up.length); total += u.up[level], level++) {
        if (total <= price || total <= state.gold + killIncome(state, 2)) rate = Math.max(rate, (gain + value(id, old?.type) * (u.power[level] - 1)) / Math.max(20, total));
      }
      if (rate <= 0) continue;
      if (price < Infinity) options.push({ rate, price, run: () => { for (let i = 0; i < need; i++) g.buyPop(); place(g, pad, slot); } });
      if (!old) break;
    }
  });
  state.towers.forEach((t, pad) => {
    const price = t && t.type !== 'thief' ? g.upgradePrice(pad) : null;
    if (price === null) return;
    const u = UNITS[t.type];
    options.push({ rate: WORTH[u.rarity] * (u.power[t.level + 1] - u.power[t.level]) / price, price, run: () => g.upgrade(pad) });
  });
  const perWave = 1 + killIncome(state, 2) / 2;
  for (const o of options) { // 买不起的要等，等得越久越不划算；打完了还攒不够的不考虑
    const wait = Math.max(0, o.price - state.gold) / perWave;
    o.rate = wait > lastWaveOf(state.mode) - state.wave ? 0 : o.rate * TUNE.patience ** wait;
  }
  options.sort((a, b) => b.rate - a.rate);
  const best = have.length ? options[0] : options.find((o) => o.price <= state.gold); // 场上没人就先上买得起的
  if (best && state.gold >= best.price) best.run();
}

function thiefFarm(g, count) {
  const { state } = g;
  const pads = state.towers.flatMap((t, i) => (t && t.type === 'thief' ? [i] : []));
  const guards = towers(g).length - pads.length;
  const total = lastWaveOf(state.mode);
  if (state.wave < 6 && pads.length < count && guards > pads.length) {
    const slot = state.hand.indexOf('thief');
    const pad = padsOf(g).find((p) => !state.towers[p]);
    if (slot >= 0 && pad !== undefined) { if (g.popUsed() >= state.popCap && g.popPrice() <= RULES.popStep * 2) { g.buyPop(); return; } if (g.build(pad, slot).ok) return; }
  }
  if (guards > 1 && state.wave < total - 5) for (const pad of pads) if (state.towers[pad].level < Math.min(4, state.wave - 1) && g.upgrade(pad).ok) return;
  if (state.wave >= total - 4 && pads.length) { g.sell(pads[0]); return; }
  invest(g, { synergy: true, hold: pads.length < count && state.wave < 4 && state.hand.includes('thief') });
}

// 盗圣流：最接近真人的打法。输出刚好够用时，钱全拿去把 3 个小偷养到盗圣，一直不卖；宝箱挑赚钱和加攻击的
// 开箱时先拿哪张。前 KEEP 张见到就拿，都没有就先换一批
const CHESTS = ['fusion', 'might', 'swift', 'goldrain', 'legion', 'treasure', 'power', 'gale', 'army', 'extraCoin', 'steal', 'drill', 'popPlus', 'atk', 'haste', 'bounty', 'mentor', 'encore', 'combo', 'crit',
  'blaze', 'elite', 'craft', 'sweep', 'hourglass', 'comeback', 'cheapPop', 'snack', 'purse', 'plain', 'range', 'spark', 'edge', 'clover', 'shoes', 'pierce', 'interest', 'wage', 'rich', 'trophy', 'heavy', 'tip', 'scope', 'mud', 'opener', 'king'];
const KEEP = 16;
const SWEEP = { archer: 1.9, alchemist: 1.6, snowman: 1.5, flamedancer: 2.6, lightning: 2.6, meteor: 2.2, king: 1.9, thunderlord: 2.2, frostdragon: 1.9, crossbow: 1.9, dragonling: 1.9, knifer: 1.7 }; // 一次能打到几个怪，粗估
const strength = (id, level) => { const u = UNITS[id]; return u.dmg * u.rate * u.power[level] * (SWEEP[id] || 1.2) * (u.role === 'support' ? 0.6 : 1); };
function saints(g) {
  const { state } = g;
  const field = state.towers.flatMap((t, pad) => (t ? [{ id: t.type, level: t.level, pad }] : []));
  const thieves = field.filter((o) => o.id === 'thief');
  const guards = field.filter((o) => o.id !== 'thief');
  const free = state.popCap - g.popUsed();
  const empty = padsOf(g).find((p) => !state.towers[p]);
  const seat = state.hand.indexOf('thief');
  if (thieves.length < 3 && guards.length && free >= 1 && state.wave < 9 && empty !== undefined && seat >= 0) { g.build(empty, seat); return; }
  const now = guards.reduce((n, o) => n + strength(o.id, o.level), 0) + thieves.reduce((n, o) => n + strength('thief', o.level) * (o.level > 3 ? 2.5 : 1), 0);
  const calm = now > 26 * 1.32 ** state.wave && (state.lives >= 12 || guards.length > 2);
  if (calm && state.wave < lastWaveOf(state.mode) - 3) {
    const next = thieves.filter((o) => o.level < 4).sort((a, b) => b.level - a.level)[0];
    if (next) { g.upgrade(next.pad); return; }
  }
  const options = [];
  for (const o of guards) {
    const price = g.upgradePrice(o.pad);
    if (price !== null) options.push({ rate: (strength(o.id, o.level + 1) - strength(o.id, o.level)) / price, price, run: () => g.upgrade(o.pad) });
  }
  const weak = guards.sort((a, b) => strength(a.id, a.level) - strength(b.id, b.level))[0];
  state.hand.forEach((id, slot) => {
    if (id === 'thief') return;
    const u = UNITS[id];
    const later = u.up[0] + u.up[1];
    const grow = strength(id, 2) - strength(id, 0);
    const need = Math.max(0, u.pop - free);
    const price = u.cost + popCost(state, need);
    if (empty !== undefined && price < Infinity) options.push({ rate: (strength(id, 0) + grow * 0.3) / (price + later * 0.3), price, run: () => { for (let i = 0; i < need; i++) g.buyPop(); g.build(empty, slot); } });
    if (weak && weak.id !== id && UNITS[weak.id].pop + free >= u.pop) { // 换掉最弱的
      const back = g.sellPrice(weak.pad);
      const gain = strength(id, 0) + grow * 0.5 - strength(weak.id, weak.level);
      if (gain > 0) options.push({ rate: gain / Math.max(60, u.cost + later * 0.5 - back), price: Math.max(0, u.cost - back), run: () => place(g, weak.pad, slot) });
    }
  });
  const best = options.sort((a, b) => b.rate - a.rate)[0];
  if (best && state.gold >= best.price) { best.run(); return; }
  if (thieves.length === 3 && thieves.every((o) => o.level > 3) && g.chestPrice() <= state.gold * 0.5) { g.buyChest(); return; } // 小偷都养成了，闲钱买宝箱
  const price = g.refreshPrice();
  const hunting = thieves.length < 3 && seat < 0 && state.wave < 6;
  if ((price === 0 && thieves.length === 3) || (hunting && price <= state.gold * 0.4) || (state.wave > 6 && price <= state.gold * 0.25)) g.refresh();
}
saints.chest = (g) => { // 三个都不值得拿就换一批
  const { relicOffer, relicRerolls } = g.state;
  const rank = (id) => (CHESTS.includes(id) ? CHESTS.indexOf(id) : 99);
  const best = relicOffer.reduce((a, id, i) => (rank(id) < rank(relicOffer[a]) ? i : a), 0);
  if (rank(relicOffer[best]) >= KEEP && relicRerolls) g.rerollRelics(); else g.pickRelic(best);
};

export const BOTS = {
  saints,
  // 见什么买什么：早拿一个小偷养起来，其余只看眼前哪张最划算
  skilled(g) {
    const pad = g.state.towers.findIndex((t) => t && t.type === 'thief');
    if (pad < 0 && g.state.wave < 5) {
      const slot = g.state.hand.indexOf('thief');
      if (slot >= 0 && towers(g).length > 0 && (g.build(padsOf(g).find((p) => !g.state.towers[p]), slot).ok || g.popUsed() < g.state.popCap)) return;
    }
    if (pad >= 0 && towers(g).length > 2 && g.state.wave < lastWaveOf(g.state.mode) - 5 && g.state.towers[pad].level < Math.min(4, g.state.wave - 1)) {
      if (g.upgrade(pad).ok) return;
    }
    invest(g, { synergy: true, hold: pad < 0 && g.state.wave < 2 && g.state.hand.includes('thief') }); // 小偷上场之前先别换牌
  },
  // 小偷流：先养一窝小偷，后期再换成输出
  thieves(g) { thiefFarm(g, TUNE.thieves); },
  // 追高品质：前期用便宜的顶住，第 4 波起攒钱刷金卡红卡
  hunter(g) {
    const { state } = g;
    const pad = state.towers.findIndex((t) => t && t.type === 'thief');
    if (pad >= 0 && towers(g).length > 2 && state.wave < lastWaveOf(state.mode) - 5 && state.towers[pad].level < Math.min(4, state.wave - 1) && g.upgrade(pad).ok) return;
    const big = (u) => u.rarity === 'gold' || u.rarity === 'red';
    const seat = state.hand.some((id) => id && big(UNITS[id]) && !towers(g).some((t) => t.type === id));
    if (state.wave < 4 || towers(g).length < 4 || (seat && state.gold > 250)) { invest(g, { synergy: true }); return; }
    if (!seat && g.refreshPrice() <= state.gold * 0.5) { g.refresh(); return; }
    invest(g, { synergy: true, cards: big });
  },
  // 只看品质和性价比，不管羁绊，也不要小偷
  noSynergy(g) { invest(g, { synergy: false, cards: (u) => u.id !== 'thief' }); },
  // 只用白卡
  whiteOnly(g) { invest(g, { synergy: true, cards: (u) => u.rarity === 'white' }); },
  // 乱点
  random(g, rnd) {
    const r = rnd();
    if (r < 0.4) g.build(Math.floor(rnd() * g.state.towers.length), Math.floor(rnd() * 6));
    else if (r < 0.75) g.upgrade(Math.floor(rnd() * g.state.towers.length));
    else if (r < 0.87) g.buyPop();
    else if (r < 0.98) g.refresh();
    else g.sell(Math.floor(rnd() * g.state.towers.length));
  },
};

// 只堆一种单位：从拿得到这个品质的波次起，手里一直留着它
const FROM_WAVE = { white: 0, blue: 0, gold: 2, red: 4 };
export function spam(id) {
  return (g) => {
    if (g.state.wave >= FROM_WAVE[UNITS[id].rarity]) {
      if (!g.state.hand.includes(id)) g.state.hand[0] = id;
      invest(g, { synergy: false, cards: (u) => u.id === id });
    } else invest(g, { synergy: true, cards: (u) => u.rarity === 'white' });
  };
}

const MOST = 400; // 无尽模式最多看到第几波，还没输就算卡住
export function playGame(botName, seed, mode = 'easy', map = FIRST_MAP, fusing = true) {
  const bot = BOTS[botName] || spam(botName);
  const g = createGame(seed, mode, map);
  let r = seed * 7919 + 1;
  const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (let tick = 0; tick < 1600 * (Math.min(MOST, lastWaveOf(mode)) / 15) && !['won', 'lost'].includes(g.state.phase); tick++) {
    if (g.state.phase === 'relic' && bot.chest) { bot.chest(g); g.update(0.01); continue; }
    if (g.state.phase === 'relic') g.pickRelic(Math.floor(rnd() * 3));
    bot(g, rnd);
    bot(g, rnd);
    if (fusing) fuseAny(g);
    for (let i = 0; i < 2; i++) g.update(0.25);
    g.takeEvents();
  }
  return g;
}

export function survey(botName, games, { from = 1, mode = 'easy', map = FIRST_MAP } = {}) {
  const runs = Array.from({ length: games }, (_, i) => playGame(botName, from + i, mode, map).state);
  const avg = (f) => runs.reduce((n, s) => n + f(s), 0) / games;
  return {
    win: avg((s) => (s.phase === 'won' ? 1 : 0)), wave: avg((s) => s.wave), stolen: avg((s) => s.stolen),
    lives: avg((s) => s.lives), time: avg((s) => s.time), stuck: runs.filter((s) => s.phase === 'play').length,
  };
}

// 单位强度：中间放一个被测单位，旁边放固定队友，看前 9 波打出的伤害。
// 怪加厚血，避免打光以后看不出差距。
// 隐藏卡先摆好那两张红卡再融合，kills 是当作已经打倒了几个；pair：不融合，量那两张加起来
export function benchUnit(id, level = 1, { kills = 0, pair = false, seed = 5 } = {}) {
  const { hp } = MODES.easy;
  const { parents } = UNITS[id];
  const map = MAPS[FIRST_MAP];
  const usual = map.hp;
  MODES.easy.hp = [[15, 1.5]];
  if (parents) map.hp = usual * 200; // 隐藏卡太强，怪要再厚很多才打不光
  const g = createGame(seed);
  const put = (pad, type, lv) => {
    g.state.gold = 1e6; g.state.popCap = 99; g.state.hand[0] = type; g.build(pad, 0);
    for (let i = 0; i < lv; i++) g.upgrade(pad);
  };
  const { pads, best } = MAPS[g.state.map];
  const [mid] = best;
  const far = (p) => Math.hypot(pads[p][0] - pads[mid][0], pads[p][1] - pads[mid][1]);
  const beside = [...best].sort((a, b) => far(a) - far(b)).slice(1, 3);
  const near = parents && best.filter((p) => p !== mid && !beside.includes(p)).sort((a, b) => far(a) - far(b))[0];
  if (parents) { put(mid, parents[0], 2); put(near, parents[1], 2); } else put(mid, id, level);
  if (parents && !pair) { g.fuse(mid, near); g.update(0.25); for (let i = 0; i < 4; i++) g.update(0.25); g.state.towers[mid].kills = kills; }
  for (const p of beside) put(p, 'archer', 1);
  g.state.lives = 1e6;
  g.state.gold = 0;
  for (let i = 0; i < 1000 && g.state.wave < 9; i++) { if (g.state.phase === 'relic') { g.state.relicOffer[0] = 'repair'; g.pickRelic(0); } g.update(0.25); g.takeEvents(); }
  MODES.easy.hp = hp;
  map.hp = usual;
  const [me, a, b] = [mid, ...beside].map((p) => (g.state.towers[p].dealt || 0) + (pair && p === mid ? g.state.towers[near].dealt || 0 : 0));
  return { own: me, team: me + a + b, gold: g.state.stolen };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  if (process.argv[2] === 'units') {
    const rows = UNIT_IDS.map((id) => ({ id, u: UNITS[id], ...benchUnit(id) }));
    for (const rarity of ['white', 'blue', 'gold', 'red']) {
      const list = rows.filter((r) => r.u.rarity === rarity).sort((a, b) => b.team - a.team);
      console.log(`\n${rarity}（全队伤害 / 自己伤害）`);
      for (const r of list) console.log(`  ${r.u.name.padEnd(5, '　')} ${String(Math.round(r.team)).padStart(6)} ${String(Math.round(r.own)).padStart(6)}  ${r.u.skill.name}${r.gold ? `  偷 ${r.gold}` : ''}`);
    }
  } else if (process.argv[2] === 'hidden') {
    console.log('自己伤害：两张满级红卡加起来 → 融合后，打倒 0 / 50 / 150 / 300 个怪');
    for (const id of HIDDEN_IDS) {
      const own = (how) => [5, 6, 7, 8].reduce((n, seed) => n + benchUnit(id, 0, { ...how, seed }).own / 4, 0);
      const both = own({ pair: true });
      const alone = [0, 50, 150, 300].map((kills) => own({ kills }) / both);
      console.log(`  ${UNITS[id].name.padEnd(5, '　')} ${String(Math.round(both)).padStart(7)} → ${alone.map((k) => `${k.toFixed(2)} 倍`).join('  ')}`);
    }
  } else {
    const games = Number(process.argv[2]) || 100;
    const mode = process.argv[3] || 'easy';
    const map = process.argv[4] || FIRST_MAP;
    for (const name of Object.keys(BOTS)) {
      const s = survey(name, games, { mode, map });
      console.log(`${name.padEnd(10)} 通关 ${(s.win * 100).toFixed(0).padStart(3)}%  平均到第 ${s.wave.toFixed(1)} 波  偷到 ${s.stolen.toFixed(0)}  剩血 ${s.lives.toFixed(1)}  时长 ${s.time.toFixed(0)}s  卡住 ${s.stuck}`);
    }
  }
}
