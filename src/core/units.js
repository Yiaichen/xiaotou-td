// 26 个单位。攻击数值按 1 级填写，技能数值 v 按等级取值，说明里的 {v} 会换成当前等级的数。
// 技能效果的实现在 skills.js，按 skill.id 对应。

// cost 上阵的价格，up 每次升级的价格：蓝、金、红卡升级和上阵同价，白卡越升越贵
export const RARITY = {
  white: { name: '白', pop: 1, cost: 40, up: [60, 130], color: '#e9e6dc' },
  blue: { name: '蓝', pop: 2, cost: 100, up: [100, 100], color: '#4fa8ff' },
  gold: { name: '金', pop: 3, cost: 300, up: [300, 300], color: '#ffc93c' },
  red: { name: '红', pop: 4, cost: 500, up: [500, 500], color: '#ff4d4d' },
};
export const LEVEL_POWER = [1, 2, 3.9];

export const UNITS = {};
function unit(id, name, rarity, faction, role, [dmg, rate, range, shot, splash], skill, extra = {}) {
  const r = RARITY[rarity];
  UNITS[id] = {
    id, name, rarity, faction, role, dmg, rate, range, shot, splash: splash || 0, skill,
    pop: r.pop, cost: r.cost, up: r.up, power: LEVEL_POWER, ...extra,
  };
}
const passive = (id, name, v, desc, more) => ({ id, name, v, desc, active: false, ...more });
const active = (id, name, cd, v, desc, more) => ({ id, name, cd, v, desc, active: true, ...more });

// ---- 侠盗团 ----
// 小偷最特殊：能升 5 级，每级换一个名号，升到顶就是盗圣。弹道是金币，盗圣一次撒三枚。
// 最后一档是盗神，花钱升不到，只能靠宝箱“三圣归一”把三个盗圣合成，见下面的 FUSED
unit('thief', '小偷', 'white', 'thief', 'assassin', [5, 1.1, 2.6, 'coin'],
  passive('steal', '妙手取金', [2, 3, 5, 8, 5, 5], '每次命中从怪身上偷 {v} 金币', { top: '每次射出 3 枚金币，每枚偷 {v} 金币', fused: '最多同时打 5 个怪，每个射 3 枚金币，偷到的金币翻倍，每枚追加持有金币 2% 的伤害' }),
  { up: [45, 85, 150, 240], power: [1, 1.5, 2.2, 3.2, 3.6, 10.8], limit: 3, names: ['小偷', '飞侠', '侠盗', '神偷', '盗圣', '盗神'] });
unit('scout', '哨探', 'white', 'thief', 'archer', [9, 1.3, 3.1, 'arrow'],
  passive('mark', '锁定', [12, 18, 26], '标记命中的怪 3 秒，受到的伤害 +{v}%'));
unit('jeweler', '珠宝商', 'blue', 'thief', 'support', [16, 1, 2.6, 'gem'],
  passive('discountAura', '熟客折扣', [20, 30, 40], '周围单位升级便宜 {v}%'));
unit('knifer', '飞刀客', 'gold', 'thief', 'archer', [32, 1.4, 3, 'dagger'],
  active('fanKnives', '千刃', 7, [170, 200, 240], '射程内每个怪各中一把飞刀，{v}% 伤害'));

// ---- 王国 ----
unit('archer', '弓箭手', 'white', 'kingdom', 'archer', [9, 1.35, 3.1, 'arrow'],
  passive('multishot', '多重射', [2, 3, 4], '每次攻击同时射 {v} 个怪'));
unit('knight', '骑士', 'blue', 'kingdom', 'warrior', [34, 0.95, 2.2, 'slash'],
  passive('everyN', '破阵', [3, 3.5, 4.2], '每第 4 次攻击造成 {v} 倍伤害并击退'));
unit('sunkeeper', '圣光使者', 'blue', 'kingdom', 'support', [16, 1, 2.7, 'holy'],
  passive('atkAura', '圣光祝福', [18, 26, 36], '周围单位攻击 +{v}%'));
unit('crossbow', '重弩手', 'gold', 'kingdom', 'archer', [63, 0.85, 3.4, 'arrow'],
  passive('pierce', '贯穿', [20, 30, 45], '箭会穿透一条直线上的所有怪，伤害 +{v}%'));
unit('king', '狮心王', 'red', 'kingdom', 'warrior', [190, 1, 2.5, 'slash'],
  active('judge', '王者裁决', 9, [700, 800, 950], '重击最强的怪，{v}% 伤害，生命见底的直接打倒'));

// ---- 霜寒 ----
unit('snowman', '雪人', 'white', 'frost', 'gunner', [7, 0.9, 2.7, 'snow', 0.8],
  passive('slowSplash', '雪球', [28, 35, 44], '命中范围内的怪减速 {v}%'));
unit('frostmage', '冰霜法师', 'blue', 'frost', 'mage', [25, 1, 2.9, 'ice'],
  active('frostNova', '冰霜新星', 9, [1.2, 1.5, 2], '冰冻一片怪 {v} 秒，造成 150% 伤害'));
unit('iceguard', '寒冰守卫', 'gold', 'frost', 'warrior', [78, 0.9, 2.4, 'slash'],
  passive('field', '永冻领域', [25, 32, 40], '射程内的怪一直减速 {v}%'));
unit('frostdragon', '冰霜巨龙', 'red', 'frost', 'mage', [115, 0.95, 3.2, 'ice', 0.8],
  active('breath', '寒霜吐息', 11, [320, 370, 430], '直线吐息，{v}% 伤害并冰冻 1.5 秒'));

// ---- 烈焰 ----
unit('alchemist', '炼金学徒', 'white', 'flame', 'gunner', [8, 0.75, 2.7, 'bottle', 0.7],
  passive('firePatch', '火焰药水', [45, 55, 70], '落点烧 2.5 秒，每秒 {v}% 攻击的伤害'));
unit('flamedancer', '火舞者', 'blue', 'flame', 'assassin', [17, 1.05, 2.1, 'ring'],
  passive('ring', '烈焰之舞', [0, 10, 25], '每次攻击打中身边所有怪，伤害 +{v}%'));
unit('dragonling', '幼龙', 'gold', 'flame', 'gunner', [41, 0.95, 2.8, 'fire', 0.7],
  active('flameSpray', '龙息', 9, [85, 100, 120], '连喷 6 口火，每口 {v}% 范围伤害'));
unit('meteor', '陨星法王', 'red', 'flame', 'mage', [108, 0.95, 3.1, 'fire', 0.7],
  active('meteors', '陨石雨', 12, [260, 300, 350], '召来 5 颗陨石，每颗 {v}% 范围伤害'));

// ---- 雷霆 ----
unit('drummer', '雷鼓手', 'white', 'storm', 'support', [9, 1, 2.6, 'zap'],
  passive('critAura', '雷鼓', [8, 12, 18], '周围单位暴击率 +{v}%'));
unit('lightning', '闪电法师', 'blue', 'storm', 'mage', [21, 0.9, 3, 'bolt'],
  passive('chain', '连锁闪电', [3, 4, 5], '每次攻击连续打中 {v} 个怪'));
unit('stormcaller', '唤雷长老', 'gold', 'storm', 'support', [50, 1, 2.8, 'zap'],
  active('stormTotem', '雷霆图腾', 13, [30, 38, 50], '全体伤害 +{v}%，持续 5 秒'));
unit('thunderlord', '雷神', 'red', 'storm', 'warrior', [134, 0.95, 2.5, 'slash'],
  active('thunder', '天雷', 13, [150, 175, 210], '全场每个怪都被雷劈，{v}% 伤害'));

// ---- 森林 ----
unit('mushroom', '蘑菇兵', 'white', 'forest', 'warrior', [13, 1, 2.1, 'slash'],
  passive('rally', '越战越勇', [4, 6, 8], '附近每打倒一个怪，本波攻速 +{v}%，最多 15 层'));
unit('herbalist', '草药师', 'white', 'forest', 'gunner', [7, 0.9, 2.8, 'venom'],
  passive('itch', '痒痒粉', [75, 95, 120], '中毒 4 秒，每秒 {v}% 攻击的伤害，打倒后传给旁边的怪'));
unit('fairy', '花仙子', 'blue', 'forest', 'assassin', [27, 1.1, 2.8, 'petal'],
  passive('armorBreak', '软甲花粉', [22, 30, 40], '降低命中的怪 {v} 点护甲，持续 4 秒'));
unit('fox', '灵狐剑客', 'gold', 'forest', 'assassin', [74, 1, 2.5, 'slash'],
  passive('flash', '一闪', [12, 16, 22], '生命低于 {v}% 的怪一剑打倒，Boss 减半'));
unit('forestlord', '森林之王', 'red', 'forest', 'mage', [110, 0.95, 3.1, 'thorn', 0.7],
  active('bramble', '荆棘丛生', 11, [90, 105, 125], '路上长满荆棘 5 秒，每秒 {v}% 伤害并减 25 护甲'));

export const UNIT_IDS = Object.keys(UNITS);

// 羁绊：场上有 2 / 3 / 4 个不同的同类单位时激活，同名单位只算一个。
export const THRESHOLDS = [2, 3, 4];
export const SYNERGIES = {
  thief: { name: '侠盗团', mark: '盗', color: '#8a5bd6', v: [30, 75, 140], desc: '偷到和打怪的金币 +{v}%' },
  kingdom: { name: '王国', mark: '王', color: '#3f74d9', v: [18, 35, 56], desc: '全体攻击 +{v}%' },
  frost: { name: '霜寒', mark: '霜', color: '#46b4dc', v: [30, 60, 110], desc: '减速和冰冻效果 +{v}%' },
  flame: { name: '烈焰', mark: '焰', color: '#e8622c', v: [22, 42, 70], desc: '全体攻击附带灼烧，每秒 {v}% 伤害' },
  storm: { name: '雷霆', mark: '雷', color: '#d9a21b', v: [10, 18, 28], desc: '全体攻击 {v}% 概率触发连锁闪电' },
  forest: { name: '森林', mark: '森', color: '#3f9a4e', v: [15, 30, 50], desc: '所有怪护甲 -{v}' },
  archer: { name: '射手', mark: '射', color: '#5c8f3c', v: [18, 35, 55], desc: '射手暴击率 +{v}%' },
  warrior: { name: '战士', mark: '战', color: '#b5483a', v: [40, 75, 125], desc: '战士对精英和 Boss 伤害 +{v}%' },
  mage: { name: '法师', mark: '法', color: '#6a55c9', v: [30, 60, 105], desc: '全体回蓝速度 +{v}%' },
  assassin: { name: '侠客', mark: '侠', color: '#8c2f5a', v: [40, 75, 125], desc: '全体暴击伤害 +{v}%' },
  gunner: { name: '炮手', mark: '炮', color: '#5b6472', v: [15, 28, 45], desc: '全体爆炸范围 +{v}%' },
  support: { name: '辅助', mark: '辅', color: '#c98a3a', v: [30, 60, 105], desc: '光环效果 +{v}%' },
};

export const maxLevel = (id) => UNITS[id].up.length;
// 每升一级，射程比 1 级时多百分之几。盗神算再升一级；光环的范围不跟着变
export const RANGE_UP = 10;
export const rangeAt = (id, level = 0) => UNITS[id].range * (1 + RANGE_UP * level / 100);

// 盗神：need 个盗圣合成一个。targets 一次最多打几个怪，coins 每个怪射几枚，gold 偷到的金币乘几，wealth 每枚追加持有金币的百分之几。改数字时上面的说明也要改
export const FUSED = { id: 'thief', need: 3, level: 5, targets: 5, coins: 3, gold: 2, wealth: 2 };
export const isFused = (t) => t.type === FUSED.id && t.level === FUSED.level;
export const saintsIn = (towers) => towers.filter((t) => t && t.type === FUSED.id && t.level === maxLevel(FUSED.id));

// 单位可以写 limit 限制场上数量，没写就不限
export const countOf = (towers, id) => towers.filter((t) => t && t.type === id).length;
export const atLimit = (towers, id) => countOf(towers, id) >= (UNITS[id].limit ?? Infinity);
// 这张卡能不能放在这个石台上：空的可以上阵，同名单位可以升级。别的单位占着就不行，要先卖出，免得误触换掉
export const canPlace = (towers, id, pad) => (towers[pad] ? towers[pad].type === id : !atLimit(towers, id));
// 小偷每级换名号，别的单位一直叫原名
export const nameAt = (id, level) => UNITS[id].names?.[level] ?? UNITS[id].name;
export function describeSkill(id, level) {
  const { desc, top, fused, v } = UNITS[id].skill;
  return (fused && level > maxLevel(id) ? fused : top && level >= maxLevel(id) ? top : desc).replace('{v}', v[Math.min(level, v.length - 1)]);
}
