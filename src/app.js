// 把玩法、画面、平台接起来。平台适配需要提供的东西见 src/platform/web.js。
import { ENEMIES, MODES, SPECIALS, TRAITS } from './core/config.js';
import { createGame } from './core/game.js';
import { FUSED, RARITY, SYNERGIES, UNITS, UNIT_IDS, canPlace, maxLevel, saintsIn } from './core/units.js';
import { createScene } from './view/scene.js';
import { createHud } from './view/hud.js';
import { createAudio } from './audio.js';
import { createPacer } from './pacer.js';

const TAP_SLOP = 14; // 手指移动超过这个距离就不算点按
const NONE = { slot: null, card: null, pad: null, over: null, tag: null, special: false, odds: false };
const DROP = 100; // 拖着卡松手时，离石台多近算放上去（设计尺寸，比点按宽松）
const KEEP = 10; // 战绩留最好的几局
// 选难度画面背后的演示：[位置, 单位, 等级]
const SHOW = [[5, 'thief', 4], [4, 'archer', 2], [6, 'frostmage', 2], [2, 'knight', 2], [10, 'king', 2]];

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

export function startApp(platform, { seed } = {}) {
  const roll = () => seed ?? Math.floor(Math.random() * 2 ** 31);
  const scene = createScene(platform);
  const hud = createHud(platform, scene);
  const saved = platform.load();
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
  let focus = NONE; // 当前选中的卡牌、场上单位或羁绊
  let message = '';
  let messageUntil = 0;
  let banner = null;
  let grow = 0; // 单位头顶按钮弹出来的进度
  let reveal = 1; // 结算画面出场的进度
  let record = false; // 刚结束的这一局刷新了最高纪录
  let clock = 0;
  let lastFrame = 0;
  let paused = false;
  let down = null; // 手指按下的位置，card 是按在第几张卡上
  let drag = null; // 正拖着卡的手指位置
  const pacer = createPacer((level) => scene.easeOff(level));
  // 卡面头像的准备顺序：便宜的先来，开局最常见；特殊怪的头像在顶栏用
  const ranks = Object.keys(RARITY);
  const cheapFirst = [...UNIT_IDS].sort((a, b) => ranks.indexOf(UNITS[a].rarity) - ranks.indexOf(UNITS[b].rarity));
  const faces = ['thief', ...cheapFirst.filter((id) => id !== 'thief')].map((id) => `${id}:0`).concat(Object.keys(SPECIALS).map((id) => `enemy:${id}`));

  function demo() {
    const g = createGame(Math.floor(Math.random() * 1000));
    Object.assign(g.state, { gold: 1e9, popCap: 99, lives: 1e9 });
    for (const [pad, id, level] of SHOW) {
      g.state.hand[0] = id;
      g.build(pad, 0);
      for (let n = 0; n < level; n++) g.upgrade(pad);
    }
    g.takeEvents();
    return g;
  }
  function open(next, to) {
    chart = true;
    game = next;
    screen = to;
    focus = NONE;
    message = '';
    banner = null;
    drag = null;
    scene.reset();
    audio.restart();
  }

  function resize() {
    const size = platform.size();
    scene.resize(size, hud.resize(size));
    if (screen === 'rank' && rank.tab === 'friends') showFriends();
  }

  function say(result) {
    if (result.ok) { message = ''; platform.vibrate(); } else { message = result.reason; messageUntil = clock + 1.8; audio.play('no'); }
    return result.ok;
  }

  const remember = () => platform.save({ records, runs, speed, muted, music });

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
    mode: ({ mode }) => open(createGame(roll(), mode), 'play'),
    again: () => open(createGame(roll(), game.state.mode), 'play'),
    menu: () => open(demo(), 'menu'),
    quit: () => open(demo(), 'menu'),
    pause: () => { screen = 'pause'; focus = NONE; },
    resume: () => { screen = 'play'; },
    speed: () => { speed = speed === 1 ? 2 : 1; remember(); },
    chart: ({ open }) => { chart = !open; },
    rank: () => { rank = { from: screen }; screen = 'rank'; focus = NONE; openTab(platform.friends ? 'friends' : 'mine'); },
    tab: ({ tab }) => { if (tab !== rank.tab) openTab(tab); },
    grant: () => { rank.state = 'loading'; platform.friends.ask(() => { if (screen === 'rank' && rank.tab === 'friends') openTab('friends'); }); },
    back: () => { platform.friends?.hide(); screen = rank.from; rank = null; },
    sound: () => { muted = !muted; audio.setMuted(muted); remember(); },
    music: () => { music = !music; audio.setMusic(music); remember(); },
    relic: ({ index }) => say(game.pickRelic(index)),
    reroll: () => say(game.rerollRelics()),
    pop: () => say(game.buyPop()),
    refresh: () => { if (say(game.refresh())) focus = NONE; },
    upgrade: () => say(game.upgrade(focus.pad)), // 升完按钮还在，可以接着点
    sell: () => { if (say(game.sell(focus.pad))) focus = NONE; },
    card({ index }) {
      const card = game.state.hand[index];
      focus = !card || focus.slot === index ? NONE : { ...NONE, slot: index, card };
    },
    tag: ({ tag }) => { focus = focus.tag === tag ? NONE : { ...NONE, tag }; },
    special: () => { focus = focus.special ? NONE : { ...NONE, special: true }; },
    odds: () => { focus = focus.odds ? NONE : { ...NONE, odds: true }; },
    pad({ index }) {
      const unit = game.state.towers[index];
      if (focus.card && (!unit || unit.type === focus.card)) { if (say(game.build(index, focus.slot))) focus = NONE; return; }
      const picked = unit && focus.pad !== index; // 选着卡点到别的单位，就改成看这个单位
      focus = picked ? { ...NONE, pad: index } : NONE;
      if (picked) grow = 0;
    },
  };
  // 花钱的操作由游戏事件出声，这里只管点选
  const CLICK = ['mode', 'again', 'menu', 'quit', 'pause', 'resume', 'speed', 'chart', 'rank', 'tab', 'grant', 'back', 'sound', 'music', 'card', 'tag', 'special', 'odds'];
  function tap(point) {
    const hit = hud.pick(point, game.state, screen, focus, rank);
    if (screen === 'play') message = '';
    const click = CLICK.includes(hit?.kind) || (hit?.kind === 'pad' && game.state.towers[hit.index] && game.state.towers[hit.index].type !== focus.card);
    if (hit) ACT[hit.kind](hit); else focus = NONE;
    if (click) audio.play('tap'); else audio.wake();
  }

  // 按住卡拖到石台上松手，效果和点卡再点石台一样；松在别处就当没拖
  function dragTo(x, y) {
    if (!drag) {
      const card = game.state.hand[down.card];
      if (!card) return;
      focus = { ...NONE, slot: down.card, card };
      message = '';
      audio.play('tap');
    }
    drag = { x, y };
    const near = hud.padAt(drag, game.state, DROP);
    const over = near !== null && canPlace(game.state.towers, focus.card, near) ? near : null; // 放不了的石台不吸过去
    if (over !== focus.over) focus = { ...focus, over };
  }
  function drop() {
    const pad = hud.padAt(drag, game.state, DROP);
    if (pad !== null) say(game.build(pad, focus.slot)); // 放不了会说明原因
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
      const elite = groups.find(([type]) => ENEMIES[type].elite);
      const traits = special.map((id) => SPECIALS[id]);
      banner = traits.length
        ? { text: special.map((id) => ENEMIES[id].name).join('＋'), sub: `${traits.map((t) => t.trait).join('＋')}：${traits.length > 1 ? '两种一起来' : traits[0].desc}`, color: traits[0].color, face: special[0], until: clock + 2.8 }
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
    best.stolen = Math.max(best.stolen, stolen);
    best.wave = Math.max(best.wave, wave);
    if (phase === 'won') best.wins += 1;
    const run = { mode, stolen, wave, won: phase === 'won', at: Date.now() };
    runs = rankRuns([...runs, run]);
    if (runs[0] === run) platform.friends?.report(run);
    remember();
  }

  // 真正在打的时候全速画；选难度、开宝箱、结算慢一些；暂停时画面不动，更慢。静止的画面少画，手机就不烫
  const still = () => screen === 'pause' || screen === 'rank'; // 对局停着
  const paceOf = () => (still() ? 'still' : screen === 'menu' || (game.state.phase !== 'play' && reveal >= 1) ? 'calm' : 'full');
  function frame(now) {
    if (!pacer.due(now, paceOf())) { platform.requestFrame(frame); return; }
    const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0;
    lastFrame = now;
    if (!paused) {
      clock += dt;
      if (message && clock > messageUntil) message = '';
      if (banner && clock > banner.until) banner = null;
      grow = Math.min(1, grow + dt * 7);
      reveal = Math.min(1, reveal + dt / 1.4);
      const step = still() ? 0 : dt * (screen === 'play' ? speed : 1);
      if (step) game.update(step);
      if (screen === 'menu' && game.state.phase !== 'play') game = game.state.phase === 'relic' ? (game.pickRelic(0), game) : demo();
      for (const e of game.takeEvents()) {
        scene.onEvent(e);
        if (screen === 'menu') continue; // 演示不出声，也不记纪录
        audio.onEvent(e);
        announce(e);
        if (e.type === 'fuse' && e.from.includes(focus.pad)) focus = NONE; // 选中的那个合进去了
        if (e.type === 'end') { focus = NONE; reveal = 0; finish(); }
      }
      if (drag && game.state.phase !== 'play') { drag = null; down = null; focus = NONE; } // 拖到一半出宝箱或打完了
      hud.draw(game, { screen, focus, drag, grow, message, banner, records, runs, rank, speed, muted, music, chart, reveal, record });
      scene.render(game.state, step, focus);
      prepareAhead(screen === 'play' && game.state.phase === 'play' ? 3 : 18);
    }
    platform.requestFrame(frame);
  }

  platform.onPointer((type, x, y) => {
    pacer.hurry(); // 手指一碰就马上画下一帧
    if (type === 'down') {
      const hit = screen === 'play' ? hud.pick({ x, y }, game.state, screen, focus) : null;
      down = { x, y, lastY: y, card: hit?.kind === 'card' ? hit.index : null };
    }
    if (type === 'cancel') lift();
    if (!down) return;
    const far = Math.hypot(x - down.x, y - down.y) > TAP_SLOP;
    if (type === 'move') {
      if (screen === 'rank' && rank.tab === 'friends') { platform.friends.scroll(down.lastY - y); down.lastY = y; }
      if (down.card !== null && (drag || far)) dragTo(x, y);
    }
    if (type === 'up') {
      if (drag) { dragTo(x, y); drop(); } else if (!far) tap(down);
      down = null;
    }
  });
  platform.onResize(resize);
  platform.onVisibility((visible) => { paused = !visible; lastFrame = 0; pacer.reset(); lift(); audio.setVisible(visible); });
  resize();
  platform.requestFrame(frame);

  return { get game() { return game; }, get screen() { return screen; }, play: (mode) => ACT.mode({ mode }), tap, scene, resize, audio };
}
