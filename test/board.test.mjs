// 全服榜的云函数：用假的云开发跑真的代码
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { createFakeCloud } from '../tools/fake-cloud.mjs';
import { MAPS } from '../src/core/maps.js';

const createBoard = createRequire(import.meta.url)('../platforms/wechat/cloud/board/board.js');
const RUN = { stolen: 18300, wave: 27 };
// 不写 map 就是看第一张地图的榜；run 是第一张地图上的成绩
function setup(options) {
  const box = createFakeCloud(options);
  const main = createBoard(box.cloud);
  box.as = (openid, { run, ...data } = {}) => { box.openid = openid; return main({ map: 'forest', ...(run !== undefined && { runs: { forest: run } }), ...data }); };
  box.fill = async (n, more = 0) => { for (let i = 0; i < n; i++) await box.as(`p${i}`, { name: `玩家${i}`, run: { ...RUN, stolen: RUN.stolen + more - i } }); };
  return box;
}

test('第一次用时自己把集合建好；没起昵称的人只能看，什么都不存', async () => {
  const t = setup({ made: false });
  assert.deepEqual(await t.as('a', { run: RUN }), { ok: true, name: '', list: [], mine: null });
  assert.equal(t.docs.size, 0);
  assert.ok(t.calls.includes('create') && !t.calls.includes('set'));
});

test('起了昵称就上榜；之后只有更好的成绩才会换掉旧的', async () => {
  const t = setup();
  const r = await t.as('a', { name: ' 飞毛腿 ', run: RUN });
  assert.deepEqual(r.mine, { name: '飞毛腿', ...RUN, words: '', rank: 1 });
  assert.deepEqual(r.list, [{ name: '飞毛腿', ...RUN, words: '', me: true }]);
  assert.equal((await t.as('a', { run: { ...RUN, stolen: 500 } })).mine.stolen, 18300);
  assert.equal((await t.as('a', { run: { stolen: 20000, wave: 31 } })).mine.wave, 31);
  const checks = t.calls.filter((c) => c === 'game').length;
  await t.as('a', { name: '飞毛腿' });
  assert.equal(t.calls.filter((c) => c === 'game').length, checks, '昵称没变就不用再查');
  assert.equal(t.docs.size, 1);
});

test('几个玩家同时来，成绩也不会记到别人头上', async () => {
  const t = setup({ made: false });
  // 每等一下，“现在是谁”就变成别人，和云端一个实例同时接几个请求时一样
  const all = ['a', 'b', 'c'].map((who, i) => t.as(who, { name: `玩家${who}`, run: { ...RUN, stolen: 100 * (i + 1) } }));
  t.openid = 'z';
  for (const [i, r] of (await Promise.all(all)).entries()) assert.deepEqual([r.mine.name, r.mine.stolen], [`玩家${'abc'[i]}`, 100 * (i + 1)]);
  assert.equal(t.docs.size, 3);
  assert.equal((await t.as('z')).mine, null);
  assert.deepEqual(await t.as(''), { ok: false, reason: 'busy' }, '不知道是谁就不理');
});

test('内容检查可以用单独的实例；数据库出别的错不会当成没建集合', async () => {
  const box = createFakeCloud();
  const other = createFakeCloud({ check: (s) => (s.includes('坏') ? 'risky' : 'pass') });
  const main = createBoard(box.cloud, { checker: other.cloud });
  assert.equal((await main({ map: 'forest', name: '坏名字', runs: { forest: RUN } })).reason, 'name');
  assert.ok((await main({ map: 'forest', name: '好名字', runs: { forest: RUN } })).ok);
  assert.deepEqual([box.docs.size, box.calls.includes('game'), other.docs.size], [1, false, 0]);
  const db = box.cloud.database();
  const broken = createBoard({ ...box.cloud, database: () => ({ ...db, collection() { throw new Error('连不上'); }, async createCollection() { throw new Error('已经有了'); } }) });
  await assert.rejects(broken({ map: 'forest' }), /连不上/);
});

test('四张地图各排各的：上榜时把各张地图的成绩一起放上去，改名也一起改', async () => {
  const t = setup();
  const runs = { forest: RUN, snow: { stolen: 900, wave: 8 }, moon: RUN };
  await t.as('b', { name: '大鱼', runs: { snow: { stolen: 5000, wave: 20 } } });
  const r = await t.as('a', { name: '阿七', runs });
  assert.deepEqual([r.list.length, r.mine.rank, t.docs.size], [1, 1, 3], '没有的地图不存');
  const snow = await t.as('a', { map: 'snow' });
  assert.deepEqual([snow.list.map((o) => o.name), snow.mine.rank, snow.mine.stolen], [['大鱼', '阿七'], 2, 900]);
  const desert = await t.as('a', { map: 'desert' });
  assert.deepEqual([desert.list, desert.mine, desert.name], [[], null, '阿七']);
  await t.as('a', { map: 'desert', name: '阿八' });
  for (const map of ['forest', 'snow']) assert.equal((await t.as('a', { map })).mine.name, '阿八');
  assert.equal((await t.as('b', { map: 'snow' })).mine.name, '大鱼');
  for (const map of ['moon', undefined, 'toString']) assert.equal((await t.as('a', { map })).reason, 'run');
});

test('先比波数再比金币，和上榜先后无关；自己也只留打得最远的一局', async () => {
  const t = setup();
  const best = { 皮皮: { stolen: 10712, wave: 15 }, 云: { stolen: 501270, wave: 195 }, 小鱼: { stolen: 1796518, wave: 185 }, 小王: { stolen: 9000, wave: 9 }, 阿七: { stolen: 600000, wave: 195 } };
  for (const [name, run] of Object.entries(best)) await t.as(name, { name, run });
  const { list } = await t.as('皮皮');
  assert.deepEqual(list.map((o) => [o.name, o.wave]), [['阿七', 195], ['云', 195], ['小鱼', 185], ['皮皮', 15], ['小王', 9]]);
  assert.deepEqual((await t.as('皮皮', { run: { stolen: 99999, wave: 14 } })).mine.wave, 15, '金币多但没打得更远，不换');
  const far = await t.as('皮皮', { run: { stolen: 8000, wave: 190 } });
  assert.deepEqual([far.mine.rank, far.mine.stolen], [3, 8000]);
});

test('很多人停在同一波时，前 50 名和自己的名次也不会错', async () => {
  const t = setup();
  // 先上榜的金币少；20 个人打得更远，100 个人都停在第 27 波
  for (let i = 0; i < 100; i++) await t.as(`p${i}`, { name: `玩家${i}`, run: { stolen: 1000 + i, wave: 27 } });
  for (let i = 0; i < 20; i++) await t.as(`q${i}`, { name: `高手${i}`, run: { stolen: 10 + i, wave: 28 + i } });
  const r = await t.as('p0');
  assert.deepEqual([r.list.length, r.mine.rank], [50, 120]);
  assert.deepEqual([0, 19, 20, 49].map((i) => r.list[i].name), ['高手19', '高手0', '玩家99', '玩家70']);
  assert.equal((await t.as('p69')).mine.rank, 51);
  assert.equal((await t.as('p70')).mine.rank, 50);
});

test('波数和金币都一样时，先到的在前；进不了前 50 名也知道自己第几', async () => {
  const t = setup();
  await t.as('other', { map: 'snow', name: '雪岭', runs: { snow: { stolen: 99999, wave: 40 } } });
  await t.fill(60);
  const last = await t.as('p56', {});
  assert.equal(last.list.length, 50);
  assert.equal(last.list[0].name, '玩家0');
  assert.ok(!last.list.some((o) => o.me));
  assert.equal(last.mine.rank, 57);
  let time = 5000;
  const now = Date.now;
  Date.now = () => (time += 1);
  try {
    const tie = setup();
    await tie.as('早', { name: '早', run: RUN });
    await tie.as('晚', { name: '晚', run: RUN });
    const r = await tie.as('晚', {});
    assert.deepEqual(r.list.map((o) => o.name), ['早', '晚']);
    assert.equal(r.mine.rank, 2);
  } finally { Date.now = now; }
});

test('获奖宣言：前 10 名能写，最多 10 个字，所有人看得到；掉出前 10 就不显示，回来还在', async () => {
  const t = setup();
  await t.fill(12);
  const said = await t.as('p9', { words: ' 一二三四五六七八九十 ' });
  assert.equal(said.mine.words, '一二三四五六七八九十');
  assert.equal(said.list[9].words, '一二三四五六七八九十');
  assert.equal((await t.as('p0', {})).list[9].words, '一二三四五六七八九十');
  assert.deepEqual(await t.as('p10', { words: '我也想说' }), { ok: false, reason: 'rank' });
  assert.deepEqual(await t.as('nobody', { words: '我也想说' }), { ok: false, reason: 'rank' });
  assert.equal((await t.as('p9', { words: '一二三四五六七八九十一' })).reason, 'words');
  assert.equal((await t.as('p10', {})).mine.words, undefined, '不在前 10 名，手机上就不出现写宣言的按钮');
  await t.as('p11', { run: { ...RUN, stolen: 30000 } });
  const out = await t.as('p9', {});
  assert.deepEqual([out.mine.rank, out.mine.words, out.list[10].words], [11, undefined, undefined]);
  await t.as('p9', { run: { ...RUN, stolen: 40000 } });
  assert.deepEqual((await t.as('p0', {})).list[0], { name: '玩家9', stolen: 40000, wave: 27, words: '一二三四五六七八九十', me: false });
  assert.equal((await t.as('p9', { name: '新名字' })).mine.words, '一二三四五六七八九十', '改名不丢宣言');
  const checks = t.calls.filter((c) => c === 'game').length;
  assert.equal((await t.as('p9', { words: '' })).list[0].words, '', '清空就是去掉');
  assert.equal(t.calls.filter((c) => c === 'game').length, checks);
});

test('不把玩家的微信编号存下来，也不给出去', async () => {
  const t = setup();
  const r = await t.as('oABCDEF123', { name: '阿七', run: RUN });
  assert.ok(!JSON.stringify([r, ...t.docs.values()]).includes('oABCDEF123'));
  assert.ok(!/_id|player/.test(JSON.stringify(r)));
});

test('昵称和宣言：没通过检查的不存；检查不了也不放行；专用接口不行就用通用的', async () => {
  const bad = setup({ check: (s) => (s.includes('坏') ? 'risky' : 'pass') });
  assert.deepEqual(await bad.as('a', { name: '坏名字', run: RUN }), { ok: false, reason: 'name' });
  assert.equal(bad.docs.size, 0);
  await bad.as('a', { name: '好名字', run: RUN });
  await bad.as('a', { words: '好话' });
  assert.equal((await bad.as('a', { name: '坏', run: RUN })).reason, 'name');
  assert.equal((await bad.as('a', { words: '坏话' })).reason, 'words');
  const { mine } = await bad.as('a', {});
  assert.deepEqual([mine.name, mine.words], ['好名字', '好话'], '没改成，原来的还在');
  const review = setup({ check: () => 'review' });
  assert.equal((await review.as('a', { name: '难说', run: RUN })).reason, 'name');
  const warn = console.warn;
  console.warn = () => {};
  try {
    const broken = () => { throw new Error('没有权限'); };
    const down = setup({ check: broken });
    assert.deepEqual(await down.as('a', { name: '阿七', run: RUN }), { ok: false, reason: 'busy' });
    assert.equal(down.docs.size, 0);
    const spare = setup({ check: broken, general: () => 'pass' });
    assert.ok((await spare.as('a', { name: '阿七', run: RUN })).ok);
    assert.deepEqual(spare.calls.slice(0, 2), ['game', 'general']);
  } finally { console.warn = warn; }
});

test('昵称最多 8 个字，看不见的字符和叠加符号去掉，只剩空的不行', async () => {
  const t = setup();
  const name = async (s) => { const r = await t.as('a', { name: s, run: RUN }); return r.ok ? r.mine.name : r.reason; };
  assert.equal(await name('一二三四五六七八'), '一二三四五六七八');
  assert.equal(await name('一二三四五六七八九'), 'name');
  assert.equal(await name('阿\u200b七\u202e'), '阿七');
  assert.equal(await name('a\u0301\u0302\u0303b'), 'ab');
  assert.equal(await name('小  王'), '小 王');
  assert.equal(await name('🐟🐟🐟🐟🐟🐟🐟🐟'), '🐟🐟🐟🐟🐟🐟🐟🐟');
  for (const s of ['', '   ', '\u200b']) assert.equal(await name(s), 'name');
});

test('改出来的成绩不收：波次、金币、格式不对都当没有', async () => {
  const t = setup();
  const odd = [{ ...RUN, stolen: 1e9 }, { ...RUN, wave: 0 }, { ...RUN, stolen: -1 }, { ...RUN, stolen: 1.5 }, { ...RUN, stolen: '99' }, null, 'x', { wave: 1000, stolen: 5 }];
  for (const run of odd) assert.deepEqual(await t.as('a', { name: '阿七', run }), { ok: false, reason: 'run' }, JSON.stringify(run));
  for (const runs of [null, 'x', [], undefined]) assert.equal((await t.as('a', { name: '阿七', runs })).reason, 'run');
  await t.as('a', { name: '阿七', run: RUN });
  for (const run of odd) assert.equal((await t.as('a', { run })).mine.stolen, 18300);
  assert.equal(t.docs.size, 1);
});

test('手机绕过云函数直接写进数据库的记录不算数', async () => {
  const t = setup();
  t.docs.set('fake', { _id: 'fake', _openid: 'cheater', player: 'x', map: 'forest', name: '刷分', stolen: 9e9, wave: 1, at: 1 });
  const r = await t.as('a', { name: '阿七', run: RUN });
  assert.deepEqual(r.list.map((o) => o.name), ['阿七']);
  assert.equal(r.mine.rank, 1);
});

test('云函数认得游戏里的每张地图；用到的检查接口都声明了权限', async () => {
  const t = setup();
  for (const map of Object.keys(MAPS)) assert.equal((await t.as('a', { map, name: '阿七', runs: { [map]: RUN } })).mine?.rank, 1, map);
  const [code, config] = await Promise.all(['board.js', 'config.json'].map((f) => readFile(new URL(`../platforms/wechat/cloud/board/${f}`, import.meta.url), 'utf8')));
  assert.equal(code.match(/const MAPS = \[(.*)\]/)[1].split(',').length, Object.keys(MAPS).length);
  const used = [...code.matchAll(/checker\.openapi\.([\w.]+)\(/g)].map((m) => m[1]);
  assert.deepEqual(used.sort(), JSON.parse(config).permissions.openapi.sort());
});
