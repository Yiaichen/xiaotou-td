// 26 个技能的实现。g 是 game.js 提供的战斗接口，t 是单位，v 是当前等级的技能数值。
//
// 被动可以挂的时机：
//   attack(g, t, target, v)      出手时；返回 true 表示已经自己处理了这次攻击
//   power(g, t, target, v)       返回这次命中的伤害倍数
//   extra(g, t)                  返回这次命中另外加多少伤害
//   hit(g, t, target, v, dmg)    命中后
//   land(g, t, at, v)            炮弹落地后
//   tick(g, t, v, dt)            每帧
//   haste(t, v)                  额外攻速
//   nearbyFall(t)、wave(t)       附近有怪倒下、新一波开始
// 光环类（*Aura）没有时机，由 game.js 统一算进属性。
//
// 主动：蓝满时调用，返回 false 表示没有目标、先留着蓝。

import { FUSED, isFused } from './units.js';

export const AURAS = { discountAura: 'discount', atkAura: 'atk', critAura: 'crit' };

const byHp = (a, b) => b.hp - a.hp;
const byProgress = (a, b) => b.d - a.d;

export const PASSIVES = {
  steal: {
    attack(g, t, target) { // 主目标的第一枚照常射，这里只补其余的
      if (!g.maxed(t)) return;
      const others = g.inRange(t).filter((e) => e !== target).sort(byProgress);
      if (isFused(t)) { // 盗神：最多 5 个怪，分三轮齐射，每轮每个怪一枚
        [target, ...others.slice(0, FUSED.targets - 1)].forEach((e, i) => {
          for (let n = i ? 0 : 1; n < FUSED.coins; n++) g.launch(t, e, { delay: 0.09 * n, side: true, echo: n > 0 });
        });
      } else for (let i = 0; i < 2; i++) g.launch(t, others[i] || target, { delay: 0.07 * (i + 1) }); // 盗圣：一次三枚，优先打不同的怪
    },
    extra: (g, t) => (isFused(t) ? g.gold() * FUSED.wealth / 100 : 0),
    hit: (g, t, e, v) => g.steal(t, e, v),
  },
  mark: { hit: (g, t, e, v) => { e.markK = v / 100; e.markT = 3; } },
  multishot: {
    attack(g, t, target, v) { // 主箭照常射，其余的箭各找一个不同的怪，优先走得远的
      const others = g.inRange(t).filter((e) => e !== target).sort(byProgress);
      for (const e of others.slice(0, v - 1)) g.launch(t, e, { side: true });
    },
  },
  everyN: {
    power: (g, t, e, v) => (t.count % 4 === 0 ? v : 1),
    hit(g, t, e) { if (t.count % 4 === 0) { g.push(e, 0.5); g.emit('burst', { pad: t.pad, x: e.x, z: e.z, look: 'slash' }); } },
  },
  pierce: {
    attack(g, t, target, v) {
      const line = g.inLine(t, target, t.s.range, 0.42);
      g.emit('line', { pad: t.pad, x: line.x, z: line.z, look: 'arrow' });
      for (const e of line.enemies) g.strike(t, e, 1 + v / 100);
      return true;
    },
  },
  slowSplash: { hit: (g, t, e, v) => g.slow(e, v / 100, 2) },
  field: { tick(g, t, v) { for (const e of g.inRange(t)) g.slow(e, v / 100, 0.25); } },
  firePatch: { land: (g, t, at, v) => g.zone({ ...at, r: 0.8 * t.s.splash, time: 2.5, dps: t.s.atk * v / 100, look: 'fire', by: t }) },
  ring: {
    attack(g, t, target, v) {
      g.emit('spin', { pad: t.pad, radius: t.s.range });
      for (const e of g.inRange(t)) g.strike(t, e, 1 + v / 100);
      return true;
    },
  },
  chain: {
    attack(g, t, target, v) { g.chainLightning(t, target, v, 1); return true; },
  },
  rally: {
    nearbyFall(t) { t.stack = Math.min(15, t.stack + 1); },
    wave(t) { t.stack = 0; },
    haste: (t, v) => (v / 100) * t.stack,
  },
  itch: { hit: (g, t, e, v, dmg) => g.poison(e, dmg * v / 100, 4, t, true) },
  armorBreak: { hit: (g, t, e, v) => g.breakArmor(e, v, 4) },
  flash: {
    hit(g, t, e, v) {
      if (e.dead || e.hp / e.maxHp > v / 100 * (e.elite ? 0.5 : 1)) return;
      g.emit('burst', { pad: t.pad, x: e.x, z: e.z, look: 'flash' });
      g.slay(e, t);
    },
  },
};

export const ACTIVES = {
  fanKnives(g, t, v) {
    const list = g.inRange(t);
    list.forEach((e, i) => g.launch(t, e, { power: v / 100, skill: true, delay: Math.min(i, 12) * 0.03 }));
    return list.length > 0;
  },
  judge(g, t, v) {
    const e = g.inRange(t).sort(byHp)[0];
    if (!e) return false;
    g.emit('pillar', { pad: t.pad, x: e.x, z: e.z, look: 'holy' });
    g.hurt(e, t.s.atk * v / 100, { by: t });
    if (!e.dead && e.hp / e.maxHp < (e.elite ? 0.07 : 0.15)) g.slay(e, t);
    return true;
  },
  frostNova(g, t, v) {
    const at = g.crowd(t, 1.4);
    if (!at) return false;
    const radius = 1.4 * t.s.splash;
    g.emit('nova', { pad: t.pad, ...at, radius, look: 'ice' });
    for (const e of g.around(at, radius)) { g.freeze(e, v); g.hurt(e, t.s.atk * 1.5, { by: t }); }
    return true;
  },
  breath(g, t, v) {
    const target = g.crowd(t, 1.2);
    if (!target) return false;
    const line = g.inLine(t, target, 6, 0.85);
    g.emit('line', { pad: t.pad, x: line.x, z: line.z, look: 'breath' });
    for (const e of line.enemies) { g.freeze(e, 1.5); g.hurt(e, t.s.atk * v / 100, { by: t }); }
    return true;
  },
  flameSpray(g, t, v) {
    if (!g.inRange(t).length) return false;
    for (let i = 0; i < 6; i++) {
      g.later(i * 0.18, () => {
        const at = g.crowd(t, 0.95);
        if (at) g.blast(t, at, 0.95 * t.s.splash, t.s.atk * v / 100, 'fire');
      });
    }
    return true;
  },
  meteors(g, t, v) {
    if (!g.alive().length) return false;
    for (let i = 0; i < 5; i++) {
      g.later(i * 0.22, () => {
        const list = g.alive();
        if (!list.length) return;
        const e = list[Math.floor(g.rng() * list.length)];
        g.drop({ x: e.x, z: e.z, delay: 0.5, radius: 1.2 * t.s.splash, dmg: t.s.atk * v / 100, look: 'meteor', by: t });
      });
    }
    return true;
  },
  stormTotem(g, t, v) { if (!g.alive().length) return false; g.buff('dmg', v / 100, 5); return true; },
  thunder(g, t, v) {
    const list = g.alive();
    if (list.length < 3 && !list.some((e) => e.elite)) return false;
    list.forEach((e, i) => g.later(Math.min(i, 14) * 0.03, () => {
      if (e.dead) return;
      g.emit('pillar', { pad: t.pad, x: e.x, z: e.z, look: 'zap' });
      g.hurt(e, t.s.atk * v / 100, { by: t });
    }));
    return true;
  },
  bramble(g, t, v) {
    const at = g.crowd(t, 1.5);
    if (!at) return false;
    g.zone({ ...at, r: 1.5 * t.s.splash, time: 5, dps: t.s.atk * v / 100, look: 'bramble', by: t, armor: 25 });
    return true;
  },
};
