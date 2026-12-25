// 全服榜在游戏里的整套流程：假手机 + 假云端，云函数是真的代码
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createFakeCloud } from '../tools/fake-cloud.mjs';
import { find, phone } from '../tools/fake-phone.mjs';

const createBoard = createRequire(import.meta.url)('../platforms/wechat/cloud/board/board.js');
// 在两张地图上打过无尽模式
const HAS = { runs: [{ mode: 'hell', stolen: 4200, wave: 15, won: false, at: 1 }], records: { hell: { stolen: 4200, wave: 15, wins: 0 } }, bests: { forest: { stolen: 4200, wave: 15 }, snow: { stolen: 700, wave: 6 } }, guided: true };

// 一部连着云端的手机。net：false 是断网；hold：给个数组就先扣着云端的回答；consent：同不同意隐私指引
// others：第一张地图榜上的其他人 [昵称, 金币, 宣言]，和自己一样都打到第 15 波，比的是金币
function online(saved = HAS, { others = [], check } = {}) {
  const cloud = createFakeCloud({ check });
  const main = createBoard(cloud.cloud);
  others.forEach(([name, stolen, words = ''], i) => cloud.docs.set(`o${i}`, { _id: `o${i}`, player: `o${i}`, map: 'forest', name, stolen, wave: 15, words, at: i }));
  const box = { cloud, net: true, consent: true, agreed: 0, asked: [], hold: null, keys: null };
  const world = {
    limit: { name: 8, words: 10 },
    ask(data, done) { box.asked.push(data); if (box.hold) { box.hold.push(done); return; } if (!box.net) { done(null); return; } main(JSON.parse(JSON.stringify(data))).then(done, () => done(null)); },
    agree(then) { box.agreed += 1; then(box.consent); },
    type(value, most, change, finish) { box.keys = { value, most, change, finish }; },
    hush() { box.keys = null; },
  };
  box.phone = phone(saved, { world });
  box.rank = () => box.phone.ui.rank;
  box.settle = async () => { for (let i = 0; i < 20; i++) await null; await new Promise((go) => { setImmediate(go); }); box.phone.wait(0.3); };
  box.press = async (kind) => { box.phone.press(kind); await box.settle(); };
  box.look = async (map) => { for (let y = 4; y < 844; y += 4) for (let x = 4; x < 390; x += 8) if (box.phone.pick(x, y)?.map === map) { box.phone.tap(x + 8, y + 8); await box.settle(); return; } throw new Error(`屏幕上没有 ${map}`); };
  box.play = async (mode, state, map) => { box.phone.app.play(mode, map); box.phone.wait(0.2); Object.assign(box.phone.app.game.state, state); box.phone.app.game.settle(); box.phone.wait(2); await box.settle(); };
  return box;
}

test('打开排行榜先看到全服榜；没起昵称也能看，但自己不会被存进去', async () => {
  const t = online(HAS, { others: [['大鱼', 90000], ['小王', 300]] });
  await t.press('rank');
  assert.deepEqual([t.rank().tab, t.rank().state], ['world', 'ok']);
  assert.deepEqual(t.rank().board.list.map((o) => o.name), ['大鱼', '小王']);
  assert.equal(t.cloud.docs.size, 2);
  assert.equal(t.agreed, 0, '只是看，不用弹隐私指引');
  assert.deepEqual(t.asked, [{ map: 'forest' }], '成绩也不往外发');
});

test('上榜：同意隐私指引 → 打字 → 存进云端，记住昵称；下次开游戏不用再起', async () => {
  const t = online(HAS, { others: [['大鱼', 90000], ['小王', 300]] });
  await t.press('rank');
  await t.press('join');
  assert.equal(t.agreed, 1);
  assert.ok(t.rank().naming && t.keys, '框弹出来，键盘也打开了');
  t.keys.change('飞毛腿');
  await t.press('enroll');
  assert.equal(t.rank().naming, null);
  assert.deepEqual([t.rank().board.mine.name, t.rank().board.mine.rank, t.rank().board.mine.stolen], ['飞毛腿', 2, 4200]);
  assert.equal(t.phone.saved.nick, '飞毛腿');
  await t.press('join'); // 改名，框里先填着现在的
  assert.equal(t.keys.value, '飞毛腿');
  await t.press('unname');
  assert.equal(t.rank().board.mine.name, '飞毛腿');
});

test('不同意隐私指引：不出现输入框，什么都不存，别的照常', async () => {
  const t = online();
  t.consent = false;
  await t.press('rank');
  await t.press('join');
  assert.ok(t.rank().refused && !t.rank().naming && !t.keys);
  assert.equal(t.cloud.docs.size, 0);
  await t.press('back');
  assert.equal(t.phone.app.screen, 'menu');
});

test('昵称没通过、没写、断网：说明原因，框还在，可以接着改', async () => {
  const t = online(HAS, { check: (s) => (s.includes('坏') ? 'risky' : 'pass') });
  await t.press('rank');
  await t.press('join');
  await t.press('enroll');
  assert.equal(t.rank().naming.why, '先写一个昵称');
  await t.press('type');
  t.keys.finish('坏名字');
  await t.press('enroll');
  assert.ok(t.rank().naming.why.includes('换一个') && !t.rank().naming.busy);
  await t.press('type');
  t.keys.change('好名字');
  assert.equal(t.rank().naming.why, '', '一改字，提示就收起来');
  t.net = false;
  await t.press('enroll');
  assert.ok(t.rank().naming.why.includes('没连上'));
  assert.equal(t.cloud.docs.size, 0);
  t.net = true;
  await t.press('enroll');
  assert.equal(t.rank().board.mine.name, '好名字');
});

test('断网时打开：写明打不开，点“再试一次”能恢复；我的战绩不受影响', async () => {
  const t = online();
  t.net = false;
  await t.press('rank');
  assert.equal(t.rank().state, 'failed');
  t.net = true;
  let again = null; // 最下面那个能重开全服榜的地方，就是“再试一次”
  for (let y = 4; y < 844; y += 4) if (t.phone.pick(195, y)?.tab === 'world') again = y;
  assert.ok(again > 300, `按钮在 ${again}`);
  t.phone.tap(195, again);
  await t.settle();
  assert.equal(t.rank().state, 'ok');
  const asked = t.asked.length; // 换到“我的战绩”不用连云端
  let mine = null;
  for (let y = 4; y < 844 && !mine; y += 4) if (t.phone.pick(300, y)?.tab === 'mine') mine = y;
  t.phone.tap(300, mine + 8);
  assert.deepEqual([t.rank().tab, t.asked.length], ['mine', asked]);
});

test('打完一局无尽模式：上过榜的自动报成绩，按钮写第几名；没上过榜的不报，按钮写“去上榜”，点了直接起昵称', async () => {
  const old = online({ ...HAS, nick: '飞毛腿' }, { others: [['大鱼', 90000]] });
  await old.press('rank');
  await old.press('join');
  old.keys.change('飞毛腿');
  await old.press('enroll');
  await old.press('back');
  const before = old.asked.length;
  await old.play('hell', { wave: 15, stolen: 7000 });
  assert.equal(old.asked.length, before + 1);
  assert.deepEqual([old.phone.ui.seat, old.cloud.docs.get([...old.cloud.docs.keys()].find((k) => k.endsWith('-forest'))).stolen], ['第 2 名', 7000]);
  await old.play('hell', { wave: 14, stolen: 99999 });
  assert.equal(old.phone.ui.seat, '第 2 名', '金币更多但没打得更远，名次不变');
  await old.play('hell', { wave: 16, stolen: 100 });
  assert.equal(old.phone.ui.seat, '第 1 名', '打得更远，金币少也在前面');
  assert.deepEqual(old.phone.saved.bests.forest, { stolen: 100, wave: 16 });
  await old.play('hell', { wave: 12, stolen: 9000 }, 'snow');
  assert.equal(old.phone.ui.seat, '第 1 名', '换一张地图，是那张地图的名次');
  await old.press('rank');
  assert.deepEqual([old.rank().map, old.rank().board.mine.stolen], ['snow', 9000]);

  const fresh = online({ guided: true });
  await fresh.play('hell', { wave: 12, stolen: 7000 }, 'desert');
  assert.equal(fresh.asked.length, 0, '没上过榜，不往外发');
  assert.equal(fresh.phone.ui.seat, '去上榜');
  await fresh.press('rank');
  assert.ok(fresh.rank().naming && fresh.keys);
  fresh.keys.change('新来的');
  await fresh.press('enroll');
  assert.deepEqual([fresh.rank().map, fresh.rank().board.mine.rank], ['desert', 1]);
});

test('简单和困难不上榜：不往外发，按钮还是“排行榜”，点开先看自己的战绩', async () => {
  for (const mode of ['easy', 'hard']) {
    const t = online({ guided: true, nick: '飞毛腿' });
    await t.play(mode, { wave: 12, stolen: 7000 });
    assert.deepEqual([t.asked.length, t.phone.ui.seat, t.phone.saved.bests], [0, undefined, {}], mode);
    await t.press('rank');
    assert.equal(t.rank().tab, 'mine');
  }
});

test('四张地图各看各的榜；换地图时，晚到的上一张不会盖过来', async () => {
  const t = online(HAS, { others: [['大鱼', 90000]] });
  await t.press('rank');
  await t.press('join');
  t.keys.change('飞毛腿');
  await t.press('enroll');
  await t.look('snow');
  assert.deepEqual([t.rank().map, t.rank().board.list.length, t.rank().board.mine.stolen], ['snow', 1, 700], '上榜时，打过的地图都放上去了');
  await t.look('castle');
  assert.deepEqual([t.rank().board.mine, find(t.phone, 'join')], [null, null], '这张地图没打过，上不了');
  t.hold = [];
  await t.look('forest');
  await t.look('desert');
  const [forest, desert] = t.hold;
  t.hold = null;
  desert({ ok: true, name: '飞毛腿', list: [], mine: null });
  forest({ ok: true, name: '飞毛腿', list: [{ name: '大鱼', stolen: 1, wave: 1, me: false }], mine: null });
  t.phone.wait(0.2);
  assert.deepEqual([t.rank().map, t.rank().board.list.length], ['desert', 0]);
});

test('获奖宣言：前 10 名出现按钮，写了大家看得到，没通过说明原因，能改能去掉；第 11 名没有按钮', async () => {
  const rows = (n) => Array.from({ length: n }, (_, i) => [`玩家${i}`, 90000 - i]);
  const t = online(HAS, { others: rows(9), check: (s) => (s.includes('坏') ? 'risky' : 'pass') });
  await t.press('rank');
  assert.equal(find(t.phone, 'speak'), null, '还没上榜');
  await t.press('join');
  t.keys.change('飞毛腿');
  await t.press('enroll');
  assert.equal(t.rank().board.mine.rank, 10);
  await t.press('speak');
  assert.deepEqual([t.rank().naming.kind, t.keys.most, t.agreed], ['words', 10, 2]);
  await t.press('enroll');
  assert.equal(t.rank().naming.why, '先写一句话');
  await t.press('type');
  t.keys.change('坏话');
  await t.press('enroll');
  assert.ok(t.rank().naming.why.includes('换一句'));
  await t.press('type');
  t.keys.change('下一站第一名');
  await t.press('enroll');
  assert.deepEqual([t.rank().naming, t.rank().board.list[9].words], [null, '下一站第一名']);
  assert.equal(t.phone.saved.nick, '飞毛腿');
  await t.press('speak');
  assert.equal(t.keys.value, '下一站第一名');
  t.keys.change('');
  await t.press('enroll');
  assert.equal(t.rank().board.list[9].words, '');
  await t.press('back');
  assert.equal(t.phone.app.screen, 'menu');

  const late = online(HAS, { others: rows(10) });
  await late.press('rank');
  await late.press('join');
  late.keys.change('飞毛腿');
  await late.press('enroll');
  assert.equal(late.rank().board.mine.rank, 11);
  assert.equal(find(late.phone, 'speak'), null);
});

test('没打过无尽模式：能看榜，不能上榜；以前的存档没记地图，也算没打过', async () => {
  for (const saved of [{ guided: true }, { ...HAS, bests: undefined }, { ...HAS, bests: { forest: 'x', moon: { stolen: 1, wave: 1 } } }]) {
    const t = online(saved);
    await t.press('rank');
    assert.equal(t.rank().state, 'ok');
    assert.equal(find(t.phone, 'join'), null);
  }
});

test('榜单能上下滚，滚不过头；起昵称时不能滚', async () => {
  const t = online(HAS, { others: Array.from({ length: 50 }, (_, i) => [`玩家${i}`, 90000 - i, i < 10 ? '说一句' : '']) });
  await t.press('rank');
  const drag = (from, to) => { t.phone.point('down', 190, from); for (let i = 1; i <= 8; i++) t.phone.point('move', 190, from + (to - from) * i / 8); t.phone.point('up', 190, to); t.phone.wait(0.2); };
  drag(400, 300);
  assert.ok(Math.abs(t.rank().offset - 100 * 720 / 390) < 2, `${t.rank().offset}`);
  drag(300, 800);
  assert.equal(t.rank().offset, 0);
  for (let i = 0; i < 30; i++) drag(600, 200);
  const end = t.rank().offset;
  drag(600, 200);
  assert.equal(t.rank().offset, end);
  assert.ok(end > 4000);
  await t.press('join');
  drag(200, 600);
  assert.equal(t.rank().offset, end);
});

test('晚到的旧回答不会把刚上的榜盖掉', async () => {
  // 从结算画面点“去上榜”时，榜单还没读完就能起昵称
  const t = online();
  t.hold = [];
  await t.play('hell', { wave: 3, stolen: 50 });
  await t.press('rank');
  assert.ok(t.rank().naming && t.rank().state === 'loading');
  const [first] = t.hold;
  t.hold = null;
  t.keys.change('飞毛腿');
  await t.press('enroll');
  assert.equal(t.rank().board.mine.name, '飞毛腿');
  first({ ok: true, name: '', list: [], mine: null }); // 上榜之前问的，现在才到
  t.phone.wait(0.2);
  assert.equal(t.rank().board.mine.name, '飞毛腿');
  assert.equal(t.phone.saved.nick, '飞毛腿');
});

test('云端的记录被删掉以后，本机也当没上过榜', async () => {
  const t = online({ ...HAS, nick: '旧名字' });
  await t.press('rank');
  assert.equal(t.rank().board.mine, null);
  assert.equal(t.phone.saved.nick, '');
  assert.ok(find(t.phone, 'join'));
});
