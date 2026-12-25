import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFriends, createWechatPlatform } from '../src/platform/wechat.js';
import { createBoard } from '../src/platform/wechat-board.js';

const safeArea = (menu) => {
  globalThis.wx = {
    createCanvas: () => ({}),
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3, statusBarHeight: 47, safeArea: { top: 47, bottom: 810 } }),
    ...menu,
  };
  try { return createWechatPlatform().safeArea(); } finally { delete globalThis.wx; }
};

test('顶栏让开右上角的胶囊按钮和它左边的图标', () => {
  assert.deepEqual(safeArea({ getMenuButtonBoundingClientRect: () => ({ left: 296, top: 51, width: 87, height: 32 }) }), { top: 47, bottom: 34, topRight: 252 });
});

test('拿不到胶囊按钮的位置时，按标准尺寸让开', () => {
  const expected = { top: 43, bottom: 34, topRight: 248 };
  assert.deepEqual(safeArea({ getMenuButtonBoundingClientRect: () => ({}) }), expected);
  assert.deepEqual(safeArea({}), expected);
});

// ---- 好友榜 ----
const FRIENDS = 'scope.WxFriendInteraction';
function phone({ sdk = '3.10.0', authorize, authSetting = {} } = {}) {
  const posts = [];
  const sheet = { style: {} };
  const touch = {};
  let settings = 0;
  globalThis.wx = {
    createCanvas: () => ({}),
    getAppBaseInfo: () => ({ SDKVersion: sdk }),
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }),
    getOpenDataContext: (o) => { assert.equal(o.sharedCanvasMode, 'screenCanvas'); return { canvas: sheet, postMessage: (m) => posts.push(m) }; },
    authorize, openSetting: ({ complete }) => { settings += 1; complete({}); }, getSetting: ({ success }) => success({ authSetting }),
    onTouchStart: (f) => { touch.start = f; }, onTouchMove: (f) => { touch.move = f; }, onTouchEnd: (f) => { touch.end = f; }, onTouchCancel() {},
  };
  const platform = createWechatPlatform({ friends: createFriends });
  return { platform, posts, sheet, touch, settings: () => settings };
}
const AREA = { x: 20, y: 200, w: 340, h: 500, scale: 0.5 };
const BEST = { mode: 'hard', stolen: 18300, wave: 27 };

test('不带好友榜时，不碰开放数据域', () => {
  globalThis.wx = { createCanvas: () => ({}), getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }), getAppBaseInfo: () => ({ SDKVersion: '3.10.0' }), getOpenDataContext: () => assert.fail('不该调用') };
  try { assert.equal(createWechatPlatform().friends, null); } finally { delete globalThis.wx; }
});

test('打好的微信包：没开好友榜就不含任何读取用户信息的接口', async () => {
  const [json, code] = await Promise.all(['game.json', 'game.js'].map((f) => readFile(new URL(`../dist/wechat/${f}`, import.meta.url), 'utf8')));
  const on = !!JSON.parse(json).openDataContext;
  for (const api of ['getOpenDataContext', 'WxFriendInteraction', 'wx.authorize', 'openSetting']) assert.equal(code.includes(api), on, api);
  for (const api of ['getUserInfo', 'getUserProfile', 'getFriendCloudStorage', 'wx.login']) assert.ok(!code.includes(api), api);
});

test('基础库低于 3.6.6 不做好友榜，版本按数字比较', () => {
  try {
    for (const [sdk, has] of [['2.33.0', false], ['3.6.5', false], ['3.6.6', true], ['3.10.0', true], ['4.0.0', true]]) assert.equal(!!phone({ sdk }).platform.friends, has, sdk);
  } finally { delete globalThis.wx; }
});

test('好友榜：允许后才摆出来，关掉就挪到屏幕外，滚动按设计尺寸算', () => {
  try {
    const t = phone({ authorize: ({ scope, success }) => { assert.equal(scope, FRIENDS); success(); } });
    let state = '';
    t.platform.friends.scroll(30);
    assert.ok(t.posts.every((m) => m.type === 'hide'), '没显示时不发消息');
    t.platform.friends.show(AREA, BEST, (s) => { state = s; });
    assert.equal(state, 'ok');
    assert.deepEqual([t.sheet.width, t.sheet.height, t.sheet.style.left, t.sheet.style.width], [1020, 1500, '20px', '340px']);
    assert.deepEqual(t.posts.at(-1), { type: 'show', width: 680, height: 1000, scale: 1.5, best: BEST });
    t.platform.friends.scroll(30);
    assert.deepEqual(t.posts.at(-1), { type: 'scroll', by: 60 });
    t.platform.friends.hide();
    assert.equal(t.sheet.style.left, '-10px');
  } finally { delete globalThis.wx; }
});

test('拒绝授权后去设置里打开；没同意隐私政策就再问一次；后台没声明就说打不开', () => {
  try {
    let error = { errMsg: 'authorize:fail auth deny' };
    const t = phone({ authorize: ({ fail }) => fail(error) });
    let state = '';
    const show = () => t.platform.friends.show(AREA, BEST, (s) => { state = s; });
    show();
    assert.equal(state, 'denied');
    t.platform.friends.ask(() => {});
    assert.equal(t.settings(), 1);
    error = { errno: 104, errMsg: 'privacy permission is not authorized' };
    show();
    assert.equal(state, 'denied');
    t.platform.friends.ask(() => {});
    assert.equal(t.settings(), 1);
    error = { errno: 112, errMsg: 'api scope is not declared in the privacy agreement' };
    show();
    assert.equal(state, 'failed');
    assert.ok(t.posts.every((m) => m.type === 'hide'));
  } finally { delete globalThis.wx; }
});

test('授权弹窗还没点就退出排行榜，榜单不会冒出来；没授权过不上报', () => {
  try {
    let agree = null;
    const t = phone({ authorize: ({ success }) => { agree = success; } });
    t.platform.friends.show(AREA, BEST, () => assert.fail('不该再通知'));
    t.platform.friends.hide();
    agree();
    t.platform.friends.report(BEST);
    assert.ok(t.posts.every((m) => m.type === 'hide'));
    const ok = phone({ authSetting: { [FRIENDS]: true } });
    ok.platform.friends.report(BEST);
    assert.deepEqual(ok.posts.at(-1), { type: 'report', best: BEST });
  } finally { delete globalThis.wx; }
});

test('拖动只跟第一根手指', () => {
  try {
    const t = phone();
    const got = [];
    t.platform.onPointer((...a) => got.push(a));
    const e = (identifier, clientX, clientY) => ({ changedTouches: [{ identifier, clientX, clientY }] });
    t.touch.start(e(7, 1, 2)); t.touch.start(e(8, 5, 5)); t.touch.move(e(8, 9, 9)); t.touch.move(e(7, 3, 4)); t.touch.end(e(8, 9, 9)); t.touch.end(e(7, 5, 6)); t.touch.move(e(7, 0, 0));
    assert.deepEqual(got, [['down', 1, 2], ['move', 3, 4], ['up', 5, 6]]);
  } finally { delete globalThis.wx; }
});

test('好友榜脚本：按金币排序、标出自己、跳过没成绩的人；成绩比云端低就不上报', async () => {
  const wrote = [];
  let cloud = [];
  let hear = null;
  let texts = [];
  const g = new Proxy({}, { get: (o, key) => (key in o ? o[key] : key === 'measureText' ? (s) => ({ width: [...s].length * 20 }) : key === 'fillText' ? (s) => texts.push(s) : () => {}) });
  const data = (score) => [{ key: 'stolen', value: JSON.stringify({ wxgame: { score, update_time: 1 }, wave: 9, mode: 'easy' }) }];
  globalThis.requestAnimationFrame = (f) => f();
  globalThis.wx = {
    getSharedCanvas: () => ({ width: 1, height: 1, getContext: () => g }), onMessage: (f) => { hear = f; }, createImage: () => ({}),
    getUserCloudStorage: ({ success }) => success({ KVDataList: cloud }),
    setUserCloudStorage: ({ KVDataList, complete }) => { cloud = KVDataList; wrote.push(JSON.parse(KVDataList[0].value)); complete(); },
    getFriendCloudStorage: ({ success }) => success({ data: [{ nickname: '小王', avatarUrl: 'a', KVDataList: data(900) }, { nickname: '没玩过', avatarUrl: 'b', KVDataList: [] }, { nickname: '坏数据', avatarUrl: 'c', KVDataList: [{ key: 'stolen', value: '{' }] }, { nickname: '大鱼', avatarUrl: 'd', KVDataList: data(56000) }, { nickname: '我', avatarUrl: 'e', KVDataList: cloud }] }),
    getUserInfo: ({ success }) => success({ data: [{ nickName: '我', avatarUrl: 'e' }] }),
  };
  try {
    await import('../src/platform/wechat-friends.js');
    hear({ type: 'show', width: 640, height: 900, scale: 1, best: BEST });
    assert.equal(wrote.length, 1);
    assert.deepEqual([wrote[0].wxgame.score, wrote[0].wave, wrote[0].mode, Object.keys(wrote[0].wxgame).join()], [18300, 27, 'hard', 'score,update_time']);
    assert.ok(String(wrote[0].wxgame.update_time).length === 10, '时间单位是秒');
    texts = [];
    hear({ type: 'scroll', by: 0 });
    const names = texts.filter((s) => ['小王', '大鱼', '我', '没玩过', '坏数据'].includes(s));
    assert.deepEqual(names, ['大鱼', '我', '小王']);
    assert.ok(texts.includes('侠盗') && texts.includes('困难第 27 波'));
    hear({ type: 'report', best: { ...BEST, stolen: 500 } });
    assert.equal(wrote.length, 1);
    hear({ type: 'report', best: { ...BEST, stolen: 20000 } });
    assert.equal(wrote[1].wxgame.score, 20000);
    hear({ type: 'hide' });
    texts = [];
    hear({ type: 'scroll', by: 50 });
    assert.equal(texts.length, 0);
  } finally { delete globalThis.wx; delete globalThis.requestAnimationFrame; }
});

// ---- 全服榜 ----
test('打好的微信包：没填云环境就不带全服榜；填了就带上云函数，但不算进游戏包', async () => {
  const at = (f) => new URL(`../${f}`, import.meta.url);
  const [{ env }, config, code] = await Promise.all([readFile(at('platforms/wechat/cloud.json'), 'utf8').then(JSON.parse), readFile(at('dist/wechat/project.config.json'), 'utf8').then(JSON.parse), readFile(at('dist/wechat/game.js'), 'utf8')]);
  const on = !!env.trim();
  assert.equal(code.includes('callFunction'), on);
  assert.equal(code.includes('requirePrivacyAuthorize'), on);
  assert.equal(config.cloudfunctionRoot, on ? 'cloud/' : undefined);
  assert.equal(config.packOptions?.ignore.some((o) => o.type === 'folder' && o.value === 'cloud') ?? false, on);
  assert.equal(await readFile(at('dist/wechat/cloud/board/board.js')).then(() => true, () => false), on);
  assert.equal(config.appid, JSON.parse(await readFile(at('platforms/wechat/project.config.json'), 'utf8')).appid);
});

test('全服榜：连不上、太久没回话都当没连上，只回答一次；老版本微信没有云开发就不做', () => {
  const real = globalThis.setTimeout;
  let late = null;
  globalThis.setTimeout = (fn) => { late = fn; return 0; };
  try {
    globalThis.wx = {};
    assert.equal(createBoard('env-1'), null);
    let call = null;
    globalThis.wx = { cloud: { init: ({ env }) => assert.equal(env, 'env-1'), callFunction: (o) => { call = o; } } };
    const board = createBoard('env-1');
    const got = [];
    board.ask({ name: '阿七' }, (r) => got.push(r));
    assert.deepEqual([call.name, call.data], ['board', { name: '阿七' }]);
    call.success({ result: { ok: true } });
    late();
    assert.deepEqual(got, [{ ok: true }]);
    board.ask({}, (r) => got.push(r));
    late();
    call.success({ result: { ok: true } });
    assert.deepEqual(got, [{ ok: true }, null]);
    board.ask({}, (r) => got.push(r));
    call.fail({});
    assert.equal(got.length, 3);
  } finally { globalThis.setTimeout = real; delete globalThis.wx; }
});

test('起昵称和写宣言：先要同意隐私指引；键盘不拦拼音，超过字数自己截掉（昵称 8 个、宣言 10 个）；收起键盘后不再收字', () => {
  const on = {};
  let shown = null;
  let agree = true;
  globalThis.wx = {
    cloud: { init() {} }, onKeyboardInput: (f) => { on.input = f; }, onKeyboardComplete: (f) => { on.complete = f; },
    showKeyboard: (o) => { shown = o; }, hideKeyboard() { on.complete({ value: '收起时又来一次' }); },
    requirePrivacyAuthorize: ({ success, fail }) => (agree ? success() : fail()),
  };
  try {
    const board = createBoard('env-1');
    const said = [];
    board.agree((yes) => said.push(yes));
    agree = false;
    board.agree((yes) => said.push(yes));
    assert.deepEqual(said, [true, false]);
    const typed = [];
    board.type('阿七', board.limit.name, (v) => typed.push(v), (v) => typed.push(`完：${v}`));
    assert.equal(shown.defaultValue, '阿七');
    assert.ok(shown.maxLength >= 30, '拼音没选好字之前也占长度');
    on.input({ value: '一二三四五六七八九十' });
    on.input({ value: '🐟🐟🐟🐟🐟🐟🐟🐟🐟' });
    on.complete({ value: '阿八' });
    assert.deepEqual(typed, ['一二三四五六七八', '🐟🐟🐟🐟🐟🐟🐟🐟', '完：阿八']);
    board.type('阿七', board.limit.name, (v) => typed.push(v), (v) => typed.push(v));
    board.hush();
    on.input({ value: '晚了' });
    assert.equal(typed.length, 3);
    board.type('', board.limit.words, (v) => typed.push(v), () => {});
    on.input({ value: '一二三四五六七八九十十一' });
    assert.equal(typed[3], '一二三四五六七八九十');
  } finally { delete globalThis.wx; }
});

// ---- 打到一半的一局 ----
test('存一局：切后台时当场写完；平时慢慢写，写完发现有更新的就补写更新的；不要了就删掉', () => {
  const disk = new Map();
  const slow = [];
  const log = [];
  globalThis.wx = {
    createCanvas: () => ({}),
    getStorageSync: (k) => disk.get(k) ?? '', // 微信里没有这一项时给空字符串
    setStorageSync: (k, v) => { log.push('sync'); disk.set(k, v); },
    removeStorageSync: (k) => { disk.delete(k); },
    setStorage: ({ key, data, complete }) => { log.push('async'); slow.push(() => { disk.set(key, data); complete(); }); },
  };
  try {
    const p = createWechatPlatform();
    assert.equal(p.loadRun(), null);
    p.saveRun('一');
    assert.deepEqual([log, p.loadRun()], [['async'], null]);
    p.saveRun('二', true); // 慢的还没写完就切后台了
    assert.equal(p.loadRun(), '二');
    slow.shift()();
    assert.equal(p.loadRun(), '二', '晚到的旧存档不能盖掉新的');
    p.saveRun('三');
    p.saveRun(null); // 打完了
    slow.shift()();
    assert.equal(p.loadRun(), null, '打完以后晚到的也要删掉');
    globalThis.wx.setStorageSync = () => { throw new Error('存满了'); };
    p.saveRun('四', true);
  } finally { delete globalThis.wx; }
});
