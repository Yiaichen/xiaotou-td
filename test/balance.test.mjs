import test from 'node:test';
import assert from 'node:assert/strict';
import { survey } from '../tools/bots.mjs';

const GAMES = 40;

// 金卡 300、红卡 500，升级同价（用户定的），所以先把小偷养到盗圣再买贵的才过得了；不养小偷直接追高品质基本过不了
const saints = survey('saints', GAMES);
test('先养出盗圣的打法能赢，也会输，不会卡住', () => {
  assert.ok(saints.win >= 0.3 && saints.win <= 0.85, `通关率 ${saints.win}`);
  assert.equal(saints.stuck, 0);
});
test('别的打法不如先养盗圣，也不会卡住', () => {
  for (const name of ['skilled', 'thieves', 'hunter']) {
    const s = survey(name, GAMES);
    assert.ok(s.win < saints.win, `${name} 通关率 ${s.win}`);
    assert.equal(s.stuck, 0);
  }
});
test('只用白卡和乱点过不了关', () => {
  assert.ok(survey('whiteOnly', GAMES).win <= 0.1);
  assert.equal(survey('random', GAMES).win, 0);
});
