// 音效试听页：只在浏览器里用，不进小游戏包。音量和游戏里一样。
import { RECIPES } from '../tools/sounds/recipes.mjs';
import { MUSIC, SOUNDS } from './sounds.js';
import { UNITS } from './core/units.js';

const GROUPS = [
  ['技能', (n) => n.startsWith('cast-')], ['普通攻击：出手', (n) => n.startsWith('fire-')], ['普通攻击：命中', (n) => n.startsWith('hit-')],
  ['爆炸', (n) => n.startsWith('blast-')], ['怪物', (n) => /^(die|boss)-/.test(n) || n === 'leak'], ['局势', (n) => ['wave', 'relic-offer', 'relic', 'win', 'lose'].includes(n)],
  ['界面和建造', (n) => /^(build-|tap|no|upgrade|sell|refresh|pop|synergy)/.test(n)], ['金币', (n) => n.startsWith('steal')], ['特殊攻击', () => true],
];
const owner = Object.fromEntries(Object.values(UNITS).map((u) => [`cast-${u.skill.id}`, u.name]));
const list = document.getElementById('list');
const ctx = new AudioContext();
const cache = {};
const left = new Set(Object.keys(SOUNDS));
let count = 0;

async function play(name) {
  await ctx.resume();
  cache[name] ||= fetch(`audio/${name}.mp3`).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b));
  const node = ctx.createBufferSource();
  const gain = ctx.createGain();
  node.buffer = await cache[name];
  gain.gain.value = SOUNDS[name][0];
  node.connect(gain).connect(ctx.destination);
  node.start();
}
// 背景音乐：点一下放，再点一下停，循环方式和音量与游戏里一样
let song = null;
document.getElementById('music').onclick = async ({ currentTarget: b }) => {
  if (song) { const old = song; song = null; try { old.stop(); } catch { /* 还没开始放 */ } b.classList.remove('playing'); return; }
  b.classList.add('playing');
  song = ctx.createBufferSource();
  const node = song;
  await ctx.resume();
  node.buffer = await fetch(`audio/${MUSIC.file}.mp3`).then((r) => r.arrayBuffer()).then((x) => ctx.decodeAudioData(x));
  if (song !== node) return;
  const gain = ctx.createGain();
  gain.gain.value = MUSIC.volume;
  Object.assign(node, { loop: true, loopStart: MUSIC.from, loopEnd: MUSIC.from + MUSIC.length });
  node.connect(gain).connect(ctx.destination);
  node.start(0, MUSIC.from);
};
for (const [title, match] of GROUPS) {
  const names = [...left].filter(match);
  const box = document.createElement('section');
  box.innerHTML = `<h2>${title} <small>${names.length}</small></h2><div></div>`;
  for (const name of names) {
    left.delete(name);
    count += 1;
    const b = document.createElement('button');
    b.innerHTML = `${RECIPES[name][0]}<small>${owner[name] || ''} ${name}</small>`;
    b.onclick = () => { play(name); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); };
    box.lastElementChild.append(b);
  }
  list.append(box);
}
document.getElementById('count').textContent = count;
