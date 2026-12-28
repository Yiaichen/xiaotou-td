// 界面：画在几块 2D 画布上，哪块变了只重画哪块。坐标用 720 宽的设计尺寸，高度随屏幕变化。
// 花金币的加人口、刷新和买宝箱是塔卡上方的三个大按钮，提示写在地图中间；点了东西，才在塔卡上方出说明，单位头顶出升级、移动和卖出。
// 平台的 inline 为 true（抖音详情页）时不许有弹窗和浮层：提示和横幅改写在顶栏下面固定的一条里，暂停和开宝箱不压暗画面，没有说明页和排行榜。
import { ENEMIES, MODES, RULES, SPECIALS, TRAITS, lastWaveOf, nextTitle, titleFor } from '../core/config.js';
import { relicDesc } from '../core/relics.js';
import { drawArt } from './relic-art.js';
import { FLIP, LEAVE, OPEN, SPILL, drawCardBack, drawCardFront, drawShine, isShiny, leaveOf, poseOf } from './relic-cards.js';
import { MAPS, pointAt } from '../core/maps.js';
import {
  GROW, HIDDEN_IDS, HONOR, RANGE_UP, RARITY, SYNERGIES, THRESHOLDS, UNITS, atLimit, countOf, describeHidden, describeSkill, fusionOf, grown, isFused, isHidden, isHonor, isRipe, maxLevel, nameAt, partnersOf, saintsIn,
} from '../core/units.js';
import { countSynergies } from '../core/game.js';
import { W, createLayers } from './layers.js';
import { font } from './font.js';
import { CARD_BG, SHADE, createPen, inside, middle, pop } from './pen.js';
import { unitScale } from './portraits.js';
import { PITCH, drawRows, placeRows, scrollLimit } from './ranklist.js';
import { createPlates, drawSweep, drawTwinkle } from './podium.js';
import { RUSH, drawRushBack, drawRushFront } from './rush.js';
import { GROUPS, HIDDEN_NOTE, HOW, PAGES, SPECIAL_NOTE, SYNERGY_NOTE, growNote, helpLayout, membersOf } from './help.js';

const RANKS = ['white', 'blue', 'gold', 'red'];
const GOLD_EVERY = 7;
const DAMAGE_EVERY = 30; // 伤害面板隔几帧更新一次
const DAMAGE = { w: 236, head: 38, row: 27, most: 6 }; // 对局内的伤害面板
const CALL = 6; // 加人口、刷新该点了的时候，跳几秒
const PACE = { 1: [SHADE, '#f2ecff'], 2: ['#ffc84a', '#4a2805'], 4: ['#ff9436', '#3d1500'] }; // 加速按钮的底色和字色，越快越红
const TOAST = { w: 680, h: 124 }; // 地图中间的提示
const GHOST = 150; // 拖卡时跟着手指的头像
const COUNT = 240; // 倒数的数字占多大
const SPARKS = [[92, 0.24, 0.08, 20], [-34, 0.2, 0.55, 17], [40, 0.74, 0.02, 13], [-190, 0.72, 0.42, 14]]; // 流光经过时的星光：[离左边多远（负数从右边量）, 高度的几成, 什么时候开始, 多大]
const SHINE = { every: 5, one: 0.75, h: 190 }; // 全服榜前三名的流光：几秒来一轮、扫过一行多久、一行最多多高
const TALL = 40; // 隐藏卡有两个技能，说明板往上多出来这么高
const UNKNOWN = '？？？'; // 还没合成过的隐藏卡
const EVERY = RULES.moveEvery % 60 ? `${RULES.moveEvery}秒` : `${RULES.moveEvery / 60}分钟`; // 多久能移动一次
const modeTitle = (mode) => `${MODES[mode].name}${MODES[mode].endless ? '模式' : '难度'}`;

// 取整后仍然正好加到 100：先都舍去小数，差的几个点补给小数最大的
export function wholePercent(list) {
  const out = list.map(Math.floor);
  const order = list.map((v, i) => i).sort((a, b) => (list[b] % 1) - (list[a] % 1));
  const lack = Math.round(list.reduce((sum, v) => sum + v, 0)) - out.reduce((sum, v) => sum + v, 0);
  for (let k = 0; k < lack; k++) out[order[k]] += 1;
  return out;
}

// 大数缩写：9876、1.2万、123万、1.2亿
export function short(n) {
  if (n < 9999.5) return String(Math.round(n));
  const [v, unit] = n < 99995000 ? [n / 1e4, '万'] : [n / 1e8, '亿'];
  return `${v < 99.95 ? v.toFixed(1) : Math.round(v)}${unit}`;
}

// 每种卡打了多少伤害，从高到低。种类比 most 多时，排在后面的合成一行，加起来仍是全部
export function damageRows({ damage, towers }, most) {
  const list = Object.entries(damage).sort((a, b) => b[1] - a[1]).map(([id, amount]) => {
    const level = Math.max(0, ...towers.filter((t) => t?.type === id).map((t) => t.level));
    return { id, level, name: nameAt(id, level), amount };
  });
  if (list.length > most) {
    const rest = list.splice(most - 1);
    list.push({ id: null, name: `其余 ${rest.length} 种`, amount: rest.reduce((sum, o) => sum + o.amount, 0) });
  }
  return list;
}

const ADVICE = ['抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。', '适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。']; // 《健康游戏忠告》，一个字都不能改
const damageHeight = (rows) => DAMAGE.head + rows * DAMAGE.row + 6;

export function createHud(platform, scene) {
  let g = null; // 正在画的那一层的画笔
  const pen = createPen();
  const { outline, solid, fade, panel, plate, text, fit, wrap, photo, coin, person, price } = pen;
  const layers = createLayers(platform, scene);
  const { put, move, toDesign, spot } = layers;
  const tools = () => ({ g, text, solid, plate, middle, wide: pen.wide }); // 交给别的文件画的时候带上
  const paint = (name, key, fn, at) => layers.paint(name, key, (ctx) => { g = ctx; pen.use(ctx); fn(); }, at);
  const boards = ['world', 'friends', 'mine'].filter((tab) => tab === 'mine' || platform[tab]); // 排行榜有哪几页
  const { inline } = platform; // 抖音要求按钮不小于 88 见方、字尽量大，所以下面有几处尺寸不同
  const BUBBLE = inline ? { w: 132, h: 98, gap: 8, up: 33, down: 71, big: 32, small: 28, note: 24 } : { w: 116, h: 82, gap: 8, up: 28, down: 58, big: 27, small: 25, note: 21 }; // 单位头顶的一个按钮
  const ZOOM = inline ? 1.2 : 1; // 伤害面板放大多少
  let k = 1; // 设计尺寸 → 屏幕逻辑像素
  let H = 1560;
  let page = { x: 0, y: 0, w: W, h: 1560 }; // 整个屏幕（设计尺寸），铺底色用
  let layout = null;
  let limits = {}; // 每张地图上伤害面板最多列几行，屏幕大小变了重新算
  let goldAt = 0; // 金币多久没重画了
  let chips = []; // 羁绊栏里每个标签的位置
  let bubble = null; // 单位头顶的按钮：{ up, move, sell }。满级的红卡 up 是“融合”，隐藏卡 up 只写成长了多少
  let found = []; // 合成过的隐藏卡
  let waiting = false; // 首页上有没有“继续上一局”
  const plates = createPlates((w, h) => platform.createCanvas(w, h), platform.freeCanvas); // 全服榜前三名的底，画好存着
  const plateAt = (...at) => plates.draw(layers.sharp(), ...at);
  let glowing = false; // 全服榜的流光正在扫
  let lit = {}; // 加人口、刷新各从什么时候开始亮的
  let dealing = false; // 宝箱的三张卡还在翻
  let damage = { of: null, at: 0, rows: [], tap: null }; // 伤害面板：哪一局的、多久没更新、内容、点哪里收起

  function resize(size) {
    limits = {};
    plates.clear();
    const safe = platform.safeArea();
    ({ k, H, screen: page } = layers.setup(size, safe));
    const top = safe.top / k + 8;
    const floor = H - safe.bottom / k; // 能用到的最下面
    // 右下角被平台的按钮占着（抖音的音乐开关）：塔卡在它左边，选难度的牌子在它上面
    const corner = safe.corner ? { x: page.x + page.w - safe.corner.w / k, y: H - safe.corner.h / k } : null;
    const deckH = inline ? 184 : 170; // 抖音的塔卡是两排横的，每排三张
    const cardsY = floor - 12 - deckH;
    const toolH = H > 1400 ? 96 : 82; // 矮屏幕上按钮矮一点，地图不用缩太多
    const toolsY = cardsY - 16 - toolH;
    const infoY = toolsY - 12 - 114;
    const deckW = (corner ? Math.min(W, corner.x) : W) - 20;
    const cardAt = (i) => {
      if (!inline) { const w = (deckW - 5 * 7) / 6; return { x: 10 + i * (w + 7), y: cardsY, w, h: deckH }; }
      const w = (deckW - 2 * 8) / 3;
      return { x: 10 + (i % 3) * (w + 8), y: cardsY + Math.floor(i / 3) * 96, w, h: 88 };
    };
    const mid = H * 0.5;
    const row = (i) => ({ x: 150, y: mid - 180 + i * 104, w: 420, h: 84 });
    const sound = platform.muteButton;
    const adviceH = platform.advice ? 56 : 0; // 最下面两行《健康游戏忠告》
    const menuY = (corner ? Math.min(floor, corner.y + 12) : floor) - 24 - 330 - adviceH;
    const list = { x: 40, y: top + 250, w: W - 80, h: floor - 24 - 88 - 26 - (top + 250) };
    const own = { x: list.x, y: list.y + list.h - 106, w: list.w, h: 106 };
    const tabW = (list.w - 10 * (boards.length - 1)) / boards.length;
    const nameY = top + 96; // 起昵称的框要在键盘上面
    layout = {
      ...(inline ? inlineTop(top) : barTop(top, safe.topRight / k)),
      info: { x: 10, y: infoY, w: W - 20, h: 114 },
      pop: { x: 10, y: toolsY, w: 240, h: toolH },
      refresh: { x: 258, y: toolsY, w: 232, h: toolH },
      chest: { x: 498, y: toolsY, w: 212, h: toolH },
      cards: Array.from({ length: 6 }, (_, i) => cardAt(i)),
      deck: { x: W / 2, y: cardsY + deckH / 2 },
      // 暂停画面
      halts: [false, true].map((dare) => Object.fromEntries(['resume', dare && 'rush', !inline && 'help', sound && 'sound', sound && 'music', 'quit'].filter(Boolean).map((name, i) => [name, row(i)]))),
      // 冲关画面
      rush: { cx: W / 2, cy: mid - 90, title: mid - 290, halt: { x: 180, y: mid + 176, w: 360, h: 88 } },
      // 选难度画面
      modes: Object.keys(MODES).map((mode, i) => ({ mode, x: 20 + i * 231, y: menuY, w: 218, h: 330 })),
      helpAtMenu: inline ? null : { x: W - 20 - 206 - 12 - 214, y: menuY - 16 - 66, w: 214, h: 66 },
      place: { x: 150, y: menuY - 16 - 66 - 20 - 96, w: W - 300, h: 96 },
      goon: platform.saveRun ? { x: 20, y: menuY - 16 - 66 - 20 - 96 - 24 - 116, w: W - 40, h: 116 } : null, // 上一局没打完才有
      ask: { x: 40, y: mid - 230, w: W - 80, h: 460 }, // 开新局之前先问一句
      stay: { x: 80, y: mid + 6, w: W - 160, h: 88 }, fresh: { x: 80, y: mid + 114, w: W - 160, h: 80 },
      rankAtMenu: inline ? null : { x: W - 20 - 206, y: menuY - 16 - 66, w: 206, h: 66 },
      // 排行榜画面
      tabs: boards.map((tab, i) => ({ tab, x: list.x + i * (tabW + 10), y: top + 158, w: tabW, h: 72 })),
      list,
      // 全服榜：上面能滚动，最下面一条是自己
      fields: Object.keys(MAPS).map((map, i, all) => ({ map, x: list.x + i * ((list.w + 10) / all.length), y: list.y, w: (list.w + 10) / all.length - 10, h: 64 })),
      crowd: { ...list, y: list.y + 80, h: own.y - 18 - list.y - 80 }, own, rename: { x: own.x + own.w - 116, y: own.y, w: 116, h: own.h },
      naming: { x: 40, y: nameY, w: W - 80, h: 430 }, type: { x: 80, y: nameY + 150, w: W - 160, h: 92 },
      unname: { x: 80, y: nameY + 314, w: 200, h: 88 }, enroll: { x: 300, y: nameY + 314, w: W - 380, h: 88 },
      grant: { x: 210, y: top + 480, w: 300, h: 84 },
      back: { x: 210, y: floor - 24 - 88, w: 300, h: 88 },
      back2: { x: list.x, y: floor - 24 - 88, w: 230, h: 88 }, speak: { x: list.x + 246, y: floor - 24 - 88, w: list.w - 246, h: 88 }, // 前 10 名：返回让到左边，右边写获奖宣言
      titleY: Math.max(top + (inline ? 90 : 150), H * 0.13),
    };
    layout.advice = adviceH ? floor - 50 : null;
    layout.guide = helpLayout(layout.list);
    const { field: under } = layout;
    const caption = inline ? 0 : 84; // 三张卡上面的标题
    const room = toolsY - 14 - under - 22 - caption - 36 - 76;
    const cardH = Math.min(440, room);
    const cardY = under + 22 + caption + (room - cardH) * 0.42;
    layout.relics = [-1, 0, 1].map((i) => ({ x: W / 2 + i * 234 - 112, y: cardY, w: 224, h: cardH }));
    layout.reroll = { x: W / 2 - 150, y: cardY + cardH + 36, w: 300, h: 76 };
    const { head, field, strip } = layout; // field：顶栏到哪为止，下面是地图
    layers.add('top', { x: 0, y: top - 6, w: W, h: head });
    for (const name of ['pop', 'refresh', 'chest']) { const r = layout[name]; layers.add(name, { x: r.x - 8, y: r.y - 8, w: r.w + 16, h: r.h + 18 }); }
    layers.add('bottom', { x: 0, y: cardsY - 20, w: W, h: deckH + 32 });
    layers.add('info', { x: 0, y: infoY - 4 - TALL, w: W, h: 122 + TALL });
    layers.add('damage', { x: W - 10 - DAMAGE.w * ZOOM, y: field + 10, w: DAMAGE.w * ZOOM, h: damageHeight(DAMAGE.most) * ZOOM });
    if (inline) layers.add('strip', { x: strip.x - 4, y: strip.y - 4, w: strip.w + 8, h: strip.h + 8 });
    else { layers.add('banner', { x: 0, y: field + 26, w: W, h: 160 }); layers.add('toast', { x: (W - TOAST.w) / 2, y: 0, ...TOAST }); }
    layout.count = platform.saveRun ? { x: (W - COUNT) / 2, y: (field + toolsY - COUNT) / 2, w: COUNT, h: COUNT } : null;
    if (layout.count) layers.add('count', layout.count);
    layers.add('bubble', { x: 0, y: 0, w: BUBBLE.w * 3 + BUBBLE.gap * 2 + 24, h: BUBBLE.h + 36 });
    layers.add('ghost', { x: 0, y: 0, w: GHOST, h: GHOST });
    layout.relics.forEach((r, i) => layers.add(`relic${i}`, { x: r.x - SPILL, y: r.y - SPILL, w: r.w + SPILL * 2, h: r.h + SPILL * 2 }));
    if (!inline) layers.add('sparks', { x: 0, y: cardY - 40, w: W, h: cardH + 80 });
    layers.add('stage', page);
    if (!inline) layers.add('rush', { x: (W - RUSH.w) / 2, y: layout.rush.cy - 180, ...RUSH });
    if (platform.world) layers.add('shine', { x: layout.crowd.x, y: 0, w: layout.crowd.w, h: SHINE.h });
    return {
      left: Math.max(2, (safe.left || 0) - 12), right: size.w - Math.max(2, (safe.right || 0) - 12), top: (field + 2) * k, bottom: (toolsY - 12) * k,
    };
  }
  // 顶栏两排：上面是生命、金币、波次；下面左边是羁绊，右边是下一个特殊关、加速和暂停
  function barTop(top, right) {
    const unit = (right - 14 - 2 * 8 - 12) / 100;
    const slim = unit < 5; // 微信右上角有胶囊按钮，顶栏窄：生命少占点，留给波次和倒计时
    const [a, b] = slim ? [20, 33] : [23, 34];
    const y = top + 62;
    return {
      slim, field: y + 44, head: 62 + 44 + 14,
      lives: { x: 14, y: top, w: unit * a, h: 52 },
      gold: { x: 14 + unit * a + 8, y: top, w: unit * b, h: 52 },
      wave: { x: 14 + unit * (a + b) + 16, y: top, w: unit * (100 - a - b), h: 52 },
      chips: { x: 14, y, w: 55, h: 44, gap: 3 },
      special: { x: W - 62 - 8 - 58 - 8 - 214, y, w: 214, h: 44 },
      pause: { x: W - 62, y, w: 48, h: 44 },
      speed: { x: W - 62 - 8 - 58, y, w: 58, h: 44 },
    };
  }
  // 抖音要求按钮不小于 88 见方，所以加速和暂停占满两排；特殊关的预告写进下面那一条里
  function inlineTop(top) {
    const y = top + 60;
    const strip = { x: 10, y: top + 122, w: W - 20, h: 88 };
    return {
      slim: true, field: strip.y + strip.h, head: 126, strip,
      lives: { x: 10, y: top, w: 108, h: 52 },
      gold: { x: 126, y: top, w: 162, h: 52 },
      wave: { x: 296, y: top, w: 222, h: 52 },
      chips: { x: 10, y, w: 97, h: 52, gap: 4, most: 5 },
      special: strip,
      pause: { x: W - 10 - 88, y: top, w: 88, h: 112 },
      speed: { x: W - 10 - 88 - 8 - 88, y: top, w: 88, h: 112 },
    };
  }

  // ---- 画图小工具 ----
  function arrow(x, y, s, color, edge = 0) { // 向上的箭头
    g.beginPath();
    for (const [i, [dx, dy]] of [[0, -11], [11, 2], [4, 2], [4, 11], [-4, 11], [-4, 2], [-11, 2]].entries()) g[i ? 'lineTo' : 'moveTo'](x + dx * s, y + dy * s);
    g.closePath();
    if (edge) { g.lineWidth = edge; g.lineJoin = 'round'; g.strokeStyle = 'rgba(20,12,24,0.9)'; g.stroke(); }
    g.fillStyle = color; g.fill();
  }
  function swirl(x, y, r, color) { // 两个首尾相接的箭头
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = r * 0.3;
    g.lineCap = 'butt';
    for (const a of [0, Math.PI]) {
      const end = a + 2.3;
      g.beginPath(); g.arc(x, y, r, a, end); g.stroke();
      const [ex, ey, q] = [x + Math.cos(end) * r, y + Math.sin(end) * r, r / 15];
      const [dx, dy] = [-Math.sin(end) * q, Math.cos(end) * q]; // 箭头朝着转的方向
      g.beginPath(); g.moveTo(ex + dx * 11, ey + dy * 11); g.lineTo(ex - dy * 9, ey + dx * 9); g.lineTo(ex + dy * 9, ey - dx * 9); g.closePath(); g.fill();
    }
  }
  // ---- 顶部 ----
  const bossLife = (s) => { const b = s.enemies.find((e) => e.type === 'boss' && !e.small); return b ? Math.ceil(b.hp / b.maxHp * 100) : null; };
  function drawTop(s, poor) {
    plate(layout.lives);
    text(`♥ ${s.lives}`, ...middle(layout.lives), layout.slim && !inline ? 26 : 30, s.lives <= 3 ? '#ff7a66' : '#ffd9d0');
    plate(layout.gold);
    if (poor) { plate(layout.gold, 'rgba(120,20,24,0.9)'); outline(layout.gold, 14); g.lineWidth = 4; g.strokeStyle = '#ff7a66'; g.stroke(); } // 金币不够：这块变红
    price(s.gold < 1e6 ? s.gold : short(s.gold), ...middle(layout.gold), 31, true);
    plate(layout.wave);
    const total = lastWaveOf(s.mode);
    const hp = bossLife(s);
    if (hp !== null) { // 怪兽大王的血条直接画在波次牌里，场景里的会被挡住
      const r = { x: layout.wave.x + 5, y: layout.wave.y + 5, w: layout.wave.w - 10, h: layout.wave.h - 10 };
      if (hp > 2) plate({ ...r, w: Math.max(20, r.w * hp / 100) }, fade(r, '#f0603a', '#a81f2a'), 10);
      text(`${ENEMIES.boss.name} ${hp}%`, ...middle(layout.wave), 27, '#fff3dc', 'center', 5);
      return;
    }
    const [x, y] = middle(layout.wave);
    const wave = total === Infinity ? `第 ${s.wave} 波` : `${s.wave}/${total} 波`;
    if (s.wave >= total) { text('最终决战', x, y, 27, '#ff9a86'); return; }
    const wait = `${Math.ceil(s.waveTimer)}秒`;
    const { slim } = layout;
    if (slim) text(wave, layout.wave.x + 12, y, inline ? 28 : 24, '#ffffff', 'left'); else text(wave, x - 34, y, 28, '#ffffff');
    text(wait, layout.wave.x + layout.wave.w - (slim ? 10 : 14), y, inline ? 25 : slim ? 20 : 23, '#a9b2dc', 'right');
  }

  function drawRow(s, focus, speed) {
    chips = [];
    const at = layout.chips;
    const size = Math.round(23 * at.h / 44);
    s.synergies.filter((o) => o.tier > 0).slice(0, at.most || 6).forEach(({ tag, count, tier }, i) => {
      const def = SYNERGIES[tag];
      const r = { x: at.x + i * (at.w + at.gap), y: at.y, w: at.w, h: at.h };
      plate(r, SHADE, 11);
      plate({ x: r.x + 4, y: r.y + 4, w: r.w * 0.58, h: r.h - 8 }, def.color, 9);
      if (focus.tag === tag) { outline(r, 11); g.lineWidth = 3; g.strokeStyle = '#ffffff'; g.stroke(); }
      text(def.mark, r.x + 4 + r.w * 0.29, r.y + r.h / 2 + 1, size, '#ffffff');
      text(String(count), r.x + r.w * 0.827, r.y + r.h / 2 + 1, size, ['', '#e8b48a', '#e6ecfa', '#ffd84a'][tier]);
      chips.push({ ...r, tag });
    });
    const next = !inline && nextSpecial(s);
    if (next) {
      const r = layout.special;
      const first = SPECIALS[next.types[0]];
      plate(r, next.now ? first.color : SHADE, 11);
      if (focus.special) { outline(r, 11); g.lineWidth = 3; g.strokeStyle = '#ffffff'; g.stroke(); }
      faceTile({ x: r.x + 4, y: r.y + 4, w: 36, h: 36 }, next.types[0], next.now);
      const label = next.types.map((t) => SPECIALS[t].trait).join('+');
      const words = next.now ? label : `${next.wave} 波 ${label}`;
      fit(words, r.x + 48, r.y + 23, 23, r.w - 56, next.now ? '#1c1226' : first.color);
    }
    const [back, ink] = PACE[speed];
    plate(layout.speed, back, inline ? 18 : 11);
    text(`${speed}x`, ...middle(layout.speed), inline ? 38 : 27, ink);
  }
  // 暂停时换成三角形，再点一下继续
  function drawPauseButton(stopped) {
    plate(layout.pause, stopped ? '#ffc84a' : SHADE, inline ? 18 : 11);
    g.fillStyle = stopped ? '#4a2805' : '#f2ecff';
    const [px, py] = middle(layout.pause);
    const q = inline ? 1.6 : 1;
    if (stopped) { g.beginPath(); g.moveTo(px - 9 * q, py - 13 * q); g.lineTo(px + 13 * q, py - 2 * q); g.lineTo(px - 9 * q, py + 9 * q); g.closePath(); g.fill(); return; }
    for (const dx of [-9, 3]) g.fillRect(px + dx * q, py - 12 * q, 6 * q, 20 * q);
  }
  function faceTile(r, enemy, lit) { // 怪的头像，切成圆角方块
    plate(r, lit ? 'rgba(20,12,28,0.55)' : 'rgba(255,255,255,0.16)', 9);
    photo(scene.mugshot(enemy), r, r.x - 3, r.y - 3, r.w + 6);
  }
  // 顶栏下面固定的一条（只有 inline 才有）：操作没成功的原因、下一步怎么做、这一波是什么；没事时预告下一个特殊关
  function stripOf(game, { message, banner, stopped }) {
    const s = game.state;
    const tip = message?.id; // 新手提示不急，让横幅先说
    if (stopped) return { text: '已暂停', sub: '点右上角的三角形继续', color: '#ffe9a0' };
    if (s.phase === 'relic') return { text: '宝箱三选一', sub: '拿到的效果这一局一直有', color: '#ffe9a0' };
    if (message && !tip) return { text: message.text, sub: message.sub ?? wayOut(game, message), warn: message.warn, color: message.warn ? '#ffd0c0' : '#ffe9a0' };
    if (banner) return { text: banner.text, sub: banner.sub, color: banner.color || '#ffe9a0', face: banner.face };
    if (tip) return { text: message.text, sub: message.sub, color: '#ffe9a0' };
    const next = nextSpecial(s);
    if (!next) return { text: s.wave >= lastWaveOf(s.mode) ? '最终决战，守住宝库' : '守住宝库', color: '#cfc4e6' };
    const names = next.types.map((t) => SPECIALS[t].trait).join('＋');
    return { text: next.now ? `正在来袭：${names}` : `第 ${next.wave} 波：${names}`, sub: SPECIALS[next.types[0]].tip, color: SPECIALS[next.types[0]].color, face: next.types[0], special: true };
  }
  function drawStrip({ text: str, sub, color, warn, face, special }, focus) {
    const r = layout.strip;
    plate(r, warn ? 'rgba(112,18,28,0.9)' : SHADE, 16);
    if (special && focus.special) { outline(r, 16); g.lineWidth = 3; g.strokeStyle = '#ffffff'; g.stroke(); }
    if (face) faceTile({ x: r.x + 8, y: r.y + 8, w: 72, h: 72 }, face, false);
    const x = face ? r.x + 94 : r.x + 20;
    const width = r.x + r.w - 16 - x;
    fit(str, x, r.y + (sub ? 28 : r.h / 2 + 2), 33, width, color);
    if (sub) fit(sub, x, r.y + 64, 27, width, '#f2ecff');
  }
  // 正在打的特殊关，或者下一个特殊关。无尽模式每波都有特性，all 表示这一波的怪全都带着
  function nextSpecial(s) {
    const at = (i, now) => {
      const { special, trait } = s.plan[i];
      return { types: trait ? [trait] : special, wave: i + 1, now, all: !!trait && !special.length, then: now && trait ? s.plan[i + 1]?.trait : null };
    };
    const now = s.plan[s.wave - 1];
    if (now && s.enemies.some((e) => (now.trait ? e.wave === s.wave : now.special.includes(e.type)))) return at(s.wave - 1, true);
    const i = s.plan.findIndex((w, n) => n >= s.wave && (w.trait || w.special.length));
    return i < 0 ? null : at(i, false);
  }

  // 喇叭管音效，音符管音乐。关掉时变灰并打叉
  function drawSwitch(r, on, icon) {
    const [x, y] = [r.x + 44, r.y + r.h / 2];
    g.fillStyle = g.strokeStyle = on ? '#ffe9b0' : '#a8a2b4';
    g.lineWidth = 3;
    g.lineCap = 'round';
    icon(x, y, on);
    if (on) return;
    g.strokeStyle = '#ff8a7a';
    g.beginPath(); g.moveTo(x + 10, y - 5); g.lineTo(x + 20, y + 5); g.moveTo(x + 20, y - 5); g.lineTo(x + 10, y + 5); g.stroke();
  }
  function speaker(x, y, on) {
    g.beginPath(); g.moveTo(x - 9, y - 4); g.lineTo(x - 4, y - 4); g.lineTo(x + 3, y - 11); g.lineTo(x + 3, y + 11); g.lineTo(x - 4, y + 4); g.lineTo(x - 9, y + 4); g.closePath(); g.fill();
    if (!on) return;
    g.beginPath();
    for (const q of [8, 14]) { g.moveTo(x + 4 + q * Math.cos(-0.75), y + q * Math.sin(-0.75)); g.arc(x + 4, y, q, -0.75, 0.75); }
    g.stroke();
  }
  function notes(x, y, on) { // 打开时两个连着的音符，关掉时只留一个，右边画叉
    const [left, right, up] = [x - 1, x + 14, y - 11];
    g.beginPath(); g.ellipse(left - 4, y + 9, 5, 4, -0.35, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(left, y + 8); g.lineTo(left, up + 2);
    if (on) { g.lineTo(right, up); g.lineTo(right, y + 5); g.moveTo(left, up + 5); g.lineTo(right, up + 3); } else g.lineTo(left + 6, up + 6);
    g.stroke();
    if (on) { g.beginPath(); g.ellipse(right - 4, y + 6, 5, 4, -0.35, 0, Math.PI * 2); g.fill(); }
  }

  // ---- 场上单位 ----
  function unitLabels(game, focus) {
    const s = game.state;
    const list = [];
    if (focus.fusing) return partnersOf(s.towers, focus.pad).map((pad) => { const id = fusionOf(s.towers[focus.pad].type, s.towers[pad].type); return { pad, text: found.includes(id) ? UNITS[id].name : UNKNOWN, color: 0xffa8f8 }; });
    s.towers.forEach((t, pad) => {
      if (!t || pad === focus.pad) return;
      if (!focus.card && partnersOf(s.towers, pad).length) { list.push({ pad, text: '可融合', color: 0xffa8f8 }); return; }
      const same = focus.card === t.type;
      if (!focus.card) {
        const cost = game.upgradePrice(pad);
        if (cost !== null && s.gold >= cost) list.push({ pad }); // 钱够升级：小箭头
      } else if (same) list.push({ pad, text: t.level >= maxLevel(t.type) ? '满级' : '升级', color: 0x9dff8a });
    });
    return list;
  }

  // 点中的单位：头顶弹出升级、移动和卖出。grow 从 0 到 1，弹出来的过程
  function placeBubble(game, focus) {
    const t = game.state.towers[focus.pad];
    const [px, pz] = MAPS[game.state.map].pads[focus.pad];
    const head = spot(px, 1.5 * unitScale(t.type, t.level), pz);
    const { w, h, gap } = BUBBLE;
    const wide = w * 3 + gap * 2;
    const left = Math.max(14, Math.min(W - 14 - wide, head.x - wide / 2));
    const top = Math.max(layout.field + 8, head.y - h - 20);
    const [up, move, sell] = [0, 1, 2].map((i) => ({ x: left + i * (w + gap), y: top, w, h }));
    bubble = { up, move, sell, x: head.x, y: top + h };
  }
  function drawBubble(game, focus) {
    const s = game.state;
    const { w, h, up, down, big, small, note } = BUBBLE;
    const top = bubble.up.y;
    const cost = game.upgradePrice(focus.pad);
    const can = cost !== null && s.gold >= cost;
    const wait = game.moveWait(focus.pad);
    const tail = Math.max(bubble.up.x + 26, Math.min(bubble.sell.x + w - 26, bubble.x));
    g.beginPath(); g.moveTo(tail - 15, top + h - 6); g.lineTo(tail + 15, top + h - 6); g.lineTo(tail, top + h + 15); g.closePath();
    g.fillStyle = '#fff6dc'; g.fill();
    for (const [r, colors, on] of [[bubble.up, ['#6cc944', '#35852a'], can], [bubble.move, ['#4f9fe8', '#2560ac'], !wait], [bubble.sell, ['#e07a4e', '#9a3a2a'], true]]) {
      plate({ x: r.x, y: r.y + 4, w: r.w, h: r.h }, 'rgba(10,6,16,0.45)', 18);
      panel(r, on ? colors : ['#6c6478', '#484252'], '#fff6dc', 18, 4);
    }
    const u = bubble.up;
    const t = s.towers[focus.pad];
    if (isHidden(t.type) || isRipe(t)) {
      const mate = partnersOf(s.towers, focus.pad).length > 0;
      const grow = isHidden(t.type);
      panel(u, grow ? ['#6a4a8c', '#3c2658'] : mate ? ['#d873ff', '#7d2fc4'] : ['#6c6478', '#484252'], '#fff6dc', 18, 4);
      text(grow ? '成长' : '融合', u.x + w / 2, u.y + up, big, grow || mate ? '#ffffff' : '#cfc8d8');
      fit(grow ? `+${t.kills * GROW.each}%` : mate ? '出隐藏卡' : '缺满级红卡', u.x + w / 2, u.y + down, grow ? small : note, w - 10, grow || mate ? '#ffe27a' : '#ffc0b0', 'center');
    } else if (cost === null) { text('已满级', u.x + w / 2, u.y + h / 2 + 2, 29, '#ffe9a0'); } else {
      arrow(u.x + w * 0.23, u.y + up - 1, big / 28.4, can ? '#ffffff' : '#bdb5c8');
      text('升级', u.x + w / 2 + 14, u.y + up, big, can ? '#ffffff' : '#cfc8d8');
      price(cost, u.x + w / 2, u.y + down, small, can);
    }
    const m = bubble.move;
    text('移动', m.x + w / 2, m.y + up, big, wait ? '#cfc8d8' : '#ffffff');
    text(wait ? `还要${wait}秒` : `${EVERY}1次`, m.x + w / 2, m.y + down, note, wait ? '#ffc0b0' : '#dcefff');
    const q = bubble.sell;
    text('卖出', q.x + w / 2, q.y + up, big, '#ffffff');
    price(game.sellPrice(focus.pad), q.x + w / 2, q.y + down, small, true);
  }

  // ---- 说明板 ----
  function tagLabel(tag, x, y, count) { // count：场上已经有几种，写成“王国 1/2”
    const def = SYNERGIES[tag];
    const goal = THRESHOLDS.find((n) => n > count) ?? THRESHOLDS.at(-1);
    const label = count === undefined ? def.name : `${def.name} ${count}/${goal}`;
    g.font = font(22);
    const w = g.measureText(label).width + 20;
    panel({ x, y: y - 16, w, h: 32 }, [def.color, def.color], null, 8, 1);
    text(label, x + w / 2, y + 1, 22, '#ffffff');
    return x + w + 8;
  }
  // 盗神在无尽模式里还能再合成一次，写明还要什么
  function peakNote(s, t) {
    if (isHonor(t) || !MODES[s.mode].endless) return '终极形态';
    return s.wave > HONOR.after ? `还差 ${Math.max(0, HONOR.saints - saintsIn(s.towers).length)} 个盗圣变身` : `${HONOR.after} 波后加 ${HONOR.saints} 盗圣变身`;
  }
  function drawUnitInfo(s, id, level, note, stats, more) {
    const r = layout.info;
    const def = UNITS[id];
    const name = nameAt(id, level);
    text(name, r.x + 18, r.y + 28, 33, RARITY[def.rarity].color, 'left', 5);
    g.font = font(33);
    let x = r.x + 18 + g.measureText(name).width + 14;
    const count = (tag) => s.synergies.find((o) => o.tag === tag)?.count || 0;
    x = tagLabel(def.faction, x, r.y + 28, count(def.faction));
    tagLabel(def.role, x, r.y + 28, count(def.role));
    text(note, r.x + r.w - 16, r.y + 29, 24, '#cfc6de', 'right');
    const head = def.skill.active ? '主动' : '被动';
    panel({ x: r.x + 16, y: r.y + 51, w: 58, h: 30 }, def.skill.active ? ['#3a7ae0', '#2450a8'] : ['#6a5f80', '#4a4160'], null, 7, 1);
    text(head, r.x + 45, r.y + 67, 22, '#ffffff');
    const lines = wrap(`　　 ${def.skill.name}：${describeSkill(id, level)}`, r.w - 34, 25);
    lines.slice(0, 2).forEach((line, i) => text(line, r.x + 16, r.y + 67 + i * 32, 25, '#fff3dc', 'left'));
    if (lines.length > 1 || !stats) return;
    text(stats, r.x + 16, r.y + 99, 24, '#b9aecb', 'left');
    if (more) { g.font = font(24); text(more, r.x + 16 + g.measureText(stats).width + 16, r.y + 99, 24, '#9dff8a', 'left'); }
  }
  // 隐藏卡：两个技能各一行，再写成长到哪了
  function skillLine({ skill, words }, x, y, width) {
    panel({ x, y: y - 16, w: 58, h: 30 }, skill.active ? ['#3a7ae0', '#2450a8'] : ['#6a5f80', '#4a4160'], null, 7, 1);
    text(skill.active ? '主动' : '被动', x + 29, y, 22, '#ffffff');
    fit(`${skill.name}：${words}`, x + 68, y, 25, width - 68, '#fff3dc');
  }
  function drawHiddenInfo(t) {
    const r = { ...layout.info, y: layout.info.y - TALL, h: layout.info.h + TALL };
    const u = UNITS[t.type];
    plate(r, 'rgba(32,24,44,0.94)', 18);
    text(u.name, r.x + 18, r.y + 28, 33, RARITY.hidden.color, 'left', 5);
    let x = r.x + 18 + pen.wide(u.name, 33) + 14;
    for (const tag of new Set([...u.factions, ...u.roles])) x = tagLabel(tag, x, r.y + 28);
    if (t.s) text(`伤害 ${short(t.s.atk)}`, r.x + r.w - 16, r.y + 29, 24, '#cfc6de', 'right');
    describeHidden(t.type, t.kills).forEach((o, i) => skillLine(o, r.x + 16, r.y + 67 + i * 34, r.w - 32));
    const { layers: got } = grown(u.active, t.kills);
    const more = got < u.active.n[2] ? `再打倒 ${GROW.every * (got + 1) - t.kills} 个，${u.active.more}` : `每打倒 1 个再 +${GROW.each}%`;
    fit(`打倒 ${t.kills} 个，主动伤害 +${t.kills * GROW.each}%；${more}`, r.x + 16, r.y + 134, 24, r.w - 32, '#9dff8a');
  }
  const statLine = (dmg, rate, range, short) => (!dmg ? '不攻击，只辅助' : short ? `伤害 ${Math.round(dmg)}　每秒 ${rate.toFixed(1)} 次` : `伤害 ${Math.round(dmg)}　每秒 ${rate.toFixed(1)} 次　射程 ${range.toFixed(1)}`);
  function drawInfo(game, focus) {
    const s = game.state;
    const r = layout.info;
    if (focus.pad !== null && isHidden(s.towers[focus.pad].type)) { drawHiddenInfo(s.towers[focus.pad]); return; }
    plate(r, 'rgba(32,24,44,0.94)', 18);
    if (focus.card) {
      const u = UNITS[focus.card];
      drawUnitInfo(s, focus.card, 0, `${u.limit ? `场上 ${countOf(s.towers, focus.card)}/${u.limit} · ` : ''}占 ${u.pop} 人口`, statLine(u.dmg, u.rate, u.range));
      return;
    }
    if (focus.pad !== null) {
      const t = s.towers[focus.pad];
      const u = UNITS[t.type];
      const { v, id } = u.skill;
      const next = t.level >= maxLevel(t.type) ? '' : id === 'steal' ? `升级后偷 ${v[t.level + 1]} 金币${t.level + 1 === maxLevel(t.type) ? ' ×3' : ''}　射程 +${RANGE_UP}%` : u.dmg ? `升级后伤害 ${Math.round(t.s.atk * u.power[t.level + 1] / u.power[t.level])}　射程 +${RANGE_UP}%` : `升级后 ${v[t.level + 1]}%`;
      drawUnitInfo(s, t.type, t.level, isFused(t) ? peakNote(s, t) : `${t.level + 1} 级`, t.s && statLine(t.s.atk, u.rate * t.s.haste, t.s.range, !!next), next);
      return;
    }
    if (focus.special) {
      const next = nextSpecial(s);
      if (!next) return;
      const list = next.types.map((t) => ({ name: ENEMIES[t].name, ...SPECIALS[t], ...(next.all && { desc: TRAITS[t].desc }) }));
      const two = list.length > 1;
      text(next.all ? `${list[0].trait}：整波怪都有` : list.map((o) => `${o.name}：${o.trait}`).join('　'), r.x + 18, r.y + 28, 29, list[0].color, 'left', 5);
      text(next.then ? `下一波：${SPECIALS[next.then].trait}` : next.now ? '正在来袭' : `第 ${next.wave} 波`, r.x + r.w - 16, r.y + 29, 24, '#cfc6de', 'right');
      text(two ? list[0].tip : list[0].desc, r.x + 18, r.y + 66, 25, '#fff3dc', 'left');
      text(two ? list[1].tip : list[0].tip, r.x + 18, r.y + 96, 24, two ? '#fff3dc' : '#9dff8a', 'left');
      return;
    }
    if (focus.odds) { // 当前出卡概率
      text('现在的出卡概率', r.x + 18, r.y + 28, 27, '#fff3dc', 'left');
      text('波次越往后、人口越多，越容易出金卡红卡', r.x + 18, r.y + 94, 23, '#b9aecb', 'left');
      wholePercent(game.odds()).forEach((v, i) => { const q = RARITY[RANKS[i]]; text(`${q.name} ${v}%`, r.x + 18 + i * 168, r.y + 61, 28, q.color, 'left'); });
      return;
    }
    const def = SYNERGIES[focus.tag];
    const now = s.synergies.find((o) => o.tag === focus.tag);
    tagLabel(focus.tag, r.x + 18, r.y + 28);
    text(`场上 ${now ? now.count : 0} 种，同名只算一个`, r.x + r.w - 16, r.y + 28, 24, '#cfc6de', 'right');
    text(def.desc.replace('{v}', def.v.join(' / ')), r.x + 18, r.y + 64, 25, '#fff3dc', 'left');
    text(`分别需要 ${THRESHOLDS.join(' / ')} 种`, r.x + 18, r.y + 95, 24, '#cfc6de', 'left');
  }

  // ---- 加人口、刷新、买宝箱 ----
  // 现在该点哪个：手里的卡全放不下而且买得起人口；刷新是免费的
  function calls(game) {
    const s = game.state;
    const cost = game.popPrice();
    const left = s.popCap - game.popUsed();
    return { pop: cost !== null && s.gold >= cost && s.hand.every((id) => UNITS[id].pop > left || atLimit(s.towers, id)), refresh: game.refreshPrice() === 0 };
  }
  // 左边图标，右边两行：上面名字，下面价签。买不起时只变暗，颜色还在，一眼能看出是按钮
  function tool(r, [bright, dark], can, on, [name, size], tag) {
    plate({ ...r, y: r.y + 6 }, 'rgba(10,6,16,0.5)', 22);
    panel(r, can ? bright : dark, on ? '#fff04a' : can ? '#fff6dc' : 'rgba(255,246,220,0.45)', 22, on ? 7 : 4);
    plate({ x: r.x + 8, y: r.y + r.h / 2 - 22, w: 44, h: 44 }, can ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.1)', 22);
    const at = { x: r.x + 58, up: r.y + r.h * 0.29, down: r.y + r.h * 0.71, icon: [r.x + 30, r.y + r.h / 2] };
    text(name, at.x, at.up, size, can ? '#ffffff' : '#e9e2dc', 'left', 6);
    const free = typeof tag !== 'number';
    const words = free ? tag : tag < 1e5 ? String(tag) : short(tag);
    const digits = free ? 24 : 27;
    g.font = font(digits);
    const t = { x: at.x - 2, y: at.down - 18, w: g.measureText(words).width + (free ? 20 : digits + 22), h: 36 };
    plate(t, free && can ? '#2f8a2c' : 'rgba(22,12,10,0.62)', 12);
    if (free) text(words, ...middle(t), digits, can ? '#f0ffd8' : '#e8dfd2'); else price(words, ...middle(t), digits, can);
    return at;
  }
  function drawPop(game, on) {
    const s = game.state;
    const r = layout.pop;
    const cost = game.popPrice();
    const can = cost !== null && s.gold >= cost;
    const at = tool(r, [['#ffb43c', '#c46a14'], ['#8a6538', '#573a20']], can, on, ['加人口', 30], cost ?? '已满');
    person(at.icon[0], at.icon[1] - 1, 26, can ? '#ffffff' : '#e6dccc');
    const full = game.popUsed() >= s.popCap;
    text(`${game.popUsed()}/${s.popCap}`, r.x + r.w - 12, at.up, 24, full ? '#ffd0c0' : '#fff3dc', 'right', 5);
  }
  function drawRefresh(game, on) {
    const s = game.state;
    const r = layout.refresh;
    const cost = game.refreshPrice();
    const can = s.gold >= cost;
    const at = tool(r, [['#58b6ff', '#2262b4'], ['#48698a', '#2a4260']], can, on, ['刷新塔卡', 29], cost || (s.freeRefreshes && s.refreshes ? `免费${s.freeRefreshes}次` : '首次免费'));
    swirl(...at.icon, 15, can ? '#ffffff' : '#d2dce6');
    const bar = { x: r.x + r.w - 28, y: r.y + 14, w: 12, h: r.h - 28 }; // 竖条：从下往上，白、蓝、金、红各占多少
    plate({ x: bar.x - 2, y: bar.y - 2, w: bar.w + 4, h: bar.h + 4 }, 'rgba(14,20,34,0.6)', 7);
    let y = bar.y + bar.h;
    game.odds().forEach((v, i) => { const h = bar.h * v / 100; y -= h; g.fillStyle = RARITY[RANKS[i]].color; g.fillRect(bar.x, y, bar.w, h); });
  }
  function drawChest(game) {
    const can = game.state.gold >= game.chestPrice();
    const at = tool(layout.chest, [['#a878f0', '#5b34ae'], ['#66558a', '#3b2f58']], can, false, ['买宝箱', 30], game.chestPrice());
    drawArt(g, solid, 'chest', ...at.icon, 48);
  }
  // 刚亮起来的几秒一跳一跳，之后只留亮边；hurry：玩家正缺它，一直跳
  function beat(name, on, hurry, clock) {
    lit[name] = on ? lit[name] ?? clock : null;
    const r = layout[name];
    const jump = hurry || (on && clock - lit[name] < CALL) ? Math.abs(Math.sin(clock * 5)) : 0;
    put(name, 1 + jump * 0.12, r.x + r.w / 2, r.y + r.h / 2);
  }

  // ---- 地图中间的提示 ----
  // 一个羁绊都没有时，手里哪张卡现在放下去就能激活一个
  function almost(game) {
    const s = game.state;
    if (s.synergies.some((o) => o.tier)) return null;
    const field = s.towers.filter(Boolean).map((t) => t.type);
    for (const id of s.hand) {
      const u = UNITS[id];
      if (field.includes(id) || atLimit(s.towers, id) || s.gold < u.cost || game.popUsed() + u.pop > s.popCap) continue;
      const hit = countSynergies([...field, id]).find((o) => o.tier);
      if (hit) return { id, tag: hit.tag };
    }
    return null;
  }
  // 新手提示，按先后排好；每条什么时候出、出多久由 app.js 管。stay：一直留着，直到照做
  // rookie：还没玩熟的人，多讲几条；其他人只提最要紧的
  function tips(game, rookie = true, dare = false) { // dare：还没冲过关，可以告诉他有这个功能
    const s = game.state;
    if (s.phase !== 'play') return [];
    const field = s.towers.filter(Boolean);
    if (!field.length) return [{ id: 'drag', text: '把塔卡拖到石台上', sub: '或者点一下卡，再点石台', stay: true }];
    const list = [];
    if (s.towers.some((t, pad) => partnersOf(s.towers, pad).length)) list.push({ id: 'fuse', text: '两张满级红卡能融合', sub: '点其中一张，再点头顶的「融合」' });
    if (calls(game).pop) list.push({ id: 'pop', text: '人口满了', sub: '点下面的「加人口」，能放更多单位' });
    if (dare && canRush(s)) list.push({ id: 'rush', text: '阵容能冲多远？', sub: '点右上角暂停，选「以当前阵容冲关」' });
    if (!rookie) return list;
    const near = almost(game);
    if (near) list.push({ id: 'synergy', text: `再放「${UNITS[near.id].name}」激活羁绊`, sub: `${SYNERGIES[near.tag].name}：${SYNERGIES[near.tag].desc.replace('{v}', SYNERGIES[near.tag].v[0])}` });
    if (s.synergies.some((o) => o.tier)) list.push({ id: 'chips', text: '羁绊生效了', sub: '点左上角的图标，看它的效果' });
    if (s.wave <= 3 && !s.refreshes) list.push({ id: 'refresh', text: '卡牌不合适？', sub: '点下面的「刷新塔卡」，首次免费' });
    if (!s.chestsBought && s.wave >= 5 && s.gold >= game.chestPrice()) list.push({ id: 'chest', text: '能买宝箱了', sub: '点下面的「买宝箱」，每买一次贵一倍' });
    if (s.wave <= 3 && field.every((t) => t.level === 0) && s.towers.some((t, i) => t && s.gold >= game.upgradePrice(i))) list.push({ id: 'upgrade', text: '点场上的单位', sub: '可以升级、移动或卖出' });
    if (s.wave >= 4 && s.wave <= 9 && !s.moves && !s.towers.every(Boolean)) list.push({ id: 'move', text: '单位可以换位置', sub: `按住拖到空石台，每个 ${EVERY}一次` });
    const next = nextSpecial(s);
    if (next && !next.now && next.wave === s.wave + 1) list.push({ id: 'special', text: `下一波：${SPECIALS[next.types[0]].trait}`, sub: SPECIALS[next.types[0]].tip });
    return list;
  }
  // 缺金币、缺人口时，下面一行告诉玩家怎么办
  function wayOut(game, { need, lack }) {
    if (need === 'gold') return `还差 ${lack} 金币`;
    if (need !== 'pop') return '';
    const cost = game.popPrice();
    return cost === null ? '卖掉场上的单位能腾出人口' : game.state.gold >= cost ? '点下面的「加人口」' : `再攒 ${Math.ceil(cost - game.state.gold)} 金币就能加人口`;
  }
  function drawToast(str, sub, warn, y) {
    solid();
    const f = g.createLinearGradient((W - TOAST.w) / 2, 0, (W + TOAST.w) / 2, 0);
    for (const [q, a] of [[0, 0], [0.16, 0.88], [0.84, 0.88], [1, 0]]) f.addColorStop(q, warn ? `rgba(92,14,22,${a})` : `rgba(20,12,30,${a})`);
    g.fillStyle = f;
    const h = sub ? 112 : 76;
    g.fillRect((W - TOAST.w) / 2, y - h / 2, TOAST.w, h);
    g.font = font(46);
    const size = Math.floor(Math.min(46, 46 * (TOAST.w - 90) / g.measureText(str).width));
    text(str, W / 2, sub ? y - 20 : y + 2, size, warn ? '#ffd0c0' : '#ffe9a0', 'center', 9);
    if (sub) text(sub, W / 2, y + 29, 30, '#ffffff', 'center', 6);
  }

  // ---- 塔卡 ----
  // 再上这张就能激活或提升的羁绊
  function lifts(s, id) {
    const field = s.towers.filter(Boolean).map((t) => t.type);
    if (atLimit(s.towers, id) || field.includes(id)) return [];
    const tier = (list, tag) => list.find((o) => o.tag === tag)?.tier || 0;
    const then = countSynergies([...field, id]);
    return [UNITS[id].faction, UNITS[id].role].filter((tag) => tier(then, tag) > tier(s.synergies, tag));
  }
  function liftMark(tag, x, y) { // 图标和顶栏那排一样
    plate({ x, y, w: 30, h: 30 }, '#fff3c0', 9);
    plate({ x: x + 2.5, y: y + 2.5, w: 25, h: 25 }, SYNERGIES[tag].color, 7);
    text(SYNERGIES[tag].mark, x + 15, y + 16, 19, '#ffffff');
  }
  function drawCard(game, slot, focus) {
    const s = game.state;
    const id = s.hand[slot];
    const r = { ...layout.cards[slot] };
    const def = UNITS[id];
    const chosen = focus.slot === slot;
    const full = atLimit(s.towers, id);
    const dull = full || s.gold < def.cost;
    const roomy = game.popUsed() + def.pop <= s.popCap;
    if (inline) { drawTile(s, r, id, { chosen, full, dull, roomy }); return; }
    if (chosen) r.y -= 14;
    panel(r, CARD_BG[def.rarity], chosen ? '#ffffff' : null, 14, chosen ? 5 : 2);
    const art = { x: r.x + 4, y: r.y + 4, w: r.w - 8, h: 110 };
    const cx = art.x + art.w / 2;
    solid();
    const f = g.createRadialGradient(cx, art.y + 50, 6, cx, art.y + 50, 84); // 头像背光
    f.addColorStop(0, 'rgba(255,255,255,0.45)');
    f.addColorStop(1, 'rgba(255,255,255,0)');
    plate(art, f, 11);
    photo(scene.portrait(id), art, cx - 62, art.y - 3, 124);
    if (dull) plate(art, 'rgba(22,16,32,0.5)', 11); // 买不起或已满就压暗
    plate({ x: r.x + 4, y: r.y + 112, w: r.w - 8, h: r.h - 116 }, 'rgba(18,12,26,0.72)', 10);
    text(def.name, r.x + r.w / 2, r.y + 127, 24, dull ? '#cfc8d8' : '#ffffff');
    if (full) text('已上满', r.x + r.w / 2, r.y + 152, 21, '#cfc8d8'); else price(def.cost, r.x + r.w / 2, r.y + 153, 22, s.gold >= def.cost);
    // 左上角：占几人口
    plate({ x: r.x + 4, y: r.y + 4, w: 42, h: 28 }, 'rgba(18,12,26,0.7)', 9);
    person(r.x + 16, r.y + 19, 12, '#ffffff');
    text(String(def.pop), r.x + 34, r.y + 19, 22, roomy ? '#ffffff' : '#ff9a86');
    lifts(s, id).forEach((tag, i) => liftMark(tag, r.x + r.w - 34, r.y + 4 + i * 33)); // 右上角
  }
  // 横的塔卡：左边头像，右边名字、价钱和人口
  function drawTile(s, r, id, { chosen, full, dull, roomy }) {
    const def = UNITS[id];
    panel(r, CARD_BG[def.rarity], chosen ? '#fff04a' : null, 14, chosen ? 6 : 2);
    const art = { x: r.x + 5, y: r.y + 5, w: 66, h: r.h - 10 };
    plate(art, 'rgba(255,255,255,0.22)', 10);
    photo(scene.portrait(id), art, art.x - 12, art.y - 5, 90);
    if (dull) plate(art, 'rgba(22,16,32,0.5)', 10);
    plate({ x: r.x + 74, y: r.y + 5, w: r.w - 79, h: r.h - 10 }, 'rgba(18,12,26,0.72)', 10);
    const [x, width] = [r.x + 79, r.w - 87];
    fit(def.name, x, r.y + 28, 30, width, dull ? '#cfc8d8' : '#ffffff');
    if (full) text('已上满', x, r.y + 63, 27, '#cfc8d8', 'left');
    else {
      const w = 27 + 2 + pen.wide(String(def.cost), 27);
      price(def.cost, x + w / 2, r.y + 63, 27, s.gold >= def.cost);
      person(r.x + r.w - 31, r.y + 63, 11, roomy ? '#ffffff' : '#ff9a86');
      text(String(def.pop), r.x + r.w - 15, r.y + 63, 25, roomy ? '#ffffff' : '#ff9a86');
    }
    lifts(s, id).forEach((tag, i) => liftMark(tag, art.x + i * 33, art.y)); // 头像左上角
  }

  // ---- 宝箱、横幅、结算 ----
  function drawRelics(s) { // 三张卡各在自己的图层上，这里只画标题和下面的按钮
    if (!inline) text('宝箱三选一', W / 2, layout.relics[0].y - 52, 46, '#ffe9a0', 'center', 10);
    const again = layout.reroll;
    if (!s.relicRerolls) { plate(again, 'rgba(22,16,32,0.6)', 20); text(s.relicBought ? '买来的不能换' : '已经换过了', ...middle(again), 28, '#b9aecb'); return; }
    panel(again, ['#8a63d8', '#4f3498'], '#e2d2ff', 20, 3);
    const y = again.y + again.h / 2;
    swirl(again.x + 50, y, 15, '#ffffff');
    text('换一批', again.x + 80, y + 2, 34, '#ffffff', 'left');
    text('免费', again.x + again.w - 26, y + 2, 27, '#d8ffb8', 'right');
  }
  // offered：这三张摆出来几秒了；taken：刚挑完时 { index, past: 过了几秒 }，让它们飞走
  function dealRelics(s, on, offered, taken, clock) {
    dealing = on && offered < OPEN;
    const kit = { ...tools(), fit, portrait: scene.portrait };
    layout.relics.forEach((r, i) => {
      const [name, id] = [`relic${i}`, on && s.relicOffer[i]];
      const at = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
      if (id) {
        const pose = poseOf(i, offered);
        paint(name, JSON.stringify([id, pose.front, relicDesc(id, s)]), () => (pose.front ? drawCardFront({ ...kit, g }, id, s, r) : drawCardBack({ ...kit, g }, id, r)));
        layers.pose(name, { ...at, ...pose });
      } else if (!on && taken && taken.past < LEAVE && layers.keyOf(name)) layers.pose(name, { ...at, ...leaveOf(i === taken.index, taken.past) });
      else paint(name, null);
    });
    if (inline) return; // 抖音的画布没有 clip，流光画不了
    const age = (i) => offered - i * FLIP.gap - FLIP.rise - FLIP.turn * 0.85; // 翻开几秒了
    const alive = on && (offered < OPEN + 0.6 || s.relicOffer.some(isShiny));
    paint('sparks', alive ? String(clock) : null, () => s.relicOffer.forEach((id, i) => { if (age(i) > 0) drawShine({ g }, id, layout.relics[i], age(i), clock); }));
  }
  function drawBanner({ text: str, sub, color, face }) {
    const y = layout.field + 96;
    solid();
    const f = g.createLinearGradient(0, 0, W, 0);
    for (const [q, a] of [[0, 0], [0.2, 0.82], [0.8, 0.82], [1, 0]]) f.addColorStop(q, `rgba(20,12,30,${a})`);
    g.fillStyle = f;
    g.fillRect(0, y - 46, W, sub ? 122 : 92);
    const wide = (s, size) => { g.font = font(size); return g.measureText(s).width; };
    const half = Math.max(wide(str, 50), sub ? wide(sub, 28) : 0) / 2;
    const x = face ? W / 2 + 62 : W / 2;
    if (face) g.drawImage(scene.mugshot(face), x - half - 138, y - 62, 144, 144); // 特殊关：字的左边带上怪的头像
    text(str, x, y, 50, color || '#ffe9a0', 'center', 9);
    if (sub) text(sub, x, y + 48, 28, '#fff3dc', 'center', 6);
  }

  // ---- 伤害 ----
  // 右上角，往下长，收起后只剩标题
  const damageBox = (rows, open) => {
    const { x, y, w } = layers.rectOf('damage');
    const wide = open ? w : 112 * ZOOM;
    return { x: x + w - wide, y, w: wide, h: (open ? damageHeight(rows.length) : DAMAGE.head) * ZOOM };
  };
  // 面板最多列几行：不挡住它下面的石台、路上的怪和传送门。每张地图算一次
  function damageLimit(id) {
    if (limits[id]) return limits[id];
    const map = MAPS[id];
    const { x, y } = layers.rectOf('damage');
    const things = map.pads.map(([px, pz]) => spot(px, 0.9, pz));
    map.tracks.forEach((track, i) => { for (let d = 1; d < track.length; d += 0.5) { const p = pointAt(map, i, d); things.push(spot(p.x, d < 2 ? 1.3 : 0.8, p.z)); } });
    const top = Math.min(...things.filter((p) => p.x > x - 40 && p.x < W && p.y > y + DAMAGE.head * ZOOM).map((p) => p.y));
    return limits[id] = Math.max(inline ? 2 : 3, Math.min(DAMAGE.most, Math.floor(((top - y) / ZOOM - DAMAGE.head) / DAMAGE.row)));
  }
  function drawDamage(rows, open) {
    const at = damageBox(rows, open);
    g.translate(at.x, at.y);
    g.scale(ZOOM, ZOOM);
    const box = { x: 0, y: 0, w: at.w / ZOOM, h: at.h / ZOOM };
    const head = { ...box, h: DAMAGE.head };
    plate(box, 'rgba(22,16,32,0.62)', 12);
    text('伤害', head.x + 14, head.y + 20, 24, '#ffe9a0', 'left');
    if (open) text('收起', head.x + head.w - 36, head.y + 20, 21, '#cfc4e6', 'right');
    const [x, y, d] = [head.x + head.w - 21, head.y + 19, open ? -1 : 1];
    g.beginPath(); g.moveTo(x - 9, y - 5 * d); g.lineTo(x + 9, y - 5 * d); g.lineTo(x, y + 7 * d); g.closePath();
    g.fillStyle = '#cfc4e6'; g.fill();
    if (!open) return;
    rows.forEach((o, i) => {
      const r = { x: box.x + 6, y: box.y + DAMAGE.head + i * DAMAGE.row, w: box.w - 12, h: DAMAGE.row - 3 };
      plate(r, 'rgba(255,255,255,0.08)', 7);
      const bar = Math.max(14, r.w * o.amount / rows[0].amount);
      plate({ ...r, w: Math.min(r.w, bar) }, barColor(o.id), 7);
      if (o.id) g.drawImage(scene.portrait(o.id), r.x + 1, r.y - 1, 26, 26);
      text(o.name, r.x + 32, r.y + 13, 20, '#ffffff', 'left', 4);
      text(short(o.amount), r.x + r.w - 8, r.y + 13, 20, '#fff3dc', 'right', 4);
    });
  }
  const barColor = (id) => (id ? CARD_BG[UNITS[id].rarity][0] : '#6a5f80');

  // ---- 结算 ----
  // 从上到下：功臣头像、横幅、金币、称号、数据卡片、按钮。高屏幕把多出来的地方分给头像和间隔，太矮就整体缩小
  const perColumn = (n) => (n > 5 ? Math.ceil(n / 2) : n); // 伤害统计：5 种以内一列，再多平分成两列
  function endLayout(s) {
    const safe = platform.safeArea();
    const top = safe.top / k + 12;
    const room = H - safe.bottom / k - 20 - top;
    const lines = Math.max(2, perColumn(Math.min(10, Object.keys(s.damage).length)));
    const flow = (from, more) => {
      const gap = Math.min(26, more * 0.08);
      const hero = 178 + Math.min(72, more * 0.32);
      const pitch = 55 + Math.min(9, more * 0.04);
      const ribbon = { x: 142, y: from + hero - 34, w: W - 284, h: 88 };
      const sub = ribbon.y + ribbon.h + 32 + gap * 0.5;
      const coins = sub + 66 + gap * 0.5;
      const note = coins + 62;
      const title = { x: 80, y: note + 28 + gap, w: W - 160, h: 58 };
      const card = { x: 20, y: title.y + title.h + 22 + gap, w: W - 40, h: 100 + 52 + lines * pitch + 12 };
      const again = { x: 114, y: card.y + card.h + 22 + gap, w: W - 228, h: 96 };
      const [menu, rank] = inline ? [{ ...again, y: again.y + again.h + 14, h: 88 }] : [0, 1].map((i) => ({ x: 114 + i * 252, y: again.y + again.h + 14, w: 240, h: 70 }));
      return { hero: { x: (W - hero) / 2, y: from, w: hero, h: hero }, ribbon, sub, coins, note, title, card, pitch, again, menu, rank, bottom: menu.y + menu.h };
    };
    const need = flow(0, 0).bottom;
    const more = Math.max(0, room - need);
    const scale = Math.min(1, room / need);
    return { ...flow(top + Math.max(0, room - flow(0, more).bottom) * 0.45, more), scale, top };
  }

  function rays(x, y, reach, color) { // 从头像背后散开的光
    solid();
    const f = g.createRadialGradient(x, y, 20, x, y, reach);
    f.addColorStop(0, `rgba(${color},0.5)`);
    f.addColorStop(0.45, `rgba(${color},0.16)`);
    f.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = f;
    g.fillRect(x - reach, y - reach, reach * 2, reach * 2);
    g.beginPath();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 - 0.12;
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach);
      g.lineTo(x + Math.cos(a + 0.2) * reach, y + Math.sin(a + 0.2) * reach);
      g.closePath();
    }
    g.fill();
  }
  function ribbon(r, [light, deep, fold], edge) { // 两头带折角的横幅
    for (const side of [-1, 1]) {
      const at = (d) => (side < 0 ? r.x + d : r.x + r.w - d); // 离横幅端点多远，往里为正
      const [t, b] = [r.y + 20, r.y + r.h + 16];
      g.beginPath(); g.moveTo(at(30), t); g.lineTo(at(-66), t); g.lineTo(at(-38), (t + b) / 2); g.lineTo(at(-66), b); g.lineTo(at(30), b); g.closePath();
      g.fillStyle = fade({ y: t, h: b - t }, deep, fold); g.fill();
      g.beginPath(); g.moveTo(at(3), r.y + r.h - 4); g.lineTo(at(30), r.y + r.h - 4); g.lineTo(at(30), b); g.closePath();
      g.fillStyle = 'rgba(16,8,20,0.55)'; g.fill();
    }
    panel(r, [light, deep], edge, 14, 4);
  }
  function sparkle(x, y, r, color) { // 四角星
    g.beginPath();
    for (let i = 0; i < 8; i++) { const [a, d] = [(i / 8) * Math.PI * 2 - Math.PI / 2, i % 2 ? r * 0.28 : r]; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d); }
    g.closePath(); g.fillStyle = color; g.fill();
  }
  function zoom(x, y, q, fn) {
    if (q <= 0) return;
    g.save(); g.translate(x, y); g.scale(q, q); g.translate(-x, -y); fn(); g.restore();
  }

  function drawDamageTable(rows, sum, r, pitch, grown) {
    const percent = wholePercent(rows.map((o) => o.amount / sum * 100));
    const tall = perColumn(rows.length);
    const w = tall < rows.length ? (r.w - 26) / 2 : r.w;
    rows.forEach((o, i) => {
      const x = r.x + Math.floor(i / tall) * (w + 26);
      const y = r.y + (i % tall) * pitch;
      const face = pitch - 8;
      plate({ x, y, w: face, h: face }, barColor(o.id), 11);
      if (o.id) g.drawImage(scene.portrait(o.id, o.level), x + 1, y + 1, face - 2, face - 2); else text('…', x + face / 2, y + face / 2 - 4, 30, '#ffffff');
      const left = x + face + 10;
      const line = y + face * 0.32;
      text(o.name, left, line, 24, '#ffffff', 'left');
      text(`${percent[i]}%`, x + w, line, 24, i ? '#e6dcf4' : '#ffe27a', 'right');
      text(short(o.amount), x + w - (percent[0] === 100 ? 76 : 64), line, 22, '#a99fc0', 'right');
      const bar = { x: left, y: y + face * 0.7, w: x + w - left, h: 10 };
      plate(bar, 'rgba(255,255,255,0.1)', 5);
      const full = Math.max(10, bar.w * o.amount / rows[0].amount * grown);
      plate({ ...bar, w: full }, barColor(o.id), 5);
      plate({ x: bar.x + 3, y: bar.y + 2, w: Math.max(4, full - 6), h: 3 }, 'rgba(255,255,255,0.35)', 1.5);
    });
  }

  // reveal 从 0 到 1：横幅弹出、金币往上数、条子长出来
  // 无尽模式总会守不住，所以不说输赢，只说守到第几波；far：比以前都远，按赢了的样子画
  function drawEnd(game, best, reveal, record, far, seat, dash) {
    const s = game.state;
    const { endless } = MODES[s.mode];
    const won = s.phase === 'won' || far;
    const at = endLayout(s);
    const part = (from, to) => { const q = Math.max(0, Math.min(1, (reveal - from) / (to - from))); return 1 - (1 - q) ** 3; };
    const rows = damageRows(s, 10);
    const sum = rows.reduce((n, o) => n + o.amount, 0);
    solid();
    const f = g.createLinearGradient(0, 0, 0, H);
    for (const [q, c] of won ? [[0, 'rgba(70,38,92,0.95)'], [0.5, 'rgba(38,24,60,0.97)'], [1, 'rgba(20,12,34,0.98)']] : [[0, 'rgba(44,40,78,0.95)'], [0.5, 'rgba(28,24,50,0.97)'], [1, 'rgba(15,12,28,0.98)']]) f.addColorStop(q, c);
    g.fillStyle = f;
    g.fillRect(page.x, 0, page.w, H);
    g.save();
    if (at.scale < 1) { g.translate(W / 2, at.top); g.scale(at.scale, at.scale); g.translate(-W / 2, -at.top); }

    // 功臣和横幅
    const { hero } = at;
    const [cx, cy] = [W / 2, hero.y + hero.h * 0.52];
    rays(cx, cy, 430, won ? '255,196,84' : '132,140,220');
    const star = rows.find((o) => o.id) || { id: 'thief', level: 0 };
    zoom(cx, hero.y + hero.h, pop(part(0, 0.3)), () => g.drawImage(scene.portrait(star.id, star.level), hero.x, hero.y, hero.w, hero.h));
    if (won) {
      for (const [x, y, r] of [[-196, 0.3, 15], [-150, 0.72, 10], [178, 0.62, 12], [226, 0.24, 9]]) coin(cx + x, hero.y + hero.h * y, r);
      for (const [x, y, r] of [[-236, 0.66, 13], [-142, 0.12, 17], [146, 0.14, 13], [214, 0.52, 17]]) sparkle(cx + x, hero.y + hero.h * y, r, 'rgba(255,240,190,0.9)');
    }
    zoom(cx, at.ribbon.y + at.ribbon.h / 2, pop(part(0.08, 0.36)), () => {
      ribbon(at.ribbon, won ? ['#ffb52e', '#e0701a', '#a8480e'] : ['#8a7cc4', '#544690', '#382c68'], won ? '#fff0b0' : '#d8d0f8');
      text(endless ? `守到第 ${s.wave} 波` : won ? '守住了！' : '宝库被搬空了', cx, at.ribbon.y + at.ribbon.h / 2 + 3, won ? 58 : 50, '#ffffff', 'center', 9);
    });
    const line = far ? '刷新最远纪录！' : endless ? `最远第 ${best.wave} 波` : won ? `${s.wave} 波全部守住` : `守到第 ${s.wave} 波`;
    text(`${dash ? `从第 ${dash.from} 波一路冲来` : modeTitle(s.mode)} · ${line}`, cx, at.sub, 28, far ? '#ffdf6a' : '#d9cfee');

    // 金币
    const count = String(Math.round(s.stolen * part(0.2, 0.75)));
    solid();
    const shine = g.createLinearGradient(0, at.coins - 42, 0, at.coins + 42);
    for (const [q, c] of [[0, '#fff6b8'], [0.5, '#ffd23f'], [1, '#f59a1e']]) shine.addColorStop(q, c);
    g.font = font(92);
    const wide = g.measureText(count).width;
    coin(cx - wide / 2 - 14, at.coins, 33);
    text(count, cx + 32, at.coins + 2, 92, shine, 'center', 12);
    text(record ? '从怪物那里偷到，刷新最高纪录！' : `从怪物那里偷到 · 最高纪录 ${best.stolen}`, cx, at.note, 25, record ? '#ffdf6a' : '#a99fc0');

    // 称号和离下一档的进度
    const title = titleFor(s.stolen);
    const next = nextTitle(s.stolen);
    const t = at.title;
    text(title.name, t.x, t.y + 16, 38, title.color, 'left', 6);
    text(next ? `再偷 ${next.min - s.stolen} 升为「${next.name}」` : '最高称号，没人比你更会偷', t.x + t.w, t.y + 19, 25, '#cfc4e6', 'right');
    const bar = { x: t.x, y: t.y + 42, w: t.w, h: 16 };
    plate(bar, 'rgba(255,255,255,0.13)', 8);
    const done = next ? (s.stolen - title.min) / (next.min - title.min) : 1;
    plate({ ...bar, w: Math.max(16, bar.w * done * part(0.45, 0.85)) }, title.color, 8);

    // 数据卡片
    const { card } = at;
    panel(card, ['rgba(92,70,130,0.42)', 'rgba(56,42,86,0.42)'], 'rgba(226,210,255,0.28)', 24, 2);
    const facts = [['守到波次', endless ? String(s.wave) : `${s.wave}/${lastWaveOf(s.mode)}`], ['最终人口', `${game.popUsed()}/${s.popCap}`], ['打倒怪物', String(s.kills)]];
    facts.forEach(([label, value], i) => {
      const x = card.x + card.w * (i + 0.5) / facts.length;
      text(value, x, card.y + 38, 37, '#ffffff');
      text(label, x, card.y + 75, 23, '#b6abd0');
      if (i) { g.fillStyle = 'rgba(226,210,255,0.2)'; g.fillRect(card.x + card.w * i / facts.length, card.y + 24, 2, 58); }
    });
    g.fillStyle = 'rgba(226,210,255,0.2)';
    g.fillRect(card.x + 24, card.y + 100, card.w - 48, 2);
    const inner = { x: card.x + 24, y: card.y + 152, w: card.w - 48 };
    text('伤害统计', inner.x, card.y + 128, 26, '#ffe9a0', 'left');
    if (rows.length) {
      text(`共 ${short(sum)}`, inner.x + inner.w, card.y + 128, 24, '#b6abd0', 'right');
      drawDamageTable(rows, sum, inner, at.pitch, part(0.5, 1));
    } else text('这一局还没打出伤害', cx, inner.y + at.pitch * 0.9, 27, '#b6abd0');

    // 按钮
    plate({ ...at.again, y: at.again.y + 6 }, 'rgba(10,6,16,0.45)', 28);
    panel(at.again, ['#ffcf52', '#e58a18'], '#fff0b0', 28, 4);
    text('再来一局', ...middle(at.again), 42, '#4a2805');
    plate(at.menu, 'rgba(255,255,255,0.13)', 22);
    const harder = Object.keys(MODES)[Object.keys(MODES).indexOf(s.mode) + 1];
    text(won && harder ? `挑战${MODES[harder].name}` : '换难度', ...middle(at.menu), 31, '#efe8ff');
    if (at.rank) rankButton(at.rank, 'rgba(255,255,255,0.13)', seat);
    g.restore();
  }

  // ---- 排行榜 ----
  function rankButton(r, fill, label = '排行榜') { // 奖杯图标 + 字
    plate(r, fill, 22);
    const size = Math.min(32, Math.floor(32 * (r.w - 62) / pen.wide(label, 32)));
    const [x, y] = [r.x + (r.w - pen.wide(label, size)) / 2 - 14, r.y + r.h / 2];
    g.strokeStyle = g.fillStyle = '#ffd24a';
    g.lineWidth = 3.5;
    g.beginPath(); g.arc(x - 9, y - 6, 6, Math.PI * 0.5, Math.PI * 1.5); g.moveTo(x + 9, y - 12); g.arc(x + 9, y - 6, 6, -Math.PI * 0.5, Math.PI * 0.5); g.stroke();
    g.beginPath(); g.moveTo(x - 10, y - 15); g.lineTo(x + 10, y - 15); g.lineTo(x + 8, y - 1); g.lineTo(x + 2.5, y + 5); g.lineTo(x + 2.5, y + 10); g.lineTo(x + 9, y + 15); g.lineTo(x - 9, y + 15); g.lineTo(x - 2.5, y + 10); g.lineTo(x - 2.5, y + 5); g.lineTo(x - 8, y - 1); g.closePath(); g.fill();
    text(label, x + 28, y + 2, size, '#fff3dc', 'left');
  }
  function helpButton(r, fill, left = 36, gap = 28) { // 圆圈里一个问号 + 字
    plate(r, fill, 22);
    const [x, y] = [r.x + left, r.y + r.h / 2];
    g.beginPath(); g.arc(x, y, 17, 0, Math.PI * 2); g.fillStyle = '#6ec6ff'; g.fill();
    text('?', x, y + 2, 27, '#12304e');
    text('玩法说明', x + gap, y + 2, 32, '#fff3dc', 'left');
  }
  const day = (at) => { const d = new Date(at); return `${d.getMonth() + 1}月${d.getDate()}日`; };
  const NOTICE = {
    loading: ['正在读取好友成绩…'],
    denied: ['看好友成绩，需要你允许', '使用微信朋友信息'],
    failed: ['好友榜暂时打不开', '先看看自己的战绩吧'],
  };
  const TAB = { world: '无尽全服榜', friends: '好友榜', mine: '我的战绩' };
  const feat = (o) => [MODES[o.mode]?.name, o.won && !MODES[o.mode]?.endless ? '通关' : `第 ${o.wave} 波`];
  const winner = (rank) => rank?.tab === 'world' && rank.state === 'ok' && rank.board.mine?.words !== undefined; // 在前 10 名里，能写获奖宣言
  const worldRows = ({ list }) => list.map((o, i) => ({ name: o.name, score: o.stolen, note: `${o.stolen} 金币`, wave: o.wave, me: o.me, rank: o.rank ?? i + 1, say: o.words, grand: true }));
  // 全服榜。map：哪张地图的榜；board：云端给的 { list, mine }；can：在这张地图上有成绩可以上榜；refused：没同意隐私指引
  function drawWorld({ map, state, board, offset = 0, can, refused }) {
    const { crowd, own, rename } = layout;
    for (const r of layout.fields) {
      const on = r.map === map;
      plate(r, on ? 'rgba(255,200,74,0.24)' : 'rgba(255,255,255,0.07)', 18);
      text(MAPS[r.map].name, ...middle(r), 27, on ? '#ffdf6a' : '#b9aecb');
    }
    const lines = { loading: ['正在读取全服榜…'], failed: ['全服榜暂时打不开', '过一会儿再试，不影响玩游戏'] }[state] || (board.list.length ? [] : ['这张地图还没有人上榜', '打一局无尽模式，来当第一名']);
    lines.forEach((line, i) => text(line, W / 2, crowd.y + 90 + i * 48, 32, '#cfc4e6'));
    if (state === 'failed') { panel(layout.grant, ['#ffc84a', '#e08a1a'], '#fff0b0', 22, 4); text('再试一次', ...middle(layout.grant), 36, '#4a2805'); }
    if (state !== 'ok') return;
    g.save();
    g.beginPath(); g.rect(crowd.x - 8, crowd.y - 6, crowd.w + 16, crowd.h + 6); g.clip(); // 前三名的光会散到外面一点
    g.translate(crowd.x, crowd.y);
    drawRows(g, worldRows(board), { width: crowd.w, height: crowd.h, offset, plate: plateAt });
    g.restore();
    if (board.mine) {
      g.save();
      g.translate(own.x, own.y);
      drawRows(g, worldRows({ list: [{ ...board.mine, me: true, words: '' }] }), { width: own.w - rename.w - 10, height: own.h, tall: false, plate: plateAt });
      g.restore();
      plate(rename, 'rgba(255,255,255,0.14)', 20);
      text('改名', ...middle(rename), 32, '#efe8ff');
    } else if (can) {
      panel(own, ['#ffc84a', '#e08a1a'], '#fff0b0', 22, 4);
      text(refused ? '同意隐私指引后才能上榜，点这里再试' : '起个昵称，登上全服榜', ...middle(own), refused ? 32 : 38, '#4a2805');
    } else { plate(own, 'rgba(255,255,255,0.09)', 20); text('在这张地图打一局无尽模式，就能上榜', ...middle(own), 32, '#cfc4e6'); }
  }
  // 流光单独一层，一次只扫一行，所以每帧只传这一行大小的图。后一行接着前一行，扫完三行歇一会儿
  function shine(rank, clock) {
    const past = clock % SHINE.every;
    const turn = Math.floor(past / SHINE.one);
    const at = rank && placeRows(worldRows(rank.board).slice(0, 3), { offset: rank.offset })[turn];
    const { crowd } = layout;
    glowing = !!at && at.y < crowd.h && at.y + at.h > 0;
    if (!glowing) { paint('shine', null); return; }
    const part = (past % SHINE.one) / SHINE.one;
    paint('shine', JSON.stringify([turn, part, at.y]), () => {
      const top = Math.max(0, at.y); // 滚出去的部分不画
      g.beginPath(); g.rect(crowd.x, crowd.y + top, crowd.w, Math.min(crowd.h, at.y + at.h) - top); g.clip();
      g.translate(crowd.x, crowd.y + at.y);
      drawSweep(g, crowd.w, at.h, part);
      for (const [x, y, from, size] of SPARKS.slice(0, turn ? 2 : 4)) { // 光扫到哪，哪里闪一下
        const grown = Math.sin(Math.PI * Math.max(0, Math.min(1, (part - from) / 0.45)));
        if (grown > 0.02) drawTwinkle(g, x < 0 ? crowd.w + x : x, at.h * y, size * grown);
      }
    }, { y: crowd.y + at.y });
  }
  const PAPER = { name: ['起个昵称', '会和成绩一起给所有玩家看'], words: ['写获奖宣言', '前 10 名专属，所有玩家都能看到'] };
  // 起昵称、写获奖宣言。naming：{ kind: name | words, text, why: 没成功的原因, busy: 正在检查 }
  function drawNaming({ kind, text: name, why, busy }) {
    const { naming: r, type, unname, enroll } = layout;
    g.fillStyle = 'rgba(18,12,28,0.72)';
    g.fillRect(page.x, 0, page.w, H);
    panel(r, ['#4a3a6a', '#2a2040'], '#ffd87a', 30, 4);
    text(PAPER[kind][0], W / 2, r.y + 58, 48, '#fff3dc', 'center', 8);
    text(`${PAPER[kind][1]}，最多 ${platform.world.limit[kind]} 个字`, W / 2, r.y + 112, 27, '#e0d6f0');
    plate(type, 'rgba(14,8,22,0.6)', 18);
    text(name || '点这里输入', ...middle(type), 42, name ? '#ffffff' : '#9a8fb4');
    if (why) text(why, W / 2, type.y + type.h + 38, 29, '#ff9a86');
    plate(unname, 'rgba(255,255,255,0.13)', 22);
    text('取消', ...middle(unname), 36, '#efe8ff');
    panel(enroll, busy ? ['#8a7f9c', '#5c5470'] : ['#ffc84a', '#e08a1a'], '#fff0b0', 22, 4);
    text(busy ? '正在检查…' : '就用它', ...middle(enroll), 38, busy ? '#efe8ff' : '#4a2805');
  }
  // rank：{ tab: world | friends | mine, state: loading | ok | denied | failed }，全服榜还有别的，见 drawWorld。好友榜的内容由微信画在 list 这块地方
  function drawRank(rank, runs) {
    g.fillStyle = 'rgba(24,15,36,0.97)';
    g.fillRect(page.x, 0, page.w, H);
    const { list, tabs } = layout;
    text('排行榜', W / 2, tabs[0].y - 64, 66, '#ffdf6a', 'center', 10);
    if (tabs.length > 1) {
      for (const r of tabs) {
        const on = r.tab === rank.tab;
        plate(r, on ? '#ffc84a' : 'rgba(255,255,255,0.1)', 20);
        text(TAB[r.tab], ...middle(r), 32, on ? '#4a2805' : '#cfc4e6');
      }
    } else text('按偷到的金币排', W / 2, tabs[0].y + 26, 30, '#cfc4e6');
    if (rank.tab === 'world') drawWorld(rank);
    else if (rank.tab === 'friends') {
      (NOTICE[rank.state] || []).forEach((line, i) => text(line, W / 2, list.y + 90 + i * 48, 32, '#cfc4e6'));
      if (rank.state === 'denied') { panel(layout.grant, ['#ffc84a', '#e08a1a'], '#fff0b0', 22, 4); text('去允许', ...middle(layout.grant), 36, '#4a2805'); }
    } else if (!runs.length) text('还没有战绩，先去偷一局吧', W / 2, list.y + 90, 32, '#cfc4e6');
    else {
      const rows = runs.map((o) => ({ score: o.stolen, note: [...feat(o), o.at && day(o.at)].filter(Boolean).join(' · ') }));
      g.save();
      g.translate(list.x, list.y);
      drawRows(g, rows, { width: list.w, height: list.h, pitch: Math.min(PITCH, (list.h + 10) / 10) });
      g.restore();
    }
    const back = winner(rank) ? layout.back2 : layout.back;
    plate(back, 'rgba(255,255,255,0.14)', 24);
    text('返回', ...middle(back), 36, '#efe8ff');
    if (winner(rank)) { panel(layout.speak, ['#ffc84a', '#e08a1a'], '#fff0b0', 24, 4); text(rank.board.mine.words ? '改获奖宣言' : '写获奖宣言', ...middle(layout.speak), 38, '#4a2805'); }
    if (rank.naming) drawNaming(rank.naming);
  }

  // ---- 玩法说明 ----
  function helpIcon(icon, x, y, size) {
    const [kind, id] = icon.split(':');
    const r = size / 2;
    plate({ x: x - r, y: y - r, w: size, h: size }, { up: '#3d8a34', pop: '#c46a14', refresh: '#2a6fc0' }[kind] || 'rgba(255,255,255,0.13)', 18);
    if (kind === 'enemy') g.drawImage(scene.mugshot(id), x - r, y - r, size, size);
    if (kind === 'unit') g.drawImage(scene.portrait(id), x - r, y - r, size, size);
    if (kind === 'up') arrow(x, y, r / 17, '#ffffff');
    if (kind === 'pop') person(x, y, r * 0.8, '#ffffff');
    if (kind === 'refresh') swirl(x, y, r * 0.46, '#ffffff');
    if (kind === 'chest') drawArt(g, solid, 'chest', x, y, size * 0.92);
  }
  function drawHow({ how }) {
    how.forEach((r, i) => {
      const size = Math.min(92, r.h - 14);
      const { icon, title, text: words } = HOW[i];
      plate(r, 'rgba(255,255,255,0.07)', 20);
      helpIcon(icon, r.x + 14 + size / 2, r.y + r.h / 2, size);
      const x = r.x + 14 + size + 20;
      const lines = wrap(words, r.x + r.w - x - 12, 24);
      const top = r.y + r.h / 2 - (lines.length > 1 ? 34 : 18);
      text(title, x, top, 30, '#ffe08a', 'left');
      lines.forEach((line, n) => text(line, x, top + 35 + n * 30, 24, '#f2ecff', 'left'));
    });
  }
  // field：对局里点开时场上有哪些单位，用来标出凑了几种；从选难度进来就没有
  function drawSynergies({ heads, chips: list, detail }, tag, field) {
    wrap(SYNERGY_NOTE, layout.list.w, 25).forEach((line, i) => text(line, layout.list.x, layout.list.y + 16 + i * 33, 25, '#f2ecff', 'left'));
    for (const o of heads) text(o.name, o.x + 4, o.y, 24, '#b9aecb', 'left');
    const counts = countSynergies(field || []);
    const count = (id) => counts.find((o) => o.tag === id)?.count || 0;
    const inside = field?.flatMap((id) => UNITS[id].parents ?? [id]); // 隐藏卡顶替融合进去的那两张
    for (const r of list) {
      const def = SYNERGIES[r.tag];
      const on = r.tag === tag;
      plate(r, on ? 'rgba(255,240,190,0.95)' : 'rgba(255,255,255,0.09)', 16);
      plate({ x: r.x + r.w / 2 - 23, y: r.y + 9, w: 46, h: 46 }, def.color, 12);
      text(def.mark, r.x + r.w / 2, r.y + 34, 30, '#ffffff');
      text(def.name, r.x + r.w / 2, r.y + 74, 24, on ? '#3a2408' : '#f2ecff');
      if (count(r.tag)) { plate({ x: r.x + r.w - 34, y: r.y + 5, w: 29, h: 29 }, '#2f8a2c', 14); text(String(count(r.tag)), r.x + r.w - 19.5, r.y + 21, 21, '#ffffff'); }
    }
    const def = SYNERGIES[tag];
    const have = count(tag);
    const r = detail;
    panel(r, ['rgba(62,48,84,0.96)', 'rgba(38,28,54,0.96)'], def.color, 22, 4);
    text(def.name, r.x + 22, r.y + 32, 34, '#ffe08a', 'left', 5);
    text(field ? `场上现在有 ${have} 种` : `${GROUPS[0][1].includes(tag) ? '阵营' : '职业'}羁绊`, r.x + r.w - 20, r.y + 33, 24, have >= THRESHOLDS[0] ? '#9dff8a' : '#cfc4e6', 'right');
    THRESHOLDS.forEach((need, i) => {
      const line = { x: r.x + 16, y: r.y + 58 + i * 42, w: r.w - 32, h: 37 };
      const live = have >= need && !(have >= THRESHOLDS[i + 1]);
      plate(line, live ? 'rgba(86,170,70,0.5)' : 'rgba(255,255,255,0.07)', 10);
      text(`${need} 种`, line.x + 14, line.y + 20, 25, '#ffe08a', 'left');
      text(def.desc.replace('{v}', def.v[i]), line.x + 84, line.y + 20, 25, live ? '#ffffff' : '#e6dcf4', 'left');
    });
    const units = membersOf(tag);
    const top = r.y + 58 + 3 * 42 + 6;
    const size = Math.min(110, r.y + r.h - top - 40);
    const pitch = Math.min(124, (r.w - 24) / units.length);
    units.forEach((id, i) => {
      const x = r.x + r.w / 2 + (i - (units.length - 1) / 2) * pitch;
      const box = { x: x - size / 2, y: top, w: size, h: size };
      panel(box, CARD_BG[UNITS[id].rarity], null, 14, 2);
      g.drawImage(scene.portrait(id), box.x, box.y, size, size);
      const here = inside?.includes(id);
      if (here) { outline(box, 14); g.lineWidth = 4; g.strokeStyle = '#7dff6a'; g.stroke(); }
      text(UNITS[id].name, x, top + size + 19, 23, here ? '#9dff8a' : RARITY[UNITS[id].rarity].color);
    });
  }
  // 图鉴：没合成过的只写配方
  function drawBook({ book, about }, chosen = HIDDEN_IDS[0]) {
    wrap(HIDDEN_NOTE, layout.list.w, 25).slice(0, 2).forEach((line, i) => text(line, layout.list.x, layout.list.y + 16 + i * 33, 25, '#f2ecff', 'left'));
    const recipe = (id) => UNITS[id].parents.map((p) => UNITS[p].name);
    for (const r of book) {
      const got = found.includes(r.id);
      const on = r.id === chosen;
      plate(r, on ? 'rgba(236,178,255,0.3)' : 'rgba(255,255,255,0.08)', 16);
      if (on) { outline(r, 16); g.lineWidth = 3; g.strokeStyle = RARITY.hidden.color; g.stroke(); }
      const size = r.h - 14;
      const art = { x: r.x + 7, y: r.y + 7, w: size, h: size };
      panel(art, got ? CARD_BG.hidden : ['#4a4258', '#2c2638'], null, 14, 2);
      if (got) g.drawImage(scene.portrait(r.id), art.x, art.y, size, size); else text('？', ...middle(art), Math.round(size * 0.6), '#8d84a0');
      const x = art.x + size + 12;
      const width = r.x + r.w - 10 - x;
      fit(got ? UNITS[r.id].name : UNKNOWN, x, r.y + r.h * 0.34, 29, width, got ? RARITY.hidden.color : '#a99fc0');
      fit(recipe(r.id).join('＋'), x, r.y + r.h * 0.7, 23, width, '#ffb0a8');
    }
    const u = UNITS[chosen];
    const got = found.includes(chosen);
    const r = about;
    panel(r, ['rgba(62,48,84,0.96)', 'rgba(38,28,54,0.96)'], RARITY.hidden.color, 22, 4);
    text(got ? u.name : UNKNOWN, r.x + 20, r.y + 34, 34, RARITY.hidden.color, 'left', 5);
    text(got ? `占 ${u.pop} 人口，场上最多 ${u.limit} 张` : '还没合成过', r.x + r.w - 20, r.y + 35, 24, '#cfc4e6', 'right');
    const [x, width] = [r.x + 20, r.w - 40];
    if (!got) {
      fit(`先把「${recipe(chosen).join('」和「')}」都升到满级`, x, r.y + 84, 26, width, '#fff3dc');
      text('点其中一张，按「融合」，再点另一张', x, r.y + 122, 26, '#fff3dc', 'left');
      text('有什么技能，合成以后就知道了', x, r.y + 164, 24, '#b9aecb', 'left');
      return;
    }
    describeHidden(chosen).forEach((o, i) => skillLine(o, x, r.y + 78 + i * 38, width));
    text(`每打倒 1 个怪，主动技能伤害 +${GROW.each}%，这一局一直有效`, x, r.y + 156, 24, '#9dff8a', 'left');
    text(growNote(u.active), x, r.y + 188, 24, '#9dff8a', 'left');
  }
  function drawMonsters({ monsters }) {
    text(SPECIAL_NOTE, layout.list.x, layout.list.y + 16, 25, '#f2ecff', 'left');
    for (const r of monsters) {
      const def = SPECIALS[r.id];
      const size = Math.min(92, r.h - 6);
      plate(r, 'rgba(255,255,255,0.07)', 18);
      helpIcon(`enemy:${r.id}`, r.x + 10 + size / 2, r.y + r.h / 2, size);
      const x = r.x + 10 + size + 18;
      const y = r.y + r.h / 2;
      text(def.trait, x, y - 29, 28, def.color, 'left');
      text(ENEMIES[r.id].name, r.x + r.w - 16, y - 29, 23, '#b9aecb', 'right');
      text(def.desc, x, y + 2, 23, '#f2ecff', 'left');
      text(`对策：${def.tip}`, x, y + 32, 23, '#9dff8a', 'left');
    }
  }
  // help：{ page, tag: 羁绊页选中的, book: 隐藏卡页选中的, start: 新手第一次开局，看完就开始 }
  function drawHelp(help, field) {
    g.fillStyle = 'rgba(24,15,36,0.97)';
    g.fillRect(page.x, 0, page.w, H);
    const at = layout.guide;
    text('玩法说明', W / 2, at.tabs[0].y - 64, 62, '#ffdf6a', 'center', 10);
    at.tabs.forEach((r, i) => {
      const on = r.page === help.page;
      plate(r, on ? '#ffc84a' : 'rgba(255,255,255,0.1)', 20);
      text(PAGES[i][1], ...middle(r), 32, on ? '#4a2805' : '#cfc4e6');
    });
    if (help.page === 'play') drawHow(at); else if (help.page === 'synergy') drawSynergies(at, help.tag, field); else if (help.page === 'hidden') drawBook(at, help.book); else drawMonsters(at);
    if (help.start) { panel(layout.back, ['#ffc84a', '#e08a1a'], '#fff0b0', 24, 4); text('知道了，开始', ...middle(layout.back), 38, '#4a2805'); return; }
    plate(layout.back, 'rgba(255,255,255,0.14)', 24);
    text('返回', ...middle(layout.back), 36, '#efe8ff');
  }

  // ---- 选难度 ----
  const MODE_LOOK = {
    easy: { colors: ['rgba(62,150,96,0.95)', 'rgba(22,70,58,0.96)'], edge: '#b8f0a8', face: 'grunt', line: '新手从这里开始' },
    hard: { colors: ['rgba(178,56,64,0.95)', 'rgba(74,18,44,0.96)'], edge: '#ffb49a', face: 'warlord', line: '怪更厚，特性多' },
    hell: { colors: ['rgba(122,50,158,0.96)', 'rgba(38,12,58,0.97)'], edge: '#ff9d5c', face: 'boss', line: '看你能守到第几波' },
  };
  // 选地图：两边的箭头换一张，背后的画面跟着换
  function drawPlace(r, map) {
    const ids = Object.keys(MAPS);
    const at = ids.indexOf(map);
    plate(r, 'rgba(18,12,28,0.66)', 26);
    text(MAPS[map].name, r.x + r.w / 2, r.y + 36, 38, '#ffe9a0', 'center', 7);
    text(MAPS[map].desc, r.x + r.w / 2, r.y + 70, 22, '#f0e6ff');
    ids.forEach((_, i) => { g.beginPath(); g.arc(r.x + r.w / 2 + (i - (ids.length - 1) / 2) * 20, r.y + r.h - 1, i === at ? 6 : 4, 0, Math.PI * 2); g.fillStyle = i === at ? '#ffd84a' : 'rgba(255,255,255,0.55)'; g.fill(); });
    for (const [b, d] of [[sideOf(r, -1), -1], [sideOf(r, 1), 1]]) {
      panel(b, ['#ffc84a', '#e08a1a'], '#fff0b0', 24, 4);
      const [x, y] = middle(b);
      g.beginPath(); g.moveTo(x - 10 * d, y - 19); g.lineTo(x + 13 * d, y); g.lineTo(x - 10 * d, y + 19);
      g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#4a2805'; g.stroke();
    }
  }
  const sideOf = (r, d) => ({ x: d < 0 ? r.x - 92 : r.x + r.w + 12, y: r.y + 8, w: 80, h: 80 });

  // 首页：上一局没打完，一个大按钮接着打
  const halfLine = (half) => `${modeTitle(half.mode)} · 第 ${half.wave} 波 · 已偷 ${short(half.stolen)} 金币`;
  function drawGoOn(r, half) {
    plate({ ...r, y: r.y + 7 }, 'rgba(10,6,16,0.5)', 28);
    panel(r, ['#ffd65a', '#e8861a'], '#fff6c8', 28, 5);
    const [x, y] = [r.x + 66, r.y + r.h / 2];
    g.beginPath(); g.arc(x, y, 38, 0, Math.PI * 2); g.fillStyle = '#4a2805'; g.fill();
    g.beginPath(); g.moveTo(x - 11, y - 19); g.lineTo(x + 20, y); g.lineTo(x - 11, y + 19); g.closePath(); g.fillStyle = '#ffd65a'; g.fill();
    text('继续上一局', r.x + 126, r.y + 42, 44, '#4a2805', 'left');
    text(halfLine(half), r.x + 126, r.y + 86, 27, '#6a3a08', 'left');
  }
  // 上一局还没打完就点了难度：先问一句，免得误点丢了进度
  function drawAsk(half) {
    g.fillStyle = 'rgba(18,12,28,0.72)';
    g.fillRect(page.x, 0, page.w, H);
    const r = layout.ask;
    panel(r, ['#4a3a6a', '#2a2040'], '#ffd87a', 30, 4);
    text('上一局还没打完', W / 2, r.y + 62, 50, '#fff3dc', 'center', 8);
    text(halfLine(half), W / 2, r.y + 124, 29, '#ffe27a');
    text('开新的一局，它就到这里结算，成绩记进排行榜', W / 2, r.y + 176, 26, '#e0d6f0');
    panel(layout.stay, ['#ffc84a', '#e08a1a'], '#fff0b0', 22, 4);
    text('继续上一局', ...middle(layout.stay), 38, '#4a2805');
    plate(layout.fresh, 'rgba(255,255,255,0.13)', 22);
    text('结算它，开新的一局', ...middle(layout.fresh), 32, '#ffd0c0');
  }
  // 倒数：3、2、1，数完接着打
  function drawCount(n, y) {
    const x = W / 2;
    g.beginPath(); g.arc(x, y, COUNT / 2 - 14, 0, Math.PI * 2); g.fillStyle = 'rgba(20,12,30,0.72)'; g.fill();
    g.lineWidth = 7; g.strokeStyle = '#ffd84a'; g.stroke();
    text(String(n), x, y + 6, 136, '#ffe9a0', 'center', 12);
  }

  function drawMenu(records, map, half) {
    solid();
    const f = g.createLinearGradient(0, 0, 0, H);
    for (const [q, a] of [[0, 0.78], [0.27, 0.3], [0.4, 0.05], [0.58, 0.1], [0.72, 0.7], [1, 0.9]]) f.addColorStop(q, `rgba(24,14,38,${a})`);
    g.fillStyle = f;
    g.fillRect(page.x, 0, page.w, H);
    const y = layout.titleY;
    solid();
    const shine = g.createLinearGradient(0, y - 60, 0, y + 60);
    for (const [q, c] of [[0, '#fff6b8'], [0.5, '#ffcf3a'], [1, '#f08a1a']]) shine.addColorStop(q, c);
    text(platform.title, W / 2, y + 7, 122, 'rgba(20,8,30,0.6)', 'center', 26);
    text(platform.title, W / 2, y, 122, shine, 'center', 20);
    text('智取怪物金币，守住宝库', W / 2, y + 96, 32, '#ffe9c8', 'center', 7);
    if (!inline) { rankButton(layout.rankAtMenu, SHADE); helpButton(layout.helpAtMenu, SHADE); }
    if (half) drawGoOn(layout.goon, half);
    if (Object.keys(MAPS).length > 1) drawPlace(layout.place, map);
    text('选个难度开始', 26, layout.modes[0].y - 46, 34, '#fff3dc', 'left', 6);
    for (const r of layout.modes) {
      const mode = MODES[r.mode];
      const look = MODE_LOOK[r.mode];
      const best = records[r.mode];
      panel(r, look.colors, look.edge, 26, 4);
      const x = r.x + r.w / 2;
      g.drawImage(scene.mugshot(look.face), x - 66, r.y + 2, 132, 132);
      text(mode.endless ? modeTitle(r.mode) : mode.name, x, r.y + 152, mode.endless ? 46 : 50, '#ffffff', 'center', 8);
      text(mode.endless ? '不限波数' : `${mode.waves.length} 波`, x, r.y + 200, 34, '#ffe9a0', 'center', 6);
      text(look.line, x, r.y + 239, 25, 'rgba(255,255,255,0.85)');
      const bar = { x: r.x + 14, y: r.y + r.h - 64, w: r.w - 28, h: 50 };
      plate(bar, 'rgba(14,8,22,0.45)', 14);
      text(best.wins && !mode.endless ? `已通关 ${best.wins} 次` : best.wave ? `最远第 ${best.wave} 波` : '还没玩过', ...middle(bar), 26, best.wins || (mode.endless && best.wave) ? '#ffe27a' : '#e6dcf4');
    }
    if (layout.advice) ADVICE.forEach((line, i) => text(line, W / 2, layout.advice + i * 30, 22, 'rgba(255,255,255,0.78)'));
  }

  // ---- 暂停 ----
  // 无尽模式、场上有单位才能冲关。inline 的平台没有这个
  const canRush = (s) => !inline && !!MODES[s.mode].endless && s.towers.some(Boolean);
  const haltsOf = (s) => layout.halts[+canRush(s)];
  function drawPause(s, muted, music, leaving, away, daring) {
    if (inline) { drawPauseInline(s, leaving); return; }
    const at = haltsOf(s);
    g.fillStyle = 'rgba(18,12,28,0.72)';
    g.fillRect(page.x, 0, page.w, H);
    text(away ? '已自动暂停' : '暂停', W / 2, at.resume.y - 96, 72, '#fff3dc', 'center', 10);
    text(`${away ? '进度存好了 · ' : ''}${modeTitle(s.mode)} · 第 ${MODES[s.mode].endless ? s.wave : `${s.wave}/${lastWaveOf(s.mode)}`} 波`, W / 2, at.resume.y - 36, 28, '#cfc4e6');
    panel(at.resume, ['#ffc84a', '#e08a1a'], '#fff0b0', 22, 4);
    text('继续', ...middle(at.resume), 38, '#4a2805');
    if (at.rush) {
      const [x, y] = middle(at.rush);
      panel(at.rush, daring ? ['#ff7a4a', '#c0301e'] : ['#a45cf4', '#5a22b4'], daring ? '#ffd8b0' : '#e8c8ff', 22, 4);
      text(daring ? '再点一次，开始冲关' : '以当前阵容冲关', x, y - 15, 33, '#ffffff');
      text(daring ? '中途可以停下，停在哪波算哪波' : '宝箱随机拿，一直打到守不住', x, y + 21, 22, daring ? '#ffe9d8' : '#ecd8ff');
    }
    for (const [r, label, on, icon] of [[at.sound, '音效', !muted, speaker], [at.music, '音乐', music, notes]]) {
      if (!r) continue;
      plate(r, 'rgba(255,255,255,0.13)', 22);
      drawSwitch(r, on, icon);
      text(label, r.x + 86, r.y + r.h / 2 + 2, 33, '#ffffff', 'left');
      text(on ? '开' : '关', r.x + r.w - 32, r.y + r.h / 2 + 2, 33, on ? '#9dff8a' : '#ff9a86', 'right');
    }
    helpButton(at.help, 'rgba(255,255,255,0.13)', 46, 40);
    plate(at.quit, leaving ? 'rgba(170,46,40,0.85)' : 'rgba(255,255,255,0.13)', 22);
    text(quitWords(s, leaving), ...middle(at.quit), 33, '#ffd0c0');
  }
  const quitWords = (s, leaving) => (leaving ? '再点一次，结束这局' : MODES[s.mode].endless && s.wave ? '结束并结算' : platform.saveRun && s.wave ? '存档，回首页' : '重新选难度');
  // 不压暗画面，两个按钮直接画在地图上
  function drawPauseInline(s, leaving) {
    const at = haltsOf(s);
    for (const [r, colors, words, color] of [[at.resume, ['#ffc84a', '#e08a1a'], '继续', '#4a2805'], [at.quit, leaving ? ['#d2503c', '#8a2420'] : ['#6a5a8c', '#40345c'], quitWords(s, leaving), '#ffffff']]) {
      plate({ ...r, y: r.y + 6 }, 'rgba(10,6,16,0.5)', 22);
      panel(r, colors, '#fff0b0', 22, 4);
      text(words, ...middle(r), 38, color);
    }
  }

  return {
    resize,
    tips,
    // half：上一局没打完的状态，首页显示“继续上一局”；asking：想开新局，先问它怎么办；away：是切出去才暂停的；ready：倒数还剩几秒
    // ui：{ screen: menu | ask | play | pause | rush | rank | help, focus: { slot, card, pad, moving: 正给选中的单位挑新位置, fusing: 正挑和它融合的另一张, tag, special, odds, over }, drag: 手指位置, grow, clock, message: { text, sub, warn, need, lack, at } 地图中间的提示（inline 时写在顶栏下面那一条里）, dealt: 换过一手卡之后过了几秒, banner, records, runs, rank, help, speed, muted, music, chart: 伤害面板展开还是收起，不传就展开, reveal: 结算画面的出场进度, record: 这一局刷新了最高纪录, far: 无尽模式比以前守得都久, leaving: 点过一次“结束并结算”, daring: 点过一次“以当前阵容冲关”, dash: 冲关的情况，见 rush.js，结算画面也用, known: 合成过的隐藏卡, seat: 结算画面排行榜按钮上的字 }
    draw(game, { screen, focus, drag, grow, clock = 0, message, dealt = 1, banner, records, runs, rank, help, speed, muted, music, chart = true, reveal = 1, record = false, far = false, leaving = false, known = [], half = null, asking = null, away = false, ready = 0, daring = false, dash = null, seat, offered = 9, taken = null }) {
      const s = game.state;
      found = known;
      waiting = !!half;
      const menu = ['menu', 'ask', 'rank', 'help'].includes(screen); // 都不显示对局里的东西
      const over = s.phase === 'won' || s.phase === 'lost';
      const relic = s.phase === 'relic';
      const { pads } = MAPS[s.map];
      const rushing = screen === 'rush';
      const field = !menu && !over && !rushing; // 正在打：顶栏、底栏都在
      const live = field && screen !== 'pause'; // 没暂停：说明、横幅、按钮才出现
      const next = field ? nextSpecial(s) : null;
      const levels = s.towers.map((t) => t && t.type + t.level);

      // 金币跳得很勤，隔几帧画一次就够
      const top = field ? JSON.stringify([s.lives, s.wave, Math.ceil(s.waveTimer), bossLife(s), s.synergies, next, focus.tag, focus.special, speed, screen === 'pause', message?.need === 'gold']) : null;
      goldAt += 1;
      if (top === null || goldAt >= GOLD_EVERY || !layers.keyOf('top')?.endsWith(top)) {
        goldAt = 0;
        paint('top', top && `${s.gold}|${top}`, () => { drawTop(s, message?.need === 'gold'); drawRow(s, focus, speed); drawPauseButton(screen === 'pause' && inline); });
      }
      const rich = (cost) => cost !== null && s.gold >= cost;
      paint('bottom', field ? JSON.stringify([s.hand, s.hand.map((id) => rich(UNITS[id].cost)), levels, s.synergies, s.popCap, focus.slot]) : null, () => s.hand.forEach((_, i) => drawCard(game, i, focus)));
      if (field) put('bottom', pop(Math.min(1, dealt / 0.3)), layout.deck.x, layout.deck.y); // 换了一手卡，让它们弹一下
      if (damage.of !== s) lit = {}; // 换了一局
      const on = field && s.phase === 'play' ? calls(game) : {};
      paint('pop', field ? JSON.stringify([game.popUsed(), s.popCap, game.popPrice(), rich(game.popPrice()), on.pop]) : null, () => drawPop(game, on.pop));
      paint('refresh', field ? JSON.stringify([game.refreshPrice(), rich(game.refreshPrice()), s.freeRefreshes, s.refreshes, game.odds(), on.refresh]) : null, () => drawRefresh(game, on.refresh));
      paint('chest', field ? JSON.stringify([game.chestPrice(), rich(game.chestPrice())]) : null, () => drawChest(game));
      if (field) { beat('pop', on.pop, message?.need === 'pop' && rich(game.popPrice()), clock); beat('refresh', on.refresh, false, clock); }
      const any = focus.card || focus.pad !== null || focus.tag || focus.special || focus.odds;
      const stats = focus.pad !== null && s.towers[focus.pad]?.s;
      paint('info', live && any && !focus.fusing && !(inline && relic) ? JSON.stringify([focus, levels, s.synergies, s.popCap, s.wave, focus.special && next, stats && [Math.round(stats.atk), stats.haste.toFixed(2), stats.range], s.towers[focus.pad]?.kills]) : null, () => drawInfo(game, focus));
      damage.at += 1;
      if (damage.of !== s || damage.at >= DAMAGE_EVERY) damage = { ...damage, of: s, at: 0, rows: field ? damageRows(s, damageLimit(s.map)) : [] };
      const showDamage = live && !relic && (inline || !banner) && damage.rows.length > 0; // 横幅出来时让开
      const open = chart;
      damage.tap = showDamage ? { ...damageBox(damage.rows, open), open } : null; // 展开时点面板哪里都能收起
      paint('damage', showDamage ? JSON.stringify([open, open && damage.rows.map((o) => [o.name, short(o.amount)])]) : null, () => drawDamage(damage.rows, open));
      if (inline) {
        const say = field ? stripOf(game, { message, banner, stopped: screen === 'pause' }) : null;
        paint('strip', say && JSON.stringify([say, focus.special]), () => drawStrip(say, focus));
        const past = message?.warn ? clock - message.at : 1;
        if (say) move('strip', { x: layout.strip.x - 4 + Math.sin(past * 45) * 10 * Math.max(0, 1 - past / 0.45) }); // 没成功就晃一下
      } else paint('banner', live && !relic && banner ? banner.text : null, () => drawBanner(banner));
      const chosen = focus.pad !== null && s.towers[focus.pad];
      if (live && !relic && chosen && !focus.moving && !focus.fusing) {
        placeBubble(game, focus);
        const cost = game.upgradePrice(focus.pad);
        paint('bubble', JSON.stringify([focus.pad, levels[focus.pad], cost, rich(cost), game.moveWait(focus.pad), game.sellPrice(focus.pad), partnersOf(s.towers, focus.pad).length, isHidden(chosen.type) && chosen.kills]), () => drawBubble(game, focus), { x: bubble.up.x - 12, y: bubble.up.y - 10 });
        put('bubble', grow, bubble.x, bubble.y); // 弹出来的过程只缩放，不重画
      } else { bubble = null; paint('bubble', null); }
      const held = focus.card ? [focus.card, 0] : focus.moving && chosen && [chosen.type, chosen.level]; // 手里拖着的卡或单位
      if (live && drag && held) {
        const p = toDesign(drag);
        const foot = focus.over === null ? { x: p.x, y: p.y - 30 } : spot(pads[focus.over][0], 0.1, pads[focus.over][1]); // 到了石台上就吸过去
        const at = { x: foot.x - GHOST / 2, y: foot.y - GHOST * 0.94 };
        paint('ghost', held.join(':'), () => g.drawImage(scene.portrait(...held), at.x, at.y, GHOST, GHOST), at);
        move('ghost', at, 0.92, foot.x, foot.y);
      } else paint('ghost', null);
      const note = !inline && live && !relic && !drag && message;
      if (note) {
        const lane = spot(0, 0, MAPS[s.map].talk).y; // 写在两排石台之间的路上
        const button = bubble ? bubble.y - BUBBLE.h / 2 : -999;
        const y = Math.abs(button - lane) < 112 ? button - 112 : lane; // 撞上单位头顶的按钮，就挪到按钮上面
        const past = clock - (note.at ?? -9);
        const sub = note.sub ?? wayOut(game, note);
        const at = { x: (W - TOAST.w) / 2, y: y - TOAST.h / 2 };
        paint('toast', JSON.stringify([note.text, sub, note.warn, Math.round(y)]), () => drawToast(note.text, sub, note.warn, y), at);
        const shake = note.warn ? Math.sin(past * 45) * 12 * Math.max(0, 1 - past / 0.45) : 0;
        move('toast', { ...at, x: at.x + shake }, pop(Math.min(1, past / 0.22)), W / 2, y);
      } else if (!inline) paint('toast', null);
      const onField = help?.from === 'pause' ? s.towers.filter(Boolean).map((t) => t.type) : null; // 从对局里点开的说明
      const stage = screen === 'rank' ? [rank, runs] : screen === 'help' ? [help, onField, found.length] : menu ? [records, s.map, half && [half.mode, half.wave, half.stolen], asking] : over ? [s.phase, s.stolen, game.popUsed(), reveal, far, seat, dash?.from] : rushing ? [] : screen === 'pause' ? [muted, music, leaving, away, daring, s.wave, relic] : relic ? [s.relicRerolls] : null;
      paint('stage', stage && JSON.stringify([screen, stage]), () => {
        if (screen === 'rank') drawRank(rank, runs);
        else if (screen === 'help') drawHelp(help, onField);
        else if (menu) { drawMenu(records, s.map, half); if (asking) drawAsk(half); }
        else if (over) drawEnd(game, records[s.mode], reveal, record, far, seat, dash);
        else if (rushing) drawRushBack({ ...tools(), rays, page, H, at: layout.rush });
        else if (screen === 'pause') drawPause(s, muted, music, leaving, away, daring);
        else if (relic) drawRelics(s);
      });
      dealRelics(s, live && relic, offered, live ? taken : null, clock);
      if (!inline) paint('rush', rushing ? String(clock) : null, () => drawRushFront({ ...tools(), at: layout.rush }, s, dash, clock));
      if (platform.world) shine(screen === 'rank' && !rank.naming && rank.tab === 'world' && rank.state === 'ok' ? rank : null, clock);
      if (layout.count) {
        const n = live && !relic ? Math.ceil(ready) : 0;
        const under = n && spot(0, 0, MAPS[s.map].talk).y + TOAST.h / 2 + 14; // 让开中间的提示条
        const y = under + COUNT > layout.pop.y - 8 ? under - TOAST.h - 28 - COUNT / 2 : under + COUNT / 2;
        paint('count', n ? `${n}:${Math.round(y)}` : null, () => drawCount(n, y), { x: (W - COUNT) / 2, y: y - COUNT / 2 });
        if (n) put('count', pop(Math.min(1, (n - ready) / 0.25)), W / 2, y); // 每个数弹一下
      }
      scene.label(live && !relic ? unitLabels(game, focus) : []);
    },
    shining: () => glowing, // 流光正在扫，这时画面要跟得上
    dispose() { layers.clear(); plates.clear(); },
    aim: (game, focus) => (inline && game.state.phase === 'relic' ? { ...focus, pad: null, card: null } : focus), // 开宝箱时没有压暗，射程圈先收起来
    // 好友榜画在屏幕的哪一块（逻辑像素），scale 是设计尺寸到逻辑像素的倍数
    listArea: () => ({ x: layout.list.x * k, y: layout.list.y * k, w: layout.list.w * k, h: layout.list.h * k, scale: k }),
    // 全服榜往上推 dy（逻辑像素）以后，滚到哪里
    slide: ({ board, offset = 0 }, dy) => Math.max(0, Math.min(scrollLimit(worldRows(board), layout.crowd.h), offset + dy / k)),
    // 离手指最近的石台，太远就是 null
    padAt(point, state, reach = 76) {
      const { x, y } = toDesign(point);
      let best = null;
      MAPS[state.map].pads.forEach(([px, pz], index) => {
        const p = spot(px, state.towers[index] ? 0.5 : 0.2, pz);
        const d = Math.hypot(p.x - x, (p.y - y) * 0.85);
        if (d < reach && (!best || d < best.d)) best = { index, d };
      });
      return best && best.index;
    },
    // 点到了什么：{ kind, index }
    pick(point, state, screen, focus, rank, help) {
      const { x, y } = toDesign(point);
      const near = (r, d = 0) => { // d：画得小的按钮，四周多算一点
        if (!r) return false;
        const [dx, dy] = inline ? [Math.max(0, (88 - r.w) / 2), Math.max(0, (88 - r.h) / 2)] : [d, d];
        return inside({ x: r.x - dx, y: r.y - dy, w: r.w + dx * 2, h: r.h + dy * 2 }, x, y);
      };
      const pauseAt = (s) => { const at = haltsOf(s); const kind = Object.keys(at).find((q) => near(at[q])); return kind ? { kind } : null; };
      const first = (...kinds) => { const kind = kinds.find((q) => near(layout[q])); return kind ? { kind } : null; };
      if (screen === 'rank') {
        if (rank?.naming) return first('type', 'enroll', 'unname');
        const r = boards.length > 1 && layout.tabs.find((o) => near(o));
        if (r) return { kind: 'tab', tab: r.tab };
        const field = rank?.tab === 'world' && layout.fields.find((o) => near(o, 4));
        if (field) return { kind: 'field', map: field.map };
        if (winner(rank)) { if (near(layout.speak)) return { kind: 'speak' }; if (near(layout.back2)) return { kind: 'back' }; }
        if (rank?.tab === 'friends' && rank.state === 'denied' && near(layout.grant, 6)) return { kind: 'grant' };
        if (rank?.tab === 'world' && rank.state === 'failed' && near(layout.grant, 6)) return { kind: 'tab', tab: 'world' };
        if (rank?.tab === 'world' && rank.state === 'ok' && (rank.board.mine ? near(layout.rename, 4) : rank.can && near(layout.own))) return { kind: 'join' };
        return !winner(rank) && near(layout.back, 8) ? { kind: 'back' } : null;
      }
      if (screen === 'help') {
        const r = layout.guide.tabs.find((o) => near(o));
        if (r) return { kind: 'page', page: r.page };
        const chip = help?.page === 'synergy' && layout.guide.chips.find((o) => near(o, 3));
        if (chip) return { kind: 'look', tag: chip.tag };
        const cell = help?.page === 'hidden' && layout.guide.book.find((o) => near(o, 3));
        if (cell) return { kind: 'book', id: cell.id };
        return near(layout.back, 8) ? { kind: 'back' } : null;
      }
      if (screen === 'ask') return near(layout.stay, 4) ? { kind: 'goon' } : near(layout.fresh, 4) ? { kind: 'fresh' } : near(layout.ask) ? null : { kind: 'cancel' };
      if (screen === 'menu') {
        if (waiting && near(layout.goon)) return { kind: 'goon' };
        if (near(layout.helpAtMenu, 6)) return { kind: 'help' };
        const step = Object.keys(MAPS).length > 1 && [-1, 1].find((d) => near(sideOf(layout.place, d), 6));
        if (step) return { kind: 'place', step };
        if (near(layout.rankAtMenu, 6)) return { kind: 'rank' };
        const r = layout.modes.find((o) => near(o));
        return r ? { kind: 'mode', mode: r.mode } : null;
      }
      if (state.phase === 'won' || state.phase === 'lost') {
        const at = endLayout(state);
        const p = { x: W / 2 + (x - W / 2) / at.scale, y: at.top + (y - at.top) / at.scale };
        const kind = ['again', 'menu', 'rank'].find((q) => at[q] && inside(at[q], p.x, p.y));
        return kind ? { kind } : null;
      }
      if (screen === 'rush') return near(layout.rush.halt, 8) ? { kind: 'halt' } : null;
      if (screen === 'pause') return inline && near(layout.pause) ? { kind: 'resume' } : pauseAt(state);
      if (state.phase === 'play' && near(layout.speed, 4)) return { kind: 'speed' };
      if (near(layout.pause, 9)) return { kind: 'pause' };
      if (state.phase === 'relic') {
        if (dealing) return null; // 打得正快时跳出来，手指收不住会误选，翻开了才能点
        if (state.relicRerolls && near(layout.reroll, 6)) return { kind: 'reroll' };
        const index = state.relicOffer.findIndex((_, i) => near(layout.relics[i]));
        return index >= 0 ? { kind: 'relic', index } : null;
      }
      if (focus.pad !== null && bubble) {
        if (near(bubble.up, 4)) return { kind: isRipe(state.towers[focus.pad]) ? 'fuse' : 'upgrade' };
        if (near(bubble.move, 4)) return { kind: 'move' };
        if (near(bubble.sell, 4)) return { kind: 'sell' };
      }
      if (near(damage.tap, 5)) return { kind: 'chart', open: damage.tap.open };
      const card = layout.cards.findIndex((r) => near(r));
      if (card >= 0) return { kind: 'card', index: card };
      const chip = chips.find((r) => near(r, 5));
      if (chip) return { kind: 'tag', tag: chip.tag };
      if (near(layout.special, 4) && nextSpecial(state)) return { kind: 'special' };
      const button = first('pop', 'refresh', 'chest') || (near(layout.wave, 4) ? { kind: 'odds' } : null);
      if (button) return button;
      const index = this.padAt(point, state);
      return index === null ? null : { kind: 'pad', index };
    },
  };
}
