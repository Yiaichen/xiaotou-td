import test from 'node:test';
import assert from 'node:assert/strict';
import { createPacer } from '../src/pacer.js';

// 模拟一块屏幕：每 tick 毫秒来问一次，cost(level) 是这一档画一帧要多久
function play({ tick, pace = 'full', seconds, cost = () => 0 }) {
  const levels = [];
  let level = 0;
  const pacer = createPacer((v) => { level = v; levels.push(v); });
  let now = 1000;
  let drawn = 0;
  const end = now + seconds * 1000;
  while (now < end) {
    const due = pacer.due(now, pace);
    if (due) drawn += 1;
    now += due ? Math.max(1, Math.ceil(cost(level) / tick - 1e-6)) * tick : tick; // 画不完就要等到下一次刷新
  }
  return { fps: Math.round(drawn / seconds), levels, level, pacer };
}

test('60 和 120 赫兹的屏幕都按 60 帧画，静止画面少画', () => {
  for (const tick of [1000 / 60, 1000 / 120]) {
    assert.equal(play({ tick, seconds: 5 }).fps, 60);
    assert.equal(play({ tick, seconds: 5, pace: 'calm' }).fps, 30);
    assert.ok(play({ tick, seconds: 5, pace: 'still' }).fps <= 10);
  }
});

test('画得过来就不降画质', () => {
  assert.deepEqual(play({ tick: 1000 / 60, seconds: 30, cost: () => 12 }).levels, []);
});

test('一直跟不上就降档，降到够用为止', () => {
  assert.deepEqual(play({ tick: 1000 / 60, seconds: 30, cost: (v) => [22, 15, 10][v] }).levels, [1]);
  assert.deepEqual(play({ tick: 1000 / 60, seconds: 30, cost: (v) => [26, 20, 14][v] }).levels, [1, 2]);
});

test('省电模式锁 30 帧时降画质没用，恢复原样', () => {
  const { levels, level } = play({ tick: 1000 / 30, seconds: 60, cost: () => 8 });
  assert.deepEqual(levels, [1, 2, 0]);
  assert.equal(level, 0);
});

test('手指一碰，下一次就画', () => {
  const pacer = createPacer(() => {});
  assert.equal(pacer.due(1000, 'still'), true);
  assert.equal(pacer.due(1016, 'still'), false);
  pacer.hurry();
  assert.equal(pacer.due(1033, 'still'), true);
  assert.equal(pacer.due(1050, 'still'), false);
});

test('切后台回来那一下很长的间隔不算卡', () => {
  const levels = [];
  const pacer = createPacer((v) => levels.push(v));
  let now = 1000;
  for (let i = 0; i < 2000; i++) { pacer.due(now, 'full'); now += i % 50 === 49 ? 900 : 1000 / 60; }
  assert.deepEqual(levels, []);
});
