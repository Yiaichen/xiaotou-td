// 宝箱里的效果卡：五档质量、出现的概率、每张卡做什么。怎么生效写在 game.js 里。
import { UNITS, isHonor, maxLevel, saintsIn } from './units.js';

// weight 是用户定的比例，加起来是 111，抽的时候按比例分：约 45 / 27 / 18 / 9 / 0.9（百分比）。哪一波、哪种难度都一样
export const QUALITIES = {
  white: { name: '普通', weight: 50 },
  green: { name: '精良', weight: 30 },
  blue: { name: '稀有', weight: 20 },
  gold: { name: '史诗', weight: 10 },
  red: { name: '传说', weight: 1 },
};
export const HONOR_CHANCE = 10; // 盗亦有道在场时，每张卡有百分之几是它的三张专属卡之一。不在场就不出

const honorHere = ({ towers }) => towers.some(isHonor);
export const canLearn = (t) => !!t && !t.merging && t.level < maxLevel(t.type); // 还能升级的单位
const learners = (n) => ({ towers }) => towers.filter(canLearn).length >= n;

// 说明分两行，每行最多 8 个汉字宽。
// stack：可以重复拿，效果叠加，最多拿几次（几率到头的就不再出），不写就只能拿一次；
// add：拿一张给全队加多少（百分比），game.js 会把同一项加在一起；own：只加给盗亦有道；
// v：说明里的 {v}，按拿到时的局面算；when：什么局面下才会出；often：在同一档里出现的机会是别的卡的几倍；
// art：卡面图案，见 view/relic-art.js。没写 add 的，数值在 game.js 用到的地方，改的时候两边一起改
export const RELICS = {
  // ---- 白：小补贴。直接给固定数量金币的都在这一档（用户定的），按比例加的和多偷的不算 ----
  purse: { quality: 'white', name: '金币袋', desc: '立刻得到\n{v} 金币', stack: Infinity, v: ({ wave }) => 100 + 40 * wave, art: 'bag' },
  wage: { quality: 'white', name: '零花钱', desc: '每波开始时\n得到 40 金币', stack: Infinity, art: 'coins' },
  tip: { quality: 'white', name: '拾金', desc: '每打倒 10 个怪\n多得 20 金币', stack: Infinity, art: 'hand' },
  treasure: { quality: 'white', name: '藏宝图', desc: '立刻得到\n{v} 金币', stack: Infinity, v: ({ wave }) => 300 + 120 * wave, art: 'map' },
  freeRefresh: { quality: 'white', name: '新面孔', desc: '再送 2 次\n免费刷新', stack: Infinity, art: 'cards' },
  cheapRefresh: { quality: 'white', name: '人脉', desc: '刷新塔卡\n价格减半', art: 'refresh' },
  refund: { quality: 'white', name: '原价退换', desc: '卖出单位\n退回 90% 金币', art: 'scale' },
  snack: { quality: 'white', name: '加个座', desc: '人口上限\n立刻 +1', stack: Infinity, art: 'person' },
  edge: { quality: 'white', name: '小磨石', desc: '全体攻击\n+8%', stack: Infinity, add: { atk: 8 }, art: 'dagger' },
  shoes: { quality: 'white', name: '轻便鞋', desc: '全体攻速\n+6%', stack: Infinity, add: { haste: 6 }, art: 'boot' },
  scope: { quality: 'white', name: '望远镜', desc: '全体射程\n+6%', stack: 3, add: { range: 6 }, art: 'scope' },
  clover: { quality: 'white', name: '幸运草', desc: '全体暴击率\n+5%', stack: 6, add: { crit: 5 }, art: 'clover' },
  opener: { quality: 'white', name: '下马威', desc: '生命还满的怪\n多受 40% 伤害', art: 'fist' },
  king: { quality: 'white', name: '擒王', desc: '对头领和大王\n伤害 +30%', stack: Infinity, art: 'crown' },
  repair: { quality: 'white', name: '加固宝库', desc: '宝库生命\n+5', stack: Infinity, art: 'heart' },
  mason: { quality: 'white', name: '修补匠', desc: '每波开始时\n宝库生命 +1', art: 'hammer' },
  lock: { quality: 'white', name: '大铁锁', desc: '每波挡住第一个\n漏进来的小怪', art: 'lock' },

  // ---- 绿：稳稳变强 ----
  atk: { quality: 'green', name: '磨刀石', desc: '全体攻击\n+15%', stack: Infinity, add: { atk: 15 }, art: 'sword' },
  haste: { quality: 'green', name: '急行军', desc: '全体攻速\n+12%', stack: Infinity, add: { haste: 12 }, art: 'wind' },
  range: { quality: 'green', name: '鹰眼', desc: '全体射程\n+12%', add: { range: 12 }, art: 'eye' },
  crit: { quality: 'green', name: '会心一击', desc: '全体暴击率\n+10%', stack: 7, add: { crit: 10 }, art: 'target' },
  heavy: { quality: 'green', name: '重击', desc: '全体暴击伤害\n+40%', stack: Infinity, add: { critDamage: 40 }, art: 'burst' },
  mana: { quality: 'green', name: '蓝水晶', desc: '全体回蓝速度\n+30%', stack: Infinity, add: { mana: 30 }, art: 'crystal' },
  powder: { quality: 'green', name: '加料火药', desc: '爆炸范围\n+20%', add: { splash: 20 }, art: 'bomb' },
  plain: { quality: 'green', name: '平民英雄', desc: '白卡和蓝卡\n攻击 +35%', art: 'medal' },
  team: { quality: 'green', name: '团队精神', desc: '每个激活的羁绊\n全体攻击 +4%', art: 'crew' },
  space: { quality: 'green', name: '少而精', desc: '每两个空石台\n全体攻击 +3%', art: 'stone' },
  trophy: { quality: 'green', name: '战利品墙', desc: '每打倒 40 个怪\n全体攻击 +3%', art: 'trophy' },
  extraCoin: { quality: 'green', name: '巧手', desc: '每次偷金币\n多拿 1 枚', stack: Infinity, art: 'glove' },
  craft: { quality: 'green', name: '巧匠', desc: '升级单位\n便宜 15%', add: { discount: 15 }, art: 'gear' },
  cheapPop: { quality: 'green', name: '招兵令', desc: '加人口价格\n-30%', art: 'scroll' },
  finisher: { quality: 'green', name: '乘胜追击', desc: '生命不到三成的怪\n多受 30% 伤害', art: 'arrow' },
  venom: { quality: 'green', name: '浓缩药粉', desc: '中毒和灼烧\n伤害 +50%', art: 'bottle' },
  mud: { quality: 'green', name: '泥泞小路', desc: '所有怪移速\n-10%', art: 'mud' },

  // ---- 蓝：换个打法 ----
  steal: { quality: 'blue', name: '满载而归', desc: '每次偷金币\n25% 机会翻倍', stack: 4, art: 'bag' },
  bounty: { quality: 'blue', name: '悬赏令', desc: '打怪金币\n+40%', art: 'poster' },
  interest: { quality: 'blue', name: '聚宝盆', desc: '每波开始时\n金币 +10%', art: 'bowl' },
  luck: { quality: 'blue', name: '慧眼识人', desc: '更容易刷出\n金色和红色', art: 'eye' },
  popPlus: { quality: 'blue', name: '扩编', desc: '人口上限\n立刻 +2', stack: Infinity, art: 'crew' },
  mentor: { quality: 'blue', name: '名师指点', desc: '随机 2 个单位\n免费升一级', stack: Infinity, when: learners(1), art: 'book' },
  elite: { quality: 'blue', name: '精兵强将', desc: '金卡和红卡\n攻击 +25%', stack: Infinity, art: 'helmet' },
  charge: { quality: 'blue', name: '蓄势待发', desc: '每波开始时\n技能蓝量补满', art: 'crystal' },
  rich: { quality: 'blue', name: '财大气粗', desc: '钱越多攻击越高\n最多 +30%', art: 'coins' }, // 每 100 金币 +3%
  pierce: { quality: 'blue', name: '破甲弹', desc: '所有怪护甲\n-15', art: 'shield' },
  frostbite: { quality: 'blue', name: '冻伤', desc: '减速或冰冻的怪\n多受 25% 伤害', art: 'snow' },
  firecracker: { quality: 'blue', name: '连环爆竹', desc: '每打倒 5 个怪\n最后那个会爆炸', art: 'cracker' },
  spark: { quality: 'blue', name: '静电', desc: '攻击时 8% 机会\n放出连锁闪电', art: 'bolt' },
  cold: { quality: 'blue', name: '寒潮', desc: '每 20 秒冻住\n全场怪 1.5 秒', art: 'snow' },

  // ---- 金：一张顶几张 ----
  power: { quality: 'gold', name: '神兵利器', desc: '全体攻击\n+35%', stack: Infinity, add: { atk: 35 }, art: 'sword' },
  gale: { quality: 'gold', name: '疾风步', desc: '全体攻速\n+28%', stack: Infinity, add: { haste: 28 }, art: 'boot' },
  combo: { quality: 'gold', name: '连击', desc: '攻击时 15% 机会\n再打一次', stack: 5, art: 'daggers' },
  army: { quality: 'gold', name: '招兵买马', desc: '人口上限\n立刻 +4', stack: Infinity, art: 'flag' },
  drill: { quality: 'gold', name: '全员特训', desc: '场上所有单位\n免费升一级', stack: Infinity, when: learners(3), art: 'medal' },
  hourglass: { quality: 'gold', name: '时间沙漏', desc: '所有怪移速\n-18%', art: 'hourglass' },
  sweep: { quality: 'gold', name: '一网打尽', desc: '生命不到 15% 的\n小怪直接倒下', art: 'net' },
  blaze: { quality: 'gold', name: '燎原之火', desc: '打中的怪会灼烧\n每秒 20% 攻击', art: 'flame' },
  fusion: { quality: 'gold', name: '三圣归一', desc: '3 个盗圣合成\n盗神，现有 {v} 个', v: ({ towers }) => saintsIn(towers).length, often: 3, art: 'god' }, // 没凑齐先留着，凑齐自动合成

  // ---- 红：改变一局 ----
  might: { quality: 'red', name: '力拔山河', desc: '全体攻击\n+80%', stack: Infinity, add: { atk: 80 }, art: 'fist' },
  swift: { quality: 'red', name: '风驰电掣', desc: '全体攻速\n+60%', stack: Infinity, add: { haste: 60 }, art: 'bolt' },
  goldrain: { quality: 'red', name: '满天金雨', desc: '偷到的金币\n全部翻倍', art: 'rain' },
  legion: { quality: 'red', name: '兵强马壮', desc: '人口上限\n立刻 +8', stack: Infinity, art: 'flag' },
  encore: { quality: 'red', name: '妙法连珠', desc: '技能放完有四成\n机会马上再放', art: 'star' },
  comeback: { quality: 'red', name: '东山再起', desc: '守不住时赶回怪\n恢复 20 点生命', stack: Infinity, art: 'sunrise' },

  // ---- 盗亦有道的专属红卡 ----
  honorRange: { quality: 'red', name: '千里取财', desc: '盗亦有道\n攻击范围 +10%', stack: 10, when: honorHere, own: { range: 10 }, art: 'eye' },
  honorHaste: { quality: 'red', name: '快手如风', desc: '盗亦有道\n攻击速度 +20%', stack: Infinity, when: honorHere, own: { haste: 20 }, art: 'wind' },
  honorAtk: { quality: 'red', name: '名震江湖', desc: '盗亦有道\n伤害 +10%', stack: Infinity, when: honorHere, own: { atk: 10 }, art: 'sword' },
};
export const HONOR_CARDS = Object.keys(RELICS).filter((id) => RELICS[id].own);
export const relicDesc = (id, state) => RELICS[id].desc.replace('{v}', RELICS[id].v?.(state));
export const INTEREST_CAP = 100; // 聚宝盆一波最多给多少
export const isStrong = (id) => ['gold', 'red', 'hidden'].includes(UNITS[id].rarity); // 精兵强将加给谁：金卡、红卡和红卡融合出来的隐藏卡
