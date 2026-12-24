// 同时跑很多组自动对局：每组切成小段，分给几个线程，结果和一局一局跑完全一样。
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { playGame } from './bots.mjs';

const SLICE = 5; // 一次交给线程几局
const THREADS = Math.max(2, Math.min(6, availableParallelism() - 2)); // 留两个核，别把电脑占满

// jobs：{ 名字: { bot, games, mode, map, from } } → { 名字: { win, wave, stolen, stuck, mid } }，都是平均值，stuck 是卡住的局数，mid 是一半的局能走到第几波（无尽模式偶尔走得特别远，平均值会被拉高）
export async function surveys(jobs) {
  const queue = [];
  const sums = {};
  for (const [name, { bot, games, mode = 'easy', map, from = 1 }] of Object.entries(jobs)) {
    sums[name] = { win: 0, wave: 0, stolen: 0, stuck: 0, games, ends: [] };
    for (let at = 0; at < games; at += SLICE) queue.push({ name, bot, mode, map, from: from + at, games: Math.min(SLICE, games - at) });
  }
  await Promise.all(Array.from({ length: Math.min(THREADS, queue.length) }, () => new Promise((done, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url));
    const next = () => (queue.length ? worker.postMessage(queue.shift()) : worker.terminate().then(done));
    worker.on('message', ({ name, ends, ...part }) => { sums[name].ends.push(...ends); for (const [k, v] of Object.entries(part)) sums[name][k] += v; next(); });
    worker.on('error', fail);
    next();
  })));
  for (const s of Object.values(sums)) {
    for (const k of ['win', 'wave', 'stolen']) s[k] /= s.games;
    s.mid = s.ends.sort((a, b) => a - b)[Math.floor(s.ends.length / 2)];
  }
  return sums;
}

if (!isMainThread) {
  parentPort.on('message', ({ name, bot, mode, map, from, games }) => {
    const part = { name, win: 0, wave: 0, stolen: 0, stuck: 0, ends: [] };
    for (let i = 0; i < games; i++) {
      const s = playGame(bot, from + i, mode, map).state;
      part.win += s.phase === 'won' ? 1 : 0;
      part.wave += s.wave;
      part.ends.push(s.wave);
      part.stolen += s.stolen;
      part.stuck += s.phase === 'play' ? 1 : 0;
    }
    parentPort.postMessage(part);
  });
}
