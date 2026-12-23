// 界面：画在几块 2D 画布上，哪块变了只重画哪块。坐标用 720 宽的设计尺寸，高度随屏幕变化。
// 平时只留宝库生命、金币、波次和塔卡；点了东西，才在塔卡上方出说明，单位头顶出升级和卖出。
import { ENEMIES, MODES, PADS, RELICS, SPECIALS, TRAITS, nextTitle, relicDesc, titleFor } from '../core/config.js';
import { RANGE_UP, RARITY, SYNERGIES, THRESHOLDS, UNITS, atLimit, countOf, describeSkill, maxLevel, nameAt } from '../core/units.js';
import { countSynergies } from '../core/game.js';
import { CHEST } from './scene.js';
import { unitScale } from './portraits.js';
import { PITCH, drawRows } from './ranklist.js';

const W = 720;
const RANKS = ['white', 'blue', 'gold', 'red'];
const CARD_BG = { white: ['#8d93a3', '#4a4e5c'], blue: ['#4a8fe0', '#1c3a78'], gold: ['#f0b83a', '#7a4a10'], red: ['#f0564a', '#6a1420'] };
const GOLD_EVERY = 7;
const DAMAGE_EVERY = 30; // 伤害面板隔几帧更新一次
const DAMAGE = { w: 236, head: 38, row: 27, most: 6 }; // 对局内的伤害面板
const BUBBLE = { w: 116, h: 82, gap: 8 }; // 单位头顶的一个按钮
const GHOST = 150; // 拖卡时跟着手指的头像
const inside = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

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

export function createHud(platform, scene) {
  let g = null; // 正在画的那一层的画笔
  let layers = {}; // 名字 → { rect, g, key, view }，后面的盖住前面的
  let k = 1; // 设计尺寸 → 屏幕逻辑像素
  let dots = 2; // 设计尺寸 → 真像素
  let H = 1560;
  let layout = null;
  let goldAt = 0; // 金币多久没重画了
  let chips = []; // 羁绊栏里每个标签的位置
  let bubble = null; // 单位头顶的两个按钮：{ up, sell }
  let damage = { of: null, at: 0, rows: [], tap: null }; // 伤害面板：哪一局的、多久没更新、内容、点哪里收起

  function resize(size) {
    k = size.w / W;
    H = size.h / k;
    const safe = platform.safeArea();
    const top = safe.top / k + 8;
    const right = safe.topRight / k;
    const cardsY = H - safe.bottom / k - 12 - 170;
    const buttonsY = cardsY - 10 - 66;
    const infoY = buttonsY - 10 - 114;
    const cardW = (W - 20 - 5 * 7) / 6;
    const unit = (right - 14 - 2 * 8 - 12) / 100;
    const slim = unit < 5; // 微信右上角有胶囊按钮，顶栏窄：生命少占点，留给波次和倒计时
    const [a, b] = slim ? [20, 33] : [23, 34];
    const rowY = top + 62;
    const mid = H * 0.5;
    const row = (i) => ({ x: 150, y: mid - 130 + i * 104, w: 420, h: 84 });
    const sound = platform.muteButton;
    layout = {
      slim,
      lives: { x: 14, y: top, w: unit * a, h: 52 },
      gold: { x: 14 + unit * a + 8, y: top, w: unit * b, h: 52 },
      wave: { x: 14 + unit * (a + b) + 16, y: top, w: unit * (100 - a - b), h: 52 },
      rowY,
      pause: { x: W - 62, y: rowY, w: 48, h: 44 },
      speed: { x: W - 62 - 8 - 58, y: rowY, w: 58, h: 44 },
      info: { x: 10, y: infoY, w: W - 20, h: 114 },
      pop: { x: 10, y: buttonsY, w: 346, h: 66 },
      refresh: { x: 364, y: buttonsY, w: 346, h: 66 },
      cards: Array.from({ length: 6 }, (_, i) => ({ x: 10 + i * (cardW + 7), y: cardsY, w: cardW, h: 170 })),
      // 暂停画面
      resume: row(0), sound: sound ? row(1) : null, music: sound ? row(2) : null, quit: row(sound ? 3 : 1),
      // 选难度画面
      modes: Object.keys(MODES).map((mode, i) => ({ mode, x: 20 + i * 231, y: H - safe.bottom / k - 24 - 330, w: 218, h: 330 })),
      rankAtMenu: { x: W - 20 - 206, y: H - safe.bottom / k - 24 - 330 - 16 - 66, w: 206, h: 66 },
      // 排行榜画面
      tabs: ['friends', 'mine'].map((tab, i) => ({ tab, x: 40 + i * 325, y: top + 158, w: 315, h: 72 })),
      list: { x: 40, y: top + 250, w: W - 80, h: H - safe.bottom / k - 24 - 88 - 26 - (top + 250) },
      grant: { x: 210, y: top + 480, w: 300, h: 84 },
      back: { x: 210, y: H - safe.bottom / k - 24 - 88, w: 300, h: 88 },
      titleY: Math.max(top + 150, H * 0.13),
    };
    const res = Math.min(size.dpr, 2);
    dots = size.w * res / W;
    for (const l of Object.values(layers)) l.view.dispose();
    layers = {};
    addLayer('top', { x: 0, y: top - 6, w: W, h: 62 + 44 + 14 });
    addLayer('bottom', { x: 0, y: buttonsY - 4, w: W, h: H - buttonsY + 4 });
    addLayer('info', { x: 0, y: infoY - 4, w: W, h: 122 });
    addLayer('damage', { x: W - 10 - DAMAGE.w, y: rowY + 54, w: DAMAGE.w, h: DAMAGE.head + DAMAGE.row * DAMAGE.most + 6 });
    addLayer('banner', { x: 0, y: rowY + 70, w: W, h: 160 });
    addLayer('bubble', { x: 0, y: 0, w: BUBBLE.w * 2 + BUBBLE.gap + 24, h: BUBBLE.h + 36 });
    addLayer('ghost', { x: 0, y: 0, w: GHOST, h: GHOST });
    addLayer('stage', { x: 0, y: 0, w: W, h: H });
    return { left: 2, right: size.w - 2, top: (rowY + 46) * k, bottom: (buttonsY - 12) * k, chests: [0, 1, 2].map((i) => relicX(i) * k) };
  }

  // 边缘对齐到真像素，字才不会糊
  function snap({ x, y, w, h }) {
    const [l, t] = [Math.floor(x * dots), Math.floor(y * dots)];
    return { l, t, w: Math.ceil(w * dots) + 1, h: Math.ceil(h * dots) + 1 };
  }
  function addLayer(name, rect) {
    const box = snap(rect);
    const canvas = platform.createCanvas(box.w, box.h);
    layers[name] = { rect, box, g: canvas.getContext('2d'), key: null, view: scene.hudLayer(canvas) };
    put(layers[name]);
  }
  function put({ box, view }, ...grow) {
    const [w, h] = [W * dots, H * dots];
    view.place({ x: box.l / w, y: box.t / h, w: box.w / w, h: box.h / h }, ...grow);
  }
  // key 和上次一样就不重画；null 表示这一层现在不显示。at：这一层挪到哪
  function paint(name, key, fn, at) {
    const l = layers[name];
    if (key === l.key) return;
    l.key = key;
    l.view.show(key !== null);
    if (key === null) return;
    if (at) move(l, at);
    g = l.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, l.box.w, l.box.h);
    g.setTransform(dots, 0, 0, dots, -l.box.l, -l.box.t);
    fn();
    l.view.changed();
  }

  function move(l, at, ...grow) {
    const { l: x, t: y } = snap({ ...l.rect, ...at });
    l.box = { ...l.box, l: x, t: y };
    put(l, ...grow);
  }

  const toDesign = (p) => ({ x: p.x / k, y: p.y / k });
  const spot = (x, y, z) => toDesign(scene.project(x, y, z));

  // ---- 画图小工具 ----
  function outline(r, radius) {
    g.beginPath();
    g.moveTo(r.x + radius, r.y);
    g.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, radius);
    g.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, radius);
    g.arcTo(r.x, r.y + r.h, r.x, r.y, radius);
    g.arcTo(r.x, r.y, r.x + r.w, r.y, radius);
    g.closePath();
  }
  function fade(r, a, b) { const f = g.createLinearGradient(0, r.y, 0, r.y + r.h); f.addColorStop(0, a); f.addColorStop(1, b); return f; }
  function panel(r, [a, b], stroke, radius = 14, line = 3) {
    outline(r, radius);
    g.fillStyle = fade(r, a, b);
    g.fill();
    if (stroke) { g.lineWidth = line; g.strokeStyle = stroke; g.stroke(); }
    outline({ x: r.x + line, y: r.y + line, w: r.w - line * 2, h: r.h - line * 2 }, Math.max(2, radius - line)); // 内侧高光
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(255,255,255,0.16)';
    g.stroke();
  }
  const SHADE = 'rgba(22,16,32,0.74)';
  function plate(r, fill = SHADE, radius = 14) { outline(r, radius); g.fillStyle = fill; g.fill(); } // 没有描边的底板，不抢眼
  function text(str, x, y, size, color, align = 'center', edge = 0) {
    g.font = `bold ${size}px sans-serif`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    if (edge) { g.lineWidth = edge; g.lineJoin = 'round'; g.strokeStyle = 'rgba(20,12,24,0.92)'; g.strokeText(str, x, y); }
    g.fillStyle = color;
    g.fillText(str, x, y);
  }
  function wrap(str, width, size) {
    g.font = `bold ${size}px sans-serif`;
    const lines = [''];
    for (const ch of str) {
      if (g.measureText(lines[lines.length - 1] + ch).width > width) lines.push('');
      lines[lines.length - 1] += ch;
    }
    return lines;
  }
  const middle = (r) => [r.x + r.w / 2, r.y + r.h / 2 + 2];
  function coin(x, y, r = 12) {
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = '#c97f12'; g.fill();
    g.beginPath(); g.arc(x, y - 1.5, r * 0.86, 0, Math.PI * 2); g.fillStyle = '#ffd24a'; g.fill();
    g.beginPath(); g.arc(x, y - 1.5, r * 0.5, 0, Math.PI * 2); g.lineWidth = 2; g.strokeStyle = '#d8941e'; g.stroke();
  }
  function person(x, y, s, color) {
    g.fillStyle = color;
    g.beginPath(); g.arc(x, y - s * 0.42, s * 0.34, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(x, y + s * 0.62, s * 0.62, Math.PI, 0); g.closePath(); g.fill();
  }
  function arrow(x, y, s, color, edge = 0) { // 向上的箭头
    g.beginPath();
    for (const [i, [dx, dy]] of [[0, -11], [11, 2], [4, 2], [4, 11], [-4, 11], [-4, 2], [-11, 2]].entries()) g[i ? 'lineTo' : 'moveTo'](x + dx * s, y + dy * s);
    g.closePath();
    if (edge) { g.lineWidth = edge; g.lineJoin = 'round'; g.strokeStyle = 'rgba(20,12,24,0.9)'; g.stroke(); }
    g.fillStyle = color; g.fill();
  }
  function price(cost, x, y, size, can, align = 'center') { // 金币图标 + 数字
    g.font = `bold ${size}px sans-serif`;
    const w = g.measureText(String(cost)).width;
    const left = align === 'center' ? x - (w + size + 2) / 2 : x - w - size - 2;
    coin(left + size * 0.42, y - 1, size * 0.42);
    text(String(cost), left + size + 2, y, size, can ? '#ffe27a' : '#ff8a7a', 'left');
  }

  // ---- 顶部 ----
  const bossLife = (s) => { const b = s.enemies.find((e) => e.type === 'boss' && !e.small); return b ? Math.ceil(b.hp / b.maxHp * 100) : null; };
  function drawTop(s) {
    plate(layout.lives);
    text(`♥ ${s.lives}`, ...middle(layout.lives), layout.slim ? 26 : 30, s.lives <= 3 ? '#ff7a66' : '#ffd9d0');
    plate(layout.gold);
    price(s.gold, ...middle(layout.gold), 31, true);
    plate(layout.wave);
    const total = s.plan.length;
    const hp = bossLife(s);
    if (hp !== null) { // 怪兽大王的血条直接画在波次牌里，场景里的会被挡住
      const r = { x: layout.wave.x + 5, y: layout.wave.y + 5, w: layout.wave.w - 10, h: layout.wave.h - 10 };
      if (hp > 2) plate({ ...r, w: Math.max(20, r.w * hp / 100) }, fade(r, '#f0603a', '#a81f2a'), 10);
      text(`${ENEMIES.boss.name} ${hp}%`, ...middle(layout.wave), 27, '#fff3dc', 'center', 5);
      return;
    }
    const [x, y] = middle(layout.wave);
    const wave = `${s.wave}/${total} 波`;
    if (s.wave >= total) { text('最终决战', x, y, 27, '#ff9a86'); return; }
    const wait = `${Math.ceil(s.waveTimer)}秒`;
    const { slim } = layout;
    if (slim) text(wave, layout.wave.x + 12, y, 24, '#ffffff', 'left'); else text(wave, x - 34, y, 28, '#ffffff');
    text(wait, layout.wave.x + layout.wave.w - (slim ? 10 : 14), y, slim ? 20 : 23, '#a9b2dc', 'right');
  }

  // 第二排：左边是已激活的羁绊，右边是下一个特殊关和暂停
  const specialChip = () => ({ x: layout.speed.x - 8 - 214, y: layout.rowY, w: 214, h: 44 });
  function drawRow(s, focus, speed) {
    chips = [];
    let x = 14;
    for (const { tag, count, tier } of s.synergies.filter((o) => o.tier > 0).slice(0, 6)) {
      const def = SYNERGIES[tag];
      const r = { x, y: layout.rowY, w: 55, h: 44 };
      plate(r, SHADE, 11);
      plate({ x: x + 4, y: r.y + 4, w: 32, h: 36 }, def.color, 9);
      if (focus.tag === tag) { outline(r, 11); g.lineWidth = 3; g.strokeStyle = '#ffffff'; g.stroke(); }
      text(def.mark, x + 20, r.y + 23, 23, '#ffffff');
      text(String(count), x + 45.5, r.y + 23, 23, ['', '#e8b48a', '#e6ecfa', '#ffd84a'][tier]);
      chips.push({ ...r, tag });
      x += 58;
    }
    const next = nextSpecial(s);
    if (next) {
      const r = specialChip();
      const first = SPECIALS[next.types[0]];
      plate(r, next.now ? first.color : SHADE, 11);
      if (focus.special) { outline(r, 11); g.lineWidth = 3; g.strokeStyle = '#ffffff'; g.stroke(); }
      g.save();
      outline({ x: r.x + 4, y: r.y + 4, w: 36, h: 36 }, 9);
      g.clip();
      g.fillStyle = next.now ? 'rgba(20,12,28,0.55)' : 'rgba(255,255,255,0.16)';
      g.fillRect(r.x, r.y, 44, 44);
      g.drawImage(scene.mugshot(next.types[0]), r.x + 1, r.y + 1, 42, 42);
      g.restore();
      const label = next.types.map((t) => SPECIALS[t].trait).join('+');
      const words = next.now ? label : `${next.wave} 波 ${label}`;
      fit(words, r.x + 48, r.y + 23, 23, r.w - 56, next.now ? '#1c1226' : first.color);
    }
    const fast = speed > 1;
    plate(layout.speed, fast ? '#ffc84a' : SHADE, 11);
    text(`${speed}x`, ...middle(layout.speed), 27, fast ? '#4a2805' : '#f2ecff');
    plate(layout.pause, SHADE, 11);
    g.fillStyle = '#f2ecff';
    const [px, py] = middle(layout.pause);
    for (const dx of [-9, 3]) g.fillRect(px + dx, py - 12, 6, 20);
  }
  function fit(str, x, y, size, width, color) { // 放不下就缩小字号
    g.font = `bold ${size}px sans-serif`;
    const w = g.measureText(str).width;
    text(str, x, y, w > width ? Math.floor(size * width / w) : size, color, 'left');
  }
  // 正在打的特殊关，或者下一个特殊关。地狱难度每波都有特性，all 表示这一波的怪全都带着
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
    s.towers.forEach((t, pad) => {
      if (!t || pad === focus.pad) return;
      const same = focus.card === t.type;
      if (!focus.card) {
        const cost = game.upgradePrice(pad);
        if (cost !== null && s.gold >= cost) list.push({ pad }); // 钱够升级：小箭头
      } else if (same) list.push({ pad, text: t.level >= maxLevel(t.type) ? '满级' : '升级', color: 0x9dff8a });
    });
    return list;
  }

  // 点中的单位：头顶弹出升级和卖出。grow 从 0 到 1，弹出来的过程
  function placeBubble(game, focus) {
    const t = game.state.towers[focus.pad];
    const [px, pz] = PADS[focus.pad];
    const head = spot(px, 1.5 * unitScale(t.type, t.level), pz);
    const { w, h, gap } = BUBBLE;
    const cx = Math.max(14 + w + gap / 2, Math.min(W - 14 - w - gap / 2, head.x));
    const top = Math.max(layout.rowY + 52, head.y - h - 20);
    bubble = { up: { x: cx - gap / 2 - w, y: top, w, h }, sell: { x: cx + gap / 2, y: top, w, h }, x: head.x, y: top + h };
  }
  function drawBubble(game, focus) {
    const s = game.state;
    const { w, h, gap } = BUBBLE;
    const cx = bubble.sell.x - gap / 2;
    const top = bubble.up.y;
    const cost = game.upgradePrice(focus.pad);
    const can = cost !== null && s.gold >= cost;
    const tail = Math.max(cx - w, Math.min(cx + w, bubble.x));
    g.beginPath(); g.moveTo(tail - 15, top + h - 6); g.lineTo(tail + 15, top + h - 6); g.lineTo(tail, top + h + 15); g.closePath();
    g.fillStyle = '#fff6dc'; g.fill();
    for (const [r, colors, on] of [[bubble.up, ['#6cc944', '#35852a'], can], [bubble.sell, ['#e07a4e', '#9a3a2a'], true]]) {
      plate({ x: r.x, y: r.y + 4, w: r.w, h: r.h }, 'rgba(10,6,16,0.45)', 18);
      panel(r, on ? colors : ['#6c6478', '#484252'], '#fff6dc', 18, 4);
    }
    const u = bubble.up;
    if (cost === null) { text('已满级', u.x + w / 2, u.y + h / 2 + 2, 29, '#ffe9a0'); } else {
      arrow(u.x + 27, u.y + 27, 0.95, can ? '#ffffff' : '#bdb5c8');
      text('升级', u.x + w / 2 + 14, u.y + 28, 27, can ? '#ffffff' : '#cfc8d8');
      price(cost, u.x + w / 2, u.y + 58, 25, can);
    }
    const q = bubble.sell;
    text('卖出', q.x + w / 2, q.y + 28, 27, '#ffffff');
    price(game.sellPrice(focus.pad), q.x + w / 2, q.y + 58, 25, true);
  }

  // ---- 说明板 ----
  function tagLabel(tag, x, y) {
    const def = SYNERGIES[tag];
    g.font = 'bold 22px sans-serif';
    const w = g.measureText(def.name).width + 20;
    panel({ x, y: y - 16, w, h: 32 }, [def.color, def.color], null, 8, 1);
    text(def.name, x + w / 2, y + 1, 22, '#ffffff');
    return x + w + 8;
  }
  function drawUnitInfo(id, level, note, stats, more) {
    const r = layout.info;
    const def = UNITS[id];
    const name = nameAt(id, level);
    text(name, r.x + 18, r.y + 28, 33, RARITY[def.rarity].color, 'left', 5);
    g.font = 'bold 33px sans-serif';
    let x = r.x + 18 + g.measureText(name).width + 14;
    x = tagLabel(def.faction, x, r.y + 28);
    tagLabel(def.role, x, r.y + 28);
    text(note, r.x + r.w - 16, r.y + 29, 24, '#cfc6de', 'right');
    const head = def.skill.active ? '主动' : '被动';
    panel({ x: r.x + 16, y: r.y + 51, w: 58, h: 30 }, def.skill.active ? ['#3a7ae0', '#2450a8'] : ['#6a5f80', '#4a4160'], null, 7, 1);
    text(head, r.x + 45, r.y + 67, 22, '#ffffff');
    const lines = wrap(`　　 ${def.skill.name}：${describeSkill(id, level)}`, r.w - 34, 25);
    lines.slice(0, 2).forEach((line, i) => text(line, r.x + 16, r.y + 67 + i * 32, 25, '#fff3dc', 'left'));
    if (lines.length > 1 || !stats) return;
    text(stats, r.x + 16, r.y + 99, 24, '#b9aecb', 'left');
    if (more) { g.font = 'bold 24px sans-serif'; text(more, r.x + 16 + g.measureText(stats).width + 16, r.y + 99, 24, '#9dff8a', 'left'); }
  }
  const statLine = (dmg, rate, range, short) => (!dmg ? '不攻击，只辅助' : short ? `伤害 ${Math.round(dmg)}　每秒 ${rate.toFixed(1)} 次` : `伤害 ${Math.round(dmg)}　每秒 ${rate.toFixed(1)} 次　射程 ${range.toFixed(1)}`);
  function drawInfo(game, focus, hint) {
    const s = game.state;
    const r = layout.info;
    const any = focus.card || focus.pad !== null || focus.tag || focus.special || focus.odds;
    if (!hint.text && !any) return; // 没点东西就不出说明板
    if (hint.warn || (hint.text && !any)) { // 新手提示和“金币不够”这类警告：一条细的，不挡地图
      g.font = 'bold 28px sans-serif';
      const w = Math.min(W - 30, g.measureText(hint.text).width + 56);
      const p = { x: (W - w) / 2, y: r.y + r.h - 54, w, h: 54 };
      plate(p, hint.warn ? 'rgba(58,20,26,0.94)' : SHADE, 27);
      if (hint.warn) { outline(p, 27); g.lineWidth = 3; g.strokeStyle = '#e0705a'; g.stroke(); }
      text(hint.text, ...middle(p), 28, hint.warn ? '#ffb8a4' : '#fff3dc');
      return;
    }
    plate(r, 'rgba(32,24,44,0.94)', 18);
    if (focus.card) {
      const u = UNITS[focus.card];
      drawUnitInfo(focus.card, 0, `${u.limit ? `场上 ${countOf(s.towers, focus.card)}/${u.limit} · ` : ''}占 ${u.pop} 人口`, statLine(u.dmg, u.rate, u.range));
      return;
    }
    if (focus.pad !== null) {
      const t = s.towers[focus.pad];
      const u = UNITS[t.type];
      const { v, id } = u.skill;
      const next = t.level >= maxLevel(t.type) ? '' : id === 'steal' ? `升级后偷 ${v[t.level + 1]} 金币${t.level + 1 === maxLevel(t.type) ? ' ×3' : ''}　射程 +${RANGE_UP}%` : u.dmg ? `升级后伤害 ${Math.round(t.s.atk * u.power[t.level + 1] / u.power[t.level])}　射程 +${RANGE_UP}%` : `升级后 ${v[t.level + 1]}%`;
      drawUnitInfo(t.type, t.level, t.level > maxLevel(t.type) ? '终极形态' : `${t.level + 1} 级`, t.s && statLine(t.s.atk, u.rate * t.s.haste, t.s.range, !!next), next);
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

  function button(r, colors, can) { panel(r, can ? colors : ['rgba(66,60,76,0.95)', 'rgba(44,40,54,0.95)'], null, 16, 2); }
  function drawButtons(game) {
    const s = game.state;
    const cost = game.popPrice();
    const pop = layout.pop;
    const rich = cost !== null && s.gold >= cost;
    button(pop, ['#c98a34', '#8a5218'], rich);
    person(pop.x + 32, pop.y + 34, 22, '#ffffff');
    text(`${game.popUsed()}/${s.popCap}`, pop.x + 56, pop.y + 35, 31, game.popUsed() >= s.popCap ? '#ffd2b0' : '#ffffff', 'left');
    if (cost === null) text('已满', pop.x + pop.w - 18, pop.y + 35, 27, '#cfc8d8', 'right');
    else { const wide = cost >= 1000; text('加人口', pop.x + pop.w - (wide ? 120 : 112), pop.y + 35, wide ? 23 : 25, rich ? '#fff0c8' : '#bdb5c8', 'right'); price(cost, pop.x + pop.w - 18, pop.y + 35, 28, rich, 'right'); }
    const ref = layout.refresh;
    const again = game.refreshPrice();
    button(ref, ['#3f86bd', '#24527f'], s.gold >= again);
    text('刷新塔卡', ref.x + 20, ref.y + 31, 28, '#ffffff', 'left');
    if (again) price(again, ref.x + ref.w - 18, ref.y + 31, 28, s.gold >= again, 'right');
    else text(s.freeRefreshes && s.refreshes ? `免费 ${s.freeRefreshes} 次` : '首次免费', ref.x + ref.w - 18, ref.y + 31, 27, '#d8ffb8', 'right');
    let x = ref.x + 20; // 底边的细条：白、蓝、金、红各占多少
    game.odds().forEach((v, i) => { const w = (ref.w - 40) * v / 100; g.fillStyle = RARITY[RANKS[i]].color; g.fillRect(x, ref.y + 54, w, 5); x += w; });
  }

  // ---- 塔卡 ----
  function drawCard(game, slot, focus) {
    const s = game.state;
    const id = s.hand[slot];
    const r = { ...layout.cards[slot] };
    const def = UNITS[id];
    const chosen = focus.slot === slot;
    const full = atLimit(s.towers, id);
    const dull = full || s.gold < def.cost;
    if (chosen) r.y -= 14;
    panel(r, CARD_BG[def.rarity], chosen ? '#ffffff' : null, 14, chosen ? 5 : 2);
    const art = { x: r.x + 4, y: r.y + 4, w: r.w - 8, h: 110 };
    g.save();
    outline(art, 11);
    g.clip();
    const cx = art.x + art.w / 2;
    const f = g.createRadialGradient(cx, art.y + 50, 6, cx, art.y + 50, 84); // 头像背光
    f.addColorStop(0, 'rgba(255,255,255,0.45)');
    f.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = f;
    g.fillRect(art.x, art.y, art.w, art.h);
    g.drawImage(scene.portrait(id), cx - 62, art.y - 3, 124, 124);
    if (dull) { g.fillStyle = 'rgba(22,16,32,0.5)'; g.fillRect(art.x, art.y, art.w, art.h); } // 买不起或已满就压暗
    g.restore();
    plate({ x: r.x + 4, y: r.y + 112, w: r.w - 8, h: r.h - 116 }, 'rgba(18,12,26,0.72)', 10);
    text(def.name, r.x + r.w / 2, r.y + 127, 24, dull ? '#cfc8d8' : '#ffffff');
    if (full) text('已上满', r.x + r.w / 2, r.y + 152, 21, '#cfc8d8'); else price(def.cost, r.x + r.w / 2, r.y + 153, 22, s.gold >= def.cost);
    // 左上角：占几人口
    plate({ x: r.x + 4, y: r.y + 4, w: 42, h: 28 }, 'rgba(18,12,26,0.7)', 9);
    person(r.x + 16, r.y + 19, 12, '#ffffff');
    text(String(def.pop), r.x + 34, r.y + 19, 22, game.popUsed() + def.pop <= s.popCap ? '#ffffff' : '#ff9a86');
    // 右上角：再上这张就能激活或提升的羁绊，图标和上面那排一样
    const field = s.towers.filter(Boolean).map((t) => t.type);
    if (full || field.includes(id)) return;
    const tier = (list, tag) => list.find((o) => o.tag === tag)?.tier || 0;
    const then = countSynergies([...field, id]);
    const up = [def.faction, def.role].filter((tag) => tier(then, tag) > tier(s.synergies, tag));
    up.forEach((tag, i) => {
      const b = { x: r.x + r.w - 34, y: r.y + 4 + i * 33, w: 30, h: 30 };
      plate(b, '#fff3c0', 9);
      plate({ x: b.x + 2.5, y: b.y + 2.5, w: 25, h: 25 }, SYNERGIES[tag].color, 7);
      text(SYNERGIES[tag].mark, b.x + 15, b.y + 16, 19, '#ffffff');
    });
  }

  // ---- 宝箱、横幅、结算 ----
  const relicX = (i) => W / 2 + (i - 1) * 238; // 三块牌子固定平分屏宽，任何屏幕都不会叠
  const relicBox = (i) => {
    const w = 228;
    return { x: relicX(i) - w / 2, y: spot(0, CHEST.y - 0.1, CHEST.z).y - 130, w, h: 320 };
  };
  const rerollBox = () => { const r = relicBox(1); return { x: W / 2 - 150, y: r.y + r.h + 22, w: 300, h: 76 }; };
  function drawRelics(s) {
    s.relicOffer.forEach((id, i) => {
      const r = relicBox(i);
      const plate = { x: r.x + 3, y: r.y + 172, w: r.w - 6, h: 146 };
      panel(plate, ['rgba(98,58,20,0.97)', 'rgba(48,26,12,0.97)'], '#ffcf5a', 16, 4);
      const cx = plate.x + plate.w / 2;
      text(RELICS[id].name, cx, plate.y + 34, 33, '#ffdf6a', 'center', 5);
      relicDesc(id, s).split('\n').forEach((line, n) => text(line, cx, plate.y + 80 + n * 36, 26, '#fff3dc'));
    });
    text('选一个宝箱', W / 2, relicBox(1).y - 26, 44, '#ffe9a0', 'center', 10);
    const again = rerollBox();
    if (!s.relicRerolls) { plate(again, 'rgba(22,16,32,0.6)', 20); text('已经换过了', ...middle(again), 28, '#b9aecb'); return; }
    panel(again, ['#8a63d8', '#4f3498'], '#e2d2ff', 20, 3);
    const [x, y] = [again.x + 50, again.y + again.h / 2]; // 两个首尾相接的箭头
    g.strokeStyle = g.fillStyle = '#ffffff';
    g.lineWidth = 4.5;
    g.lineCap = 'butt';
    for (const a of [0, Math.PI]) {
      const end = a + 2.3;
      g.beginPath(); g.arc(x, y, 15, a, end); g.stroke();
      const [ex, ey] = [x + Math.cos(end) * 15, y + Math.sin(end) * 15];
      const [dx, dy] = [-Math.sin(end), Math.cos(end)]; // 箭头朝着转的方向
      g.beginPath(); g.moveTo(ex + dx * 11, ey + dy * 11); g.lineTo(ex - dy * 9, ey + dx * 9); g.lineTo(ex + dy * 9, ey - dx * 9); g.closePath(); g.fill();
    }
    text('换一批', again.x + 80, y + 2, 34, '#ffffff', 'left');
    text('免费', again.x + again.w - 26, y + 2, 27, '#d8ffb8', 'right');
  }
  function drawBanner({ text: str, sub, color, face }) {
    const y = layout.rowY + 140;
    const f = g.createLinearGradient(0, 0, W, 0);
    for (const [q, a] of [[0, 0], [0.2, 0.82], [0.8, 0.82], [1, 0]]) f.addColorStop(q, `rgba(20,12,30,${a})`);
    g.fillStyle = f;
    g.fillRect(0, y - 46, W, sub ? 122 : 92);
    const x = face ? W / 2 + 62 : W / 2;
    if (face) g.drawImage(scene.mugshot(face), x - 262, y - 62, 144, 144); // 特殊关：带上怪的头像
    text(str, x, y, 50, color || '#ffe9a0', 'center', 9);
    if (sub) text(sub, x, y + 48, 28, '#fff3dc', 'center', 6);
  }

  // ---- 伤害 ----
  const damageBox = () => layers.damage.rect;
  // 矮屏幕上少列几行，不挡住右上角的石台
  const damageLimit = () => Math.max(3, Math.min(DAMAGE.most, Math.floor((spot(PADS[3][0], 0.9, PADS[3][1]).y - damageBox().y - DAMAGE.head) / DAMAGE.row)));
  function drawDamage(rows, open) {
    const box = damageBox();
    const head = { x: open ? box.x : box.x + box.w - 112, y: box.y, w: open ? box.w : 112, h: DAMAGE.head };
    plate({ ...head, h: open ? DAMAGE.head + rows.length * DAMAGE.row + 6 : DAMAGE.head }, 'rgba(22,16,32,0.62)', 12);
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
      const [menu, rank] = [0, 1].map((i) => ({ x: 114 + i * 252, y: again.y + again.h + 14, w: 240, h: 70 }));
      return { hero: { x: (W - hero) / 2, y: from, w: hero, h: hero }, ribbon, sub, coins, note, title, card, pitch, again, menu, rank, bottom: menu.y + menu.h };
    };
    const need = flow(0, 0).bottom;
    const more = Math.max(0, room - need);
    const scale = Math.min(1, room / need);
    return { ...flow(top + Math.max(0, room - flow(0, more).bottom) * 0.45, more), scale, top };
  }

  function rays(x, y, reach, color) { // 从头像背后散开的光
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
  // 中间放大一点再落回来，出场更有弹性
  const pop = (q) => (q >= 1 ? 1 : 1 + 2.7 * (q - 1) ** 3 + 1.7 * (q - 1) ** 2);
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
  function drawEnd(game, best, reveal, record) {
    const s = game.state;
    const won = s.phase === 'won';
    const at = endLayout(s);
    const part = (from, to) => { const q = Math.max(0, Math.min(1, (reveal - from) / (to - from))); return 1 - (1 - q) ** 3; };
    const rows = damageRows(s, 10);
    const sum = rows.reduce((n, o) => n + o.amount, 0);
    const f = g.createLinearGradient(0, 0, 0, H);
    for (const [q, c] of won ? [[0, 'rgba(70,38,92,0.95)'], [0.5, 'rgba(38,24,60,0.97)'], [1, 'rgba(20,12,34,0.98)']] : [[0, 'rgba(44,40,78,0.95)'], [0.5, 'rgba(28,24,50,0.97)'], [1, 'rgba(15,12,28,0.98)']]) f.addColorStop(q, c);
    g.fillStyle = f;
    g.fillRect(0, 0, W, H);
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
      text(won ? '守住了！' : '宝库被搬空了', cx, at.ribbon.y + at.ribbon.h / 2 + 3, won ? 58 : 50, '#ffffff', 'center', 9);
    });
    text(won ? `${MODES[s.mode].name}难度 · ${s.plan.length} 波全部守住` : `${MODES[s.mode].name}难度 · 守到第 ${s.wave} 波`, cx, at.sub, 28, '#d9cfee');

    // 金币
    const count = String(Math.round(s.stolen * part(0.2, 0.75)));
    const shine = g.createLinearGradient(0, at.coins - 42, 0, at.coins + 42);
    for (const [q, c] of [[0, '#fff6b8'], [0.5, '#ffd23f'], [1, '#f59a1e']]) shine.addColorStop(q, c);
    g.font = 'bold 92px sans-serif';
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
    const facts = [['守到波次', `${s.wave}/${s.plan.length}`], ['最终人口', `${game.popUsed()}/${s.popCap}`], ['打倒怪物', String(s.kills)]];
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
    rankButton(at.rank, 'rgba(255,255,255,0.13)');
    g.restore();
  }

  // ---- 排行榜 ----
  function rankButton(r, fill) { // 奖杯图标 + 字
    plate(r, fill, 22);
    const [x, y] = [r.x + r.w / 2 - 62, r.y + r.h / 2];
    g.strokeStyle = g.fillStyle = '#ffd24a';
    g.lineWidth = 3.5;
    g.beginPath(); g.arc(x - 9, y - 6, 6, Math.PI * 0.5, Math.PI * 1.5); g.moveTo(x + 9, y - 12); g.arc(x + 9, y - 6, 6, -Math.PI * 0.5, Math.PI * 0.5); g.stroke();
    g.beginPath(); g.moveTo(x - 10, y - 15); g.lineTo(x + 10, y - 15); g.lineTo(x + 8, y - 1); g.lineTo(x + 2.5, y + 5); g.lineTo(x + 2.5, y + 10); g.lineTo(x + 9, y + 15); g.lineTo(x - 9, y + 15); g.lineTo(x - 2.5, y + 10); g.lineTo(x - 2.5, y + 5); g.lineTo(x - 8, y - 1); g.closePath(); g.fill();
    text('排行榜', x + 28, y + 2, 32, '#fff3dc', 'left');
  }
  const day = (at) => { const d = new Date(at); return `${d.getMonth() + 1}月${d.getDate()}日`; };
  const NOTICE = {
    loading: ['正在读取好友成绩…'],
    denied: ['看好友成绩，需要你允许', '使用微信朋友信息'],
    failed: ['好友榜暂时打不开', '先看看自己的战绩吧'],
  };
  // rank：{ tab: friends | mine, state: loading | ok | denied | failed }。好友榜的内容由微信画在 list 这块地方
  function drawRank(rank, runs) {
    g.fillStyle = 'rgba(24,15,36,0.97)';
    g.fillRect(0, 0, W, H);
    const { list, tabs } = layout;
    text('排行榜', W / 2, tabs[0].y - 64, 66, '#ffdf6a', 'center', 10);
    if (platform.friends) {
      for (const r of tabs) {
        const on = r.tab === rank.tab;
        plate(r, on ? '#ffc84a' : 'rgba(255,255,255,0.1)', 20);
        text(r.tab === 'friends' ? '好友榜' : '我的战绩', ...middle(r), 32, on ? '#4a2805' : '#cfc4e6');
      }
    } else text('按偷到的金币排', W / 2, tabs[0].y + 26, 30, '#cfc4e6');
    if (rank.tab === 'friends') {
      (NOTICE[rank.state] || []).forEach((line, i) => text(line, W / 2, list.y + 90 + i * 48, 32, '#cfc4e6'));
      if (rank.state === 'denied') { panel(layout.grant, ['#ffc84a', '#e08a1a'], '#fff0b0', 22, 4); text('去允许', ...middle(layout.grant), 36, '#4a2805'); }
    } else if (!runs.length) text('还没有战绩，先去偷一局吧', W / 2, list.y + 90, 32, '#cfc4e6');
    else {
      const rows = runs.map((o) => ({ score: o.stolen, note: [MODES[o.mode].name, o.won ? '通关' : `第 ${o.wave} 波`, o.at && day(o.at)].filter(Boolean).join(' · ') }));
      g.save();
      g.translate(list.x, list.y);
      drawRows(g, rows, { width: list.w, height: list.h, pitch: Math.min(PITCH, (list.h + 10) / 10) });
      g.restore();
    }
    plate(layout.back, 'rgba(255,255,255,0.14)', 24);
    text('返回', ...middle(layout.back), 36, '#efe8ff');
  }

  // ---- 选难度 ----
  const MODE_LOOK = {
    easy: { colors: ['rgba(62,150,96,0.95)', 'rgba(22,70,58,0.96)'], edge: '#b8f0a8', face: 'grunt', line: '新手从这里开始' },
    hard: { colors: ['rgba(178,56,64,0.95)', 'rgba(74,18,44,0.96)'], edge: '#ffb49a', face: 'warlord', line: '怪更厚，特性多' },
    hell: { colors: ['rgba(122,50,158,0.96)', 'rgba(38,12,58,0.97)'], edge: '#ff9d5c', face: 'boss', line: '每波都带特性' },
  };
  function drawMenu(records) {
    const f = g.createLinearGradient(0, 0, 0, H);
    for (const [q, a] of [[0, 0.78], [0.27, 0.3], [0.4, 0.05], [0.58, 0.1], [0.72, 0.7], [1, 0.9]]) f.addColorStop(q, `rgba(24,14,38,${a})`);
    g.fillStyle = f;
    g.fillRect(0, 0, W, H);
    const y = layout.titleY;
    const shine = g.createLinearGradient(0, y - 60, 0, y + 60);
    for (const [q, c] of [[0, '#fff6b8'], [0.5, '#ffcf3a'], [1, '#f08a1a']]) shine.addColorStop(q, c);
    text(platform.title, W / 2, y + 7, 122, 'rgba(20,8,30,0.6)', 'center', 26);
    text(platform.title, W / 2, y, 122, shine, 'center', 20);
    text('智取怪物金币，守住宝库', W / 2, y + 96, 32, '#ffe9c8', 'center', 7);
    rankButton(layout.rankAtMenu, SHADE);
    text('选个难度开始', 26, layout.modes[0].y - 46, 34, '#fff3dc', 'left', 6);
    for (const r of layout.modes) {
      const mode = MODES[r.mode];
      const look = MODE_LOOK[r.mode];
      const best = records[r.mode];
      panel(r, look.colors, look.edge, 26, 4);
      const x = r.x + r.w / 2;
      g.drawImage(scene.mugshot(look.face), x - 66, r.y + 2, 132, 132);
      text(mode.name, x, r.y + 152, 50, '#ffffff', 'center', 8);
      text(`${mode.waves.length} 波`, x, r.y + 200, 34, '#ffe9a0', 'center', 6);
      text(look.line, x, r.y + 239, 25, 'rgba(255,255,255,0.85)');
      const bar = { x: r.x + 14, y: r.y + r.h - 64, w: r.w - 28, h: 50 };
      plate(bar, 'rgba(14,8,22,0.45)', 14);
      text(best.wins ? `已通关 ${best.wins} 次` : best.wave ? `最远第 ${best.wave} 波` : '还没玩过', ...middle(bar), 26, best.wins ? '#ffe27a' : '#e6dcf4');
    }
  }

  // ---- 暂停 ----
  function drawPause(s, muted, music) {
    g.fillStyle = 'rgba(18,12,28,0.72)';
    g.fillRect(0, 0, W, H);
    text('暂停', W / 2, layout.resume.y - 96, 72, '#fff3dc', 'center', 10);
    text(`${MODES[s.mode].name}难度 · 第 ${s.wave}/${s.plan.length} 波`, W / 2, layout.resume.y - 36, 28, '#cfc4e6');
    panel(layout.resume, ['#ffc84a', '#e08a1a'], '#fff0b0', 22, 4);
    text('继续', ...middle(layout.resume), 38, '#4a2805');
    for (const [r, label, on, icon] of [[layout.sound, '音效', !muted, speaker], [layout.music, '音乐', music, notes]]) {
      if (!r) continue;
      plate(r, 'rgba(255,255,255,0.13)', 22);
      drawSwitch(r, on, icon);
      text(label, r.x + 86, r.y + r.h / 2 + 2, 33, '#ffffff', 'left');
      text(on ? '开' : '关', r.x + r.w - 32, r.y + r.h / 2 + 2, 33, on ? '#9dff8a' : '#ff9a86', 'right');
    }
    plate(layout.quit, 'rgba(255,255,255,0.13)', 22);
    text('重新选难度', ...middle(layout.quit), 33, '#ffd0c0');
  }

  // 只在新手阶段给提示，其余时候让画面空着
  function hintFor(game, message) {
    const s = game.state;
    if (message) return { text: message, warn: true };
    if (s.phase === 'relic') return {};
    const field = s.towers.filter(Boolean);
    if (!field.length) return { text: '把塔卡拖到石台上，或者点卡再点石台' };
    if (s.wave <= 3 && field.every((t) => t.level === 0) && s.towers.some((t, i) => t && s.gold >= game.upgradePrice(i))) return { text: '点场上的单位，可以升级或卖出' };
    return {};
  }

  return {
    resize,
    // ui：{ screen: menu | play | pause | rank, focus: { slot, card, pad, tag, special, odds, over }, drag: 手指位置, grow, message, banner, records, runs, rank, speed, muted, music, chart: 伤害面板展开还是收起，不传就展开, reveal: 结算画面的出场进度, record: 这一局刷新了最高纪录 }
    draw(game, { screen, focus, drag, grow, message, banner, records, runs, rank, speed, muted, music, chart = true, reveal = 1, record = false }) {
      const s = game.state;
      const menu = screen === 'menu' || screen === 'rank'; // 都不显示对局里的东西
      const hint = menu ? {} : hintFor(game, message);
      const over = s.phase === 'won' || s.phase === 'lost';
      const relic = s.phase === 'relic';
      const field = !menu && !over; // 正在打：顶栏、底栏都在
      const live = field && screen !== 'pause'; // 没暂停：说明、横幅、按钮才出现
      const next = field ? nextSpecial(s) : null;
      const levels = s.towers.map((t) => t && t.type + t.level);

      // 金币跳得很勤，隔几帧画一次就够
      const top = field ? JSON.stringify([s.lives, s.wave, Math.ceil(s.waveTimer), bossLife(s), s.synergies, next, focus.tag, focus.special, speed]) : null;
      goldAt += 1;
      if (top === null || goldAt >= GOLD_EVERY || !layers.top.key?.endsWith(top)) {
        goldAt = 0;
        paint('top', top && `${s.gold}|${top}`, () => { drawTop(s); drawRow(s, focus, speed); });
      }
      const rich = (cost) => cost !== null && s.gold >= cost;
      paint('bottom', field ? JSON.stringify([s.hand, s.hand.map((id) => rich(UNITS[id].cost)), levels, s.synergies, s.popCap, game.popPrice(), rich(game.popPrice()), game.refreshPrice(), rich(game.refreshPrice()), s.freeRefreshes, s.refreshes, s.wave, focus.slot]) : null, () => {
        drawButtons(game);
        s.hand.forEach((_, i) => drawCard(game, i, focus));
      });
      const any = focus.card || focus.pad !== null || focus.tag || focus.special || focus.odds;
      const stats = focus.pad !== null && s.towers[focus.pad]?.s;
      paint('info', live && (hint.text || any) ? JSON.stringify([focus, hint, levels, s.synergies, s.popCap, s.wave, focus.special && next, stats && [Math.round(stats.atk), stats.haste.toFixed(2), stats.range]]) : null, () => drawInfo(game, focus, hint));
      damage.at += 1;
      if (damage.of !== s || damage.at >= DAMAGE_EVERY) damage = { ...damage, of: s, at: 0, rows: field ? damageRows(s, damageLimit()) : [] };
      const showDamage = live && !relic && !banner && damage.rows.length > 0; // 横幅出来时让开
      const open = chart;
      damage.tap = showDamage ? { ...damageBox(), ...(open ? { h: DAMAGE.head + damage.rows.length * DAMAGE.row + 6 } : { x: W - 10 - 112, w: 112, h: DAMAGE.head }), open } : null; // 展开时点面板哪里都能收起
      paint('damage', showDamage ? JSON.stringify([open, open && damage.rows.map((o) => [o.name, short(o.amount)])]) : null, () => drawDamage(damage.rows, open));
      paint('banner', live && !relic && banner ? banner.text : null, () => drawBanner(banner));
      if (live && !relic && focus.pad !== null && s.towers[focus.pad]) {
        placeBubble(game, focus);
        const cost = game.upgradePrice(focus.pad);
        paint('bubble', JSON.stringify([focus.pad, levels[focus.pad], cost, rich(cost), game.sellPrice(focus.pad)]), () => drawBubble(game, focus), { x: bubble.up.x - 12, y: bubble.up.y - 10 });
        put(layers.bubble, grow, bubble.x / W, bubble.y / H); // 弹出来的过程只缩放，不重画
      } else { bubble = null; paint('bubble', null); }
      if (live && drag && focus.card) {
        const p = toDesign(drag);
        const foot = focus.over === null ? { x: p.x, y: p.y - 30 } : spot(PADS[focus.over][0], 0.1, PADS[focus.over][1]); // 到了石台上就吸过去
        const at = { x: foot.x - GHOST / 2, y: foot.y - GHOST * 0.94 };
        paint('ghost', focus.card, () => g.drawImage(scene.portrait(focus.card), at.x, at.y, GHOST, GHOST), at);
        move(layers.ghost, at, 0.92, foot.x / W, foot.y / H);
      } else paint('ghost', null);
      const stage = screen === 'rank' ? [rank, runs] : menu ? [records] : over ? [s.phase, s.stolen, game.popUsed(), reveal] : screen === 'pause' ? [muted, music, s.wave, relic && [s.relicOffer, s.relicRerolls]] : relic ? [s.relicOffer, s.relicRerolls] : null;
      paint('stage', stage && JSON.stringify([screen, stage]), () => {
        if (screen === 'rank') drawRank(rank, runs);
        else if (menu) drawMenu(records);
        else if (over) drawEnd(game, records[s.mode], reveal, record);
        else { if (relic) drawRelics(s); if (screen === 'pause') drawPause(s, muted, music); }
      });
      scene.label(live && !relic ? unitLabels(game, focus) : []);
    },
    // 好友榜画在屏幕的哪一块（逻辑像素），scale 是设计尺寸到逻辑像素的倍数
    listArea: () => ({ x: layout.list.x * k, y: layout.list.y * k, w: layout.list.w * k, h: layout.list.h * k, scale: k }),
    // 离手指最近的石台，太远就是 null
    padAt(point, state, reach = 76) {
      const { x, y } = toDesign(point);
      let best = null;
      PADS.forEach(([px, pz], index) => {
        const p = spot(px, state.towers[index] ? 0.5 : 0.2, pz);
        const d = Math.hypot(p.x - x, (p.y - y) * 0.85);
        if (d < reach && (!best || d < best.d)) best = { index, d };
      });
      return best && best.index;
    },
    // 点到了什么：{ kind, index }
    pick(point, state, screen, focus, rank) {
      const { x, y } = toDesign(point);
      const near = (r, d = 0) => !!r && inside({ x: r.x - d, y: r.y - d, w: r.w + d * 2, h: r.h + d * 2 }, x, y);
      const first = (...kinds) => { const kind = kinds.find((q) => near(layout[q])); return kind ? { kind } : null; };
      if (screen === 'rank') {
        const r = platform.friends && layout.tabs.find((o) => near(o));
        if (r) return { kind: 'tab', tab: r.tab };
        if (rank?.tab === 'friends' && rank.state === 'denied' && near(layout.grant, 6)) return { kind: 'grant' };
        return near(layout.back, 8) ? { kind: 'back' } : null;
      }
      if (screen === 'menu') {
        if (near(layout.rankAtMenu, 6)) return { kind: 'rank' };
        const r = layout.modes.find((o) => near(o));
        return r ? { kind: 'mode', mode: r.mode } : null;
      }
      if (state.phase === 'won' || state.phase === 'lost') {
        const at = endLayout(state);
        const p = { x: W / 2 + (x - W / 2) / at.scale, y: at.top + (y - at.top) / at.scale };
        const kind = ['again', 'menu', 'rank'].find((q) => inside(at[q], p.x, p.y));
        return kind ? { kind } : null;
      }
      if (screen === 'pause') return first('resume', 'sound', 'music', 'quit');
      if (state.phase === 'play' && near(layout.speed, 4)) return { kind: 'speed' };
      if (near(layout.pause, 9)) return { kind: 'pause' };
      if (state.phase === 'relic') {
        if (state.relicRerolls && near(rerollBox(), 6)) return { kind: 'reroll' };
        const index = state.relicOffer.findIndex((_, i) => near(relicBox(i)));
        return index >= 0 ? { kind: 'relic', index } : null;
      }
      if (focus.pad !== null && bubble) {
        if (near(bubble.up, 4)) return { kind: 'upgrade' };
        if (near(bubble.sell, 4)) return { kind: 'sell' };
      }
      if (near(damage.tap, 5)) return { kind: 'chart', open: damage.tap.open };
      const card = layout.cards.findIndex((r) => near(r));
      if (card >= 0) return { kind: 'card', index: card };
      const chip = chips.find((r) => near(r, 5));
      if (chip) return { kind: 'tag', tag: chip.tag };
      if (near(specialChip(), 4) && nextSpecial(state)) return { kind: 'special' };
      const button = first('pop', 'refresh') || (near(layout.wave, 4) ? { kind: 'odds' } : null);
      if (button) return button;
      const index = this.padAt(point, state);
      return index === null ? null : { kind: 'pad', index };
    },
  };
}
