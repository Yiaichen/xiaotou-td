// 把玩法、画面、平台接起来。平台适配需要提供的东西见 src/platform/web.js。
import { ENEMIES, MODES, SPECIALS, TRAITS } from './core/config.js';
import { FIRST_MAP, MAPS } from './core/maps.js';
import { createGame } from './core/game.js';
import { FUSED, RARITY, SYNERGIES, UNITS, UNIT_IDS, canPlace, maxLevel, nameAt, saintsIn } from './core/units.js';
import { createScene } from './view/scene.js';
import { createHud } from './view/hud.js';
import { createAudio } from './audio.js';
import { createPacer } from './pacer.js';

const TAP_SLOP = 14; // 手指移动超过这个距离就不算点按
const HAUL_SLOP = 26; // 按着场上的单位要移动这么远才算拖它，比拖卡大一点，免得误触
const NONE = { slot: null, card: null, pad: null, moving: false, over: null, tag: null, special: false, odds: false };
const DROP = 100; // 拖着卡松手时，离石台多近算放上去（设计尺寸，比点按宽松）
const WARN = 2.2; // 操作没成功的原因显示几秒
const GUIDE = 3.5; // “点一个空石台”显示几秒，之后只留亮圈，不一直挡着
const TIP = 5; // 新手提示显示几秒
const BREATH = 4; // 两条新手提示之间隔几秒
const ROOKIE = 3; // 没通关过、打完的局数比这少，算新手
const KEEP = 10; // 战绩留最好的几局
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

export function startApp(platform, { seed, map } = {}) {
  const roll = () => seed ?? Math.floor(Math.random() * 2 ** 31);
  const saved = platform.load();
  let place = [map, saved?.map, FIRST_MAP].find((id) => MAPS[id]); // 在哪张地图上打
  const scene = createScene(platform, place);
  const hud = createHud(platform, scene);
  const records = readRecords(saved);
  let runs = readRuns(saved, records);
  let speed = saved?.speed === 2 ? 2 : 1; // 对局快慢，只有单人玩法能调
  let chart = true; // 对局里的伤害面板：每局开始都是展开的，点标题收起
  let muted = platform.muteButton && !!saved?.muted;
  let music = !platform.muteButton || saved?.music !== false; // 默认打开
  const audio = createAudio(platform.audio, { muted, music });
  let screen = 'menu'; // menu 选难度 | play | pause | rank 排行榜
  let rank = null; // 排行榜：{ tab, state, from: 从哪个画面来的 }
  let game = demo();
  let focus = NONE; // 当前选中的卡牌、场上单位或羁绊。moving：正在给选中的单位挑新位置
  let message = null; // 操作没成功的原因，或者下一步怎么做：{ text, sub, need, lack, at, hold: 显示几秒 }
  let tip = null; // 正在显示的新手提示
  let told = new Set(); // 这一局出过的新手提示，每条只出一次
  let coachAt = 0; // 下次什么时候再看要不要出新手提示
  let quietUntil = 0; // 上一条提示刚收起，先歇一会儿
  let guided = !!saved?.guided || runs.length > 0; // 看过开局的玩法说明了
  let help = null; // 玩法说明：{ page, tag, from: 从哪个画面来的, start: 看完直接开始哪个难度 }
  let dealtAt = -1; // 上次换卡的时刻
  let banner = null;
  let grow = 0; // 单位头顶按钮弹出来的进度
  let reveal = 1; // 结算画面出场的进度
  let record = false; // 刚结束的这一局刷新了最高纪录
  let far = false; // 无尽模式：刚结束的这一局比以前守得都久
  let clock = 0;
  let lastFrame = 0;
  let leaving = false; // 无尽模式点过一次“结束并结算”，再点一次才真的结束
  let paused = false;
  let down = null; // 手指按下的位置，card 是按在第几张卡上，unit 是按在哪个石台的单位上
  let drag = null; // 正拖着卡或单位的手指位置
  const pacer = createPacer((level) => scene.easeOff(level));
  // 卡面头像的准备顺序：便宜的先来，开局最常见；特殊怪的头像在顶栏用
  const ranks = Object.keys(RARITY);
  const cheapFirst = [...UNIT_IDS].sort((a, b) => ranks.indexOf(UNITS[a].rarity) - ranks.indexOf(UNITS[b].rarity));
  const faces = ['thief', ...cheapFirst.filter((id) => id !== 'thief')].map((id) => `${id}:0`).concat(Object.keys(SPECIALS).map((id) => `enemy:${id}`));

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
    screen = to;
    focus = NONE;
    message = tip = null;
    told = new Set();
    quietUntil = 0;
    banner = null;
    drag = null;
    scene.reset(game.state.map);
    audio.restart();
  }

  function resize() {
    const size = platform.size();
    scene.resize(size, hud.resize(size));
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
    const due = hud.tips(game, rookie());
    if (tip && (clock > tip.until || focus.pad !== null || !due.some((o) => o.id === tip.id))) { tip = null; quietUntil = clock + BREATH; } // 点了单位就算看到了
    if (tip || banner || message || clock < quietUntil || focus.card || focus.pad !== null) return; // 正选着东西就先不打扰
    const next = due.find((o) => !told.has(o.id));
    if (!next) return;
    told.add(next.id);
    tip = { ...next, at: clock, until: next.stay ? Infinity : clock + TIP };
  }

  const remember = () => platform.save({ records, runs, speed, muted, music, guided, map: place });

  // 好友榜由平台画：先要授权，再把自己的最好成绩报上去
  function showFriends() {
    const mine = rank;
    const answer = (state) => { if (rank === mine) { rank.state = state; pacer.hurry(); } };
    platform.friends.show(hud.listArea(), runs[0] || null, answer);
  }
  function openTab(tab) {
    platform.friends?.hide();
    rank = { ...rank, tab, state: 'loading' };
    if (tab === 'friends') showFriends();
  }

  const ACT = {
    mode({ mode }) {
      if (guided) { open(createGame(roll(), mode, place), 'play'); return; }
      help = { page: 'play', tag: 'thief', from: screen, start: mode }; // 第一次玩：先看一页说明，看完直接开始
      screen = 'help';
    },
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
    again: () => open(createGame(roll(), game.state.mode, game.state.map), 'play'),
    menu: () => open(demo(), 'menu'),
    quit() {
      if (!MODES[game.state.mode].endless || !game.state.wave) { open(demo(), 'menu'); return; }
      if (leaving) { game.settle(); screen = 'play'; } else leaving = true;
    },
    pause: () => { screen = 'pause'; focus = NONE; leaving = false; },
    resume: () => { screen = 'play'; },
    speed: () => { speed = speed === 1 ? 2 : 1; remember(); },
    chart: ({ open }) => { chart = !open; },
    rank: () => { rank = { from: screen }; screen = 'rank'; focus = NONE; openTab(platform.friends ? 'friends' : 'mine'); },
    tab: ({ tab }) => { if (tab !== rank.tab) openTab(tab); },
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
    card({ index }) {
      const card = game.state.hand[index];
      focus = !card || focus.slot === index ? NONE : { ...NONE, slot: index, card };
    },
    tag: ({ tag }) => { focus = focus.tag === tag ? NONE : { ...NONE, tag }; },
    special: () => { focus = focus.special ? NONE : { ...NONE, special: true }; },
    odds: () => { focus = focus.odds ? NONE : { ...NONE, odds: true }; },
    pad({ index }) {
      const unit = game.state.towers[index];
      if (focus.moving && !unit) { if (say(game.move(focus.pad, index))) focus = NONE; return; }
      if (focus.card && (!unit || unit.type === focus.card)) { if (say(game.build(index, focus.slot))) focus = NONE; return; }
      const picked = unit && (focus.pad !== index || focus.moving); // 选着卡点到别的单位，就改成看这个单位
      focus = picked ? { ...NONE, pad: index } : NONE;
      if (picked) grow = 0;
    },
  };
  // 花钱的操作由游戏事件出声，这里只管点选
  const CLICK = ['mode', 'place', 'again', 'menu', 'quit', 'pause', 'resume', 'speed', 'chart', 'rank', 'help', 'page', 'look', 'tab', 'grant', 'back', 'sound', 'music', 'card', 'tag', 'special', 'odds'];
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
    if (e.type === 'wave') {
      const { groups, special, trait } = game.state.plan[e.wave - 1];
      const elite = groups.find(([type]) => type === 'boss') || groups.find(([type]) => ENEMIES[type].elite);
      const king = elite?.[0] === 'boss' ? [ENEMIES.boss.name] : []; // 无尽模式里大王会和特殊怪一起来
      const traits = special.map((id) => SPECIALS[id]);
      banner = traits.length
        ? { text: [...king, ...special.map((id) => ENEMIES[id].name)].join('＋'), sub: `${traits.map((t) => t.trait).join('＋')}：${traits.length > 1 ? '两种一起来' : traits[0].desc}`, color: traits[0].color, face: special[0], until: clock + 2.8 }
        : trait ? { text: `${elite ? ENEMIES[elite[0]].name : `第 ${e.wave} 波`} · ${SPECIALS[trait].trait}`, sub: TRAITS[trait].desc, color: SPECIALS[trait].color, until: clock + 2.4 }
        : { text: `第 ${e.wave} 波`, sub: elite && `${ENEMIES[elite[0]].name}来袭！`, color: elite ? '#ff9a7a' : undefined, until: clock + 1.5 };
    }
    if (e.type === 'upgrade' && e.top && e.unit === 'thief') banner = { text: '盗圣现世！', sub: '一次射出三枚金币，越打越有钱', color: '#ffd84a', until: clock + 2.4 };
    if (e.type === 'fuse') banner = { text: '盗神降临！', sub: '三个盗圣合成，钱越多打得越疼', color: '#ffb01e', until: clock + 2.8 };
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
      for (const [type] of plan[wave]?.groups || []) for (const id of [type, ENEMIES[type].split?.[0]]) if (id && !scene.prepare(`enemy:${id}`, until)) return;
      for (const id of hand) if (id && !scene.prepare(`${id}:0`, until)) return;
      for (const t of towers) if (t && t.level < maxLevel(t.type) && !scene.prepare(`${t.type}:${t.level + 1}`, until)) return;
    }
    for (const key of faces) if (!scene.prepareFace(key, until)) return;
  }

  function finish() {
    const { stolen, wave, phase, mode } = game.state;
    const best = records[mode];
    record = stolen > best.stolen;
    far = !!MODES[mode].endless && wave > best.wave;
    best.stolen = Math.max(best.stolen, stolen);
    best.wave = Math.max(best.wave, wave);
    if (phase === 'won') best.wins += 1;
    const run = { mode, stolen, wave, won: phase === 'won', at: Date.now() };
    runs = rankRuns([...runs, run]);
    if (runs[0] === run) platform.friends?.report(run);
    remember();
  }

  // 真正在打的时候全速画；选难度、开宝箱、结算慢一些；暂停时画面不动，更慢。静止的画面少画，手机就不烫
  const still = () => screen === 'pause' || screen === 'rank' || screen === 'help'; // 对局停着
  const paceOf = () => (still() ? 'still' : screen === 'menu' || (game.state.phase !== 'play' && reveal >= 1) ? 'calm' : 'full');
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
      const step = still() ? 0 : dt * (screen === 'play' ? speed : 1);
      if (step) game.update(step);
      if (screen === 'menu' && game.state.phase !== 'play') game = game.state.phase === 'relic' ? (game.pickRelic(0), game) : demo();
      for (const e of game.takeEvents()) {
        scene.onEvent(e);
        if (screen === 'menu') continue; // 演示不出声，也不记纪录
        if (e.type === 'end') { focus = NONE; reveal = 0; finish(); }
        audio.onEvent(e.type === 'end' && far ? { ...e, won: true } : e); // 无尽模式守得比以前久，也算赢
        announce(e);
        if (e.type === 'fuse' && e.from.includes(focus.pad)) { focus = NONE; if (drag) down = drag = null; } // 选中的那个合进去了
        if (e.type === 'refresh') dealtAt = clock;
      }
      if (drag && game.state.phase !== 'play') { drag = null; down = null; focus = NONE; } // 拖到一半出宝箱或打完了
      if (screen === 'play') coach();
      hud.draw(game, { screen, focus, drag, grow, clock, message: message || tip, dealt: clock - dealtAt, banner, records, runs, rank, help, speed, muted, music, chart, reveal, record, far, leaving });
      scene.render(game.state, step, focus);
      prepareAhead(screen === 'play' && game.state.phase === 'play' ? 3 : 18);
    }
    platform.requestFrame(frame);
  }

  platform.onPointer((type, x, y) => {
    pacer.hurry(); // 手指一碰就马上画下一帧
    if (type === 'down') {
      const hit = screen === 'play' ? hud.pick({ x, y }, game.state, screen, focus) : null;
      down = { x, y, lastY: y, card: hit?.kind === 'card' ? hit.index : null, unit: hit?.kind === 'pad' && game.state.towers[hit.index] ? hit.index : null };
    }
    if (type === 'cancel') lift();
    if (!down) return;
    const gone = Math.hypot(x - down.x, y - down.y); // 手指走了多远
    const swipe = gone > TAP_SLOP;
    if (type === 'move') {
      if (screen === 'rank' && rank.tab === 'friends') { platform.friends.scroll(down.lastY - y); down.lastY = y; }
      if (drag || (down.card !== null && swipe) || (down.unit !== null && gone > HAUL_SLOP)) dragTo(x, y);
    }
    if (type === 'up') {
      if (drag) { dragTo(x, y); drop(); } else if (!swipe) tap(down);
      down = null;
    }
  });
  platform.onResize(resize);
  platform.onVisibility((visible) => { paused = !visible; lastFrame = 0; pacer.reset(); lift(); audio.setVisible(visible); });
  scene.reset(place);
  resize();
  platform.requestFrame(frame);

  return { get game() { return game; }, get screen() { return screen; }, play: (mode, on = place) => { place = on; open(createGame(roll(), mode, on), 'play'); }, tap, scene, resize, audio };
}
