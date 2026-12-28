import test from 'node:test';
import assert from 'node:assert/strict';
import { createHud, damageRows, short, wholePercent } from '../src/view/hud.js';
import { createPlates } from '../src/view/podium.js';
import { createGame } from '../src/core/game.js';
import { MAPS, pointAt } from '../src/core/maps.js';
import { SPECIALS, TRAITS } from '../src/core/config.js';
import { RELICS } from '../src/core/relics.js';
import { GROW, HIDDEN_IDS, RARITY, SYNERGIES, UNITS, canPlace } from '../src/core/units.js';
import { GROUPS, HIDDEN_NOTE, HOW, PAGES, membersOf } from '../src/view/help.js';
import { fakeScreen } from './fake-screen.mjs';

const NONE = { slot: null, card: null, pad: null, moving: false, fusing: false, over: null, tag: null, special: false, odds: false };
const RECORD = { stolen: 0, wave: 0, wins: 0 };
function setup(size, right = size[0] - 8, muteButton = true, friends = null) {
  return fakeScreen(size, { title: '小偷塔防', muteButton, friends, safeArea: () => ({ top: 20, bottom: 8, topRight: right }) }, createHud);
}
const SCREENS = [[430, 932], [375, 812, 234], [375, 667], [360, 780, 220], [320, 568]];
// 在屏幕上一格一格地点，找出某个按钮的范围
function area(t, game, kind, screen, focus, rank, within) { return areas(t, game, [kind], screen, focus, rank, within)[kind] || null; }
// 一次找几个。只看 within 圈出来的那块，不给就看全屏
function areas(t, game, kinds, screen, focus, rank, within = { l: 0, r: t.w, t: 0, b: t.h }) {
  const found = {};
  for (let y = 2 + 4 * Math.max(0, Math.ceil((within.t - 2) / 4)); y < Math.min(t.h, within.b); y += 4) {
    for (let x = 2 + 4 * Math.max(0, Math.ceil((within.l - 2) / 4)); x < Math.min(t.w, within.r); x += 4) {
      const kind = t.hud.pick({ x, y }, game.state, screen, focus, rank)?.kind;
      if (!kinds.includes(kind)) continue;
      const box = found[kind] ||= { l: x, r: x, t: y, b: y };
      box.l = Math.min(box.l, x); box.r = Math.max(box.r, x); box.t = Math.min(box.t, y); box.b = Math.max(box.b, y);
    }
  }
  return found;
}

test('点场上的单位，头顶的升级、移动、卖出按钮完整露在屏幕里，手指点得到', () => {
  for (const [w, h, right] of SCREENS) for (const [map, { pads }] of Object.entries(MAPS)) {
    const t = setup([w, h], right);
    const game = createGame(1, 'easy', map);
    Object.assign(game.state, { gold: 1e6, popCap: 99 });
    pads.forEach((_, pad) => { game.state.hand[0] = 'archer'; assert.ok(game.build(pad, 0).ok); });
    pads.forEach((p, pad) => {
      const focus = { ...NONE, pad };
      const words = t.draw(game, { focus }).map((o) => o.s);
      assert.ok(words.includes('升级') && words.includes('移动') && words.includes('1分钟1次') && words.includes('卖出'));
      const head = t.scene.project(p[0], 1.2, p[1]);
      const round = { l: head.x - 260, r: head.x + 260, t: head.y - 110, b: head.y + 60 };
      const { upgrade: up, move, sell } = areas(t, game, ['upgrade', 'move', 'sell'], 'play', focus, null, round);
      for (const b of [up, move, sell]) {
        assert.ok(b && b.l >= 2 && b.r <= w - 2 && b.t > 60 * t.k, `${w}x${h} ${map} 位置 ${pad}`);
        assert.ok(b.r - b.l >= 40 && b.b - b.t >= 30, `${w}x${h} 按钮太小`);
      }
      assert.ok(up.r <= move.l + 4 && move.r <= sell.l + 4, '按钮不重叠');
      assert.ok(up.l < head.x + 90 && sell.r > head.x - 90, '按钮在单位头顶附近');
    });
  }
});

test('移动：等的时候写还剩几秒，挑位置时收起按钮；字不出按钮', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(1, 'hell');
    Object.assign(game.state, { gold: 1e6, popCap: 99, lives: 1e6 });
    game.state.hand[0] = 'archer';
    game.build(5, 0);
    const picked = { ...NONE, pad: 5, moving: true };
    const choosing = t.draw(game, { focus: picked });
    assert.ok(!choosing.some((o) => ['升级', '移动', '卖出'].includes(o.s)));
    assert.equal(area(t, game, 'sell', 'play', picked), null, '挑位置的时候点不到卖出');
    assert.ok(game.move(5, 6).ok);
    const words = t.draw(game, { focus: { ...NONE, pad: 6 } });
    const wait = words.find((o) => o.s === '还要60秒');
    const [up, sell] = ['升级', '卖出'].map((s) => words.find((o) => o.s === s));
    assert.ok(wait && wide(wait) < 112 && up.x < wait.x && wait.x < sell.x, `${w}x${h}`);
    game.update(0.2); for (let i = 0; i < 40; i++) game.update(0.25);
    assert.ok(t.draw(game, { focus: { ...NONE, pad: 6 } }).some((o) => o.s === '还要50秒'));
  }
});

test('没点单位时没有升级和卖出；满级后写“已满级”', () => {
  const t = setup([430, 932]);
  const game = createGame(1);
  Object.assign(game.state, { gold: 1e6, popCap: 99 });
  game.state.hand[0] = 'archer';
  game.build(5, 0);
  assert.ok(!t.draw(game).some((o) => ['升级', '卖出'].includes(o.s)));
  assert.equal(area(t, game, 'upgrade', 'play', NONE), null);
  game.upgrade(5); game.upgrade(5);
  assert.ok(t.draw(game, { focus: { ...NONE, pad: 5 } }).some((o) => o.s === '已满级'));
});

test('选地图：写着名字和特点，两边箭头能换，不和别的按钮重叠', () => {
  for (const [w, h, right] of SCREENS) for (const [map, m] of Object.entries(MAPS)) {
    const t = setup([w, h], right);
    const game = createGame(1, 'easy', map);
    const words = t.draw(game, { screen: 'menu' }).map((o) => ({ ...o }));
    const name = words.find((o) => o.s === m.name);
    assert.ok(name && words.some((o) => o.s === m.desc && wide(o) < 420), `${w}x${h} ${map}`);
    const found = areas(t, game, ['place', 'help', 'rank', 'mode'], 'menu', NONE);
    assert.ok(found.place.l >= 0 && found.place.r < w && found.place.b < Math.min(found.help.t, found.rank.t, found.mode.t), `${w}x${h} 箭头压到别的按钮`);
    assert.ok(found.place.t > words.find((o) => o.s === '智取怪物金币，守住宝库').y * t.k + 10, `${w}x${h} 箭头压到标题`);
    const y = name.y * t.k;
    assert.equal(t.hud.pick({ x: w * 0.13, y }, game.state, 'menu', NONE).step, -1);
    assert.equal(t.hud.pick({ x: w * 0.87, y }, game.state, 'menu', NONE).step, 1);
    assert.equal(t.hud.pick({ x: w / 2, y }, game.state, 'menu', NONE), null, '点名字不算');
  }
});

test('选难度画面三块都点得到，字不出框也不重叠，纪录写在上面', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(1);
    const words = t.draw(game, { screen: 'menu', records: { easy: { ...RECORD, wins: 128, wave: 15 }, hard: { ...RECORD, wave: 28 }, hell: { ...RECORD, wins: 1, wave: 73 } } }).map((o) => ({ ...o }));
    for (const s of ['小偷塔防', '简单', '困难', '无尽模式', '15 波', '30 波', '不限波数', '看你能守到第几波', '最远第 73 波', '已通关 128 次', '最远第 28 波']) assert.ok(words.some((o) => o.s === s), s);
    const y = h - 60;
    ['easy', 'hard', 'hell'].forEach((mode, i) => {
      assert.equal(t.hud.pick({ x: w * (i + 0.5) / 3, y }, game.state, 'menu', NONE).mode, mode);
      const [l, r] = [20 + i * 231, 20 + i * 231 + 218];
      const mine = words.filter((o) => o.align === 'center' && o.x > l && o.x < r && o.y > 720 * h / w - 8 / t.k - 24 - 330);
      assert.equal(mine.length, 4, mode);
      for (const o of mine) { const half = [...o.s].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.56), 0) * o.size / 2; assert.ok(o.x - half > l + 6 && o.x + half < r - 6, `${o.s} 出框`); }
    });
  }
});

test('刷新按钮：第一次写“首次免费”，之后写价格', () => {
  const t = setup([375, 812, 234], 234);
  const game = createGame(1);
  game.state.gold = 5000;
  assert.ok(t.draw(game).some((o) => o.s === '首次免费'));
  for (const price of ['100', '200', '300']) { game.refresh(); const words = t.draw(game).map((o) => o.s); assert.ok(words.includes(price) && !words.includes('首次免费'), price); }
});

test('微信胶囊旁边的波次牌：两位数波次也不和倒计时挤在一起', () => {
  const t = setup([375, 812, 234], 234);
  const game = createGame(1, 'hard');
  Object.assign(game.state, { wave: 28, waveTimer: 18 });
  const words = t.draw(game);
  const wave = words.find((o) => o.s === '28/30 波');
  const wait = words.find((o) => o.s === '18秒');
  const width = (o) => [...o.s].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.6), 0) * o.size;
  assert.ok(wave.x + width(wave) < wait.x - width(wait), '重叠了');
  assert.ok(wait.x <= 234 / 375 * 720);
});

test('暂停画面里有声音开关；抖音由宿主管声音，不画开关', () => {
  const game = createGame(1);
  const on = setup([430, 932]);
  assert.ok(on.draw(game, { screen: 'pause' }).some((o) => o.s === '音乐'));
  for (const kind of ['resume', 'sound', 'music', 'quit']) assert.ok(area(on, game, kind, 'pause', NONE), kind);
  const off = setup([430, 932], 420, false);
  assert.ok(!off.draw(game, { screen: 'pause' }).some((o) => ['音乐', '音效'].includes(o.s)));
  for (const kind of ['sound', 'music']) assert.equal(area(off, game, kind, 'pause', NONE), null);
  assert.ok(area(off, game, 'quit', 'pause', NONE));
});

test('下一个特殊关提前预告，点一下看特点和对策', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(4, 'hard');
    const words = t.draw(game).map((o) => o.s);
    assert.ok(words.some((s) => s.startsWith('3 波 ')), words.join());
    assert.ok(area(t, game, 'special', 'play', NONE));
    assert.ok(t.draw(game, { focus: { ...NONE, special: true } }).some((o) => o.s === '第 3 波'));
    for (const kind of ['pause', 'odds', 'pop', 'refresh', 'chest']) assert.ok(area(t, game, kind, 'play', NONE), kind);
  }
});

const wide = (o) => [...o.s].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.6), 0) * o.size;

test('加人口、刷新、买宝箱是塔卡上方的三个大按钮，不和塔卡、地图重叠', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(4, 'hard');
    t.draw(game);
    const [pop, refresh, chest, card] = ['pop', 'refresh', 'chest', 'card'].map((kind) => area(t, game, kind, 'play', NONE));
    for (const b of [pop, refresh, chest]) {
      assert.ok(b.b < card.t && b.t >= t.region.bottom, `${w}x${h} ${JSON.stringify(b)}`);
      assert.ok(b.b - b.t >= 30 && b.r - b.l >= w * 0.27, `${w}x${h} 太小`);
    }
    assert.ok(pop.r < refresh.l && refresh.r < chest.l && t.region.top < t.region.bottom - 180);
  }
});

test('三个按钮上的字都在框里，名字、人数和价签不挤在一起：四位数价格、首次免费、免费几次、已满、很贵的宝箱', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(1, 'hell');
    const { state } = game;
    const seen = {};
    const check = () => {
      const words = t.draw(game).filter((o) => o.y * t.k > t.region.bottom);
      for (const o of words) seen[o.s] = o;
      const box = (o) => { const n = wide(o); const l = o.align === 'center' ? o.x - n / 2 : o.align === 'right' ? o.x - n : o.x; return { l, r: l + n, t: o.y - o.size / 2, b: o.y + o.size / 2 }; };
      for (const kind of ['pop', 'refresh', 'chest']) {
        const a = area(t, game, kind, 'play', NONE);
        const mine = words.filter((o) => { const b = box(o); const x = (b.l + b.r) / 2 * t.k; return x > a.l && x < a.r && o.y * t.k > a.t && o.y * t.k < a.b; }).map((o) => [o.s, box(o)]);
        for (const [s, b] of mine) assert.ok(b.l * t.k >= a.l && b.r * t.k <= a.r && b.t * t.k >= a.t - 1 && b.b * t.k <= a.b + 1, `${w}x${h} ${s} 出框`);
        mine.forEach(([s, p], i) => mine.slice(i + 1).forEach(([z, q]) => assert.ok(p.r <= q.l || q.r <= p.l || p.b <= q.t + 1 || q.b <= p.t + 1, `${w}x${h} ${s} 碰到 ${z}`)));
      }
    };
    check();
    Object.assign(state, { popBought: 11, popCap: 46, gold: 0, refreshes: 12, chestsBought: 7 });
    check();
    Object.assign(state, { freeRefreshes: 2, chestsBought: 9 });
    check();
    Object.assign(state, { popBought: 500, chestsBought: 13 });
    check();
    for (const s of ['加人口', '刷新塔卡', '买宝箱', '0/46', '首次免费', '500', '1200', '64000', '免费2次', '已满']) assert.ok(seen[s], `没画 ${s}`);
  }
});

test('买来的宝箱写明不能换，点那里没反应；卡照样能挑', () => {
  const t = setup([390, 844], 234);
  const game = createGame(4);
  Object.assign(game.state, { gold: 500, wave: 1, waveTimer: 9 });
  t.draw(game);
  assert.ok(area(t, game, 'chest', 'play', NONE));
  assert.ok(game.buyChest().ok);
  const words = t.draw(game).map((o) => o.s);
  assert.ok(words.includes('买来的不能换') && !words.includes('换一批') && !words.includes('已经换过了'));
  for (const kind of ['reroll', 'chest']) assert.equal(area(t, game, kind, 'play', NONE), null, kind);
  assert.ok(area(t, game, 'relic', 'play', NONE));
});

test('玩法说明：四页都放得下、不出框、不压到返回；羁绊能点开看每一个', () => {
  const page = (t, game, help, known = []) => t.draw(game, { screen: 'help', help, known }).map((o) => ({ ...o }));
  const reach = (o) => (o.align === 'center' ? [o.x - wide(o) / 2, o.x + wide(o) / 2] : o.align === 'right' ? [o.x - wide(o), o.x] : [o.x, o.x + wide(o)]);
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(1);
    const fits = (words, name) => {
      const back = words.find((o) => o.s === '返回');
      for (const o of words) {
        const [l, r] = reach(o);
        assert.ok(l >= 36 && r <= 684, `${w}x${h} ${name} 出框：${o.s}`);
        if (o !== back) assert.ok(o.y + o.size / 2 < back.y - 44, `${w}x${h} ${name} 压到返回：${o.s}`);
      }
      const same = words.filter((o) => o.align === 'left').sort((a, b) => a.y - b.y); // 同一列上下两行不叠
      same.forEach((a, i) => same.slice(i + 1).forEach((b) => { const [p, q] = [reach(a), reach(b)]; if (p[1] > q[0] && q[1] > p[0]) assert.ok(b.y - a.y >= (a.size + b.size) / 2 - 1, `${w}x${h} ${name} 叠了：${a.s} / ${b.s}`); }));
    };
    const how = page(t, game, { page: 'play', tag: 'thief', from: 'menu' });
    fits(how, '怎么玩');
    const heads = HOW.map((o) => how.findIndex((q) => q.s === o.title));
    heads.forEach((from, i) => {
      assert.ok(from >= 0, HOW[i].title);
      const lines = how.slice(from + 1, heads[i + 1] ?? how.length).filter((q) => q.s.length > 1 && HOW[i].text.replace(/ /g, '').includes(q.s.replace(/ /g, ''))).length;
      assert.ok(lines >= 1 && lines <= 2, `${HOW[i].title}写了 ${lines} 行，框里只放得下两行`);
    });
    assert.ok(!how.some((o) => /^[，。、；：]/.test(o.s)), '标点不放在行首');
    for (const tag of Object.keys(SYNERGIES)) {
      const words = page(t, game, { page: 'synergy', tag, from: 'menu' });
      fits(words, SYNERGIES[tag].name);
      for (const id of membersOf(tag)) assert.ok(words.some((o) => o.s === UNITS[id].name), `${tag} 少了 ${id}`);
      for (const v of SYNERGIES[tag].v) assert.ok(words.some((o) => o.s === SYNERGIES[tag].desc.replace('{v}', v)));
    }
    const special = page(t, game, { page: 'special', tag: 'thief', from: 'menu' });
    fits(special, '特殊怪');
    for (const o of Object.values(SPECIALS)) assert.ok(special.some((q) => q.s === `对策：${o.tip}`), o.trait);
    for (const known of [[], HIDDEN_IDS]) for (const id of HIDDEN_IDS) { // 图鉴：合成过的写名字和两个技能，没合成过的只写配方
      const words = page(t, game, { page: 'hidden', book: id, tag: 'thief', from: 'menu' }, known);
      fits(words, `隐藏卡 ${UNITS[id].name}`);
      assert.ok(!words.some((o) => /^[，。、；：」]|「$/.test(o.s)), '标点不放在行首，左引号不放在行尾');
      const all = words.map((o) => o.s).join('');
      assert.ok(!/NaN|undefined|[{}]/.test(all), all);
      for (const other of HIDDEN_IDS) assert.equal(words.some((o) => o.s === UNITS[other].name), known.includes(other), UNITS[other].name);
      for (const red of UNITS[id].parents) assert.ok(all.includes(UNITS[red].name), '配方一直看得到');
      for (const skill of [UNITS[id].passive, UNITS[id].active]) assert.equal(all.includes(skill.name), known.includes(id), skill.name);
    }
    // 点得到
    const hit = (x, y, help) => t.hud.pick({ x: x * t.k, y: y * t.k }, game.state, 'help', NONE, null, help);
    const help = { page: 'synergy', tag: 'thief', from: 'menu' };
    const at = page(t, game, help);
    const click = (s) => { const o = at.find((q) => q.s === s && q.align === 'center'); return hit(o.x, o.y, help); };
    assert.deepEqual(click('特殊怪'), { kind: 'page', page: 'special' });
    assert.deepEqual(click('隐藏卡'), { kind: 'page', page: 'hidden' });
    for (const [tag, def] of Object.entries(SYNERGIES)) assert.deepEqual(click(def.name), { kind: 'look', tag });
    assert.deepEqual(click('返回'), { kind: 'back' });
    assert.ok(area(t, game, 'help', 'menu', NONE).r < area(t, game, 'rank', 'menu', NONE).l, '选难度画面有入口，不和排行榜重叠');
    assert.ok(area(t, game, 'help', 'pause', NONE), '暂停画面有入口');
  }
});

test('玩法说明写的和规则一致；从对局里点开，标出场上凑了几种；第一次开局按钮是“知道了，开始”', () => {
  assert.equal(GROUPS.flatMap(([, tags]) => tags).length, Object.keys(SYNERGIES).length);
  for (const [id, r] of Object.entries(RARITY)) if (id !== 'hidden') assert.ok(HOW.some((o) => o.text.includes(`${r.name} ${r.pop}`)));
  assert.ok(PAGES.some(([, title]) => title === '隐藏卡') && HIDDEN_NOTE.includes('融合'));
  const game = createGame(1, 'hard');
  const first = game.state.plan.findIndex((w) => w.special.length) + 1;
  assert.ok(HOW.at(-1).text.includes(`每 ${first} 波`) && game.state.plan[first * 2 - 1].special.length);
  const t = setup([375, 812, 234], 234);
  Object.assign(game.state, { gold: 1e6, popCap: 99 });
  ['archer', 'archer', 'knight', 'king'].forEach((id, pad) => { game.state.hand[0] = id; game.build(pad, 0); });
  const draw = (help) => t.draw(game, { screen: 'help', help }).map((o) => o.s);
  assert.ok(draw({ page: 'synergy', tag: 'kingdom', from: 'pause' }).includes('场上现在有 3 种'));
  assert.ok(draw({ page: 'synergy', tag: 'kingdom', from: 'menu' }).includes('阵营羁绊'));
  assert.ok(draw({ page: 'play', tag: 'thief', from: 'menu', start: 'easy' }).includes('知道了，开始'));
  // 点卡时，说明板上的羁绊写着凑了几种
  const card = t.draw(game, { focus: { ...NONE, slot: 0, card: 'crossbow' } }).map((o) => o.s);
  assert.ok(card.includes('王国 3/4') && card.includes('射手 1/2'), card.join());
});

test('单位头顶弹着按钮时，地图中间的提示不盖住按钮', () => {
  for (const [w, h, right] of SCREENS) for (const [map, { pads }] of Object.entries(MAPS)) {
    const t = setup([w, h], right);
    const game = createGame(1, 'easy', map);
    Object.assign(game.state, { gold: 1e6, popCap: 99 });
    pads.forEach((_, pad) => { game.state.hand[0] = 'archer'; game.build(pad, 0); });
    game.state.gold = 0;
    pads.forEach((_, pad) => {
      const focus = { ...NONE, pad };
      const r = game.upgrade(pad);
      t.draw(game, { focus }); // 先收起上一条，不然内容没变就不重画
      const lines = t.draw(game, { clock: 9, focus, message: { text: r.reason, need: r.need, lack: r.lack, warn: true, at: 8 } }).filter((o) => o.s === '金币不够' || /^还差/.test(o.s));
      assert.equal(lines.length, 2, `${w}x${h} ${map} ${pad}`);
      for (const { y, size } of lines) for (const edge of [-0.6, 0, 0.6]) for (let x = 60; x < 660; x += 20) {
        const hit = t.hud.pick({ x: x * t.k, y: (y + size * edge) * t.k }, game.state, 'play', focus)?.kind;
        assert.ok(!['upgrade', 'sell'].includes(hit), `${w}x${h} ${map} 石台 ${pad} 的按钮被提示盖住`);
      }
    });
  }
});

test('没成功的原因写在地图中间的大字里，并告诉玩家怎么办', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(1);
    const show = (r, focus = NONE) => t.draw(game, { clock: 9, focus, message: { text: r.reason, need: r.need, lack: r.lack, warn: true, at: 8 } }).map((o) => ({ ...o }));
    const check = (words, s) => {
      const o = words.find((q) => q.s === s);
      assert.ok(o, `${w}x${h} ${s}`);
      assert.ok(o.y * t.k > h * 0.25 && o.y * t.k < h * 0.72, `${s} 不在中间`);
      assert.ok(wide(o) < 660, `${s} 出框`);
      return o;
    };
    game.state.hand = ['king', 'fox', 'archer', 'archer', 'archer', 'archer'];
    game.state.gold = 80;
    let words = show(game.build(0, 0));
    assert.ok(check(words, '金币不够').size >= 44);
    check(words, '还差 420 金币');
    game.state.gold = 2000;
    game.build(5, 0);
    const full = game.build(0, 1);
    assert.equal(full.need, 'pop');
    words = show(full);
    check(words, '人口不够，灵狐剑客要占 3 人口');
    check(words, '点下面的「加人口」');
    game.state.gold = 30;
    check(show(full), '再攒 70 金币就能加人口');
    assert.ok(!t.draw(game, { clock: 9, screen: 'pause', message: { text: '金币不够', warn: true, at: 8 } }).some((o) => o.s === '金币不够'), '暂停时不显示');
  }
});

test('新手提示按先后出：拖卡、人口满了、羁绊、刷新、升级；照做了就不再提，老玩家只提要紧的', () => {
  const t = setup([375, 812, 234], 234);
  const game = createGame(1);
  const ids = () => t.hud.tips(game).map((o) => o.id);
  assert.deepEqual(ids(), ['drag']);
  game.state.gold = 1000;
  game.state.hand = ['knight', 'knight', 'archer', 'king', 'king', 'king'];
  game.build(0, 0);
  assert.deepEqual(ids(), ['synergy', 'refresh', 'upgrade']);
  const hint = t.hud.tips(game)[0];
  assert.equal(hint.text, '再放「弓箭手」激活羁绊');
  assert.equal(hint.sub, '王国：全体攻击 +18%');
  assert.deepEqual(t.hud.tips(game, false), []);
  game.build(1, 0); game.build(2, 2);
  assert.deepEqual(ids(), ['pop', 'chips', 'refresh', 'upgrade'], '激活以后改成告诉玩家去哪里看');
  assert.deepEqual(t.hud.tips(game, false).map((o) => o.id), ['pop']);
  game.buyPop(); game.refresh(); game.upgrade(0);
  assert.deepEqual(ids().filter((id) => id !== 'pop'), ['chips']);
  game.state.wave = 2;
  const next = t.hud.tips(game).find((o) => o.id === 'special'); // 第 3 波来特殊怪，提前一波说对策
  const trait = SPECIALS[game.state.plan[2].special[0]];
  assert.deepEqual([next.text, next.sub], [`下一波：${trait.trait}`, trait.tip]);
  game.state.phase = 'relic';
  assert.deepEqual(ids(), []);
});

test('无尽模式：右上角写这一波的特性，点开看效果、对策和下一波', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(4, 'hell');
    const { plan } = game.state;
    const name = (i) => SPECIALS[plan[i].trait].trait;
    assert.ok(t.draw(game).some((o) => o.s === `1 波 ${name(0)}`));
    game.state.waveTimer = 0;
    game.update(0.2);
    assert.ok(t.draw(game).some((o) => o.s === name(0)));
    assert.ok(area(t, game, 'special', 'play', NONE));
    const words = t.draw(game, { focus: { ...NONE, special: true } });
    const find = (s) => { const o = words.find((q) => q.s === s); assert.ok(o, s); return o; };
    const [title, next] = [find(`${name(0)}：整波怪都有`), find(`下一波：${name(1)}`)];
    find(TRAITS[plan[0].trait].desc);
    const width = (o) => [...o.s].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.6), 0) * o.size;
    assert.ok(title.x + width(title) < next.x - width(next), '重叠了');
  }
});

test('通关后提示挑战更高的难度，无尽已经是最高的', () => {
  for (const [mode, label] of [['easy', '挑战困难'], ['hard', '挑战无尽'], ['hell', '换难度']]) {
    const t = setup([375, 812, 234], 234);
    const game = createGame(1, mode);
    Object.assign(game.state, { phase: 'won', wave: game.state.plan.length });
    assert.ok(t.draw(game).some((o) => o.s === label), label);
  }
});

test('无尽模式：顶栏和暂停只写第几波，结算写守到第几波，不写输赢；写得下三位数', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(4, 'hell');
    Object.assign(game.state, { wave: 128, waveTimer: 17.5, gold: 123456 });
    const all = t.draw(game).map((o) => ({ ...o }));
    const [wave, wait] = ['第 128 波', '18秒'].map((s) => all.find((o) => o.s === s));
    assert.ok(wave && wait, '顶栏写第几波和倒计时');
    const end = wave.align === 'left' ? wave.x + wide(wave) : wave.x + wide(wave) / 2;
    assert.ok(end < wait.x - wide(wait), `${w}x${h} 波次和倒计时叠了`);
    const paused = t.draw(game, { screen: 'pause' }).map((o) => o.s);
    assert.ok(paused.includes('无尽模式 · 第 128 波') && paused.includes('结束并结算'));
    assert.ok(t.draw(game, { screen: 'pause', leaving: true }).some((o) => o.s === '再点一次，结束这局' && wide(o) < 400));
    Object.assign(game.state, { phase: 'lost', stolen: 5000 });
    const records = { easy: RECORD, hard: RECORD, hell: { ...RECORD, stolen: 9000, wave: 140 } };
    const lost = t.draw(game, { records }).map((o) => o.s);
    assert.ok(lost.includes('守到第 128 波') && lost.includes('无尽模式 · 最远第 140 波') && lost.includes('128') && !lost.includes('宝库被搬空了'));
    assert.ok(t.draw(game, { records, far: true }).some((o) => o.s === '无尽模式 · 刷新最远纪录！'));
    assert.ok(![...lost, ...paused, ...all.map((o) => o.s)].some((s) => /Infinity|undefined|NaN|地狱/.test(s)));
  }
  const hard = createGame(4, 'hard');
  hard.state.wave = 7;
  const t = setup([375, 812, 234], 234);
  assert.ok(t.draw(hard).some((o) => o.s === '7/30 波') && t.draw(hard, { screen: 'pause' }).some((o) => o.s === '重新选难度'));
});

test('特殊关横幅：头像在字的左边，字再长也不压住，也不出屏幕', () => {
  const t = setup([375, 812, 234], 234);
  t.scene.mugshot = () => 'face';
  for (const [text, sub] of [['影子怪', '高闪避：一半攻击会打空'], ['怪兽大王＋晶石卫士', '护盾：挡住前 6 次攻击'], ['影子怪＋晶石卫士', '高闪避＋护盾：两种一起来']]) {
    t.images.length = 0;
    const words = t.draw(createGame(1), { banner: { text, sub, color: '#fff', face: 'shade' } }).map((o) => ({ ...o }));
    const face = t.images.find(([img, , , w]) => img === 'face' && w === 144);
    const left = Math.min(...[text, sub].map((s) => { const o = words.find((q) => q.s === s); return o.x - wide(o) / 2; }));
    assert.ok(face && face[1] >= 0 && face[1] + 132 <= left + 14, `${text}：头像右边 ${face?.[1] + 132}，字从 ${left} 开始`);
    assert.ok(words.find((o) => o.s === text).x + wide(words.find((o) => o.s === text)) / 2 <= 712, text);
  }
});

test('倍速按钮写着现在的倍数，和暂停、羁绊、特殊关预告都不重叠', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(4, 'hard');
    game.state.synergies = ['thief', 'kingdom', 'frost', 'flame', 'storm', 'forest'].map((tag) => ({ tag, count: 4, tier: 2 }));
    assert.ok(t.draw(game).some((o) => o.s === '1x'));
    for (const speed of [2, 4]) assert.ok(t.draw(game, { speed }).some((o) => o.s === `${speed}x`));
    const [tag, special, speed, pause] = ['tag', 'special', 'speed', 'pause'].map((kind) => area(t, game, kind, 'play', NONE));
    assert.ok(tag.r <= special.l + 6 * t.k && special.r <= speed.l && speed.r <= pause.l, `${w}x${h} ${JSON.stringify({ tag, special, speed, pause })}`);
    for (const b of [speed, pause]) assert.ok(b.r - b.l >= 24 && b.b - b.t >= 20, `${w}x${h} 太小`);
    game.state.phase = 'relic';
    game.state.relicOffer = ['repair'];
    assert.equal(area(t, game, 'speed', 'play', NONE), null);
  }
});

test('开宝箱：三张卡各写着名字、质量和效果，换一批按钮在卡下面，不和底栏重叠；换过以后点不了', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(4);
    Object.assign(game.state, { wave: 3, waveTimer: 0 });
    game.update(0.05);
    game.state.relicOffer = ['purse', 'finisher', 'rich'];
    const out = t.draw(game);
    const words = out.map((o) => o.s);
    for (const s of ['宝箱三选一', '换一批', '免费', '金币袋', '220 金币', '普通', '乘胜追击', '精良', '财大气粗', '稀有']) assert.ok(words.includes(s), `${w}x${h} ${s}`);
    const [cards, again, pop] = ['relic', 'reroll'].map((kind) => area(t, game, kind, 'play', NONE)).concat({ t: t.region.bottom });
    assert.ok(again.t > cards.b && again.b < pop.t && again.l > 0 && again.r < w, `${w}x${h} ${JSON.stringify([cards, again, pop])}`);
    assert.ok(cards.l >= 0 && cards.r <= w && cards.t > out.find((o) => o.s === '宝箱三选一').y * t.k, '标题在卡上面');
    assert.ok(cards.b - cards.t > (cards.r - cards.l) / 3 * 1.5, `${w}x${h} 卡太矮了`);
    assert.ok(again.b - again.t >= 32, `${w}x${h} 太小`);
    assert.ok(game.rerollRelics().ok);
    const after = t.draw(game).map((o) => o.s);
    assert.ok(after.includes('已经换过了') && !after.includes('换一批'));
    assert.equal(area(t, game, 'reroll', 'play', NONE), null);
    assert.ok(area(t, game, 'relic', 'play', NONE));
  }
});

test('开宝箱：卡从背面一张张翻开，没翻完点不了；暂停时收起来；质量写对，专属卡写明是谁的', () => {
  const t = setup([390, 844], 234);
  const game = createGame(4);
  Object.assign(game.state, { phase: 'relic', relicOffer: ['power', 'might', 'honorAtk'], relicRerolls: 1 });
  const names = ['神兵利器', '力拔山河', '名震江湖'];
  const at = (offered) => { const words = t.draw(game, { offered, clock: offered }).map((o) => o.s); return names.filter((n) => words.includes(n)); };
  assert.deepEqual(at(0), [], '先是背面');
  assert.equal(area(t, game, 'relic', 'play', NONE), null, '还没翻开，点了不算');
  assert.equal(area(t, game, 'reroll', 'play', NONE), null);
  assert.deepEqual(at(0.45), ['神兵利器'], '先翻左边那张');
  assert.deepEqual(at(3), names.slice(1), '画过的不重画');
  assert.ok(area(t, game, 'relic', 'play', NONE) && area(t, game, 'reroll', 'play', NONE));
  t.draw(game, { screen: 'pause' });
  const words = t.draw(game).map((o) => o.s);
  for (const s of [...names, '史诗', '传说', '盗亦有道专属']) assert.ok(words.includes(s), s);
  game.pickRelic(1);
  for (const past of [0.1, 0.3, 1]) t.draw(game, { taken: { index: 1, past } }); // 飞走的过程不出错
  assert.ok(!t.draw(game).some((o) => names.includes(o.s)));
});

test('宝箱送的免费刷新，按钮上写还剩几次', () => {
  const t = setup([375, 812, 234], 234);
  const game = createGame(1);
  Object.assign(game.state, { gold: 5000, freeRefreshes: 2 });
  assert.ok(t.draw(game).some((o) => o.s === '首次免费'));
  for (const label of ['免费2次', '免费1次', '100']) { game.refresh(); assert.ok(t.draw(game).some((o) => o.s === label), label); }
});

test('拖着卡松手：离石台近就算放上去，离得远不算', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    for (const [map, { pads }] of Object.entries(MAPS)) {
      const on = createGame(1, 'easy', map).state;
      pads.forEach((p, pad) => { const at = t.scene.project(p[0], 0.2, p[1]); assert.equal(t.hud.padAt({ x: at.x + 4, y: at.y - 4 }, on, 100), pad, `${w}x${h} ${map} ${pad}`); });
    }
    const { state } = createGame(1);
    assert.equal(t.hud.padAt({ x: w / 2, y: h - 30 }, state, 100), null);
  }
});

test('选着卡时，只有空石台和同名单位能放；别的单位上不再写“替换”', () => {
  const t = setup([375, 812, 234], 234);
  const game = createGame(1);
  Object.assign(game.state, { gold: 1e6, popCap: 99 });
  for (const [pad, id] of [[4, 'archer'], [5, 'king'], [6, 'thief'], [7, 'thief'], [8, 'thief']]) { game.state.hand[0] = id; game.build(pad, 0); }
  const { towers } = game.state;
  assert.deepEqual([0, 4, 5, 6].map((pad) => canPlace(towers, 'archer', pad)), [true, true, false, false]);
  assert.deepEqual([0, 5, 6].map((pad) => canPlace(towers, 'thief', pad)), [false, false, true], '小偷满 3 个，只能升级');
  let labels = [];
  t.scene.label = (list) => { labels = list; };
  t.draw(game, { focus: { ...NONE, slot: 0, card: 'archer' } });
  assert.deepEqual(labels.map((o) => [o.pad, o.text]), [[4, '升级']]);
});

test('结算画面写称号和离下一档还差多少，能进排行榜', () => {
  const t = setup([375, 667]);
  const game = createGame(1);
  const words = (stolen) => { Object.assign(game.state, { phase: 'lost', stolen }); return t.draw(game).map((o) => o.s); };
  const low = words(4200);
  assert.ok(low.includes('机灵小偷') && low.includes('再偷 800 升为「飞侠」'));
  const top = words(123456);
  assert.ok(top.includes('盗神') && !top.some((s) => s.startsWith('再偷')));
  const [again, menu, rank] = ['again', 'menu', 'rank'].map((kind) => area(t, game, kind, 'play', NONE));
  assert.ok(menu.r < rank.l && again.b < rank.t);
});

test('大数缩写和伤害排序；种类太多时合成“其余”，总数不丢', () => {
  assert.deepEqual([0, 7.6, 9999, 10000, 123456, 999499, 1234567, 99990000, 123456789].map(short), ['0', '8', '9999', '1.0万', '12.3万', '99.9万', '123万', '9999万', '1.2亿']);
  const game = createGame(1);
  const { state } = game;
  state.damage = { archer: 50, thief: 200, king: 900, snowman: 10, fox: 30 };
  Object.assign(state, { gold: 1e6, popCap: 99 });
  state.hand[0] = 'thief'; game.build(0, 0); game.upgrade(0);
  assert.deepEqual(damageRows(state, 5).map((o) => o.name), ['狮心王', '飞侠', '弓箭手', '灵狐剑客', '雪人']);
  const few = damageRows(state, 3);
  assert.deepEqual(few.map((o) => [o.name, o.amount]), [['狮心王', 900], ['飞侠', 200], ['其余 3 种', 90]]);
});

test('伤害面板：没打出伤害时不显示，点标题收起和展开，不挡别的按钮、石台和传送门', () => {
  for (const [w, h, right] of SCREENS) for (const [map, m] of Object.entries(MAPS)) {
    const t = setup([w, h], right);
    const corner = { l: w * 0.4, r: w, t: 0, b: h * 0.6 }; // 面板只会在右上这一块
    const quiet = createGame(1, 'easy', map);
    assert.ok(!t.draw(quiet, { chart: true }).some((o) => o.s === '伤害'));
    assert.equal(area(t, quiet, 'chart', 'play', NONE, null, corner), null);
    const game = createGame(1, 'easy', map);
    game.state.damage = { king: 1234567, thief: 45678, archer: 900, fox: 800, snowman: 700, fairy: 600, meteor: 500 };
    const open = t.draw(game); // 不管屏幕高矮，默认都是展开的
    for (const s of ['伤害', '收起', '狮心王', '123万', '小偷', '4.6万']) assert.ok(open.some((o) => o.s === s), `${w}x${h} ${s}`);
    const last = open.find((o) => /^其余 \d 种$/.test(o.s));
    const head = area(t, game, 'chart', 'play', NONE, null, corner);
    assert.ok(head.r <= w, `${w}x${h}`);
    assert.ok(head.b >= last.y * t.k - 4, `${w}x${h} 点最后一行也能收起`);
    m.pads.forEach(([x, z], i) => assert.equal(t.hud.pick(t.scene.project(x, 0.3, z), game.state, 'play', NONE)?.index, i, `${w}x${h} ${map} 石台 ${i} 要点得到`));
    for (const route of m.tracks.keys()) {
      const door = pointAt(m, route, 1.05);
      const at = t.scene.project(door.x, 0.6, door.z);
      assert.ok(at.x < head.l || at.y > head.b, `${w}x${h} ${map} 挡住传送门`);
    }
    for (const kind of ['speed', 'pause']) assert.ok(area(t, game, kind, 'play', NONE, null, corner).b <= head.t, kind);
    const shut = t.draw(game, { chart: false }).map((o) => o.s);
    assert.ok(shut.includes('伤害') && !shut.includes('狮心王'));
    const small = area(t, game, 'chart', 'play', NONE, null, corner);
    assert.ok(small.r - small.l < (head.r - head.l) * 0.65);
    assert.equal(t.hud.pick({ x: small.l + 4, y: small.t + 4 }, game.state, 'play', NONE).open, false);
    t.draw(game, { chart: true, banner: { text: '第 3 波' } });
    assert.equal(area(t, game, 'chart', 'play', NONE, null, corner), null, '横幅出来时让开');
    game.state.phase = 'relic'; game.state.relicOffer = ['repair', 'atk', 'crit'];
    t.draw(game, { chart: true });
    assert.equal(area(t, game, 'chart', 'play', NONE, null, corner), null, '开宝箱时让开');
  }
});

test('结算的伤害表：名字、数字、占比互不重叠，包括 100% 和“其余十几种”', () => {
  const width = (o) => [...o.s].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : c === '%' ? 0.9 : c === ' ' ? 0.28 : 0.58), 0) * o.size;
  for (const [w, h, right] of SCREENS) for (const damage of [{ king: 1463 }, { frostdragon: 998000, dragonling: 987000, meteor: 990000, jeweler: 1, archer: 1, knight: 1 }, { king: 999000, meteor: 100, archer: 10, fox: 9, fairy: 8, scout: 7 }]) {
    const t = setup([w, h], right);
    const game = createGame(1);
    Object.assign(game.state, { phase: 'won', stolen: 10, damage });
    const out = t.draw(game);
    for (const p of out.filter((o) => /^\d+%$/.test(o.s))) {
      const [amount, name] = [out[out.indexOf(p) + 1], out[out.indexOf(p) - 1]];
      assert.ok(amount.x + 4 < p.x - width(p), `${amount.s} 和 ${p.s}`);
      assert.ok(name.x + width(name) < amount.x - width(amount), `${name.s} 和 ${amount.s}`);
    }
  }
});

test('结算画面：每种卡的伤害和占比，占比加起来 100%，写最终人口，不和按钮重叠', () => {
  const all = { king: 5000, thief: 1200, archer: 900, fox: 800, snowman: 700, fairy: 600, meteor: 500, knight: 40, drummer: 30, iceguard: 20, herbalist: 10, scout: 5 };
  for (const [w, h, right] of SCREENS) for (const n of [0, 3, 8, 12]) {
    const t = setup([w, h], right);
    const game = createGame(1);
    Object.assign(game.state, { gold: 1e6, popCap: 23 });
    for (const [pad, id] of [[0, 'king'], [1, 'archer'], [2, 'fox']]) { game.state.hand[0] = id; assert.ok(game.build(pad, 0).ok); }
    Object.assign(game.state, { phase: 'won', stolen: 4200, damage: Object.fromEntries(Object.entries(all).slice(0, n)) });
    const out = t.draw(game);
    const words = out.map((o) => o.s);
    assert.ok(words.includes('伤害统计') && words[words.indexOf('最终人口') - 1] === '8/23', words.join());
    if (!n) { assert.ok(words.includes('这一局还没打出伤害')); continue; }
    const percent = out.filter((o) => /^\d+%$/.test(o.s));
    assert.equal(percent.length, Math.min(n, 10));
    assert.equal(percent.reduce((sum, o) => sum + parseInt(o.s, 10), 0), 100);
    assert.ok(words.includes('狮心王') && words.includes('5000'));
    if (n > 10) assert.ok(words.includes(`其余 ${n - 9} 种`));
    assert.ok((Math.max(...percent.map((o) => o.y)) + 24) * t.k < area(t, game, 'again', 'play', NONE).t, `${w}x${h}`);
  }
});

test('结算画面：所有文字都在屏幕里，互不重叠，按钮的字在按钮里', () => {
  const wide = (o) => [...o.s].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : c === '%' ? 0.9 : c === ' ' ? 0.28 : 0.58), 0) * o.size;
  const box = (o) => { const n = wide(o); const l = o.align === 'left' ? o.x : o.align === 'right' ? o.x - n : o.x - n / 2; return { s: o.s, l, r: l + n, t: o.y - o.size * 0.42, b: o.y + o.size * 0.42 }; };
  const ids = ['frostdragon', 'dragonling', 'meteor', 'jeweler', 'archer', 'knight', 'king', 'thief', 'fox', 'fairy', 'snowman', 'scout'];
  for (const [w, h, right] of [...SCREENS, [412, 700], [390, 760]]) for (const n of [0, 1, 5, 6, 12]) for (const stolen of [0, 29999, 1234567]) for (const phase of ['won', 'lost']) {
    const t = setup([w, h], right);
    const game = createGame(1);
    Object.assign(game.state, { phase, stolen, wave: 15, kills: 1234, popCap: 23, damage: Object.fromEntries(ids.slice(0, n).map((id, i) => [id, 9870000 / (i + 1)])) });
    const boxes = t.draw(game, { record: stolen > 0 }).map(box);
    const where = `${w}x${h} ${n} 种 ${stolen} ${phase}`;
    boxes.forEach((a, i) => {
      assert.ok(a.l >= 8 && a.r <= 712 && a.t * t.k >= 20 && a.b * t.k <= h - 8, `${where}：${a.s} 出了屏幕`);
      for (const b of boxes.slice(i + 1)) assert.ok(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t, `${where}：${a.s} 和 ${b.s} 重叠`);
    });
    for (const [kind, words] of [['again', ['再来一局']], ['menu', ['换难度', '挑战困难', '挑战无尽']], ['rank', ['排行榜']]]) {
      const b = boxes.find((o) => words.includes(o.s));
      for (const x of [b.l, b.r]) for (const y of [b.t, b.b]) assert.equal(t.hud.pick({ x: x * t.k, y: y * t.k }, game.state, 'play', NONE)?.kind, kind, where);
    }
  }
});

test('结算画面出场：金币从 0 数到总数；刷新纪录才写“刷新”，否则写最高纪录', () => {
  const t = setup([375, 812], 234);
  const game = createGame(1);
  Object.assign(game.state, { phase: 'won', stolen: 4200, damage: { king: 10 } });
  const words = (ui) => t.draw(game, { records: { easy: { ...RECORD, stolen: 5000 }, hard: RECORD }, ...ui }).map((o) => o.s);
  const start = words({ reveal: 0 });
  assert.ok(start.includes('0') && !start.includes('4200'));
  const half = words({ reveal: 0.4 }).map(Number).filter((v) => v > 0 && v < 4200);
  assert.ok(half.length);
  const end = words({ reveal: 1 });
  assert.ok(end.includes('4200') && end.includes('从怪物那里偷到 · 最高纪录 5000'));
  game.state.stolen = 6000;
  assert.ok(words({ record: true }).some((s) => s.includes('刷新最高纪录')));
});

test('排行榜：有好友榜的平台分两页，没有的只显示自己的战绩', () => {
  const run = (stolen, i) => ({ mode: i % 2 ? 'hard' : 'easy', stolen, wave: 15, won: i % 2 === 0, at: 0 });
  const runs = Array.from({ length: 10 }, (_, i) => run(60000 - i * 6000, i));
  for (const [w, h, right] of SCREENS) {
    const game = createGame(1);
    const web = setup([w, h], right);
    const mine = { tab: 'mine', state: 'loading', from: 'menu' };
    const words = web.draw(game, { screen: 'rank', rank: mine, runs });
    for (const s of ['排行榜', '60000', '6000', '盗圣', '简单 · 通关', '困难 · 第 15 波', '返回']) assert.ok(words.some((o) => o.s === s), `${w}x${h} ${s}`);
    assert.ok(!words.some((o) => o.s === '好友榜'));
    assert.equal(area(web, game, 'tab', 'rank', NONE, mine), null);
    const wx = setup([w, h], right, true, {});
    const refused = { tab: 'friends', state: 'denied', from: 'menu' };
    assert.ok(wx.draw(game, { screen: 'rank', rank: refused, runs }).some((o) => o.s === '去允许'));
    for (const kind of ['tab', 'grant', 'back']) assert.ok(area(wx, game, kind, 'rank', NONE, refused), kind);
    assert.equal(area(wx, game, 'grant', 'rank', NONE, { ...refused, state: 'ok' }), null);
    const list = wx.hud.listArea();
    assert.ok(list.x >= 0 && list.x + list.w <= w && list.h > h * 0.35 && list.y + list.h < area(wx, game, 'back', 'rank', NONE, refused).t + 8);
    assert.ok(area(wx, game, 'rank', 'menu', NONE));
  }
});

test('全服榜：榜单、自己那一条、起昵称的框，都在屏幕里、互不压着', () => {
  const list = Array.from({ length: 50 }, (_, i) => ({ name: '一二三四五六七八', stolen: 9999999 - i, wave: 137, me: false, ...(i < 10 && { words: '一二三四五六七八九十' }) }));
  const mine = { ...list[20], name: '自己的名字八个字', rank: 12345 };
  const winner = { ...list[2], rank: 3 };
  for (const [w, h, right] of SCREENS) for (const friends of [null, {}]) {
    const t = fakeScreen([w, h], { title: '小偷塔防', muteButton: true, friends, world: { limit: { name: 8, words: 10 } }, safeArea: () => ({ top: 20, bottom: 8, topRight: right ?? w - 8 }) }, createHud);
    const game = createGame(1);
    const rank = (more) => ({ tab: 'world', map: 'snow', state: 'ok', from: 'menu', can: true, board: { list, mine }, ...more });
    const words = (r) => t.draw(game, { screen: 'rank', rank: r, runs: [] });
    const shown = words(rank());
    for (const s of ['无尽全服榜', '我的战绩', ...Object.values(MAPS).map((m) => m.name), '改名', '12345', '9999999 金币', '第 137 波', '“一二三四五六七八九十”']) assert.ok(shown.some((o) => o.s === s), `${w}x${h} ${s}`);
    assert.equal(shown.some((o) => o.s === '好友榜'), !!friends);
    const boxes = (r) => { const at = areas(t, game, ['tab', 'field', 'join', 'back'], 'rank', NONE, r); assert.ok(at.tab.b < at.field.t && at.field.b < at.join.t && at.join.b < at.back.t && at.field.b - at.field.t >= 32 * t.k, `${w}x${h}`); return at; };
    boxes(rank());
    const join = boxes(rank({ board: { list, mine: null } })).join;
    assert.ok(join.r - join.l > w * 0.8, '还没上榜，按钮要大');
    assert.ok(words(rank({ board: { list: [], mine: null } })).some((o) => o.s.includes('还没有人上榜')));
    assert.ok(words(rank({ board: { list, mine: null }, can: false })).some((o) => o.s.includes('打一局无尽模式，就能上榜')));
    assert.equal(area(t, game, 'join', 'rank', NONE, rank({ board: { list, mine: null }, can: false })), null);
    assert.equal(area(t, game, 'join', 'rank', NONE, rank({ state: 'loading', board: undefined })), null);
    assert.ok(words(rank({ state: 'failed', board: undefined })).some((o) => o.s === '再试一次'));
    const top = rank({ board: { list, mine: winner } });
    assert.ok(words(top).some((o) => o.s === '改获奖宣言'));
    assert.ok(words(rank({ board: { list, mine: { ...winner, words: '' } } })).some((o) => o.s === '写获奖宣言'));
    const feet = areas(t, game, ['join', 'back', 'speak'], 'rank', NONE, top);
    assert.ok(feet.back.r < feet.speak.l && feet.join.b < feet.speak.t && feet.speak.b < h);
    assert.equal(area(t, game, 'speak', 'rank', NONE, rank()), null);
    const speech = words({ ...top, naming: { kind: 'words', text: '一二三四五六七八九十', why: '这句话用不了，换一句试试', busy: false } });
    for (const s of ['写获奖宣言', '一二三四五六七八九十', '这句话用不了，换一句试试']) assert.ok(speech.some((o) => o.s === s), s);
    for (const o of [...shown, ...speech]) if (o.s.length > 12) assert.ok(wide(o) < 720, o.s);
    const naming = rank({ naming: { kind: 'name', text: '一二三四五六七八', why: '这个昵称用不了，换一个试试', busy: false } });
    const box = words(naming);
    for (const s of ['起个昵称', '一二三四五六七八', '这个昵称用不了，换一个试试', '就用它']) assert.ok(box.some((o) => o.s === s), s);
    const at = areas(t, game, ['type', 'enroll', 'unname'], 'rank', NONE, naming);
    assert.ok(at.type.b < at.enroll.t && at.unname.r < at.enroll.l);
    if (h / w > 1.6) assert.ok(at.enroll.b < h * 0.55, `${w}x${h} 键盘会挡住按钮：${at.enroll.b}`);
    for (const kind of ['tab', 'join', 'back']) assert.equal(area(t, game, kind, 'rank', NONE, naming), null, '框开着时，后面的点不到');
  }
});

test('全服榜前三名：昵称和宣言不截断，写第几波；流光只在看得见的行上扫，扫完就停', () => {
  const list = [999, 195, 185, 15].map((wave, i) => ({ name: '一二三四五六七八', stolen: 9999999 - i, wave, me: i === 0, words: '一二三四五六七八九十' }));
  for (const [w, h, right] of SCREENS) {
    const t = fakeScreen([w, h], { title: '小偷塔防', muteButton: true, friends: null, world: { limit: { name: 8, words: 10 } }, safeArea: () => ({ top: 20, bottom: 8, topRight: right ?? w - 8 }) }, createHud);
    const game = createGame(1);
    const rank = (more) => ({ tab: 'world', map: 'snow', state: 'ok', from: 'menu', can: true, board: { list, mine: { ...list[0], rank: 1 } }, ...more });
    const words = t.draw(game, { screen: 'rank', rank: rank(), runs: [] }).map((o) => ({ ...o }));
    const count = (s) => words.filter((o) => o.s === s).length;
    assert.deepEqual([count('一二三四五六七八'), count('“一二三四五六七八九十”'), count('我')], [5, 4, 1], `${w}x${h}`);
    assert.deepEqual([count('999'), count('195'), count('185'), count('第 15 波'), count('9999999 金币')], [2, 1, 1, 1, 2], '前三名数字单独放大，后面的照旧');
    for (const o of words) assert.ok(o.x - (o.align === 'right' ? wide(o) : 0) > 0 && o.x + (o.align === 'left' ? wide(o) : 0) < 720, o.s);
    const shines = (clock, more, screen = 'rank') => { t.draw(game, { screen, clock, rank: screen === 'rank' ? rank(more) : null, runs: [] }); return t.hud.shining(); };
    for (const clock of [0.1, 0.9, 1.7, 5.1]) assert.ok(shines(clock), `${clock}`);
    assert.ok(!shines(2.5) && !shines(4.9), '歇着的时候不用多画');
    assert.ok(!shines(0.1, { offset: 400 }) && shines(1.7, { offset: 400 }), '第一名滚出去了就不扫');
    for (const more of [{ tab: 'mine' }, { state: 'loading', board: undefined }, { board: { list: [], mine: null } }, { naming: { kind: 'name', text: '', why: '', busy: false } }]) assert.ok(!shines(0.1, more), JSON.stringify(more).slice(0, 40));
    assert.ok(!shines(0.1, {}, 'menu'));
  }
});

test('前三名的底只画一次，之后滚动直接贴；换了屏幕才重画', () => {
  const made = [];
  const quiet = new Proxy({}, { get: (t, key) => t[key] ?? (key.startsWith('create') ? () => ({ addColorStop() {} }) : () => {}), set: (t, key, v) => { t[key] = v; return true; } });
  const plates = createPlates((width, height) => { const c = { width, height, getContext: () => quiet }; made.push(c); return c; }, (c) => { c.freed = true; });
  const put = [];
  const g = { drawImage: (...a) => put.push(a) };
  const seal = { x: 66, y: 71, r: 36 };
  for (let y = 0; y < 50; y++) plates.draw(1.5, g, 1, -y, 640, 142, seal);
  plates.draw(1.5, g, 2, 0, 640, 122, seal);
  assert.deepEqual([made.length, put.length, made[0].width], [2, 51, 984]);
  assert.deepEqual(put[10].slice(1, 4), [-8, -18, 656]);
  plates.clear();
  assert.ok(made.every((c) => c.freed));
  plates.draw(1.5, g, 1, 0, 640, 142, seal);
  assert.equal(made.length, 3);
});

test('结算画面：排行榜按钮能写“去上榜”和第几名，字不出按钮', () => {
  for (const [w, h, right] of SCREENS) for (const seat of [undefined, '去上榜', '第 3 名', '第 123456 名']) {
    const t = setup([w, h], right);
    const game = createGame(1);
    game.state.phase = 'won';
    const word = t.draw(game, { seat }).find((o) => o.s === (seat || '排行榜'));
    assert.ok(word, `${seat}`);
    const at = area(t, game, 'rank', 'play', NONE);
    assert.ok(word.x + wide(word) <= at.r / t.k + 4 && word.x > at.l / t.k + 20, `${w}x${h} ${seat}：${word.x} 到 ${word.x + wide(word)}，按钮 ${at.l / t.k} 到 ${at.r / t.k}`);
  }
});

test('微信首页写着《健康游戏忠告》全文，不压到难度牌子，也不出屏幕', () => {
  const full = '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。';
  for (const [w, h, right] of SCREENS) {
    const make = (advice) => fakeScreen([w, h], { title: '小偷塔防', muteButton: true, friends: null, advice, safeArea: () => ({ top: 20, bottom: 8, topRight: right ?? w - 8 }), saveRun() {} }, createHud);
    const t = make(true);
    const game = createGame(1);
    const half = { mode: 'hell', wave: 137, stolen: 1234567 };
    const home = t.draw(game, { screen: 'menu', half });
    const lines = home.filter((o) => full.includes(o.s) && o.s.length > 10);
    assert.equal(lines.map((o) => o.s).join(''), full);
    const { goon, mode } = areas(t, game, ['goon', 'mode'], 'menu', NONE);
    for (const o of lines) assert.ok(o.y - o.size / 2 > mode.b / t.k && o.y + o.size / 2 < h / t.k - 8 / t.k + 2 && wide(o) < 700, `${w}x${h} ${o.y}`);
    const slogan = home.find((o) => o.s === '智取怪物金币，守住宝库');
    assert.ok(slogan.y * t.k < goon.t - 4, `${w}x${h} 标题 ${slogan.y * t.k} 和“继续上一局” ${goon.t}`);
    assert.ok(!make(undefined).draw(game, { screen: 'menu' }).some((o) => o.s === lines[0].s));
  }
});

test('出卡概率取整后正好加到 100%，每一项最多差 1 个点', () => {
  const game = createGame(1);
  for (let wave = 0; wave <= 30; wave++) for (let bought = 0; bought <= 12; bought++) for (const relics of [{}, { luck: 1 }]) {
    Object.assign(game.state, { wave, popBought: bought, relics });
    const real = game.odds();
    const shown = wholePercent(real);
    assert.equal(shown.reduce((a, b) => a + b, 0), 100);
    shown.forEach((v, i) => assert.ok(Math.abs(v - real[i]) < 1, `${v} 对 ${real[i]}`));
  }
});

test('选中盗神：写名号、终极形态和说明，按钮是“已满级”；伤害面板和结算也叫盗神', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(1);
    Object.assign(game.state, { gold: 1e6, popCap: 99, damage: { thief: 500 } });
    game.state.hand[0] = 'thief';
    game.build(5, 0);
    for (let i = 0; i < 4; i++) game.upgrade(5);
    game.state.towers[5].level = 5;
    const words = t.draw(game, { focus: { ...NONE, pad: 5 }, chart: true }).map((o) => o.s);
    for (const s of ['终极形态', '已满级']) assert.ok(words.includes(s), `${w}x${h} ${s}`);
    assert.equal(words.filter((s) => s === '盗神').length, 2, '说明板和伤害面板');
    const text = words.join('');
    assert.ok(text.includes('最多同时打 5 个怪') && text.includes('3 枚金币') && text.includes('2% 的伤害'), `${w}x${h} 说明被截断`);
    game.state.phase = 'won';
    assert.ok(t.draw(game).some((o) => o.s === '盗神'));
  }
});

test('盗亦有道：说明写得全；盗神在无尽模式写明还差几个盗圣', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(1, 'hell');
    Object.assign(game.state, { gold: 1e6, popCap: 99, wave: 30 });
    const put = (pad) => { game.state.hand[0] = 'thief'; game.build(pad, 0); for (let i = 0; i < 4; i++) game.upgrade(pad); };
    put(5);
    const words = () => t.draw(game, { focus: { ...NONE, pad: 5 } }).map((o) => o.s);
    game.state.towers[5].level = 5;
    assert.ok(words().includes('50 波后加 2 盗圣变身'));
    game.state.wave = 51;
    assert.ok(words().includes('还差 2 个盗圣变身'));
    put(6);
    assert.ok(words().includes('还差 1 个盗圣变身'));
    game.state.towers[5].level = 6;
    const last = words();
    assert.ok(last.includes('盗亦有道') && last.includes('终极形态') && last.includes('已满级'));
    const text = last.join('');
    for (const part of ['最多打 8 个怪', '偷到 3 倍', '3% 的伤害', '全队攻击 +30%']) assert.ok(text.includes(part), `${w}x${h} 说明被截断：${part}`);
  }
});

test('升级提示写明射程 +10%，最宽的情况也不出说明板', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(1);
    Object.assign(game.state, { gold: 1e6, popCap: 99 });
    for (const [pad, id, level] of [[5, 'thief', 3], [6, 'king', 1], [2, 'archer', 0]]) {
      game.state.hand[0] = id;
      assert.ok(game.build(pad, 0).ok);
      for (let i = 0; i < level; i++) game.upgrade(pad);
      game.update(0.01);
      if (id === 'king') game.state.towers[pad].s.atk = 12345;
      const tip = t.draw(game, { focus: { ...NONE, pad } }).find((o) => String(o.s).startsWith('升级后'));
      if (id === 'thief' || tip) {
        assert.ok(tip.s.endsWith('射程 +10%'), `${w}x${h} ${tip.s}`);
        const end = tip.x + [...tip.s].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.56), 0) * tip.size;
        assert.ok(end <= 720 - 14, `${w}x${h} ${id} 右边到 ${end}`);
      }
      game.sell(pad);
    }
  }
});

test('满级红卡头顶有“融合”按钮：缺另一张就写明；场上能融合的都标出来，挑另一张时写合成什么', () => {
  for (const [w, h, right] of SCREENS) for (const [map, { pads }] of Object.entries(MAPS)) {
    const t = setup([w, h], right);
    const game = createGame(1, 'easy', map);
    Object.assign(game.state, { gold: 1e6, popCap: 99 });
    const put = (pad, id) => { game.state.hand[0] = id; assert.ok(game.build(pad, 0).ok); game.upgrade(pad); game.upgrade(pad); };
    put(0, 'king');
    const words = (focus, ui) => t.draw(game, { focus: { ...NONE, ...focus }, ...ui }).map((o) => o.s);
    assert.ok(words({ pad: 0 }).includes('缺满级红卡'));
    put(1, 'meteor');
    pads.forEach((p, pad) => { // 每个石台上按钮都点得到
      if (pad > 1) { game.state.towers[pad] = game.state.towers[pad - 1]; game.state.towers[pad - 1] = null; }
      const focus = { ...NONE, pad: pad || 0 };
      const list = t.draw(game, { focus });
      const button = list.find((o) => o.s === '融合');
      assert.ok(button && list.some((o) => o.s === '出隐藏卡'), `${w}x${h} ${map} 石台 ${pad}`);
      assert.equal(t.hud.pick({ x: button.x * t.k, y: button.y * t.k }, game.state, 'play', focus)?.kind, 'fuse');
    });
    const last = pads.length - 1;
    const labels = [];
    t.scene.label = (list) => labels.push(...(Array.isArray(list) ? list : []));
    words({});
    assert.deepEqual(labels.filter((o) => o.text === '可融合').map((o) => o.pad).sort((a, b) => a - b), [0, last]);
    labels.length = 0;
    words({ pad: 0, fusing: true }, { known: [] });
    assert.deepEqual(labels.map((o) => [o.pad, o.text]), [[last, '？？？']]);
    labels.length = 0;
    words({ pad: 0, fusing: true }, { known: ['sunking'] });
    assert.deepEqual(labels.map((o) => o.text), ['烈日战王']);
  }
});

test('点隐藏卡：说明板写两个技能、打倒几个、再打倒几个会怎样，字都在板子里', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    for (const id of HIDDEN_IDS) for (const kills of [0, 137, 4321]) {
      const game = createGame(1);
      Object.assign(game.state, { gold: 1e6, popCap: 99 });
      UNITS[id].parents.forEach((red, i) => { game.state.hand[0] = red; game.build(5 + i, 0); game.upgrade(5 + i); game.upgrade(5 + i); });
      game.fuse(5, 6);
      for (let i = 0; i < 5; i++) game.update(0.25);
      game.state.towers[5].kills = kills;
      const list = t.draw(game, { focus: { ...NONE, pad: 5 } });
      const all = list.map((o) => o.s).join('|');
      for (const s of [UNITS[id].name, UNITS[id].passive.name, UNITS[id].active.name, '成长', `+${kills * GROW.each}%`, `打倒 ${kills} 个`]) assert.ok(all.includes(s), `${UNITS[id].name} 少了 ${s}`);
      assert.ok(!/NaN|undefined|[{}]/.test(all), all);
      for (const o of list) if (o.align === 'left') assert.ok(o.x + wide(o) <= 712, `${w}x${h} ${o.s} 出框`);
    }
  }
});

test('首页“继续上一局”：写明难度、波次和金币，不压住标题和选地图；没有存档就不出现', () => {
  const half = { mode: 'hell', wave: 137, stolen: 1234567 };
  for (const [w, h, right] of SCREENS) {
    const t = fakeScreen([w, h], { title: '小偷塔防', muteButton: true, friends: null, safeArea: () => ({ top: 20, bottom: 8, topRight: right ?? w - 8 }), saveRun() {} }, createHud);
    const game = createGame(1);
    const records = { easy: RECORD, hard: RECORD, hell: RECORD };
    const home = t.draw(game, { screen: 'menu', records, half });
    const words = home.map((o) => o.s);
    assert.ok(words.includes('继续上一局') && words.some((s) => s.includes('无尽模式') && s.includes('第 137 波')), `${w}x${h}`);
    const { goon, place, mode } = areas(t, game, ['goon', 'place', 'mode'], 'menu', NONE);
    assert.ok(goon && goon.r - goon.l > w * 0.85, `${w}x${h} 按钮够大`);
    assert.ok(goon.b < place.t && place.b < mode.t, `${w}x${h} 不和选地图叠在一起`);
    const slogan = home.find((o) => o.s === '智取怪物金币，守住宝库');
    assert.ok(slogan.y * (w / 720) < goon.t - 4, `${w}x${h} 标题下面那行 ${slogan.y * (w / 720)} 和按钮 ${goon.t}`);
    t.draw(game, { screen: 'ask', records, half, asking: 'easy' });
    const box = areas(t, game, ['goon', 'fresh', 'cancel'], 'ask', NONE);
    assert.ok(box.goon.b < box.fresh.t && box.cancel);
    assert.ok(!t.draw(game, { screen: 'menu', records }).some((o) => o.s === '继续上一局'));
    assert.equal(area(t, game, 'goon', 'menu', NONE), null);
  }
});

test('冲关：暂停画面多一个按钮，几个按钮不重叠；冲关画面只有波数和“停下”，三位数、大数字也放得下', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(4, 'hell');
    game.state.hand[0] = 'archer';
    assert.equal(area(t, game, 'rush', 'pause', NONE), null, '场上没单位就没有');
    game.build(0, 0);
    Object.assign(game.state, { wave: 87, stolen: 1234567, kills: 98765, lives: 20 });
    const kinds = ['resume', 'rush', 'help', 'sound', 'music', 'quit'];
    const box = areas(t, game, kinds, 'pause', NONE);
    kinds.forEach((kind, i) => { assert.ok(box[kind] && box[kind].b < h - 8 && box[kind].b - box[kind].t >= 30, `${w}x${h} ${kind}`); if (i) assert.ok(box[kinds[i - 1]].b < box[kind].t, `${w}x${h} ${kind} 叠了`); });
    for (const daring of [false, true]) {
      const words = t.draw(game, { screen: 'pause', daring }).map((o) => ({ ...o }));
      const label = words.find((o) => o.s === (daring ? '再点一次，开始冲关' : '以当前阵容冲关'));
      assert.ok(label && words.filter((o) => o.y > label.y - 5 && o.y < label.y + 50).every((o) => wide(o) < 400), '字不出按钮');
    }
    const dash = { from: 87, best: 140, relic: 'atk', at: 1 };
    const still = t.draw(game, { screen: 'rush', dash, clock: 1 }).filter((o) => ['冲关中', '停下，我自己来'].includes(o.s)).map((o) => ({ ...o })); // 不变的那层只画一次
    assert.equal(still.length, 2);
    for (const [wave, line] of [[88, '最远纪录：第 140 波'], [177, '超过最远纪录：第 140 波']]) {
      game.state.wave = wave;
      const words = [...still, ...t.draw(game, { screen: 'rush', dash, clock: wave }).map((o) => ({ ...o }))];
      for (const s of [String(wave), line, `随机宝箱：${RELICS.atk.name}`]) assert.ok(words.some((o) => o.s === s), `${s}：${words.map((o) => o.s)}`);
      assert.ok(words.every((o) => wide(o) < 690), `${w}x${h} 太宽`);
      const rows = words.filter((o) => !['第', '波', String(wave)].includes(o.s)).sort((a, b) => a.y - b.y);
      rows.forEach((o, i) => { if (i) assert.ok(o.y - rows[i - 1].y >= (o.size + rows[i - 1].size) / 2, `${rows[i - 1].s} 和 ${o.s} 叠了`); });
    }
    assert.ok(area(t, game, 'halt', 'rush', NONE));
    for (const kind of ['pause', 'speed', 'pop', 'refresh', 'chest', 'card', 'pad']) assert.equal(area(t, game, kind, 'rush', NONE), null, `${kind} 冲关时点不到`);
    Object.assign(game.state, { phase: 'lost', wave: 177 });
    const records = { hell: { ...RECORD, wave: 177 } };
    const end = (ui) => t.draw(game, { records, ...ui });
    assert.ok(end({ dash, far: true }).some((o) => o.s === '从第 87 波一路冲来 · 刷新最远纪录！' && wide(o) < 640));
    assert.ok(end({ far: true }).some((o) => o.s === '无尽模式 · 刷新最远纪录！'));
  }
});

test('切出去回来：写明已经自动暂停、进度存好了；倒数写 3、2、1', () => {
  const t = fakeScreen([375, 812], { title: '小偷塔防', muteButton: true, friends: null, safeArea: () => ({ top: 20, bottom: 8, topRight: 234 }), saveRun() {} }, createHud);
  const game = createGame(1, 'hard');
  game.state.wave = 7;
  const words = (ui) => t.draw(game, ui).map((o) => o.s);
  const back = words({ screen: 'pause', away: true });
  assert.ok(back.includes('已自动暂停') && back.some((s) => s.startsWith('进度存好了')) && back.includes('存档，回首页'));
  assert.ok(words({ screen: 'pause' }).includes('暂停'));
  const big = (ready) => t.draw(game, { screen: 'play', ready }).filter((o) => o.size > 120).map((o) => o.s);
  assert.deepEqual([2.9, 1.5, 0.2, 0].map(big), [['3'], ['2'], ['1'], []]);
  for (const [w, h, right] of SCREENS) for (const map of Object.keys(MAPS)) { // 不和中间的提示叠在一起，也不压到顶栏和两个大按钮
    const s = fakeScreen([w, h], { title: '小偷塔防', muteButton: true, friends: null, safeArea: () => ({ top: 20, bottom: 8, topRight: right ?? w - 8 }), saveRun() {} }, createHud, map);
    const g = createGame(1, 'hard', map);
    const list = s.draw(g, { screen: 'play', ready: 2.5, clock: 5, message: { text: '金币不够', at: 1 } });
    const [n, note] = [list.find((o) => o.size > 120), list.find((o) => o.s === '金币不够')];
    assert.ok(n && note, `${map} ${w}x${h}`);
    assert.ok(Math.abs(n.y - note.y) > 120 + 40, `${map} ${w}x${h} 数字 ${n.y} 提示 ${note.y}`);
    const refresh = area(s, g, 'refresh', 'play', NONE);
    assert.ok(n.y + 110 < refresh.t / s.k && n.y - 110 > 90, `${map} ${w}x${h} 数字 ${n.y} 按钮 ${refresh.t / s.k}`);
  }
});
