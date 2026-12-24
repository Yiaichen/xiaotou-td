// 图鉴页：看全部模型、每级形态和技能，只在浏览器里用，不进小游戏包。
// ?still 静止不动；?close 按卡面取景；?ids=thief,king 只看几个；?size=300 每格大小
import { WebGLRenderer } from '../vendor/three/three.module.js';
import { UNITS, UNIT_IDS, HIDDEN_IDS, RARITY, SYNERGIES, describeHidden, describeSkill, isHidden, maxLevel, nameAt } from './core/units.js';
import { ENEMIES, SPECIALS } from './core/config.js';
import { createStudio } from './view/portraits.js';

const params = new URLSearchParams(location.search);
const only = params.get('ids')?.split(',');
const SIZE = Number(params.get('size')) || 360;
const canvas = document.createElement('canvas');
const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(SIZE, SIZE, false);
const studio = createStudio(renderer);
const list = document.getElementById('list');
const nav = document.getElementById('nav');
const cards = [];

function card(keys, title, sub, text, color, tags) {
  const el = document.createElement('article');
  el.style.setProperty('--c', color);
  el.style.setProperty('--n', keys.length);
  el.innerHTML = `<div class="forms">${keys.map(([, label]) => `<figure><canvas width="${SIZE}" height="${SIZE}"></canvas><figcaption>${label}</figcaption></figure>`).join('')}</div><div class="text"><h2>${title}</h2><small>${sub}</small><br>${text}</div>`;
  el.dataset.tags = tags;
  list.append(el);
  cards.push({ el, views: [...el.querySelectorAll('canvas')].map((c, i) => ({ key: keys[i][0], g: c.getContext('2d') })), drawn: false });
}
for (const rarity of Object.keys(RARITY)) {
  for (const id of [...UNIT_IDS, ...HIDDEN_IDS].filter((u) => UNITS[u].rarity === rarity && (!only || only.includes(u)))) {
    const u = UNITS[id];
    const levels = Array.from({ length: u.names?.length ?? maxLevel(id) + 1 }, (_, i) => [`${id}:${i}`, u.names ? nameAt(id, i) : `${i + 1} 级`]);
    if (isHidden(id)) {
      card([[`${id}:0`, u.parents.map((p) => UNITS[p].name).join(' + ')]], u.name, `隐藏 · ${u.pop} 人口 · ${[...new Set([...u.factions, ...u.roles])].map((t) => SYNERGIES[t].name).join(' · ')}`, `${describeHidden(id).map((o) => `<b>${o.skill.active ? '主动' : '被动'}·${o.skill.name}</b> ${o.words}`).join('<br>')}<br>每 50 个：${u.active.more}`, RARITY.hidden.color, `hidden ${[...u.factions, ...u.roles].join(' ')}`);
      continue;
    }
    card(levels, u.name, `${RARITY[rarity].name} · ${u.pop} 人口${u.limit ? ` · 最多 ${u.limit} 个` : ''} · ${SYNERGIES[u.faction].name} · ${SYNERGIES[u.role].name}`, `<b>${u.skill.active ? '主动' : '被动'}·${u.skill.name}</b> ${describeSkill(id, 0)}<br>满级：${describeSkill(id, maxLevel(id))}`, RARITY[rarity].color, `${rarity} ${u.faction} ${u.role}`);
  }
}
for (const id of Object.keys(ENEMIES).filter((e) => !only || only.includes(e))) card([[`enemy:${id}`, '']], ENEMIES[id].name, SPECIALS[id] ? `特殊怪 · ${SPECIALS[id].trait}` : '怪物', SPECIALS[id] ? `${SPECIALS[id].desc}<br>${SPECIALS[id].tip}` : `护甲 ${ENEMIES[id].armor}`, '#a89a8a', 'enemy');

const filters = [['', '全部'], ...Object.entries(RARITY).map(([k, r]) => [k, k === 'hidden' ? '隐藏卡' : `${r.name}色`]), ...Object.entries(SYNERGIES).map(([k, s]) => [k, s.name]), ['enemy', '怪物']];
for (const [tag, label] of filters) {
  const b = document.createElement('button');
  b.textContent = label;
  b.setAttribute('aria-pressed', String(!tag));
  b.onclick = () => {
    nav.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    for (const c of cards) c.el.hidden = !!tag && !c.el.dataset.tags.split(' ').includes(tag);
  };
  nav.append(b);
}

const still = params.has('still');
const seen = new Set();
const watch = new IntersectionObserver((entries) => entries.forEach((e) => { const c = cards.find((o) => o.el === e.target); if (e.isIntersecting) seen.add(c); else seen.delete(c); }), { rootMargin: '200px' });
cards.forEach((c) => watch.observe(c.el));
function frame(now) {
  const t = still ? 0.6 : now / 1000;
  for (const c of seen) {
    if (still && c.drawn) continue;
    for (const { key, g } of c.views) {
      studio.draw(key, { turn: still ? 0.35 : 0.35 + Math.sin(t * 0.7) * 0.7, time: t, hit: still ? 0 : Math.max(0, Math.sin(t * 2.4)) ** 6, close: params.has('close') });
      g.clearRect(0, 0, SIZE, SIZE);
      g.drawImage(canvas, 0, 0);
    }
    c.drawn = true;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.gallery = { cards, studio };
window.galleryCanvas = canvas;
