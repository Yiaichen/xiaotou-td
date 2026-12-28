// 「玩法说明」的内容和排版，画法在 hud.js。数字都从规则里取，改了数值这里跟着变。
import { MODES, RULES, SPECIALS } from '../core/config.js';
import { GROW, HIDDEN_IDS, RARITY, SYNERGIES, THRESHOLDS, UNITS, UNIT_IDS } from '../core/units.js';

export const PAGES = [['play', '怎么玩'], ['synergy', '羁绊'], ['hidden', '隐藏卡'], ['special', '特殊怪']];

const every = MODES.easy.waves.findIndex((w) => !Array.isArray(w[0])) + 1 || 3; // 第几波开始来特殊怪，之后每隔这么多波一次
const pops = Object.values(RARITY).filter((r) => r.cost).map((r) => `${r.name} ${r.pop}`).join('、');
// icon：enemy 怪的头像、unit 单位的头像，其余是 hud.js 里的小图标
export const HOW = [
  { icon: 'enemy:grunt', title: '守住宝库', text: '怪沿路走向宝库，跑进去扣生命，扣完就输。守完最后一波就通关，无尽模式除外。' },
  { icon: 'unit:archer', title: '放单位', text: '把塔卡拖到石台上。卡不会用掉，同一张可以接着放。' },
  { icon: 'unit:thief', title: '多偷金币', text: `小偷每次打中怪都能偷到金币，场上最多 ${UNITS.thief.limit} 个，早点放更划算。` },
  { icon: 'up', title: '升级、移动、卖出', text: `点单位弹出按钮。升级会变强、变样；也能按住拖到空石台，每个 ${RULES.moveEvery} 秒能移一次。` },
  { icon: 'pop', title: '加人口', text: `每个单位都占人口：${pops}。满了就加人口，或者卖掉几个。` },
  { icon: 'refresh', title: '刷新塔卡', text: '换一手新卡，第一次免费。波次越往后，金卡和红卡越多。' },
  { icon: 'chest', title: '开宝箱', text: `每 ${every} 波打完特殊怪送一个，三张卡挑一张。也能花金币买，${RULES.chestPrice} 起，每次翻倍。` },
];

const kinds = (key) => Object.keys(SYNERGIES).filter((tag) => UNIT_IDS.some((id) => UNITS[id][key] === tag));
export const GROUPS = [['阵营', kinds('faction')], ['职业', kinds('role')]];
export const SYNERGY_NOTE = `场上凑够 ${THRESHOLDS.join('、')} 种同类单位就生效，种数越多越强。同名的只算一种；每个单位都有一个阵营和一个职业。`;
export const SPECIAL_NOTE = `每 ${every} 波来一次；无尽模式每一波都带一种特性`;
export const MONSTERS = Object.keys(SPECIALS);
export const HIDDEN_NOTE = '两张不同的满级红卡能融合成隐藏卡：点其中一张，按「融合」，再点另一张。两边的羁绊都算。';
export const growNote = ({ n, more }) => `每打倒 ${GROW.every} 个，${more}，最多 ${n[2]} 次`;
export const membersOf = (tag) => UNIT_IDS.filter((id) => UNITS[id].faction === tag || UNITS[id].role === tag);

// 每一块画在哪。list 是标题和返回按钮之间的空地
export function helpLayout(list) {
  const tabW = (list.w - (PAGES.length - 1) * 10) / PAGES.length;
  const tabs = PAGES.map(([page], i) => ({ page, x: list.x + i * (tabW + 10), y: list.y - 92, w: tabW, h: 72 }));
  const pitch = Math.min(142, list.h / HOW.length);
  const how = HOW.map((_, i) => ({ x: list.x, y: list.y + i * pitch, w: list.w, h: pitch - 10 }));
  const loose = Math.max(0, Math.min(34, (list.h - 800) / 5)); // 高屏幕上各块之间松一点
  const chipW = (list.w - 5 * 8) / 6;
  let y = list.y + 74 + loose;
  const chips = [];
  const heads = GROUPS.map(([name, tags]) => {
    const head = { name, x: list.x, y: y + 12 };
    tags.forEach((tag, i) => chips.push({ tag, x: list.x + i * (chipW + 8), y: y + 28, w: chipW, h: 92 }));
    y += 28 + 92 + 12 + loose;
    return head;
  });
  const detail = { x: list.x, y: y + 4, w: list.w, h: Math.min(384, list.y + list.h - y - 4) };
  const step = Math.min(122, (list.h - 44) / MONSTERS.length);
  const monsters = MONSTERS.map((id, i) => ({ id, x: list.x, y: list.y + 44 + i * step, w: list.w, h: step - 8 }));
  const cellW = (list.w - 10) / 2; // 隐藏卡：两列五行，下面是选中那张的说明
  const cellH = Math.min(116, (list.h - 74 - 222) / 5 - 8);
  const book = HIDDEN_IDS.map((id, i) => ({ id, x: list.x + (i % 2) * (cellW + 10), y: list.y + 74 + Math.floor(i / 2) * (cellH + 8), w: cellW, h: cellH }));
  const about = { x: list.x, y: list.y + 74 + 5 * (cellH + 8) + 4, w: list.w, h: 214 };
  return { tabs, how, heads, chips, detail, monsters, book, about };
}
