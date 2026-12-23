import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from '../vendor/three/three.module.js';
import { createHud, damageRows, short, wholePercent } from '../src/view/hud.js';
import { createGame } from '../src/core/game.js';
import { PADS, SPECIALS, TRAITS } from '../src/core/config.js';
import { canPlace } from '../src/core/units.js';

const NONE = { slot: null, card: null, pad: null, over: null, tag: null, special: false, odds: false };
const RECORD = { stolen: 0, wave: 0, wins: 0 };
// 假画布：记下写过的字和位置（算上平移和缩放），按字数估宽度
function setup([w, h], right = w - 8, muteButton = true, friends = null) {
  const written = [];
  const gradient = { addColorStop() {} };
  let at = { x: 0, y: 0, k: 1 };
  const stack = [];
  const moves = {
    save: () => stack.push(at), restore: () => { at = stack.pop() || at; },
    translate: (x, y) => { at = { ...at, x: at.x + x * at.k, y: at.y + y * at.k }; }, scale: (q) => { at = { ...at, k: at.k * q }; },
  };
  const g = new Proxy({ font: '20px' }, {
    get(t, key) {
      if (key in t) return t[key];
      if (key in moves) return moves[key];
      if (key === 'measureText') return (s) => ({ width: [...String(s)].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.56), 0) * parseFloat(/(\d+)px/.exec(t.font)[1]) });
      if (key === 'fillText') return (s, x, y) => written.push({ s: String(s), x: at.x + x * at.k, y: at.y + y * at.k, size: parseFloat(/(\d+)px/.exec(t.font)[1]) * at.k, align: t.textAlign });
      if (key.startsWith?.('create')) return () => gradient;
      return () => {};
    },
  });
  const camera = new PerspectiveCamera(27, w / h, 1, 80);
  camera.position.set(0, 20, 15); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const scene = {
    project(x, y, z) { const v = new Vector3(x, y, z).project(camera); return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h }; },
    hudLayer: () => ({ changed() {}, show() {}, place() {}, dispose() {} }), label() {}, portrait: () => ({}), mugshot: () => ({}),
  };
  const platform = { title: '小偷塔防', muteButton, friends, safeArea: () => ({ top: 20, bottom: 8, topRight: right }), createCanvas: (cw, ch) => ({ width: cw, height: ch, getContext: () => g }) };
  const hud = createHud(platform, scene);
  const region = hud.resize({ w, h, dpr: 2 });
  const draw = (game, ui = {}) => { written.length = 0; hud.draw(game, { screen: 'play', focus: NONE, grow: 1, message: '', banner: null, records: { easy: RECORD, hard: RECORD, hell: RECORD }, runs: [], rank: null, speed: 1, drag: null, muted: false, music: true, ...ui }); return written; };
  return { hud, scene, draw, region, written, k: w / 720, w, h };
}
const SCREENS = [[430, 932], [375, 812, 234], [375, 667], [360, 780, 220], [320, 568]];
// 在屏幕上一格一格地点，找出某个按钮的范围
function area(t, game, kind, screen, focus, rank) {
  let box = null;
  for (let y = 2; y < t.h; y += 4) for (let x = 2; x < t.w; x += 4) {
    if (t.hud.pick({ x, y }, game.state, screen, focus, rank)?.kind !== kind) continue;
    box ||= { l: x, r: x, t: y, b: y };
    box.l = Math.min(box.l, x); box.r = Math.max(box.r, x); box.t = Math.min(box.t, y); box.b = Math.max(box.b, y);
  }
  return box;
}

test('点场上的单位，头顶的升级和卖出按钮完整露在屏幕里，手指点得到', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(1);
    Object.assign(game.state, { gold: 1e6, popCap: 99 });
    PADS.forEach((_, pad) => { game.state.hand[0] = 'archer'; assert.ok(game.build(pad, 0).ok); });
    PADS.forEach((p, pad) => {
      const focus = { ...NONE, pad };
      const words = t.draw(game, { focus }).map((o) => o.s);
      assert.ok(words.includes('升级') && words.includes('卖出'));
      const up = area(t, game, 'upgrade', 'play', focus);
      const sell = area(t, game, 'sell', 'play', focus);
      const head = t.scene.project(p[0], 1.2, p[1]);
      for (const b of [up, sell]) {
        assert.ok(b && b.l >= 2 && b.r <= w - 2 && b.t > 60 * t.k, `${w}x${h} 位置 ${pad}`);
        assert.ok(b.r - b.l >= 40 && b.b - b.t >= 30, `${w}x${h} 按钮太小`);
      }
      assert.ok(up.r <= sell.l + 4, '两个按钮不重叠');
      assert.ok(up.l < head.x + 90 && sell.r > head.x - 90, '按钮在单位头顶附近');
    });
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

test('选难度画面三块都点得到，字不出框也不重叠，纪录写在上面', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(1);
    const words = t.draw(game, { screen: 'menu', records: { easy: { ...RECORD, wins: 128, wave: 15 }, hard: { ...RECORD, wave: 28 }, hell: RECORD } }).map((o) => ({ ...o }));
    for (const s of ['小偷塔防', '简单', '困难', '地狱', '15 波', '30 波', '50 波', '每波都带特性', '已通关 128 次', '最远第 28 波', '还没玩过']) assert.ok(words.some((o) => o.s === s), s);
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

test('下一个特殊关提前预告，点一下看特点和对策；地图不被底部按钮盖住', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(4, 'hard');
    const words = t.draw(game).map((o) => o.s);
    assert.ok(words.some((s) => s.startsWith('3 波 ')), words.join());
    assert.ok(area(t, game, 'special', 'play', NONE));
    assert.ok(t.draw(game, { focus: { ...NONE, special: true } }).some((o) => o.s === '第 3 波'));
    for (const kind of ['pause', 'odds', 'pop', 'refresh']) assert.ok(area(t, game, kind, 'play', NONE), kind);
    assert.ok(t.region.bottom <= area(t, game, 'pop', 'play', NONE).t + 4 && t.region.top < t.region.bottom - 180);
  }
});

test('地狱：右上角写这一波的特性，点开看效果、对策和下一波', () => {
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

test('通关后提示挑战更高的难度，地狱已经是最高的', () => {
  for (const [mode, label] of [['easy', '挑战困难'], ['hard', '挑战地狱'], ['hell', '换难度']]) {
    const t = setup([375, 812, 234], 234);
    const game = createGame(1, mode);
    Object.assign(game.state, { phase: 'won', wave: game.state.plan.length });
    assert.ok(t.draw(game).some((o) => o.s === label), label);
  }
});

test('倍速按钮写着现在的倍数，和暂停、羁绊、特殊关预告都不重叠', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(4, 'hard');
    game.state.synergies = ['thief', 'kingdom', 'frost', 'flame', 'storm', 'forest'].map((tag) => ({ tag, count: 4, tier: 2 }));
    assert.ok(t.draw(game).some((o) => o.s === '1x'));
    assert.ok(t.draw(game, { speed: 2 }).some((o) => o.s === '2x'));
    const [tag, special, speed, pause] = ['tag', 'special', 'speed', 'pause'].map((kind) => area(t, game, kind, 'play', NONE));
    assert.ok(tag.r <= special.l + 6 * t.k && special.r <= speed.l && speed.r <= pause.l, `${w}x${h} ${JSON.stringify({ tag, special, speed, pause })}`);
    for (const b of [speed, pause]) assert.ok(b.r - b.l >= 24 && b.b - b.t >= 20, `${w}x${h} 太小`);
    game.state.phase = 'relic';
    game.state.relicOffer = ['repair'];
    assert.equal(area(t, game, 'speed', 'play', NONE), null);
  }
});

test('开宝箱：换一批按钮在三个宝箱下面，不和宝箱、底栏重叠；换过以后点不了', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const game = createGame(4);
    Object.assign(game.state, { wave: 3, waveTimer: 0 });
    game.update(0.05);
    game.state.relicOffer = ['purse', 'finisher', 'rich'];
    const words = t.draw(game).map((o) => o.s);
    for (const s of ['选一个宝箱', '换一批', '免费', '金币袋', '220 金币']) assert.ok(words.includes(s), `${w}x${h} ${s}`);
    const [chests, again, pop] = ['relic', 'reroll'].map((kind) => area(t, game, kind, 'play', NONE)).concat({ t: t.region.bottom });
    assert.ok(again.t > chests.b && again.b < pop.t && again.l > 0 && again.r < w, `${w}x${h} ${JSON.stringify([chests, again, pop])}`);
    assert.ok(again.b - again.t >= 32, `${w}x${h} 太小`);
    assert.ok(game.rerollRelics().ok);
    const after = t.draw(game).map((o) => o.s);
    assert.ok(after.includes('已经换过了') && !after.includes('换一批'));
    assert.equal(area(t, game, 'reroll', 'play', NONE), null);
    assert.ok(area(t, game, 'relic', 'play', NONE));
  }
});

test('宝箱送的免费刷新，按钮上写还剩几次', () => {
  const t = setup([375, 812, 234], 234);
  const game = createGame(1);
  Object.assign(game.state, { gold: 5000, freeRefreshes: 2 });
  assert.ok(t.draw(game).some((o) => o.s === '首次免费'));
  for (const label of ['免费 2 次', '免费 1 次', '100']) { game.refresh(); assert.ok(t.draw(game).some((o) => o.s === label), label); }
});

test('拖着卡松手：离石台近就算放上去，离得远不算', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const { state } = createGame(1);
    PADS.forEach((p, pad) => { const at = t.scene.project(p[0], 0.2, p[1]); assert.equal(t.hud.padAt({ x: at.x + 4, y: at.y - 4 }, state, 100), pad); });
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

test('伤害面板：没打出伤害时不显示，点标题收起和展开，不挡别的按钮和右上角石台', () => {
  for (const [w, h, right] of SCREENS) {
    const t = setup([w, h], right);
    const quiet = createGame(1);
    assert.ok(!t.draw(quiet, { chart: true }).some((o) => o.s === '伤害'));
    assert.equal(area(t, quiet, 'chart', 'play', NONE), null);
    const game = createGame(1);
    game.state.damage = { king: 1234567, thief: 45678, archer: 900, fox: 800, snowman: 700, fairy: 600, meteor: 500 };
    const open = t.draw(game); // 不管屏幕高矮，默认都是展开的
    for (const s of ['伤害', '收起', '狮心王', '123万', '小偷', '4.6万']) assert.ok(open.some((o) => o.s === s), `${w}x${h} ${s}`);
    const last = open.find((o) => /^其余 \d 种$/.test(o.s));
    assert.ok(last && last.y * t.k < t.scene.project(PADS[3][0], 0.9, PADS[3][1]).y, `${w}x${h} 挡住石台`);
    const head = area(t, game, 'chart', 'play', NONE);
    assert.ok(head.r <= w, `${w}x${h}`);
    assert.ok(head.b >= last.y * t.k - 4, `${w}x${h} 点最后一行也能收起`);
    const pad = t.scene.project(PADS[3][0], 0.4, PADS[3][1]);
    assert.notEqual(t.hud.pick(pad, game.state, 'play', NONE)?.kind, 'chart', `${w}x${h} 右上角石台要点得到`);
    for (const kind of ['speed', 'pause']) assert.ok(area(t, game, kind, 'play', NONE).b <= head.t, kind);
    const shut = t.draw(game, { chart: false }).map((o) => o.s);
    assert.ok(shut.includes('伤害') && !shut.includes('狮心王'));
    const small = area(t, game, 'chart', 'play', NONE);
    assert.ok(small.r - small.l < (head.r - head.l) * 0.65);
    assert.equal(t.hud.pick({ x: small.l + 4, y: small.t + 4 }, game.state, 'play', NONE).open, false);
    t.draw(game, { chart: true, banner: { text: '第 3 波' } });
    assert.equal(area(t, game, 'chart', 'play', NONE), null, '横幅出来时让开');
    game.state.phase = 'relic'; game.state.relicOffer = ['repair', 'atk', 'crit'];
    t.draw(game, { chart: true });
    assert.equal(area(t, game, 'chart', 'play', NONE), null, '开宝箱时让开');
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
    for (const [kind, words] of [['again', ['再来一局']], ['menu', ['换难度', '挑战困难', '挑战地狱']], ['rank', ['排行榜']]]) {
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
