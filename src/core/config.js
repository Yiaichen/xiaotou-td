// 对局规则、怪物、波次、宝箱。单位数值在 units.js，地图在 maps.js。
import { saintsIn } from './units.js';

export const STEP = 1 / 30;

export const RULES = {
  startGold: 130,
  lives: 12,
  popStart: 5,
  popStep: 100, // 买人口每次比上次贵这么多：100、200、300……
  refreshStep: 100, // 整局第一次刷新免费，之后每次比上次贵这么多：100、200、300……
  goldGrowth: 0.08, // 怪物掉的金币每波多 8%，涨到第 15 波为止。后期才刷得起塔卡
  goldGrowthUntil: 15,
  handSize: 6,
  firstHand: 'thief', // 开局第一手一定有的卡
  oddsPerPop: 0.25, // 每买一个人口，出卡概率相当于往后推进几波
  refund: 0.6,
  auraRadius: 2.5,
  firstWaveDelay: 8,
  waveInterval: 18,
  specialEvery: 3, // 每几波一个特殊怪关卡，打完开宝箱
  relicRerolls: 1, // 每次开宝箱可以免费换几批
  moveEvery: 60, // 同一个单位隔几秒才能再移动一次（对局里的时间，2 倍速时走得快一倍）
  critChance: 5,
  critDamage: 2,
};

// 各品质出现的概率 [进度, 白, 蓝, 金, 红]，中间按比例过渡。进度 = 当前波次 + 已买人口 × oddsPerPop
export const ODDS = [
  [0, 70, 25, 5, 0],
  [4, 46, 35, 15, 4],
  [8, 29, 36, 24, 11],
  [13, 17, 32, 32, 19],
  [20, 6, 26, 38, 30],
  [34, 0, 16, 42, 42],
];

// armor 是减伤百分比；elite 会吃“对精英和 Boss 伤害”，并减弱控制效果
export const ENEMIES = {
  grunt: { name: '地精', hp: 30, speed: 1.15, gold: 5, leak: 1, armor: 0 },
  imp: { name: '火苗怪', hp: 15, speed: 1.35, gold: 3, leak: 1, armor: 0 },
  wolf: { name: '野狼', hp: 23, speed: 1.9, gold: 5, leak: 1, armor: 0 },
  knight: { name: '铁甲兵', hp: 46, speed: 1, gold: 9, leak: 1, armor: 45 },
  ogre: { name: '大块头', hp: 105, speed: 0.85, gold: 13, leak: 2, armor: 10 },
  warlord: { name: '绿皮头领', hp: 330, speed: 0.7, gold: 60, leak: 4, armor: 20, elite: true },
  boss: { name: '怪兽大王', hp: 760, speed: 0.55, gold: 0, leak: 99, armor: 25, elite: true },

  // 特殊怪：只在特殊关出现，各有一个特性。
  // dodge 躲开攻击的百分比；shield 能挡几次攻击；regen 每秒恢复生命的百分比；split 打倒后分裂成几只什么；steady 免疫控制
  shade: { name: '影子怪', hp: 21, speed: 1.3, gold: 6, leak: 1, armor: 0, dodge: 50 },
  shell: { name: '铁甲龟', hp: 28, speed: 0.95, gold: 7, leak: 1, armor: 70 },
  hare: { name: '疾风兔', hp: 17, speed: 2.6, gold: 5, leak: 1, armor: 0 },
  boar: { name: '肉山猪', hp: 150, speed: 0.85, gold: 20, leak: 2, armor: 0 },
  treant: { name: '树精', hp: 68, speed: 0.95, gold: 10, leak: 1, armor: 0, regen: 8 },
  crystal: { name: '晶石卫士', hp: 44, speed: 1, gold: 10, leak: 1, armor: 10, shield: 6 },
  slime: { name: '史莱姆', hp: 46, speed: 1.05, gold: 6, leak: 1, armor: 0, split: ['slimelet', 3] },
  slimelet: { name: '小史莱姆', hp: 14, speed: 1.35, gold: 2, leak: 1, armor: 0 },
  bull: { name: '蛮牛', hp: 62, speed: 1.3, gold: 11, leak: 1, armor: 10, steady: true },
};

// 特殊怪的特性说明。count：第 3 波出几只，往后逐渐变多；gap：间隔秒
export const SPECIALS = {
  shade: { trait: '高闪避', desc: '一半攻击会打空', tip: '冻住就躲不开，技能和持续伤害也躲不开', color: '#b48aff', count: 10, gap: 0.62 },
  shell: { trait: '高护甲', desc: '受到的攻击伤害减少 70%', tip: '用破甲、中毒、灼烧对付', color: '#a9bdd6', count: 11, gap: 0.7 },
  hare: { trait: '高移速', desc: '跑得飞快，是普通怪的两倍多', tip: '用减速和冰冻拖住', color: '#7de8d8', count: 11, gap: 0.6 },
  boar: { trait: '高生命', desc: '一只顶四只，漏掉扣 2 点生命', tip: '用高伤害单位集中打', color: '#ff9a8a', count: 3, gap: 2.2 },
  treant: { trait: '再生', desc: '每秒恢复 8% 生命', tip: '中毒或灼烧时不能恢复', color: '#8ee05a', count: 5, gap: 1.2 },
  crystal: { trait: '护盾', desc: '挡住前 6 次攻击', tip: '用攻速快的单位破盾，中毒灼烧能穿过去', color: '#6ad4ff', count: 5, gap: 1.1 },
  slime: { trait: '分裂', desc: '打倒后裂成 3 只小的', tip: '用范围伤害清掉', color: '#6ee89a', count: 5, gap: 1.2 },
  bull: { trait: '免疫控制', desc: '减速、冰冻、击退都没用', tip: '靠伤害硬打，别指望控制', color: '#ffb45a', count: 6, gap: 1.2 },
};
const BASIC = ['shade', 'shell', 'hare', 'boar'];
const ADVANCED = ['treant', 'crystal', 'slime', 'bull'];

// 无尽模式每波随机一个特性，这一波的怪全都带上，名字、颜色、对策用上面 SPECIALS 里的。特殊怪本来就有自己的特性，不再叠加。
// armor 是加上去的（最多到 75）；speed、hp 是倍数；split 是裂成几只、每只剩几成生命；头领和大王数值不同的写在 elite 里
export const TRAITS = {
  shade: { desc: '每次攻击有 40% 会打空', dodge: 40 },
  shell: { desc: '护甲 +40，普通攻击伤害大减', armor: 40 },
  hare: { desc: '移速 +35%', speed: 1.35 },
  boar: { desc: '生命 +80%，个头也更大', hp: 1.8 },
  treant: { desc: '每秒恢复 5% 生命，头领恢复 1%', regen: 5, elite: { regen: 1 } },
  crystal: { desc: '挡住前 5 次攻击，头领挡 20 次', shield: 5, elite: { shield: 20 } },
  slime: { desc: '打倒后裂成 2 只小的', split: [2, 0.35] },
  bull: { desc: '减速、冰冻、击退都没用', steady: true },
};

// 每组：[怪物, 数量, 间隔秒]。字符串 'special' 换成这一局抽到的特殊怪
const S = 'special';
// hp：怪物生命每波涨几倍，[到第几波为止, 倍数]；popMax：人口上限；traits：每波随机带一个特性。
// endless：没有最后一波。写好的 waves 出完以后，由 waveBeyond 接着排，生命按 hpBeyond 接着涨
export const MODES = {
  easy: {
    name: '简单', popMax: 26, hp: [[15, 1.26]],
    specials: [BASIC], // 从前往后抽，每组打乱顺序
    waves: [
      [['grunt', 6, 1.0]],
      [['grunt', 9, 0.85]],
      [S],
      [['grunt', 8, 0.8], ['wolf', 5, 0.6]],
      [['warlord', 1, 1.5], ['grunt', 8, 0.7]],
      [S],
      [['knight', 6, 0.9], ['imp', 12, 0.35]],
      [['grunt', 13, 0.45], ['ogre', 4, 1.1]],
      [S],
      [['warlord', 2, 2.5], ['knight', 6, 0.8]],
      [['ogre', 8, 0.8], ['wolf', 9, 0.4]],
      [S],
      [['knight', 9, 0.6], ['ogre', 6, 0.9]],
      [['ogre', 8, 0.7], ['wolf', 13, 0.35], ['imp', 12, 0.25]],
      [['knight', 6, 0.5], ['boss', 1, 1], ['ogre', 5, 1.4]],
    ],
  },
  hard: {
    name: '困难', popMax: 36, hp: [[15, 1.27], [22, 1.23], [30, 1.14]],
    specials: [BASIC, ADVANCED],
    waves: [
      [['grunt', 7, 0.9]],
      [['grunt', 8, 0.8], ['imp', 5, 0.4]],
      [S],
      [['grunt', 9, 0.75], ['wolf', 6, 0.55]],
      [['warlord', 1, 1.5], ['grunt', 9, 0.65]],
      [S],
      [['knight', 7, 0.8], ['imp', 13, 0.33]],
      [['grunt', 14, 0.42], ['ogre', 5, 1]],
      [S],
      [['warlord', 2, 2.5], ['knight', 7, 0.75]],
      [['ogre', 8, 0.8], ['wolf', 11, 0.38]],
      [S],
      [['knight', 10, 0.55], ['ogre', 6, 0.9]],
      [['ogre', 8, 0.7], ['wolf', 13, 0.35], ['imp', 14, 0.24]],
      [S, ['warlord', 2, 2.5]],
      [['knight', 11, 0.5], ['wolf', 12, 0.35]],
      [['ogre', 12, 0.65], ['imp', 16, 0.22]],
      [S],
      [['wolf', 20, 0.3], ['knight', 9, 0.55]],
      [['warlord', 4, 1.8], ['ogre', 6, 0.8]],
      [S],
      [['knight', 15, 0.42], ['imp', 18, 0.2]],
      [['ogre', 14, 0.55], ['wolf', 13, 0.32]],
      [S],
      [['warlord', 5, 1.6], ['knight', 9, 0.5]],
      [['ogre', 12, 0.55], ['knight', 12, 0.42]],
      [S, S], // 两种特殊怪一起来
      [['wolf', 22, 0.26], ['ogre', 11, 0.55]],
      [['knight', 14, 0.4], ['ogre', 12, 0.5], ['imp', 16, 0.2]],
      [['knight', 8, 0.5], ['boss', 1, 1], ['ogre', 6, 1.4]],
    ],
  },
  hell: { // 原来叫“地狱”，存档里还用这个名字，别改
    name: '无尽', endless: true, popMax: 46, hp: [[15, 1.25], [22, 1.18], [30, 1.12], [50, 1.05]], traits: true,
    hpBeyond: { rate: 1.05, every: 10, extra: 1.1 }, // 每波涨 5%；每满 10 波，下一波（第 51、61、71……波）再额外涨 10%
    specials: [BASIC, ADVANCED],
    waves: [
      [['grunt', 8, 0.85]],
      [['grunt', 9, 0.75], ['imp', 5, 0.4]],
      [S],
      [['grunt', 10, 0.7], ['wolf', 6, 0.55]],
      [['warlord', 1, 1.5], ['grunt', 10, 0.6]],
      [S],
      [['knight', 8, 0.75], ['imp', 14, 0.32]],
      [['grunt', 15, 0.4], ['ogre', 5, 1]],
      [S],
      [['warlord', 2, 2.5], ['knight', 8, 0.7]],
      [['ogre', 9, 0.75], ['wolf', 12, 0.36]],
      [S],
      [['knight', 11, 0.52], ['ogre', 7, 0.85]],
      [['ogre', 9, 0.65], ['wolf', 14, 0.34], ['imp', 14, 0.24]],
      [S, ['warlord', 2, 2.5]],
      [['knight', 12, 0.48], ['wolf', 13, 0.34]],
      [['ogre', 13, 0.6], ['imp', 17, 0.22]],
      [S],
      [['wolf', 21, 0.29], ['knight', 10, 0.52]],
      [['warlord', 4, 1.8], ['ogre', 7, 0.75]],
      [S],
      [['knight', 16, 0.4], ['imp', 18, 0.2]],
      [['ogre', 14, 0.55], ['wolf', 14, 0.31]],
      [S],
      [['boss', 1, 2], ['knight', 8, 0.5], ['ogre', 5, 1.2]], // 打到一半，大王先来一次
      [['ogre', 12, 0.55], ['knight', 13, 0.4]],
      [S],
      [['wolf', 23, 0.25], ['ogre', 12, 0.52]],
      [['knight', 15, 0.38], ['ogre', 12, 0.48], ['imp', 16, 0.2]],
      [S, ['warlord', 3, 2]],
      [['grunt', 30, 0.2], ['ogre', 12, 0.5]],
      [['knight', 18, 0.36], ['wolf', 20, 0.26]],
      [S],
      [['ogre', 18, 0.48], ['imp', 22, 0.18]],
      [['warlord', 6, 1.4], ['knight', 12, 0.45]],
      [S],
      [['wolf', 28, 0.22], ['knight', 16, 0.38]],
      [['ogre', 18, 0.45], ['knight', 14, 0.4]],
      [S],
      [['warlord', 7, 1.3], ['ogre', 10, 0.55]],
      [['knight', 22, 0.32], ['imp', 26, 0.16]],
      [S],
      [['wolf', 30, 0.2], ['ogre', 16, 0.46]],
      [['ogre', 20, 0.42], ['knight', 16, 0.36]],
      [S, ['warlord', 4, 1.8]],
      [['grunt', 36, 0.17], ['knight', 20, 0.34]],
      [['warlord', 8, 1.2], ['wolf', 20, 0.24]],
      [S],
      [['ogre', 20, 0.4], ['knight', 18, 0.34], ['imp', 20, 0.16]],
      [['knight', 10, 0.45], ['boss', 1, 1], ['warlord', 3, 2], ['ogre', 6, 1]],
    ],
  },
};

// 无尽模式写好的波次出完以后，普通波照这几种轮着来。只数不再变多（手机画得动），靠生命、头领和大王越来越难
const BEYOND = [
  [['wolf', 30, 0.2], ['ogre', 17, 0.44]],
  [['knight', 22, 0.32], ['imp', 26, 0.16]],
  [['ogre', 21, 0.4], ['knight', 17, 0.35]],
  [['grunt', 36, 0.17], ['knight', 20, 0.33]],
  [['ogre', 22, 0.4], ['wolf', 22, 0.24]],
];
// 第 wave 波出什么，over 是超出写好的多少波。每 3 波还是特殊关；每 10 波大王来一次，越往后一次来得越多
export function waveBeyond(wave, over) {
  const chiefs = Math.min(8, 3 + Math.floor(over / 8));
  const groups = wave % RULES.specialEvery === 0 ? [S, ['warlord', chiefs, 1.2]] : over % 4 === 0 ? [['warlord', chiefs + 4, 1.1], ['knight', 14, 0.4]] : [...BEYOND[over % BEYOND.length]];
  return wave % 10 === 0 ? [groups[0], ['boss', Math.min(4, 1 + Math.floor(over / 20)), 2.5]] : groups; // 大王来的那波少带一半随从
}
export const lastWaveOf = (mode) => (MODES[mode].endless ? Infinity : MODES[mode].waves.length);

// 宝箱效果。stack：可以重复拿，效果叠加，最多拿几次（几率到头的就不再出）；v：说明里的 {v}，按拿到时的局面算。
// 说明分两行，每行最多 8 个汉字宽。数值写在 game.js 用到的地方，改的时候两边一起改
export const RELICS = {
  // 金币和人手
  steal: { name: '满载而归', desc: '每次偷金币\n25% 机会翻倍', stack: 4 },
  extraCoin: { name: '巧手', desc: '每次偷金币\n多拿 1 枚', stack: Infinity },
  purse: { name: '金币袋', desc: '立刻得到\n{v} 金币', stack: Infinity, v: ({ wave }) => 100 + 40 * wave },
  popPlus: { name: '扩编', desc: '人口上限\n立刻 +2', stack: Infinity },
  cheapPop: { name: '招兵令', desc: '加人口价格\n-30%' },
  cheapRefresh: { name: '人脉', desc: '刷新塔卡\n价格减半' },
  freeRefresh: { name: '新面孔', desc: '再送 2 次\n免费刷新', stack: Infinity },
  luck: { name: '慧眼识人', desc: '更容易刷出\n金色和红色' },
  bounty: { name: '悬赏令', desc: '打怪金币\n+40%' },
  interest: { name: '聚宝盆', desc: '每波开始时\n金币 +10%' },
  craft: { name: '巧匠', desc: '升级单位\n便宜 15%' },
  refund: { name: '原价退换', desc: '卖出单位\n退回 90% 金币' },

  // 盗圣
  fusion: { name: '三圣归一', desc: '3 个盗圣合成\n盗神，现有 {v} 个', v: ({ towers }) => saintsIn(towers).length }, // 没凑齐先留着，凑齐自动合成

  // 全队变强
  atk: { name: '磨刀石', desc: '全体攻击\n+15%', stack: Infinity },
  haste: { name: '急行军', desc: '全体攻速\n+12%', stack: Infinity },
  combo: { name: '连击', desc: '攻击时 15% 机会\n再打一次', stack: 5 },
  plain: { name: '平民英雄', desc: '白卡和蓝卡\n攻击 +35%' },
  team: { name: '团队精神', desc: '每个激活的羁绊\n全体攻击 +4%' },
  space: { name: '少而精', desc: '每两个空石台\n全体攻击 +3%' },
  trophy: { name: '战利品墙', desc: '每打倒 40 个怪\n全体攻击 +3%' },
  rich: { name: '财大气粗', desc: '钱越多攻击越高\n最多 +30%' }, // 每 100 金币 +3%
  range: { name: '鹰眼', desc: '全体射程\n+12%' },
  mana: { name: '蓝水晶', desc: '全体回蓝速度\n+30%', stack: Infinity },
  charge: { name: '蓄势待发', desc: '每波开始时\n技能蓝量补满' },
  crit: { name: '会心一击', desc: '全体暴击率\n+10%', stack: 9 },
  powder: { name: '加料火药', desc: '爆炸范围\n+20%' },

  // 对付怪
  pierce: { name: '破甲弹', desc: '所有怪护甲\n-15' },
  frostbite: { name: '冻伤', desc: '减速或冰冻的怪\n多受 25% 伤害' },
  venom: { name: '浓缩药粉', desc: '中毒和灼烧\n伤害 +50%' },
  finisher: { name: '乘胜追击', desc: '生命不到三成的怪\n多受 30% 伤害' },
  king: { name: '擒王', desc: '对头领和大王\n伤害 +30%', stack: Infinity },
  firecracker: { name: '连环爆竹', desc: '每打倒 5 个怪\n最后那个会爆炸' },
  mud: { name: '泥泞小路', desc: '所有怪移速\n-10%' },
  cold: { name: '寒潮', desc: '每 20 秒冻住\n全场怪 1.5 秒' },

  // 守宝库
  repair: { name: '加固宝库', desc: '宝库生命\n+5', stack: Infinity },
  mason: { name: '修补匠', desc: '每波开始时\n宝库生命 +1' },
  lock: { name: '大铁锁', desc: '每波挡住第一个\n漏进来的小怪' },
};
export const relicDesc = (id, state) => RELICS[id].desc.replace('{v}', RELICS[id].v?.(state));
export const INTEREST_CAP = 100;

// 按本局偷到的金币给称号，从低到高。color 是称号在界面上的颜色
export const TITLES = [
  { min: 0, name: '见习小偷', color: '#cfc8d8' },
  { min: 1000, name: '机灵小偷', color: '#a8d88a' },
  { min: 5000, name: '飞侠', color: '#7ec4ff' },
  { min: 10000, name: '侠盗', color: '#c99bff' },
  { min: 30000, name: '神偷', color: '#ffb35a' },
  { min: 50000, name: '盗圣', color: '#ffdf6a' },
  { min: 100000, name: '盗神', color: '#ff7a66' },
];
export const titleFor = (stolen) => TITLES.filter((t) => stolen >= t.min).pop();
export const nextTitle = (stolen) => TITLES.find((t) => t.min > stolen);
