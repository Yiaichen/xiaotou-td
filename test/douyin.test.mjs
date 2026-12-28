import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';
import { createGame } from '../src/core/game.js';
import { MODES } from '../src/core/config.js';
import { MAPS } from '../src/core/maps.js';
import { UNITS } from '../src/core/units.js';
import { createFeed, deckOf, suggest } from '../src/scenes/feed.js';
import { createDetail } from '../src/scenes/detail.js';
import { createDouyinPlatform } from '../src/platform/douyin.js';
import { fakeScreen } from './fake-screen.mjs';

const NONE = { slot: null, card: null, pad: null, moving: false, over: null, tag: null, special: false, odds: false };
// 安全区按抖音小站模拟器里量到的数值，换算到别的屏幕大小
const feedArea = ([w, h]) => ({ left: 12, right: 12, top: 116, bottom: 141, topRight: w - 12, corner: null, avoid: [{ left: w - 61, top: h - 405, right: w, bottom: h - 103 }] });
const detailArea = ([w]) => ({ left: 20, right: 20, top: 108, bottom: 30, topRight: w - 20, corner: { w: 52, h: 82 }, avoid: [] });
const screenOf = (size, area, make, map) => { const safe = area(size); return Object.assign(fakeScreen(size, { title: '小偷TD', inline: true, muteButton: false, friends: null, safeArea: () => safe }, make, map), { safe }); };
const FEEDS = [[390, 761], [430, 850], [360, 700], [375, 585], [412, 915]];
const DETAILS = [[390, 844], [430, 932], [360, 780], [375, 667], [412, 915]];
const blocked = ({ safe, w, h }, { x, y }, slack = 0) => x < safe.left - slack || x > w - safe.right + slack || y < safe.top - slack || y > h - safe.bottom + slack
  || safe.avoid.some((r) => x > r.left && x < r.right && y > r.top && y < r.bottom) || (safe.corner && x > w - safe.corner.w && y > h - safe.corner.h);
// 一格一格地点，每种按钮（加上编号）能点到的范围
function targets(t, game, screen, focus = NONE, step = 5) {
  const found = {};
  for (let y = step / 2; y < t.h; y += step) for (let x = step / 2; x < t.w; x += step) {
    const hit = t.hud.pick({ x, y }, game.state, screen, focus);
    if (!hit) continue;
    const box = found[[hit.kind, hit.index ?? hit.mode ?? hit.step ?? hit.tag].filter((v) => v !== undefined).join(':')] ||= { l: x, r: x, t: y, b: y };
    box.l = Math.min(box.l, x); box.r = Math.max(box.r, x); box.t = Math.min(box.t, y); box.b = Math.max(box.b, y);
  }
  return found;
}
function wideEnough(t, found, kinds, step = 5) {
  const k = (t.w - t.safe.left - t.safe.right) / 700;
  for (const [name, b] of Object.entries(found)) if (kinds.includes(name.split(':')[0])) {
    const [w, h] = [b.r - b.l + step, b.b - b.t + step];
    assert.ok(w >= 88 * k - step && h >= 88 * k - step, `${name} 只有 ${(w / k).toFixed(0)}×${(h / k).toFixed(0)}，屏幕 ${t.w}×${t.h}`);
  }
}
const inside = (t, o) => { // 一句话整个在安全区里
  const k = (t.w - t.safe.left - t.safe.right) / 700;
  const wide = [...o.s].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.56), 0) * o.size;
  const left = o.align === 'left' ? o.x : o.align === 'right' ? o.x - wide : o.x - wide / 2;
  const x = (v) => (v - 10) * k + t.safe.left;
  return [x(left + 3), x(left + wide - 3)].every((px) => !blocked(t, { x: px, y: o.y * k }, 2));
};

// ---- 信息流 ----
test('信息流：能点的和写的字都在安全区里，躲开头像和点赞那一列', () => {
  for (const size of FEEDS) for (const map of Object.keys(MAPS)) {
    const t = screenOf(size, feedArea, createFeed, map);
    const game = createGame(3, 'easy', map);
    game.state.gold = 5000;
    const words = t.draw(game);
    for (const o of words) assert.ok(inside(t, o), `“${o.s}” 出界 ${o.x.toFixed()},${o.y.toFixed()} ${o.size} ${o.align}，${size} ${map}`);
    for (const need of ['点亮圈，放一个单位', '加人口', '第 1/15 波']) assert.ok(words.some((o) => o.s === need), need);
    const cards = targets(t, game, 'play');
    assert.equal(Object.keys(cards).filter((q) => q.startsWith('card')).length, 4);
    wideEnough(t, cards, ['card', 'pop']);
    for (const pad of t.hud.openPads(map)) {
      const [x, z] = MAPS[map].pads[pad];
      const p = t.scene.project(x, 0.3, z);
      assert.ok(!blocked(t, p), `${map} 第 ${pad} 个石台被挡住，${size}`);
      assert.deepEqual(t.hud.pick(p, game.state, 'play', NONE), { kind: 'put', index: pad, slot: suggest(game).slot });
    }
  }
});

test('信息流：亮出来的石台够用，彼此隔开，不会点错', () => {
  for (const size of FEEDS) for (const map of Object.keys(MAPS)) {
    const t = screenOf(size, feedArea, createFeed, map);
    const k = (t.w - 24) / 700;
    const spots = t.hud.openPads(map).map((i) => t.scene.project(MAPS[map].pads[i][0], 0.3, MAPS[map].pads[i][1]));
    assert.ok(spots.length >= (size[1] < 600 ? 4 : 7), `${map} ${size} 只有 ${spots.length} 个`);
    spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => assert.ok(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) >= 88 * k)));
  }
});

test('信息流：不用挑卡也能玩，先推荐能打的，再换着来；摆出来的一定有小偷', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const game = createGame(seed, 'easy');
    const deck = deckOf(game.state.hand);
    assert.equal(deck.length, 4);
    assert.ok(deck.some((slot) => game.state.hand[slot] === 'thief'));
    const first = suggest(game);
    assert.ok(first.can && UNITS[game.state.hand[first.slot]].role !== 'support', `第 ${seed} 局先推荐了辅助`);
    const start = createGame(seed, 'easy');
    let placed = 0;
    while (suggest(start).can) assert.ok(start.build(placed++, suggest(start).slot).ok);
    assert.equal(placed, 3, `第 ${seed} 局一开始只能放 ${placed} 个`); // 刷到就能连着点几下
    assert.ok(game.build(0, first.slot).ok);
    game.state.gold = 5000;
    assert.notEqual(suggest(game).slot, first.slot);
    assert.equal(suggest(game, deck[2]).slot, deck[2]); // 玩家自己挑的优先
    game.state.gold = 0;
    assert.equal(suggest(game).can, false);
  }
});

test('信息流：还没人动手时怪走一段就停下来等，放了单位就继续；宝箱自动开', () => {
  const t = screenOf(FEEDS[0], feedArea, createFeed);
  const game = createGame(5, 'easy');
  let waited = 0;
  for (let i = 0; i < 2400; i++) if (t.hud.before(game)) game.update(0.05); else waited += 1;
  assert.ok(waited > 1000 && game.state.lives === 12 && game.state.wave === 1 && game.state.enemies.length > 0);
  assert.ok(game.build(0, suggest(game).slot).ok);
  assert.equal(t.hud.before(game), true);
  game.state.phase = 'relic';
  game.state.relicOffer = ['fusion', 'refund', 'fusion'];
  game.takeEvents();
  t.hud.before(game);
  assert.equal(game.state.phase, 'play');
  const note = game.takeEvents().map((e) => t.hud.note(e, game.state)).find(Boolean);
  assert.equal(note.text, '打开宝箱：原价退换');
  assert.ok(t.draw(game, { message: { ...note, at: 0 } }).some((o) => o.s === note.text));
});

test('信息流：打完一局只剩“再来一局”，画面上请玩家去详情页玩更多', () => {
  for (const phase of ['won', 'lost']) for (const size of FEEDS) {
    const t = screenOf(size, feedArea, createFeed);
    const game = createGame(1, 'easy');
    Object.assign(game.state, { phase, stolen: 128800, wave: 15 });
    const words = t.draw(game);
    for (const o of words) assert.ok(inside(t, o), `“${o.s}” 出界，${size}`);
    assert.ok(words.some((o) => o.s.includes('进入详情')));
    const found = targets(t, game, 'play');
    assert.deepEqual(Object.keys(found), ['again']);
    wideEnough(t, found, ['again']);
  }
});

// ---- 详情页 ----
function busy(map = 'forest', seed = 6) {
  const game = createGame(seed, 'hard', map);
  Object.assign(game.state, { gold: 1e6, popCap: 60 });
  MAPS[map].pads.forEach((_, pad) => { if (pad % 2) game.build(pad, pad % 6); });
  game.state.damage = { king: 1234567, archer: 88000, thief: 1200, frostdragon: 99999999 };
  for (let i = 0; i < 10; i++) game.update(0.05);
  return game;
}

test('详情页：按钮都不小于 88 见方，和字一起都在安全区里，躲开右下角的音乐开关', () => {
  for (const size of DETAILS) for (const map of Object.keys(MAPS)) {
    const t = screenOf(size, detailArea, createDetail, map);
    const game = busy(map);
    for (const o of t.draw(game)) assert.ok(inside(t, o), `“${o.s}” 出界 ${o.x.toFixed()},${o.y.toFixed()} ${o.size} ${o.align}，${size} ${map}`);
    const found = targets(t, game, 'play');
    for (const kind of ['pause', 'speed', 'pop', 'refresh', 'chest', 'special', 'odds', 'chart', 'card:0', 'card:5']) assert.ok(found[kind], kind);
    wideEnough(t, found, ['pause', 'speed', 'pop', 'refresh', 'chest', 'card', 'tag']);
    for (const pad of MAPS[map].pads.keys()) if (game.state.towers[pad]) {
      const p = t.scene.project(MAPS[map].pads[pad][0], 0.5, MAPS[map].pads[pad][1]);
      assert.ok(!blocked(t, p), `${map} 第 ${pad} 个石台出界，${size}`);
    }
  }
});

test('详情页：选难度、暂停、开宝箱、结算都没有说明页、排行榜和声音开关', () => {
  for (const size of DETAILS) {
    const t = screenOf(size, detailArea, createDetail);
    const game = busy();
    const check = (screen, kinds, ui) => {
      const words = t.draw(game, { screen, ...ui });
      for (const o of words) {
        assert.ok(inside(t, o), `${screen}：“${o.s}” 出界，${size}`);
        assert.ok(!/排行榜|玩法说明|音效|音乐|分享|好友/.test(o.s), o.s);
      }
      const found = targets(t, game, screen);
      for (const kind of kinds) assert.ok(found[kind], `${screen} 少了 ${kind}`);
      for (const kind of ['help', 'rank', 'sound', 'music']) assert.ok(!found[kind], `${screen} 不该有 ${kind}`);
      return [words.map((o) => o.s), found];
    };
    const [, menu] = check('menu', [...Object.keys(MODES).map((m) => `mode:${m}`), 'place:1', 'place:-1']);
    wideEnough(t, menu, ['mode', 'place']);
    const [paused, stop] = check('pause', ['resume', 'quit']);
    assert.ok(paused.includes('已暂停'));
    wideEnough(t, stop, ['quit']);
    Object.assign(game.state, { phase: 'relic', relicOffer: ['refund', 'fusion', 'cheapPop'], relicRerolls: 1 });
    const [box, chests] = check('play', ['relic:0', 'relic:1', 'relic:2', 'reroll']);
    assert.equal(box.filter((s) => s === '宝箱三选一').length, 1);
    wideEnough(t, chests, ['relic', 'reroll']);
    game.state.phase = 'lost';
    const [, end] = check('play', ['again', 'menu']);
    wideEnough(t, end, ['again', 'menu'], 7);
  }
});

test('详情页：提示、横幅都写进固定的一条里，要紧的先说', () => {
  const t = screenOf(DETAILS[0], detailArea, createDetail);
  const game = busy();
  const line = (ui) => t.draw(game, { clock: 5, ...ui }).map((o) => o.s);
  const banner = { text: '第 3 波', sub: '来袭', until: 9 };
  const tip = { id: 'pop', text: '人口满了', sub: '点下面的「加人口」', at: 0 };
  assert.ok(line({ message: { text: '金币不够', need: 'gold', lack: 30, warn: true, at: 4 }, banner }).includes('还差 30 金币'));
  assert.ok(line({ message: tip, banner }).includes('第 3 波') && !line({ message: tip, banner }).includes('人口满了'));
  assert.ok(line({ message: tip }).includes('人口满了'));
  assert.ok(line({}).some((s) => /^第 \d+ 波：|^正在来袭/.test(s))); // 没事时预告特殊关
});

// ---- 平台 ----
function container({ archive, ok = true, scene = 'feed' } = {}) {
  const log = { saved: [], timers: [], frames: [] };
  const canvasOn = {};
  let life = null;
  const old = Object.fromEntries(['window', 'dy', 'setTimeout'].map((k) => [k, globalThis[k]]));
  Object.assign(globalThis, {
    window: { innerWidth: 390, innerHeight: 761, devicePixelRatio: 3, addEventListener() {}, requestAnimationFrame: (fn) => log.frames.push(fn) },
    setTimeout: (fn) => log.timers.push(fn),
    dy: {
      watchSafeArea(fn) { log.area = fn; fn(null); },
      onLifecycleChange(fn) { life = fn; fn({ type: 'init', visible: true, scene }); },
      loadArchive: async () => ({ ok: log.ok ?? ok, exist: archive !== undefined, archive }),
      saveArchive: async (text) => { log.saved.push(JSON.parse(text)); return { ok: !log.full }; },
    },
  });
  const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 761 }), addEventListener: (name, fn) => { canvasOn[name] = fn; } };
  const platform = createDouyinPlatform(canvas);
  return { platform, log, life: (state) => life(state), touch: (name, x, y) => canvasOn[`pointer${name}`]({ pointerId: 1, clientX: x, clientY: y }), end: () => Object.assign(globalThis, old) };
}
const settle = async () => { for (let i = 0; i < 10; i++) await null; };

test('云存档：读成功之前不写；两次写之间隔开，只交最新的一份；没存上会再试', async () => {
  const c = container({ archive: '{"speed":2}' });
  try {
    c.platform.save({ n: 1 });
    await settle();
    assert.equal(c.log.saved.length, 0);
    const read = [];
    c.platform.restore((data) => read.push(data));
    await settle();
    assert.deepEqual(read, [{ speed: 2 }]);
    assert.deepEqual(c.log.saved, [{ n: 1 }]);
    c.platform.save({ n: 2 });
    c.platform.save({ n: 3 });
    assert.equal(c.log.saved.length, 1);
    c.log.full = true;
    c.log.timers.shift()();
    await settle();
    assert.deepEqual(c.log.saved.at(-1), { n: 3 });
    c.log.full = false;
    c.log.timers.shift()();
    await settle();
    assert.equal(c.log.saved.length, 3);
    c.log.timers.shift()();
    await settle();
    assert.equal(c.log.saved.length, 3); // 存好了就不再写
  } finally { c.end(); }
});

test('云存档读失败或读坏了，不会拿空的去盖，回到前台再读', async () => {
  for (const broken of [{ ok: false }, { archive: '{坏的' }]) {
    const c = container(broken);
    const { warn } = console;
    console.warn = () => {};
    try {
      c.platform.restore(() => assert.fail('没有可用的存档'));
      c.platform.save({ n: 1 });
      await settle();
      assert.equal(c.log.saved.length, 0);
      if (broken.ok === false) {
        c.log.ok = true;
        c.life({ type: 'hide', visible: false, scene: 'feed' });
        c.life({ type: 'show', visible: true, scene: 'feed' });
        await settle();
        assert.deepEqual(c.log.saved, [{ n: 1 }]);
      }
    } finally { console.warn = warn; c.end(); }
  }
});

test('没给安全区时先用保守的留边；手指从安全区外或抖音的按钮上开始不算', () => {
  const c = container();
  try {
    const guess = c.platform.safeArea();
    assert.ok(guess.top >= 100 && guess.bottom >= 141 && guess.left >= 12 && guess.avoid[0].left <= 329);
    c.log.area({ safeArea: { left: 12, top: 116, right: 378, bottom: 620 }, avoidAreas: [{ left: 329, top: 356, right: 390, bottom: 658 }] });
    assert.deepEqual([c.platform.safeArea().bottom, c.platform.safeArea().corner], [141, null]);
    const heard = [];
    c.platform.onPointer((type, x, y) => heard.push([type, x, y]));
    for (const [x, y] of [[4, 300], [350, 400], [200, 640], [200, 60]]) { c.touch('down', x, y); c.touch('up', x, y); }
    assert.deepEqual(heard, []);
    c.touch('down', 200, 300); c.touch('up', 201, 301);
    assert.deepEqual(heard.map(([type, x, y]) => [type, Math.round(x), Math.round(y)]), [['down', 200, 300], ['up', 201, 301]]);
  } finally { c.end(); }
});

test('切到后台就停下画面，回来接着画；切换信息流和详情页会通知', () => {
  const c = container();
  try {
    const seen = [];
    c.platform.onScene((s) => seen.push(s));
    c.platform.onVisibility((v) => seen.push(v));
    c.life({ type: 'hide', visible: false, scene: 'feed' });
    c.platform.requestFrame(() => {});
    assert.equal(c.log.frames.length, 0);
    c.life({ type: 'show', visible: true, scene: 'feed' });
    assert.equal(c.log.frames.length, 1);
    c.life({ type: 'scene', visible: true, scene: 'detail' });
    assert.deepEqual(seen, [false, true, 'detail']);
    assert.ok(c.platform.safeArea().corner);
  } finally { c.end(); }
});

// ---- 要交上去的文件 ----
async function reach(entry) {
  const files = new Map();
  const walk = async (file) => {
    if (files.has(file) || file.startsWith('vendor/')) return;
    files.set(file, '');
    const code = await readFile(file, 'utf8');
    files.set(file, code);
    for (const [, path] of code.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|^import\s+)'(\.[^']+)'/gm)) await walk(normalize(join(dirname(file), path)));
  };
  await walk(entry);
  return files;
}

test('抖音包里没有微信接口、本地存储、弹窗、自己画的进详情按钮；详情页单独加载', async () => {
  const files = await reach('src/entry-douyin.js');
  for (const need of ['src/scenes/feed.js', 'src/scenes/detail.js']) assert.ok(files.has(need), need);
  for (const [file, code] of files) {
    assert.ok(!/\bwx\.|localStorage|showModal|showToast|enterDetail|\b(alert|confirm|prompt)\(/.test(code), file);
    assert.ok(file.includes('douyin') || !/\bdy\./.test(code), `${file} 不该直接用 dy`);
    assert.ok(file !== 'src/scenes/feed.js' || !code.includes('hud.js'), '信息流不能带上详情页的代码');
  }
  const config = JSON.parse(await readFile('platforms/douyin/openplay.json', 'utf8'));
  assert.deepEqual(config, { detailEntry: 'src/scenes/detail.js', customDetailEntryButton: false });
  const page = await readFile('platforms/douyin/index.html', 'utf8');
  assert.ok(page.includes('openplay-orientation" content="portrait') && !/https?:/.test(page));
});

test('包里带的字体包含抖音版写到的每个字', async () => {
  const font = await readFile('platforms/douyin/fonts/NotoSansSC-Subset.ttf');
  const tables = Array.from({ length: font.readUInt16BE(4) }, (_, i) => 12 + i * 16);
  const cmap = font.readUInt32BE(tables.find((p) => font.toString('latin1', p, p + 4) === 'cmap') + 8);
  const has = new Set();
  for (let i = 0; i < font.readUInt16BE(cmap + 2); i++) {
    const at = cmap + font.readUInt32BE(cmap + 8 + i * 8);
    if (font.readUInt16BE(at) !== 4) continue;
    const n = font.readUInt16BE(at + 6);
    for (let q = 0; q < n; q += 2) for (let c = font.readUInt16BE(at + 16 + n + q); c <= font.readUInt16BE(at + 14 + q) && c < 65535; c++) has.add(c);
  }
  const lost = new Set();
  for (const code of (await reach('src/entry-douyin.js')).values()) for (const ch of code.replace(/\/\/[^\n]*/g, '')) if (ch.codePointAt(0) > 126 && !has.has(ch.codePointAt(0))) lost.add(ch);
  assert.deepEqual([...lost], [], '重新跑 tools/font/subset.py');
  assert.ok((await readdir('platforms/douyin/fonts')).some((f) => f.startsWith('OFL')));
});

test('信息流：点一张卡，提示条里说明它有什么用，每张都放得下', () => {
  const t = screenOf(FEEDS[2], feedArea, createFeed);
  const game = createGame(1, 'easy');
  for (const id of Object.keys(UNITS).filter((q) => !UNITS[q].hidden)) {
    const note = t.hud.about(id);
    const words = t.draw(game, { message: { ...note, at: 0 } });
    const line = words.find((o) => o.s === note.sub);
    assert.ok(note.text.includes(UNITS[id].name) && line && inside(t, line), id);
    assert.ok(line.size >= 22, `${note.sub} 缩到了 ${line.size}`);
  }
});
