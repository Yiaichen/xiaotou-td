import test from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_MAP, MAPS } from '../src/core/maps.js';
import { surveys } from '../tools/surveys.mjs';

const OTHERS = Object.keys(MAPS).filter((id) => id !== FIRST_MAP);
const BUYERS = ['skilled', 'thieves', 'hunter'];
const all = await surveys({
  saints: { bot: 'saints', games: 40 },
  ...Object.fromEntries(BUYERS.map((bot) => [bot, { bot, games: 40 }])),
  whiteOnly: { bot: 'whiteOnly', games: 40 },
  random: { bot: 'random', games: 40 },
  hard: { bot: 'saints', games: 100, mode: 'hard' }, // 这两项要比中位数，40 局不够稳
  hardWhite: { bot: 'whiteOnly', games: 15, mode: 'hard' },
  hell: { bot: 'saints', games: 100, mode: 'hell' },
  ...Object.fromEntries(OTHERS.flatMap((map) => [[map, { bot: 'saints', games: 40, map }], [`${map} hard`, { bot: 'saints', games: 15, mode: 'hard', map }]])),
});

// 金卡 300、红卡 500，升级同价（用户定的），所以先把小偷养到盗圣再买贵的才过得了；不养小偷直接追高品质基本过不了
test('先养出盗圣的打法能赢，也会输，不会卡住', () => {
  assert.ok(all.saints.win >= 0.3 && all.saints.win <= 0.85, `通关率 ${all.saints.win}`);
  assert.equal(all.saints.stuck, 0);
});
test('别的打法不如先养盗圣，也不会卡住', () => {
  for (const name of BUYERS) {
    assert.ok(all[name].win < all.saints.win, `${name} 通关率 ${all[name].win}`);
    assert.equal(all[name].stuck, 0);
  }
});
test('只用白卡和乱点过不了关', () => {
  assert.ok(all.whiteOnly.win <= 0.1);
  assert.equal(all.random.win, 0);
});
// 困难故意很难：自动玩家偶尔才赢一局
test('困难：有打法能撑过一半以上的波次，只用白卡走不远，不会卡住', () => {
  assert.ok(all.hard.wave >= 17, `平均到第 ${all.hard.wave} 波`);
  assert.equal(all.hard.stuck, 0);
  assert.equal(all.hardWhite.win, 0);
  assert.ok(all.hardWhite.wave < 20, `平均到第 ${all.hardWhite.wave} 波`);
});
// 无尽模式是给高手的：总有守不住的时候，但开头不能一上来就输
test('无尽模式：比困难更难，但开头撑得住，谁都守不到头', () => {
  assert.ok(all.hell.mid >= 10 && all.hell.mid < all.hard.mid, `一半的局到第 ${all.hell.mid} 波，困难是 ${all.hard.mid}`); // 融合出隐藏卡的局能走到上百波，看平均会被拉高
  assert.equal(all.hell.win, 0);
  assert.equal(all.hell.stuck, 0);
});
test('换一张地图，难度差不多，不会卡住', () => {
  for (const map of OTHERS) {
    const [easy, hard] = [all[map], all[`${map} hard`]];
    assert.ok(easy.win >= 0.25 && easy.win <= 0.85, `${map} 通关率 ${easy.win}`);
    assert.ok(Math.abs(hard.wave - all.hard.wave) < 4.5, `${map} 困难平均到第 ${hard.wave} 波，${FIRST_MAP} 是 ${all.hard.wave}`);
    assert.equal(easy.stuck + hard.stuck, 0, map);
  }
});
