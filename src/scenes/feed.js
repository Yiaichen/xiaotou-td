// 抖音信息流里的玩法：刷到就是一局简单难度，全程只用点一下（平台不许拖、不许弹窗）。
// 点亮圈放单位，点单位升级；宝箱自动打开。画面右边和下边盖着抖音自己的按钮，所有东西都摆在平台给的安全区里。
// 点进详情页后，同一局接着打，见 scenes/detail.js。这里实现的方法见 app.js 里用到 hud 的地方。
import { ENEMIES, MODES, RELICS, SPECIALS, lastWaveOf, relicDesc } from '../core/config.js';
import { MAPS } from '../core/maps.js';
import { UNITS, atLimit, describeSkill } from '../core/units.js';
import { W, createLayers } from '../view/layers.js';
import { CARD_BG, SHADE, createPen, inside, middle, pop } from '../view/pen.js';

const SHOWN = 4; // 一手 6 张里摆出来几张，卡面大一点才好点
const REACH = 72; // 离石台多近算点中（设计尺寸）
const APART = 92; // 亮出来的石台在屏幕上至少隔这么远，手指才不会点错
const WAIT = 0.35; // 还没人动手时，领头的怪走到路的几成就停下来等
const DECK = 150;
const POP_W = 92;
const GAP = 7;

const usable = (game, id) => { const s = game.state; return s.gold >= UNITS[id].cost && !atLimit(s.towers, id) && game.popUsed() + UNITS[id].pop <= s.popCap; };
const idle = (s) => s.wave <= 1 && !s.moves && !s.towers.some(Boolean); // 还没动过手

// 摆出来的几张卡（在手里的第几张）：小偷、最便宜的两张、最贵的一张，按手里的顺序排。同一手牌不会变
export function deckOf(hand) {
  const cheap = hand.map((id, slot) => ({ id, slot })).filter((o) => o.id && o.id !== 'thief').sort((a, b) => UNITS[a.id].cost - UNITS[b.id].cost || a.slot - b.slot);
  const thief = hand.indexOf('thief');
  const picks = thief >= 0 ? [thief, ...cheap.slice(0, SHOWN - 2).map((o) => o.slot)] : cheap.slice(0, SHOWN - 1).map((o) => o.slot);
  if (cheap.length) picks.push(cheap.at(-1).slot);
  return [...new Set(picks)].sort((a, b) => a - b).slice(0, SHOWN);
}

// 玩家没自己挑卡时，替他挑一张：放得下的里面，场上最少的优先，再挑贵的；场上能打的不到 3 个时先挑便宜的，一开局就能连着放几个，辅助单位也先靠后。都放不下就挑最便宜的，点了会说明为什么
export function suggest(game, chosen = null) {
  const s = game.state;
  const deck = deckOf(s.hand);
  if (chosen !== null && deck.includes(chosen)) return { slot: chosen, can: usable(game, s.hand[chosen]) };
  const have = (slot) => s.towers.filter((t) => t?.type === s.hand[slot]).length;
  const cost = (slot) => UNITS[s.hand[slot]].cost;
  const thin = s.towers.filter((t) => t && UNITS[t.type].role !== 'support').length < 3;
  const helper = (slot) => thin && UNITS[s.hand[slot]].role === 'support';
  const ready = deck.filter((slot) => usable(game, s.hand[slot])).sort((a, b) => helper(a) - helper(b) || have(a) - have(b) || (thin ? cost(a) - cost(b) : cost(b) - cost(a)) || a - b);
  if (ready.length) return { slot: ready[0], can: true };
  const rest = deck.filter((slot) => !atLimit(s.towers, s.hand[slot])).sort((a, b) => cost(a) - cost(b));
  return { slot: rest[0] ?? deck[0], can: false };
}

export function createFeed(platform, scene) {
  const pen = createPen();
  const { plate, panel, text, fit, photo, coin, person, price, wide } = pen;
  const layers = createLayers(platform, scene);
  let g = null;
  const paint = (name, key, fn) => layers.paint(name, key, (ctx) => { g = ctx; pen.use(ctx); fn(); });
  let at = null; // 各块的位置
  let open = null; // 亮出来的石台，按好用的程度挑，彼此隔开；换了屏幕或地图重新算
  let screenH = 1560;
  let ready = 0; // 现在点空石台会放手里的第几张

  function resize(size, map) {
    const safe = platform.safeArea();
    const { k, H } = layers.setup(size, safe);
    screenH = H;
    open = null;
    const top = safe.top / k + 6;
    const floor = H - safe.bottom / k - 4;
    // 这个高度范围里，右边能用到哪：避开头像、点赞那一列
    const edge = (y0, y1) => Math.min(W - 10, ...(safe.avoid || []).filter((r) => r.right > size.w * 0.6 && r.bottom > y0 * k && r.top < y1 * k).map((r) => layers.toDesign({ x: r.left, y: 0 }).x - 8));
    const deckY = floor - DECK;
    const right = edge(deckY, floor);
    const cardW = (right - 10 - POP_W - SHOWN * GAP) / SHOWN;
    const row = edge(top, top + 54);
    const share = (from, to) => ({ x: 10 + (row - 10) * from, y: top, w: (row - 10) * (to - from) - 8, h: 54 });
    const strip = { x: 10, y: top + 62, w: edge(top + 62, top + 154) - 10, h: 92 };
    const field = { top: strip.y + strip.h + 6, bottom: deckY - 8 };
    const side = edge(field.top, field.bottom);
    const mid = (10 + right) / 2;
    at = {
      lives: share(0, 0.24), gold: share(0.24, 0.58), wave: { ...share(0.58, 1), w: (row - 10) * 0.42 }, strip,
      cards: Array.from({ length: SHOWN }, (_, i) => ({ x: 10 + i * (cardW + GAP), y: deckY, w: cardW, h: DECK })),
      pop: { x: right - POP_W, y: deckY, w: POP_W, h: DECK },
      mid, again: { x: mid - 190, y: deckY + 20, w: 380, h: 108 }, words: (field.top + field.bottom) / 2,
    };
    layers.add('top', { x: 6, y: top - 4, w: row, h: 62 });
    layers.add('strip', { x: strip.x - 4, y: strip.y - 4, w: strip.w + 8, h: strip.h + 8 });
    layers.add('deck', { x: 4, y: deckY - 6, w: right + 4, h: DECK + 12 });
    layers.add('end', { x: 0, y: field.top, w: right + 10, h: floor - field.top + 4 });
    return { left: layers.toScreen(10), right: layers.toScreen(side), top: field.top * k, bottom: field.bottom * k, pads: MAPS[map].pads, chests: [0, 1, 2].map((i) => layers.toScreen(mid + (i - 1) * 180)) };
  }

  const padSpot = (map, i) => { const [x, z] = MAPS[map].pads[i]; return layers.spot(x, 0.3, z); };
  function openPads(map) {
    if (open?.map === map) return open.list;
    const list = [];
    for (const i of MAPS[map].best) {
      const p = padSpot(map, i);
      if (list.every((o) => { const q = padSpot(map, o); return Math.abs(p.x - q.x) >= APART || Math.abs(p.y - q.y) >= APART; })) list.push(i);
    }
    open = { map, list };
    return list;
  }
  const free = (s) => openPads(s.map).filter((i) => !s.towers[i]);

  // ---- 画 ----
  function drawTop(s, poor) {
    plate(at.lives);
    text(`♥ ${s.lives}`, ...middle(at.lives), 32, s.lives <= 3 ? '#ff7a66' : '#ffd9d0');
    plate(at.gold, poor ? 'rgba(120,20,24,0.9)' : SHADE);
    price(s.gold, ...middle(at.gold), 34, true);
    plate(at.wave);
    const total = lastWaveOf(s.mode);
    const words = s.wave >= total ? '最终决战' : `第 ${Math.max(1, s.wave)}${total === Infinity ? '' : `/${total}`} 波`;
    fit(words, ...middle(at.wave), 31, at.wave.w - 20, s.wave >= total ? '#ff9a86' : '#ffffff', 'center');
  }
  // 固定的一条：现在该做什么、刚才点的结果、来了什么怪
  function lineOf(game, { message, banner, focus }) {
    const s = game.state;
    if (s.phase === 'won' || s.phase === 'lost') return { text: '点「进入详情」玩更多', sub: '困难难度、无尽模式，还有三张新地图', color: '#ffe9a0' };
    if (message) return { text: message.text, sub: message.sub ?? help(game, message), color: message.color || (message.warn ? '#ffd0c0' : '#b8ffa0'), warn: message.warn };
    if (idle(s)) return { text: '点亮圈，放一个单位', sub: '怪物正往宝库走，把它们拦下来', color: '#ffe9a0' };
    if (banner) return { text: banner.text, sub: banner.sub, color: banner.color || '#ffe9a0' };
    const { slot, can } = suggest(game, focus.slot);
    if (can && free(s).length) return { text: `点亮圈，放「${UNITS[s.hand[slot]].name}」`, sub: '点下面的卡，可以换一个放', color: '#ffe9a0' };
    if (upgrades(game).length) return { text: '点带绿箭头的单位升级', sub: '升级后更强，样子也会变', color: '#b8ffa0' };
    if (full(game) && s.gold >= (game.popPrice() ?? Infinity)) return { text: '人口满了，点「加人口」', sub: '加了才能放更多单位', color: '#ffc98a' };
    const next = s.plan.findIndex((w, i) => i >= s.wave && w.special.length);
    if (next < 0) return { text: '打倒怪物攒金币', sub: '金币够了就能放单位、升级', color: '#ffffff' };
    const type = s.plan[next].special[0];
    return { text: '打倒怪物攒金币', sub: `第 ${next + 1} 波来${ENEMIES[type].name}：${SPECIALS[type].trait}`, color: '#ffffff' };
  }
  const full = (game) => deckOf(game.state.hand).every((slot) => game.popUsed() + UNITS[game.state.hand[slot]].pop > game.state.popCap);
  function help(game, { need, lack }) {
    if (need === 'gold') return `还差 ${lack} 金币，打倒怪物会掉金币`;
    if (need !== 'pop') return '';
    const cost = game.popPrice();
    return cost === null ? '人口已经加到头了' : game.state.gold >= cost ? '点下面的「加人口」' : `再攒 ${Math.ceil(cost - game.state.gold)} 金币就能加人口`;
  }
  function drawStrip({ text: str, sub, color, warn }) {
    const r = at.strip;
    plate(r, warn ? 'rgba(112,18,28,0.92)' : SHADE, 18);
    fit(str, r.x + r.w / 2, r.y + (sub ? 31 : r.h / 2 + 2), 38, r.w - 36, color, 'center');
    if (sub) fit(sub, r.x + r.w / 2, r.y + 68, 28, r.w - 36, '#f2ecff', 'center');
  }
  function drawCard(game, r, slot, on) {
    const s = game.state;
    const id = s.hand[slot];
    const def = UNITS[id];
    const done = atLimit(s.towers, id);
    const dull = !usable(game, id);
    panel(r, CARD_BG[def.rarity], on ? '#fff04a' : null, 16, on ? 6 : 2);
    const art = { x: r.x + 6, y: r.y + 6, w: r.w - 12, h: 80 };
    plate(art, 'rgba(255,255,255,0.2)', 11);
    photo(scene.portrait(id), art, r.x + r.w / 2 - 50, art.y - 6, 100);
    if (dull) plate(art, 'rgba(22,16,32,0.55)', 11);
    plate({ x: r.x + 6, y: r.y + 86, w: r.w - 12, h: r.h - 92 }, 'rgba(18,12,26,0.74)', 11);
    fit(def.name, r.x + r.w / 2, r.y + 104, 28, r.w - 16, dull ? '#cfc8d8' : '#ffffff', 'center');
    if (done) text('放满了', r.x + r.w / 2, r.y + 130, 26, '#cfc8d8'); else price(def.cost, r.x + r.w / 2, r.y + 130, 28, s.gold >= def.cost);
  }
  function drawPop(game) {
    const r = at.pop;
    const cost = game.popPrice();
    const can = cost !== null && game.state.gold >= cost;
    const now = can && full(game);
    panel(r, can ? ['#ffb43c', '#c46a14'] : ['#8a6538', '#573a20'], now ? '#fff04a' : null, 16, now ? 6 : 2);
    person(r.x + r.w / 2, r.y + 34, 28, '#ffffff');
    text(`${game.popUsed()}/${game.state.popCap}`, r.x + r.w / 2, r.y + 72, 28, '#fff3dc');
    fit('加人口', r.x + r.w / 2, r.y + 102, 28, r.w - 8, '#ffffff', 'center');
    if (cost === null) text('已满', r.x + r.w / 2, r.y + 130, 26, '#e8dfd2'); else fit(String(cost), r.x + r.w / 2, r.y + 130, 28, r.w - 12, can ? '#ffe27a' : '#ffb0a0', 'center');
  }
  function drawDeck(game) {
    deckOf(game.state.hand).forEach((slot, i) => drawCard(game, at.cards[i], slot, slot === ready));
    drawPop(game);
  }
  function drawEnd(game, best, reveal, record) {
    const s = game.state;
    const won = s.phase === 'won';
    const q = (from, to) => Math.max(0, Math.min(1, (reveal - from) / (to - from)));
    const [x, y] = [at.mid, at.words];
    const zoom = pop(q(0, 0.35));
    g.save(); g.translate(x, y - 110); g.scale(zoom, zoom);
    text(won ? '守住了！' : '宝库被搬空了', 0, 0, won ? 104 : 84, won ? '#ffdf6a' : '#e6dcff', 'center', 16);
    g.restore();
    const count = String(Math.round(s.stolen * (1 - (1 - q(0.2, 0.75)) ** 3)));
    const w = wide(count, 92);
    coin(x - w / 2 - 12, y + 14, 34);
    text(count, x + 34, y + 16, 92, '#ffd23f', 'center', 13);
    text(record ? '偷到的金币，刷新最高纪录！' : `偷到的金币 · 最高 ${best.stolen}`, x, y + 88, 32, '#ffffff', 'center', 8);
    text(MODES[s.mode].endless ? `守到第 ${s.wave} 波` : `${MODES[s.mode].name}难度 · 第 ${s.wave}/${lastWaveOf(s.mode)} 波`, x, y + 136, 32, '#e6dcff', 'center', 8);
    panel(at.again, ['#ffcf52', '#e58a18'], '#fff0b0', 30, 5);
    text('再来一局', ...middle(at.again), 46, '#4a2805');
  }
  // 钱够升级的单位
  const upgrades = (game) => game.state.towers.flatMap((t, pad) => { const cost = t && game.upgradePrice(pad); return cost && game.state.gold >= cost ? [{ pad }] : []; });

  return {
    tapOnly: true, // 只认点一下，app.js 不处理拖动
    fitsMap: true, // 镜头跟着每张地图的石台走
    resize,
    dispose: () => layers.clear(),
    tips: () => [], // 该做什么一直写在那一条里，不用另外出提示
    // 每一帧先问一声：返回 false 就先停住。第一次来的人还没动手时，怪走一段就等着；宝箱自动开
    before(game) {
      const s = game.state;
      if (s.phase === 'relic') game.pickRelic(Math.max(0, s.relicOffer.findIndex((id) => id !== 'fusion'))); // 三圣归一在这里很难凑齐，不挑
      return !idle(s) || !s.enemies.some((e) => e.d / MAPS[s.map].tracks[e.route].length > WAIT);
    },
    note(e, state) {
      if (e.type !== 'relic') return null;
      return { text: `打开宝箱：${RELICS[e.id].name}`, sub: relicDesc(e.id, state).replace(/\n/g, ''), color: '#ffdf6a', hold: 3.2 };
    },
    about: (id) => ({ text: `下一个放「${UNITS[id].name}」`, sub: describeSkill(id, 0), color: '#ffe9a0' }), // 点了一张卡
    // 放好、升级好以后，顺便说下一步
    advice(game) { const s = game.state; return suggest(game).can && free(s).length ? '还能接着放' : `剩 ${s.gold} 金币，打倒怪物会掉金币`; },
    aim(game, focus) {
      const { slot, can } = suggest(game, focus.slot);
      return { ...focus, card: game.state.phase === 'play' && can ? game.state.hand[slot] : null, only: free(game.state) };
    },
    draw(game, { focus, message, banner, records, reveal = 1, record = false }) {
      const s = game.state;
      const over = s.phase === 'won' || s.phase === 'lost';
      const line = lineOf(game, { message, banner, focus });
      ready = suggest(game, focus.slot).slot;
      paint('top', JSON.stringify([s.lives, s.gold, s.wave, message?.need === 'gold']), () => drawTop(s, message?.need === 'gold'));
      paint('strip', JSON.stringify(line), () => drawStrip(line));
      paint('deck', over ? null : JSON.stringify([s.hand, ready, s.hand.map((id) => [usable(game, id), s.gold >= UNITS[id].cost, atLimit(s.towers, id)]), game.popUsed(), s.popCap, game.popPrice(), s.gold >= (game.popPrice() ?? Infinity)]), () => drawDeck(game));
      paint('end', over ? JSON.stringify([s.phase, s.stolen, reveal]) : null, () => drawEnd(game, records[s.mode], reveal, record));
      scene.label(over ? [] : upgrades(game));
    },
    // 点到了什么：{ kind, index }
    pick(point, state, screen, focus) {
      const { x, y } = layers.toDesign(point);
      if (state.phase === 'won' || state.phase === 'lost') return inside(at.again, x, y) ? { kind: 'again' } : null;
      const deck = deckOf(state.hand);
      const card = at.cards.findIndex((r, i) => i < deck.length && inside(r, x, y));
      if (card >= 0) return { kind: 'card', index: deck[card] };
      if (inside(at.pop, x, y)) return { kind: 'pop' };
      const index = this.padAt(point, state);
      return index === null ? null : { kind: 'put', index, slot: ready };
    },
    // 离手指最近的石台：亮出来的，或者上面有单位的
    padAt(point, state) {
      const { x, y } = layers.toDesign(point);
      if (y < at.strip.y + at.strip.h || y > screenH) return null;
      let best = null;
      const shown = openPads(state.map);
      MAPS[state.map].pads.forEach((_, index) => {
        if (!state.towers[index] && !shown.includes(index)) return;
        const p = padSpot(state.map, index);
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < REACH && (!best || d < best.d)) best = { index, d };
      });
      return best && best.index;
    },
    openPads,
    layout: () => at,
  };
}
