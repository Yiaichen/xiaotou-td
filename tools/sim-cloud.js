// wx-sim.html?world=1 用：假的云端，跑真的云函数代码。不进任何发布包
import createBoard from '../platforms/wechat/cloud/board/board.js';
import { createFakeCloud } from './fake-cloud.mjs';

const KEY = 'sim-cloud';
const box = createFakeCloud({ check: (name) => (/坏|加微信/.test(name) ? 'risky' : 'pass') });
const pals = [['一口吃个瓜', 563494, 107, '盗亦有道，在下不送了'], ['摸鱼冠军🐟', 98200, 41, '上班摸鱼练出来的'], ['小王', 62610, 29], ['阿杰在路上', 31400, 30, '下一站：第一名'], ['Lily', 12800, 24], ['老陈', 5100, 15], ['豆包', 900, 9]];
for (let i = 0; i < 53; i++) pals.push([`路人${i + 1}`, 880 - i * 9, 8]);
const add = (map, list) => list.forEach(([name, stolen, wave, words = ''], i) => box.docs.set(`o${i}-${map}`, { _id: `o${i}-${map}`, player: `o${i}`, map, name, stolen, wave, words, at: i }));
add('forest', pals);
add('snow', pals.slice(3, 9)); // 绿洲古道和月夜王城还没有人
for (const d of JSON.parse(sessionStorage.getItem(KEY) || '[]')) box.docs.set(d._id, d);
const main = createBoard(box.cloud, { idOf: (openid) => openid }); // 浏览器里没有 Node 的 crypto
window.simCloud = async (data) => {
  const answer = await main(JSON.parse(JSON.stringify(data)));
  sessionStorage.setItem(KEY, JSON.stringify([...box.docs.values()].filter((d) => !/^o\d+-/.test(d._id))));
  return answer;
};
