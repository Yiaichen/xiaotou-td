// 每个音效的音量，以及游戏里什么事件放什么声音。音频文件在 assets/audio，做法见 tools/sounds/recipes.mjs。
import { HONOR, UNITS, isHidden } from './core/units.js';

// 名字：[音量, 两次之间至少隔几毫秒, 重要程度]
// 重要程度：0 普通攻击，1 爆炸、金币、怪物倒下，2 技能、界面、局势。同时响的声音太多时先舍掉小的
export const SOUNDS = {
  tap: [0.5, 40, 2], no: [0.5, 120, 2],
  'build-white': [0.75, 60, 2], 'build-blue': [0.78, 60, 2], 'build-gold': [0.85, 60, 2], 'build-red': [0.95, 60, 2],
  upgrade: [0.7, 60, 2], 'upgrade-top': [0.85, 200, 2], 'upgrade-saint': [0.95, 200, 2], fuse: [1, 500, 2], sell: [0.6, 60, 2], refresh: [0.6, 60, 2], pop: [0.6, 60, 2], synergy: [0.75, 300, 2],
  steal: [0.3, 70, 1], 'steal-twice': [0.42, 90, 1],

  'fire-dagger': [0.2, 90, 0], 'fire-arrow': [0.26, 90, 0], 'fire-gem': [0.22, 100, 0], 'fire-coin': [0.22, 100, 0],
  'fire-slash': [0.26, 90, 0], 'fire-holy': [0.22, 130, 0],
  'fire-snow': [0.26, 110, 0], 'fire-ice': [0.22, 110, 0], 'fire-bottle': [0.24, 110, 0], 'fire-fire': [0.28, 110, 0],
  'fire-zap': [0.24, 100, 0], 'fire-venom': [0.26, 120, 0], 'fire-petal': [0.22, 220, 0],
  'fire-thorn': [0.28, 140, 0],
  'hit-blade': [0.2, 80, 0], 'hit-arrow': [0.2, 80, 0], 'hit-magic': [0.18, 100, 0], 'hit-ice': [0.18, 90, 0],
  'hit-zap': [0.16, 90, 0], 'hit-coin': [0.2, 90, 0],

  'die-grunt': [0.3, 90, 1], 'die-imp': [0.24, 100, 1], 'die-wolf': [0.3, 100, 1], 'die-knight': [0.34, 110, 1], 'die-ogre': [0.45, 140, 1],
  'blast-big': [0.68, 110, 1], 'blast-fire': [0.38, 110, 1], 'blast-glass': [0.36, 120, 1],
  'blast-snow': [0.32, 110, 1], 'blast-ice': [0.38, 120, 1], 'blast-thorn': [0.42, 120, 1],
  chain: [0.36, 120, 1], strike: [0.45, 110, 1], spin: [0.32, 120, 0], crit: [0.26, 160, 1], burst: [0.42, 130, 1], flash: [0.46, 160, 1],
  'line-arrow': [0.36, 120, 1],

  dodge: [0.2, 130, 0], block: [0.22, 110, 0], 'shield-break': [0.46, 130, 1], split: [0.42, 130, 1],
  'die-shade': [0.34, 110, 1], 'die-shell': [0.36, 110, 1], 'die-hare': [0.26, 100, 1], 'die-boar': [0.5, 140, 1], 'die-treant': [0.4, 120, 1],
  'die-crystal': [0.4, 120, 1], 'die-slime': [0.34, 110, 1], 'die-slimelet': [0.26, 90, 1], 'die-bull': [0.44, 130, 1],

  wave: [0.75, 500, 2], special: [0.85, 500, 2], 'boss-warlord': [0.85, 500, 2], 'boss-boss': [1, 500, 2], 'die-warlord': [0.85, 200, 2], 'die-boss': [1, 500, 2],
  leak: [0.8, 260, 2], 'relic-offer': [0.75, 500, 2], relic: [0.75, 200, 2], win: [0.95, 500, 2], lose: [0.9, 500, 2],

  'cast-fanKnives': [0.6, 200, 2], 'cast-judge': [0.8, 200, 2],
  'cast-frostNova': [0.62, 200, 2], 'cast-breath': [0.72, 200, 2],
  'cast-flameSpray': [0.65, 200, 2], 'cast-meteors': [0.72, 200, 2], 'cast-stormTotem': [0.68, 200, 2],
  'cast-thunder': [0.85, 200, 2], 'cast-bramble': [0.72, 200, 2],

  // 隐藏卡
  'fire-lance': [0.28, 100, 0], 'fire-claw': [0.3, 110, 0], 'fire-sun': [0.28, 110, 0], 'fire-gale': [0.26, 110, 0],
  'fire-rime': [0.26, 110, 0], 'fire-star': [0.24, 110, 0], 'fire-lava': [0.3, 120, 0], 'fire-seed': [0.26, 100, 0],
  'blast-star': [0.4, 90, 1], 'blast-zap': [0.36, 100, 1],
  charge: [0.6, 160, 1], blink: [0.42, 80, 1], trample: [0.4, 110, 1],
  grow: [0.8, 300, 2], 'fuse-start': [0.75, 300, 2], 'fuse-hidden': [1, 500, 2],
  'cast-dragoon': [0.7, 200, 2], 'cast-sunfall': [0.75, 200, 2], 'cast-blink': [0.7, 200, 2], 'cast-stampede': [0.78, 200, 2], 'cast-twinbreath': [0.74, 200, 2],
  'cast-blizzard': [0.74, 200, 2], 'cast-icethorns': [0.7, 200, 2], 'cast-starstorm': [0.72, 200, 2], 'cast-volcano': [0.76, 200, 2], 'cast-vinebind': [0.72, 200, 2],
  'fuse-honor': [1, 500, 2], // 盗亦有道
};

// 背景音乐：volume 平时音量，calm 结算时的音量；从第 from 秒起，每 length 秒循环一次（和 tools/sounds/music.mjs 对应）
export const MUSIC = { file: 'music', volume: 0.26, calm: 0.1, from: 0.25, length: 64 };

const HIT = {
  dagger: 'blade', slash: 'blade', arrow: 'arrow', ice: 'ice', zap: 'zap', coin: 'coin', gem: 'coin', seed: 'zap',
};
const BLAST = {
  bottle: 'glass', meteor: 'big',
  lance: 'ice', claw: 'thorn', sun: 'fire', gale: 'ice', rime: 'ice', lava: 'fire', starfall: 'star', sunfall: 'big',
};
const PITCH = [0, 2, 4, 7, 9, 12, 14, 16]; // 五声音阶，连续偷钱时一级一级往上走
const step = (n) => 2 ** (n / 12);
const treat = (best) => (best === 4 ? [{ name: 'fuse-honor', delay: 0.6 }] : best === 3 ? [{ name: 'synergy', rate: step(5), delay: 0.6 }] : []); // 宝箱翻出金卡、红卡
const vary = (depth) => 1 + (Math.random() - 0.5) * depth; // 每次音高差一点，连着响不呆板

// 返回 (事件, 当前秒数) => [{ name, rate, delay }]。每个事件类型都要列出来，不出声的写空数组
export function createCues() {
  let combo = 0;
  let lastSteal = -9;
  const QUIET = () => [];
  const MAP = {
    fire: (e) => (e.look === 'none' ? [] : [{ name: `fire-${e.look}`, rate: vary(0.14) }]), // none：由 line、spin 等事件出声
    hit: (e) => [{ name: `hit-${HIT[e.look] || 'magic'}`, rate: vary(0.14) }],
    blast: (e) => [{ name: `blast-${BLAST[e.look] || e.look}`, rate: vary(0.12) }],
    chain: () => [{ name: 'chain', rate: vary(0.16) }],
    spin: () => [{ name: 'spin', rate: vary(0.1) }],
    burst: (e) => [{ name: e.look === 'flash' ? 'flash' : 'burst', rate: vary(0.08) }],
    line: (e) => (e.look === 'arrow' ? [{ name: 'line-arrow' }] : []), // 吐息的声音在 cast 里
    pillar: (e) => (e.look === 'zap' ? [{ name: 'strike', rate: vary(0.2) }] : []),
    nova: QUIET, // 冰霜新星的声音在 cast 里
    crit: () => [{ name: 'crit', rate: vary(0.12) }],
    cast: (e) => [{ name: `cast-${UNITS[e.unit].skill.id}` }],

    steal(e, time) {
      combo = time - lastSteal < 1.4 ? Math.min(PITCH.length - 1, combo + 1) : 0;
      lastSteal = time;
      return [{ name: e.twice ? 'steal-twice' : 'steal', rate: step(PITCH[combo] - 5) }];
    },
    die: (e) => [{ name: `die-${e.enemy}`, rate: vary(0.16) }],
    boss: (e) => [{ name: `boss-${e.enemy}` }],
    leak: () => [{ name: 'leak' }],
    wave: (e) => [{ name: e.special?.length ? 'special' : 'wave' }],
    dodge: () => [{ name: 'dodge', rate: vary(0.2) }],
    block: (e) => [{ name: e.left ? 'block' : 'shield-break', rate: vary(0.14) }],
    split: () => [{ name: 'split', rate: vary(0.12) }],
    end: (e) => [{ name: e.won ? 'win' : 'lose', delay: 0.35 }],

    build: (e) => [{ name: `build-${e.rarity}` }],
    upgrade: (e) => [e.top ? { name: e.unit === 'thief' ? 'upgrade-saint' : 'upgrade-top' } : { name: 'upgrade', rate: step((e.level - 1) * 2) }],
    fusing: (e) => [isHidden(e.unit) || e.level === HONOR.level ? { name: 'fuse-start' } : { name: 'synergy', rate: step(3) }], // 两张红卡融合、合成盗亦有道；三个盗圣合成
    fuse: (e) => [{ name: isHidden(e.unit) ? 'fuse-hidden' : e.level === HONOR.level ? 'fuse-honor' : 'fuse' }],
    grow: () => [{ name: 'grow' }],
    charge: () => [{ name: 'charge', rate: vary(0.1) }],
    blink: (e) => [{ name: 'blink', rate: step(Math.min(7, e.turn)) }], // 一刀比一刀高
    trample: () => [{ name: 'trample', rate: vary(0.2) }],
    bind: (e) => (e.first ? [] : [{ name: 'hit-zap', rate: vary(0.2) }]), // 缠上那一下的声音在 cast 里
    seed: QUIET, // 埋种子不出声，炸开才响
    synergy: (e) => [{ name: 'synergy', rate: step((e.tier - 1) * 2), delay: 0.22 }],
    sell: () => [{ name: 'sell' }],
    move: () => [{ name: 'refresh', rate: step(5) }, { name: 'build-white', rate: step(3), delay: 0.34 }], // 跳起、落地
    refresh: () => [{ name: 'refresh' }],
    pop: () => [{ name: 'pop' }],
    relicOffer: (e) => [...(e.bought ? [{ name: 'sell' }] : []), { name: 'relic-offer' }, ...treat(e.best)], // 买的先响一声金币
    relic: () => [{ name: 'relic' }],
    relicReroll: (e) => [{ name: 'refresh' }, { name: 'relic-offer', rate: step(2), delay: 0.12 }, ...treat(e.best)],
    comeback: () => [{ name: 'fuse-hidden' }], // 东山再起
    cold: () => [{ name: 'cast-frostNova' }], // 寒潮
    guard: () => [{ name: 'shield-break', rate: step(-5) }], // 大铁锁挡住一个
  };
  return (e, time) => MAP[e.type]?.(e, time);
}
