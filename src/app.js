// 把玩法、画面、平台接起来。平台适配需要提供的东西见 src/platform/web.js。
import { ENEMIES, MODES, SPECIALS, TRAITS } from './core/config.js';
import { FIRST_MAP, MAPS } from './core/maps.js';
import { createGame, loadGame } from './core/game.js';
import { FUSED, HIDDEN_IDS, HONOR, RARITY, SYNERGIES, UNITS, UNIT_IDS, canPlace, fusionOf, isHidden, maxLevel, nameAt, partnersOf, saintsIn } from './core/units.js';
import { createScene } from './view/scene.js';
import { createAudio } from './audio.js';
import { createPacer } from './pacer.js';

const TAP_SLOP = 14; // 手指移动超过这个距离就不算点按
const PRESS = 0.7; // 只能点按的界面里，按着超过几秒不算点
const HAUL_SLOP = 26; // 按着场上的单位要移动这么远才算拖它，比拖卡大一点，免得误触
const NONE = { slot: null, card: null, pad: null, moving: false, fusing: false, over: null, tag: null, special: false, odds: false };
const DROP = 100; // 拖着卡松手时，离石台多近算放上去（设计尺寸，比点按宽松）
const WARN = 2.2; // 操作没成功的原因显示几秒
const GUIDE = 3.5; // “点一个空石台”显示几秒，之后只留亮圈，不一直挡着
const TIP = 5; // 新手提示显示几秒
const BREATH = 4; // 两条新手提示之间隔几秒
const ROOKIE = 3; // 没通关过、打完的局数比这少，算新手
const KEEP = 10; // 战绩留最好的几局
const COUNT = 3; // 切出去回来、接着打上一局时，倒数几秒再开始
const SPEEDS = [1, 2, 4]; // 加速按钮每点一下换到下一个，最后回到 1。颜色在 hud.js 的 PACE
const CALM = 2; // 背景动画和飘字最多跟着快几倍
const DASH = { slow: 36, fast: 540, grow: 1.05, busy: 20, tip: 15 }; // 冲关：每秒往前算几秒，从 slow 越冲越快到 fast（一波 18 秒），每帧最多算 busy 毫秒；第 tip 波起提示一次有这个功能
const RAPID = 1.1; // 4 倍速时，横幅只显示几秒
// 选难度画面背后的演示：[单位, 等级]，站在露出来的那一段路边
const SHOW = [['thief', 4], ['archer', 2], ['frostmage', 2], ['knight', 2], ['king', 2]];
const stands = ({ pads }) => pads.map((_, i) => i).filter((i) => pads[i][1] > -4.4).sort((a, b) => { const far = ([x, z]) => Math.abs(z + 1.6) + Math.abs(x) * 0.35; return far(pads[a]) - far(pads[b]); });

// 每个难度各存一份纪录。旧存档只有一份，算作简单难度的
function readRecords(saved) {
  const number = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const old = { easy: saved };
  return Object.fromEntries(Object.keys(MODES).map((mode) => {
    const r = (saved?.records || old)[mode];
    return [mode, { stolen: number(r?.stolen), wave: number(r?.wave), wins: number(r?.wins) }];
  }));
}

// 最好的几局，按偷到的金币排。旧存档没有这一项，用各难度的纪录补上
const rankRuns = (runs) => runs.sort((a, b) => b.stolen - a.stolen || b.wave - a.wave).slice(0, KEEP);
function readRuns(saved, records) {
  if (Array.isArray(saved?.runs)) return rankRuns(saved.runs.filter((r) => MODES[r?.mode] && Number.isFinite(r.stolen) && Number.isFinite(r.wave)));
  return rankRuns(Object.entries(records).filter(([, r]) => r.wave).map(([mode, r]) => ({ mode, stolen: r.stolen, wave: r.wave, won: r.wins > 0, at: 0 })));
}

// 无尽模式在每张地图上最好的一局：{ 地图: { stolen, wave } }，全服榜用，和云端一样先比波数再比金币。旧存档没记是哪张地图，算不进来
const topOf = (a, b) => (!a || (b && (b.wave - a.wave || b.stolen - a.stolen) > 0) ? b : a);
function readBests(saved) {
  const good = (r) => Number.isFinite(r?.stolen) && Number.isFinite(r?.wave);
  return Object.fromEntries(Object.keys(MAPS).filter((id) => good(saved?.bests?.[id])).map((id) => [id, { stolen: saved.bests[id].stolen, wave: saved.bests[id].wave }]));
}

const speedOf = (saved) => (SPEEDS.includes(saved?.speed) ? saved.speed : 1);

// 合成过的隐藏卡，图鉴里能看
const readFound = (saved) => HIDDEN_IDS.filter((id) => Array.isArray(saved?.found) && saved.found.includes(id));

// hud：做界面的函数，(platform, scene) → 界面。电脑、微信和抖音详情页用 view/hud.js，抖音信息流用 scenes/feed.js，打到一半可以用 show 换
export function startApp(platform, { hud: firstHud, seed, map } = {}) {
  const roll = () => seed ?? Math.floor(Math.random() * 2 ** 31);
  const saved = platform.load();
  let place = [map, saved?.map, FIRST_MAP].find((id) => MAPS[id]); // 在哪张地图上打
  let touched = false; // 开局以后改过设置或打完过一局，云端存档晚到时不能盖掉
  const scene = createScene(platform, place);
  let hud = null;
  const records = readRecords(saved);
  let runs = readRuns(saved, records);
  const bests = readBests(saved);
  let found = readFound(saved);
  let speed = speedOf(saved); // 对局快慢，只有单人玩法能调
  let chart = true; // 对局里的伤害面板：每局开始都是展开的，点标题收起
  let muted = platform.muteButton && !!saved?.muted;
  let music = !platform.muteButton || saved?.music !== false; // 默认打开
  const audio = createAudio(platform.audio, { muted, music });
  let screen = 'menu'; // menu 选难度 | ask 开新局之前先问上一局怎么办 | play | pause | rush 冲关 | rank 排行榜 | help 玩法说明
  let rank = null; // 排行榜：{ tab, state, from: 从哪个画面来的 }，全服榜还有 { map, board, offset, can, refused, naming }，见 hud 的 drawWorld
  let nick = typeof saved?.nick === 'string' ? saved.nick : ''; // 全服榜上用的昵称，空的就是还没上榜
  const asks = { sent: 0, heard: 0 }; // 问过云端几次、听到第几次的回答了，晚到的旧回答不能盖掉新的
  const seats = {}; // 每张地图上全服第几名：{ n: 第几次问到的, rank }
  let game = demo();
  let real = false; // 正在打的是自己的一局，不是首页背后的演示
  let held = null; // 打到一半、停在首页的那一局
  let asking = null; // 上一局还没打完就想开新的：想开哪个难度
  let away = false; // 停在暂停画面是因为切出去了
  let ready = 0; // 倒数还剩几秒，数完才开始
  let focus = NONE; // 当前选中的卡牌、场上单位或羁绊。moving：正在给选中的单位挑新位置
  let message = null; // 操作没成功的原因，或者下一步怎么做：{ text, sub, need, lack, at, hold: 显示几秒 }
  let tip = null; // 正在显示的新手提示
  let told = new Set(); // 这一局出过的新手提示，每条只出一次
  let coachAt = 0; // 下次什么时候再看要不要出新手提示
  let quietUntil = 0; // 上一条提示刚收起，先歇一会儿
  let guided = platform.inline || !!saved?.guided || runs.length > 0; // 看过开局的玩法说明了。inline 的平台没有这一页
  let help = null; // 玩法说明：{ page, tag, from: 从哪个画面来的, start: 看完直接开始哪个难度 }
  let dealtAt = -1; // 上次换卡的时刻
  let offeredAt = -9; // 宝箱的三张卡什么时候摆出来的
  let taken = null; // 刚挑的是第几张、什么时候挑的
  let banner = null;
  let grow = 0; // 单位头顶按钮弹出来的进度
  let reveal = 1; // 结算画面出场的进度
  let record = false; // 刚结束的这一局刷新了最高纪录
  let far = false; // 无尽模式：刚结束的这一局比以前守得都久
  let clock = 0;
  let lastFrame = 0;
  let leaving = false; // 无尽模式点过一次“结束并结算”，再点一次才真的结束
  let daring = false; // 点过一次“以当前阵容冲关”，再点一次才开始
  let dash = null; // 冲关：{ from: 从第几波开始, best: 以前最远第几波, relic: 刚拿的宝箱, at: 冲了几秒 }，结算画面也要用
  let dared = !!saved?.dared; // 冲过关，不用再提示
  let paused = false;
  let turn = 0;
  let down = null; // 手指按下的位置，at 是什么时候按的，card 是按在第几张卡上，unit 是按在哪个石台的单位上
  let drag = null; // 正拖着卡或单位的手指位置
  const pacer = createPacer((level) => scene.easeOff(level));
  // 卡面头像的准备顺序：便宜的先来，开局最常见；特殊怪的头像在顶栏用
  const ranks = Object.keys(RARITY);
  const cheapFirst = [...UNIT_IDS].sort((a, b) => ranks.indexOf(UNITS[a].rarity) - ranks.indexOf(UNITS[b].rarity));
  const faces = ['thief', ...cheapFirst.filter((id) => id !== 'thief')].map((id) => `${id}:0`).concat(Object.keys(SPECIALS).map((id) => `enemy:${id}`), found.map((id) => `${id}:0`));

  function demo() {
    const g = createGame(Math.floor(Math.random() * 1000), 'easy', place);
    const at = stands(MAPS[place]);
    Object.assign(g.state, { gold: 1e9, popCap: 99, lives: 1e9 });
    SHOW.forEach(([id, level], i) => {
      const pad = at[i * 2 % at.length];
      g.state.hand[0] = id;
      g.build(pad, 0);
      for (let n = 0; n < level; n++) g.upgrade(pad);
    });
    g.takeEvents();
    return g;
  }
  function open(next, to) {
    chart = true;
    game = next;
    real = to === 'play';
    away = false;
    dash = null;
    ready = 0;
    screen = to;
    focus = NONE;
    message = tip = null;
    told = new Set();
    quietUntil = 0;
    banner = null;
    drag = null;
    scene.reset(game.state.map);
    audio.restart();
    if (hud.fitsMap) resize(); // 镜头跟着每张地图的石台走
  }

  // 换一套界面，正在打的这一局接着打。只能点按的界面（信息流）没有选难度和暂停画面，直接开打
  function show(make) {
    const fromFeed = hud?.tapOnly;
    hud?.dispose();
    hud = make(platform, scene);
    lift();
    focus = NONE;
    message = tip = null;
    const begun = game.state.wave > 1 || game.state.towers.some(Boolean) || !!game.state.moves;
    if (hud.tapOnly && screen === 'pause') screen = 'play';
    const fresh = hud.tapOnly && screen !== 'play' ? createGame(roll(), 'easy', place) : fromFeed && !begun && game.state.phase === 'play' ? demo() : null; // 还没动手就点进来了：先选地图和难度
    if (fresh) open(fresh, hud.tapOnly ? 'play' : 'menu');
    if (!fresh || !hud.fitsMap) resize();
  }

  function resize() {
    const size = platform.size();
    scene.resize(size, hud.resize(size, game.state.map));
    if (screen === 'rank' && rank.tab === 'friends') showFriends();
  }

  function say(result) {
    if (result.ok) { message = null; platform.vibrate(); } else { message = { text: result.reason, need: result.need, lack: result.lack, warn: true, at: clock }; audio.play('no'); }
    return result.ok;
  }

  // 新手提示：一条一条出，照做了或者过几秒就收起来，不一直挡着地图
  const rookie = () => runs.length < ROOKIE && !Object.values(records).some((r) => r.wins);
  function coach() {
    if (clock < coachAt) return; // 一秒看五次就够，不用每帧算
    coachAt = clock + 0.2;
    const due = hud.tips(game, rookie(), !dared && game.state.wave >= DASH.tip);
    if (tip && (clock > tip.until || focus.pad !== null || !due.some((o) => o.id === tip.id))) { tip = null; quietUntil = clock + BREATH; } // 点了单位就算看到了
    if (tip || banner || message || clock < quietUntil || focus.card || focus.pad !== null) return; // 正选着东西就先不打扰
    const next = due.find((o) => !told.has(o.id));
    if (!next) return;
    told.add(next.id);
    tip = { ...next, at: clock, until: next.stay ? Infinity : clock + TIP };
  }

  // ---- 打到一半的一局 ----
  // 切出去的时候和每波开始都存一次，被系统关掉也能接着打。平台没有 saveRun 就不做
  const begun = () => !!platform.saveRun && real && game.state.wave > 0 && ['play', 'relic'].includes(game.state.phase);
  const keep = (now) => { if (begun()) platform.saveRun(game.save(), now); };
  function forget() {
    held = null;
    platform.saveRun?.(null);
  }
  function pickUp() { // 打开游戏时，看有没有上次没打完的
    const text = platform.loadRun?.();
    if (!text) return;
    held = loadGame(text);
    if (held) return;
    try { // 更新以后认不出来的旧存档：不能接着打，成绩照样记下来
      const { mode, state } = JSON.parse(text);
      if (MODES[mode] && Number.isFinite(state.stolen) && state.wave > 0) log({ mode, stolen: state.stolen, wave: state.wave, won: false });
    } catch { /* 连成绩都读不出来，只能算了 */ }
    forget();
  }
  function carryOn(next) { // 接着打：先看清场上，倒数完再开始
    place = next.state.map;
    held = asking = null;
    open(next, 'play');
    scene.render(game.state, 1, NONE); // 单位直接站好，不用一个个冒出来
    ready = COUNT;
  }
  function leave() { // 切到后台
    lift();
    keep(true);
    if (platform.inline || !real) return;
    if (screen === 'rush' || (screen === 'play' && game.state.phase === 'play')) ACT.pause();
    away = screen === 'pause';
  }

  const remember = () => { touched = true; platform.save({ records, runs, bests, found, speed, muted, music, guided, dared, nick, map: place }); };

  // 好友榜由平台画：先要授权，再把自己的最好成绩报上去
  function showFriends() {
    const mine = rank;
    const answer = (state) => { if (rank === mine) { rank.state = state; pacer.hurry(); } };
    platform.friends.show(hud.listArea(), runs[0] || null, answer);
  }
  // 全服榜在云端，只排无尽模式，每张地图一张榜。上过榜的，每次都带上自己各张地图最好的一局；没上过榜的只看，什么都不往外发
  function askWorld(map, data, then) {
    const n = ++asks.sent;
    platform.world.ask({ map, ...data, ...((nick || data.name) && { runs: bests }) }, (r) => {
      if (r?.ok && n > (seats[map]?.n || 0)) seats[map] = { n, rank: r.mine?.rank };
      if (r?.ok && n > asks.heard) {
        asks.heard = n;
        if (r.name !== nick) { nick = r.name; remember(); }
      }
      then?.(r);
      pacer.hurry();
    });
  }
  function showWorld() {
    const mine = rank;
    askWorld(rank.map, {}, (r) => { if (rank === mine && rank.state === 'loading') Object.assign(rank, r?.ok ? { state: 'ok', board: r } : { state: 'failed' }); });
  }
  // 起昵称、写获奖宣言用同一个框，kind 是 name 或 words。都会给所有人看，先要同意隐私指引
  function write(kind, text) {
    const mine = rank;
    platform.world.agree((yes) => {
      if (rank !== mine) return;
      rank.refused = !yes;
      if (yes) { rank.naming = { kind, text, why: '', busy: false }; type(); }
      pacer.hurry();
    });
  }
  function type() {
    const { naming } = rank;
    const heard = (text) => { if (naming.text !== text) Object.assign(naming, { text, why: '' }); pacer.hurry(); };
    platform.world.type(naming.text, platform.world.limit[naming.kind], heard, heard);
  }
  const WHY = { name: '这个昵称用不了，换一个试试', words: '这句话用不了，换一句试试', run: '先打一局无尽模式，再来上榜', rank: '现在不在前 10 名，写不了', busy: '没连上，过一会儿再试' }; // 没写成的原因
  function openTab(tab, map = rank.map) {
    platform.friends?.hide();
    rank = { from: rank.from, tab, map, state: 'loading', can: !!bests[map] };
    if (tab === 'friends') showFriends();
    if (tab === 'world') showWorld();
  }

  const ACT = {
    mode({ mode }) {
      if (held) { asking = mode; screen = 'ask'; return; }
      if (guided) { open(createGame(roll(), mode, place), 'play'); return; }
      help = { page: 'play', tag: 'thief', from: screen, start: mode }; // 第一次玩：先看一页说明，看完直接开始
      screen = 'help';
    },
    goon: () => carryOn(held),
    fresh() { // 不要上一局了：成绩记下来，开新的
      log({ ...held.state, won: false });
      forget();
      open(createGame(roll(), asking, place), 'play');
      asking = null;
    },
    cancel: () => { asking = null; screen = 'menu'; },
    place({ step }) { // 换一张地图，背后的演示跟着换
      const ids = Object.keys(MAPS);
      place = ids[(ids.indexOf(place) + step + ids.length) % ids.length];
      open(demo(), 'menu');
      remember();
    },
    help() {
      const best = [...game.state.synergies].sort((a, b) => b.count - a.count)[0]; // 对局里打开，先看凑得最多的羁绊
      help = { page: 'play', tag: (screen === 'pause' && best?.tag) || 'thief', from: screen };
      screen = 'help';
    },
    page: ({ page }) => { help = { ...help, page }; },
    look: ({ tag }) => { help = { ...help, tag }; },
    book: ({ id }) => { help = { ...help, book: id }; },
    again: () => open(createGame(roll(), game.state.mode, game.state.map), 'play'),
    menu: () => open(demo(), 'menu'),
    quit() {
      if (!MODES[game.state.mode].endless || !game.state.wave) {
        const half = begun() ? game : null; // 回首页，这一局留着，想打再接着打
        keep(true);
        open(demo(), 'menu');
        held = half;
        return;
      }
      daring = false;
      if (leaving) { game.settle(); screen = 'play'; } else leaving = true;
    },
    // 冲关：不再动手，用现在的阵容一直打到守不住。先点一次看清楚，再点一次才开始
    rush() {
      leaving = false;
      if (!daring) { daring = true; return; }
      keep(); // 冲到一半闪退，还能从这里接着打
      dash = { from: Math.max(1, game.state.wave), best: records[game.state.mode].wave, relic: null, at: 0 };
      if (!dared) { dared = true; remember(); }
      screen = 'rush';
      daring = away = false;
      message = tip = banner = null;
      audio.play('special');
    },
    halt() { keep(); ACT.pause(); }, // 不冲了，停在这一波，接着自己打
    pause: () => { screen = 'pause'; focus = NONE; dash = null; leaving = daring = away = false; },
    resume: () => { screen = 'play'; if (away) ready = COUNT; away = false; },
    speed: () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; remember(); },
    chart: ({ open }) => { chart = !open; },
    rank() {
      const ended = screen === 'play'; // 从结算画面来的
      const endless = !!MODES[game.state.mode].endless;
      rank = { from: screen, map: place };
      screen = 'rank';
      focus = NONE;
      openTab(platform.world && (endless || !ended) ? 'world' : platform.friends ? 'friends' : 'mine');
      if (ended && rank.tab === 'world' && !nick && rank.can) ACT.join(); // 按钮上写着“去上榜”
    },
    tab: ({ tab }) => { if (tab !== rank.tab || rank.state === 'failed') openTab(tab); },
    field: ({ map }) => { if (map !== rank.map) openTab('world', map); }, // 看另一张地图的榜
    join: () => write('name', nick), // 上榜或改名
    speak: () => write('words', rank.board.mine.words),
    type: () => { if (!rank.naming.busy) type(); },
    enroll() {
      const { naming } = rank;
      if (naming.busy) return;
      platform.world.hush();
      const none = naming.kind === 'name' ? '先写一个昵称' : rank.board.mine.words ? '' : '先写一句话'; // 写过宣言的，清空就是去掉
      if (none && !naming.text.trim()) { naming.why = none; return; }
      Object.assign(naming, { busy: true, why: '' });
      askWorld(rank.map, { [naming.kind]: naming.text }, (r) => {
        if (rank?.naming !== naming) return;
        if (r?.ok) Object.assign(rank, { state: 'ok', board: r, naming: null });
        else Object.assign(naming, { busy: false, why: WHY[r?.reason] || WHY.busy });
      });
    },
    unname: () => { platform.world.hush(); rank.naming = null; },
    grant: () => { rank.state = 'loading'; platform.friends.ask(() => { if (screen === 'rank' && rank.tab === 'friends') openTab('friends'); }); },
    back() {
      if (help) {
        const { from, start } = help;
        help = null;
        screen = from;
        if (!guided) { guided = true; remember(); }
        if (start) open(createGame(roll(), start, place), 'play');
        return;
      }
      platform.friends?.hide();
      screen = rank.from;
      rank = null;
    },
    sound: () => { muted = !muted; audio.setMuted(muted); remember(); },
    music: () => { music = !music; audio.setMusic(music); remember(); },
    relic: ({ index }) => say(game.pickRelic(index)),
    reroll: () => say(game.rerollRelics()),
    pop: () => say(game.buyPop()),
    chest: () => { if (say(game.buyChest())) focus = NONE; },
    refresh: () => { if (say(game.refresh())) focus = NONE; },
    upgrade: () => say(game.upgrade(focus.pad)), // 升完按钮还在，可以接着点
    sell: () => { if (say(game.sell(focus.pad))) focus = NONE; },
    move() { // 再点一个空石台
      if (!say(game.mayMove(focus.pad))) return;
      const { type, level } = game.state.towers[focus.pad];
      focus = { ...focus, moving: true };
      message = { text: '点一个亮圈的空石台', sub: `把${nameAt(type, level)}移过去，点别处取消`, at: clock, hold: GUIDE };
      audio.play('tap');
    },
    fuse() { // 再点另一张红卡
      if (!say(game.mayFuse(focus.pad))) return;
      focus = { ...focus, fusing: true };
      message = { text: '点另一张亮圈的红卡', sub: '两张合成一张隐藏卡，点别处取消', at: clock, hold: GUIDE };
      audio.play('tap');
    },
    card({ index }) {
      const card = game.state.hand[index];
      if (hud.about) { focus = { ...NONE, slot: index, card }; message = { ...hud.about(card), at: clock, hold: GUIDE }; return; }
      focus = !card || focus.slot === index ? NONE : { ...NONE, slot: index, card };
    },
    tag: ({ tag }) => { focus = focus.tag === tag ? NONE : { ...NONE, tag }; },
    special: () => { focus = focus.special ? NONE : { ...NONE, special: true }; },
    odds: () => { focus = focus.odds ? NONE : { ...NONE, odds: true }; },
    // 信息流里只用点一下：空石台放单位，有单位就升级
    put({ index, slot }) {
      const { towers, hand } = game.state;
      if (!say(towers[index] ? game.upgrade(index) : game.build(index, slot))) return;
      const { type, level } = towers[index];
      message = { text: level ? `${nameAt(type, level)}升到 ${level + 1} 级` : `${UNITS[hand[slot]].name}就位`, sub: hud.advice?.(game) || '', at: clock, hold: GUIDE };
    },
    pad({ index }) {
      const unit = game.state.towers[index];
      if (focus.fusing && partnersOf(game.state.towers, focus.pad).includes(index)) { if (say(game.fuse(focus.pad, index))) focus = NONE; return; }
      if (focus.moving && !unit) { if (say(game.move(focus.pad, index))) focus = NONE; return; }
      if (focus.card && (!unit || unit.type === focus.card)) { if (say(game.build(index, focus.slot))) focus = NONE; return; }
      const picked = unit && (focus.pad !== index || focus.moving || focus.fusing); // 选着卡点到别的单位，就改成看这个单位
      focus = picked ? { ...NONE, pad: index } : NONE;
      if (picked) grow = 0;
    },
  };
  // 花钱的操作由游戏事件出声，这里只管点选
  const CLICK = ['mode', 'goon', 'fresh', 'cancel', 'place', 'again', 'menu', 'quit', 'pause', 'resume', 'halt', 'speed', 'chart', 'rank', 'help', 'page', 'look', 'book', 'tab', 'field', 'grant', 'join', 'speak', 'type', 'enroll', 'unname', 'back', 'sound', 'music', 'card', 'tag', 'special', 'odds'];
  function tap(point) {
    const hit = hud.pick(point, game.state, screen, focus, rank, help);
    if (screen === 'play') message = null;
    const click = CLICK.includes(hit?.kind) || (hit?.kind === 'pad' && game.state.towers[hit.index] && game.state.towers[hit.index].type !== focus.card);
    if (hit) ACT[hit.kind](hit); else focus = NONE;
    if (click) audio.play('tap'); else audio.wake();
  }

  // 按住卡拖到石台上松手，效果和点卡再点石台一样；松在别处就当没拖
  // 按住场上的单位拖到空石台上，就是移动它
  function dragTo(x, y) {
    if (!drag && down.unit !== null) {
      if (!say(game.mayMove(down.unit))) { down.unit = null; return; }
      focus = { ...NONE, pad: down.unit, moving: true };
      audio.play('tap');
    } else if (!drag) {
      const card = game.state.hand[down.card];
      if (!card) return;
      focus = { ...NONE, slot: down.card, card };
      message = null;
      audio.play('tap');
    }
    drag = { x, y };
    const near = hud.padAt(drag, game.state, DROP);
    const fits = near !== null && (focus.moving ? !game.state.towers[near] : canPlace(game.state.towers, focus.card, near));
    const over = fits ? near : null; // 放不了的石台不吸过去
    if (over !== focus.over) focus = { ...focus, over };
  }
  function drop() {
    const pad = hud.padAt(drag, game.state, DROP);
    if (focus.moving) { if (pad !== null && pad !== focus.pad) say(game.move(focus.pad, pad)); } // 放回原处就当没拖
    else if (pad !== null) say(game.build(pad, focus.slot)); // 放不了会说明原因
    drag = null;
    focus = NONE;
  }

  function lift() { // 手指被系统收走（来电、切后台）
    if (drag) focus = NONE;
    down = null;
    drag = null;
  }

  function announce(e) {
    if (e.type === 'comeback') banner = { text: '东山再起！', sub: '怪都赶回了传送门，宝库恢复 20 点生命', color: '#ffb08a', until: clock + 2.4 };
    if (e.type === 'wave') {
      const { groups, special, trait } = game.state.plan[e.wave - 1];
      const elite = groups.find(([type]) => type === 'boss') || groups.find(([type]) => ENEMIES[type].elite);
      const king = elite?.[0] === 'boss' ? [ENEMIES.boss.name] : []; // 无尽模式里大王会和特殊怪一起来
      const traits = special.map((id) => SPECIALS[id]);
      const rapid = speed > 2 && !hud.tapOnly; // 4 倍速一波只有几秒：只报特殊关和头领，说得短，也不抢别的横幅，不然横幅一直挂着，伤害面板出不来
      if (!rapid || (!banner && (traits.length || elite))) banner = traits.length
        ? { text: [...king, ...special.map((id) => ENEMIES[id].name)].join('＋'), sub: `${traits.map((t) => t.trait).join('＋')}：${traits.length > 1 ? '两种一起来' : traits[0].desc}`, color: traits[0].color, face: special[0], until: clock + (rapid ? RAPID : 2.8) }
        : trait ? { text: `${elite ? ENEMIES[elite[0]].name : `第 ${e.wave} 波`} · ${SPECIALS[trait].trait}`, sub: TRAITS[trait].desc, color: SPECIALS[trait].color, until: clock + (rapid ? RAPID : 2.4) }
        : { text: `第 ${e.wave} 波`, sub: elite && `${ENEMIES[elite[0]].name}来袭！`, color: elite ? '#ff9a7a' : undefined, until: clock + (rapid ? RAPID : 1.5) };
    }
    if (e.type === 'wave' && e.wave === HONOR.after + 1) { // 盗神在场，盗圣还不够：告诉玩家再养几个
      const { towers } = game.state;
      const lack = HONOR.saints - saintsIn(towers).length;
      if (lack > 0 && towers.some((t) => t && t.type === FUSED.id && t.level === FUSED.level)) message = { text: '盗神还能再变身', sub: `再养 ${lack} 个盗圣，自动合成「盗亦有道」`, at: clock, hold: GUIDE };
    }
    if (e.type === 'upgrade' && e.top && e.unit === 'thief') banner = { text: '盗圣现世！', sub: '一次射出三枚金币，越打越有钱', color: '#ffd84a', until: clock + 2.4 };
    if (e.type === 'fuse' && isHidden(e.unit)) {
      const first = !found.includes(e.unit);
      if (first) { found = [...found, e.unit]; remember(); }
      banner = { text: `${UNITS[e.unit].name}降临！`, sub: first ? '新的隐藏卡！已记进「玩法说明」' : `打倒的怪越多，「${UNITS[e.unit].active.name}」越强`, color: RARITY.hidden.color, until: clock + 3 };
    } else if (e.type === 'fuse') {
      const more = MODES[game.state.mode].endless ? `第 ${HONOR.after} 波以后，再加 ${HONOR.saints} 个盗圣还能变身` : '三个盗圣合成，钱越多打得越疼';
      banner = e.level === HONOR.level
        ? { text: '盗亦有道！', sub: `一次打 ${HONOR.targets} 个怪，全队攻击 +${HONOR.team}%`, color: '#ffe9a0', until: clock + 3.2 }
        : { text: '盗神降临！', sub: more, color: '#ffb01e', until: clock + 2.8 };
    }
    const saints = e.type === 'relic' && e.id === 'fusion' ? saintsIn(game.state.towers).length : FUSED.need;
    if (saints < FUSED.need) banner = { text: '三圣归一', sub: `凑齐 ${FUSED.need} 个盗圣就自动合成，现有 ${saints} 个`, color: '#ffdf6a', until: clock + 2.8 };
    if (e.type === 'synergy') {
      const def = SYNERGIES[e.tag];
      banner = { text: `羁绊激活：${def.name}`, sub: def.desc.replace('{v}', def.v[e.tier - 1]), color: '#ffdf6a', until: clock + 2 };
    }
  }

  // 趁这一帧还有空，提前备好马上要用的模型，到点就停：下一波的怪、手牌、场上单位的下一级，最后是卡面头像
  function prepareAhead(ms) {
    const until = Date.now() + ms;
    const { towers, hand, plan, wave, relics, relicOffer } = game.state;
    if (screen !== 'menu') {
      const god = `${FUSED.id}:${FUSED.level}`; // 有机会合成盗神，就提前备好
      if ((relics.fusion || relicOffer?.includes('fusion')) && !(scene.prepare(god, until) && scene.prepareFace(god, until))) return;
      const honor = `${HONOR.id}:${HONOR.level}`; // 快到第 50 波了，盗亦有道也提前备好
      if (MODES[game.state.mode].endless && wave > HONOR.after - 5 && relics.fusion && !(scene.prepare(honor, until) && scene.prepareFace(honor, until))) return;
      for (const [type] of plan[wave]?.groups || []) for (const id of [type, ENEMIES[type].split?.[0]]) if (id && !scene.prepare(`enemy:${id}`, until)) return;
      for (const id of hand) if (id && !scene.prepare(`${id}:0`, until)) return;
      for (const t of towers) if (t && t.level < maxLevel(t.type) && !scene.prepare(`${t.type}:${t.level + 1}`, until)) return;
      const reds = [...new Set(towers.filter((t) => t && UNITS[t.type].rarity === 'red' && t.level).map((t) => t.type))]; // 可能融合出来的隐藏卡
      for (const a of reds) for (const b of reds) if (a < b) { const key = `${fusionOf(a, b)}:0`; if (!(scene.prepare(key, until) && scene.prepareFace(key, until))) return; }
    }
    if (platform.inline && ++turn % 3) return; // 抖音不许连着几十帧都新建画布，隔几帧拍一张
    for (const key of faces) if (!scene.prepareFace(key, until)) return;
  }

  function finish() {
    const { stolen, wave, phase, mode, map } = game.state;
    const best = records[mode];
    record = stolen > best.stolen;
    far = !!MODES[mode].endless && wave > best.wave;
    log({ mode, stolen, wave, map, won: phase === 'won' });
    forget();
    delete seats[map];
    if (platform.world && nick && MODES[mode].endless) askWorld(map, {}); // 上过榜的，成绩自动报上去
  }
  // 无尽模式的结算画面上，排行榜按钮写什么
  const seatWord = () => { const { mode, map } = game.state; return !platform.world || !MODES[mode].endless ? undefined : seats[map]?.rank ? `第 ${seats[map].rank} 名` : !nick && bests[map] ? '去上榜' : undefined; };
  function log({ mode, stolen, wave, map, won }) { // 记进纪录和排行榜
    const best = records[mode];
    best.stolen = Math.max(best.stolen, stolen);
    best.wave = Math.max(best.wave, wave);
    if (won) best.wins += 1;
    if (MODES[mode].endless && wave) bests[map] = topOf(bests[map], { stolen, wave });
    const run = { mode, stolen, wave, won, at: Date.now() };
    runs = rankRuns([...runs, run]);
    if (runs[0] === run) platform.friends?.report(run);
    remember();
  }

  // 冲关时一帧里往前算很多秒。越冲越快，手机慢就少算一点，免得点“停下”没反应
  function charge(dt) {
    dash.at += dt;
    const until = Date.now() + DASH.busy;
    for (let left = dt * Math.min(DASH.fast, DASH.slow * Math.exp(dash.at * DASH.grow)); left > 0 && Date.now() < until; left -= 1) game.rush(Math.min(1, left));
  }
  const bare = (state) => ({ ...state, phase: 'play', enemies: [], shots: [], drops: [], zones: [], herds: [] }); // 冲关时怪闪得太快，只画自己的阵容

  // 真正在打的时候全速画；选难度、开宝箱、结算慢一些；暂停时画面不动，更慢。静止的画面少画，手机就不烫。榜单上有流光扫过的那两秒除外
  const still = () => ['pause', 'rank', 'help', 'ask'].includes(screen); // 对局停着
  const paceOf = () => (still() ? (screen === 'rank' && hud.shining?.() ? 'calm' : 'still') : ['menu', 'rush'].includes(screen) || (game.state.phase !== 'play' && reveal >= 1) ? 'calm' : 'full');
  function frame(now) {
    if (!pacer.due(now, paceOf())) { platform.requestFrame(frame); return; }
    const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0;
    lastFrame = now;
    if (!paused) {
      clock += dt;
      if (message && clock > message.at + (message.hold || WARN)) message = null;
      if (banner && clock > banner.until) banner = null;
      grow = Math.min(1, grow + dt * 7);
      reveal = Math.min(1, reveal + dt / 1.4);
      const waiting = !still() && hud.before?.(game) === false; // 信息流里还没人动手，先停下来等
      // 倒数：对局停着，画面照常动，单位马上就位
      const counting = ready > 0 && screen === 'play' && game.state.phase === 'play';
      if (counting) {
        if (Math.ceil(ready - dt) < Math.ceil(ready)) audio.play('tap');
        ready = Math.max(0, ready - dt);
      }
      const rushing = screen === 'rush';
      if (rushing) charge(dt);
      const step = still() || counting || rushing ? 0 : dt * (screen === 'play' && !hud.tapOnly ? speed : 1);
      if (step && !waiting) game.update(step);
      if (screen === 'menu' && game.state.phase !== 'play') game = game.state.phase === 'relic' ? (game.pickRelic(0), game) : demo();
      let marked = false;
      for (const e of game.takeEvents()) {
        if (rushing && e.type !== 'end') { if (e.type === 'relic') dash.relic = e.id; if (e.type === 'fuse') announce(e); continue; } // 合出来的隐藏卡照样记进图鉴
        if (rushing) screen = 'play'; // 守不住了，去结算
        scene.onEvent(e);
        marked ||= e.type === 'wave';
        if (screen === 'menu') continue; // 演示不出声，也不记纪录
        if (e.type === 'end') { focus = NONE; reveal = 0; finish(); }
        audio.onEvent(e.type === 'end' && far ? { ...e, won: true } : e); // 无尽模式守得比以前久，也算赢
        announce(e);
        const note = hud.note?.(e, game.state);
        if (note) message = { ...note, at: clock };
        if (e.type === 'fuse' && e.from.includes(focus.pad)) { focus = NONE; if (drag) down = drag = null; } // 选中的那个合进去了
        if (e.type === 'refresh') dealtAt = clock;
        if (e.type === 'relicOffer' || e.type === 'relicReroll') offeredAt = clock;
        if (e.type === 'relic') taken = { index: e.index, at: clock };
      }
      if (marked) keep(); // 每波开始存一次，万一闪退，最多退回这一波的开头
      if (drag && game.state.phase !== 'play') { drag = null; down = null; focus = NONE; } // 拖到一半出宝箱或打完了
      if (screen === 'play' && !counting) coach();
      hud.draw(game, { screen, focus, drag, grow, clock, message: message || (counting ? null : tip), dealt: clock - dealtAt, banner, records, runs, rank, help, speed, muted, music, chart, reveal, record, far, leaving, known: found, half: held && held.state, asking, away, ready, daring, dash, seat: seatWord(), offered: clock - offeredAt, taken: taken && { index: taken.index, past: clock - taken.at } });
      if (screen === 'rush') scene.render(bare(game.state), dt, NONE);
      else scene.render(game.state, counting ? dt : step, hud.aim?.(game, focus) || focus, counting ? dt : Math.min(step, dt * CALM));
      if (screen !== 'rush') prepareAhead(screen === 'play' && game.state.phase === 'play' ? 3 : 18);
    }
    platform.requestFrame(frame);
  }

  platform.onPointer((type, x, y) => {
    pacer.hurry(); // 手指一碰就马上画下一帧
    if (type === 'down') {
      const hit = screen === 'play' && !hud.tapOnly ? hud.pick({ x, y }, game.state, screen, focus) : null;
      down = { x, y, lastY: y, at: clock, card: hit?.kind === 'card' ? hit.index : null, unit: hit?.kind === 'pad' && game.state.towers[hit.index] ? hit.index : null };
    }
    if (type === 'cancel') lift();
    if (!down) return;
    const gone = Math.hypot(x - down.x, y - down.y); // 手指走了多远
    const swipe = gone > TAP_SLOP;
    if (type === 'move') {
      if (screen === 'rank' && rank.tab === 'friends') { platform.friends.scroll(down.lastY - y); down.lastY = y; }
      if (screen === 'rank' && rank.board && !rank.naming) { rank.offset = hud.slide(rank, down.lastY - y); down.lastY = y; }
      if (drag || (down.card !== null && swipe) || (down.unit !== null && gone > HAUL_SLOP)) dragTo(x, y);
    }
    if (type === 'up') {
      if (drag) { dragTo(x, y); drop(); } else if (!swipe && !(hud.tapOnly && clock - down.at > PRESS)) tap(down);
      down = null;
    }
  });
  platform.onResize(resize);
  platform.onVisibility((visible) => { if (visible) lift(); else leave(); paused = !visible; lastFrame = 0; pacer.reset(); audio.setVisible(visible); });
  scene.reset(place);
  pickUp();
  show(firstHud);
  platform.requestFrame(frame);

  // 云端的存档读回来往往比开局晚：成绩取好的，设置只在玩家还没动过时才用
  function absorb(late) {
    const theirs = readRecords(late);
    for (const [mode, r] of Object.entries(theirs)) {
      const mine = records[mode];
      Object.assign(mine, { stolen: Math.max(mine.stolen, r.stolen), wave: Math.max(mine.wave, r.wave), wins: mine.wins + r.wins });
    }
    runs = rankRuns([...runs, ...readRuns(late, theirs)]);
    for (const [id, r] of Object.entries(readBests(late))) bests[id] = topOf(bests[id], r);
    found = HIDDEN_IDS.filter((id) => found.includes(id) || readFound(late).includes(id));
    if (touched) { remember(); return; }
    speed = speedOf(late);
    if (MAPS[late?.map] && screen === 'menu' && late.map !== place) { place = late.map; open(demo(), 'menu'); }
  }

  return { show, absorb, get game() { return game; }, get screen() { return screen; }, play: (mode, on = place) => { place = on; open(createGame(roll(), mode, on), 'play'); }, tap, scene, resize, audio };
}
