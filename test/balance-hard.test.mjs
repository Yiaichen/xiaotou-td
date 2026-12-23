import test from 'node:test';
import assert from 'node:assert/strict';
import { survey } from '../tools/bots.mjs';

// 困难故意很难：自动玩家偶尔才赢一局
test('困难：有打法能撑过一半以上的波次，不会卡住', () => {
  const s = survey('saints', 15, { mode: 'hard' });
  assert.ok(s.wave >= 17, `平均到第 ${s.wave} 波`);
  assert.equal(s.stuck, 0);
});
test('困难：只用白卡走不远', () => {
  const s = survey('whiteOnly', 15, { mode: 'hard' });
  assert.equal(s.win, 0);
  assert.ok(s.wave < 20, `平均到第 ${s.wave} 波`);
});
// 地狱是给高手的：自动玩家赢不了，但开头不能一上来就输
test('地狱：比困难更难，但开头撑得住，不会卡住', () => {
  const s = survey('saints', 40, { mode: 'hell' });
  assert.ok(s.wave >= 10 && s.wave < survey('saints', 40, { mode: 'hard' }).wave, `平均到第 ${s.wave} 波`);
  assert.ok(s.win <= 0.2);
  assert.equal(s.stuck, 0);
});
