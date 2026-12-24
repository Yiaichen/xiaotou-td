// 26 个技能和隐藏卡那 20 个技能的实现。g 是 game.js 提供的战斗接口，t 是单位，v 是当前等级的技能数值。
//
// 被动可以挂的时机：
//   attack(g, t, target, v)      出手时；返回 true 表示已经自己处理了这次攻击
//   power(g, t, target, v)       返回这次命中的伤害倍数
//   extra(g, t)                  返回这次命中另外加多少伤害
//   hit(g, t, target, v, dmg, look)  命中后，look 是打中的是哪种弹
//   land(g, t, at, v)            炮弹落地后
//   tick(g, t, v, dt)            每帧
//   haste(t, v)                  额外攻速
//   nearbyFall(t)、wave(t)       附近有怪倒下、新一波开始
//   fall(g, t, e, v)             附近有怪倒下，要用到倒下的是哪个怪
// 光环类（*Aura）没有时机，由 game.js 统一算进属性。
//
// 主动：蓝满时调用，返回 false 表示没有目标、先留着蓝。隐藏卡的 v 已经乘过成长，第四个参数 n 是“几趟、几颗、几秒”。

import { fusedOf } from './units.js';

export const AURAS = { discountAura: 'discount', atkAura: 'atk', critAura: 'crit', wildcall: 'haste' };

const byHp = (a, b) => b.hp - a.hp;

export const PASSIVES = {
  steal: {
    attack(g, t, target) { // 主目标的第一枚照常射，这里只补其余的
      if (!g.maxed(t)) return;
      const others = g.inRange(t).filter((e) => e !== target).sort(g.nearest);
      const form = fusedOf(t);
      if (form) { // 盗神最多 5 个怪，盗亦有道 8 个：分三轮齐射，每轮每个怪一枚
        [target, ...others.slice(0, form.targets - 1)].forEach((e, i) => {
          for (let n = i ? 0 : 1; n < form.coins; n++) g.launch(t, e, { delay: 0.09 * n, side: true, echo: n > 0 });
        });
      } else for (let i = 0; i < 2; i++) g.launch(t, others[i] || target, { delay: 0.07 * (i + 1) }); // 盗圣：一次三枚，优先打不同的怪
    },
    extra: (g, t) => g.gold() * (fusedOf(t)?.wealth || 0) / 100,
    hit: (g, t, e, v) => g.steal(t, e, v),
  },
  mark: { hit: (g, t, e, v) => { e.markK = v / 100; e.markT = 3; } },
  multishot: {
    attack(g, t, target, v) { // 主箭照常射，其余的箭各找一个不同的怪，优先走得远的
      const others = g.inRange(t).filter((e) => e !== target).sort(g.nearest);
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

  // ---- 隐藏卡 ----
  frosthunt: {
    power: (g, t, e, v) => (e.slowT > 0 || e.freezeT > 0 ? 1 + v / 100 : 1),
    hit: (g, t, e) => g.slow(e, 0.25, 1.6),
  },
  sunfire: { hit: (g, t, e, v, dmg) => g.burn(e, dmg * v / 100, 3, t) },
  stormclaw: {
    attack(g, t, target, v) {
      g.emit('fire', { pad: t.pad, unit: t.type, look: 'slash', top: true, x: target.x, z: target.z });
      g.chainLightning(t, target, v, 1);
      return true;
    },
  },
  twinflame: {
    attack(g, t, target) { g.launch(t, target, { look: t.count % 2 ? 'ice' : 'fire' }); return true; },
    hit(g, t, e, v, dmg, look) {
      if (look === 'ice') { g.slow(e, 0.3, 1.6); e.icedAt = g.now(); } else if (look === 'fire') { g.burn(e, dmg * 0.2, 2, t); e.firedAt = g.now(); } else return;
      const fresh = (at) => at !== undefined && g.now() - at < 3;
      if (fresh(e.icedAt) && fresh(e.firedAt)) { e.markK = e.markT > 0 ? Math.max(e.markK, v / 100) : v / 100; e.markT = 3; }
    },
  },
  frostbolt: { hit(g, t, e, v) { if (g.rng() < v / 100) g.freeze(e, 0.8); } },
  rimebark: { hit(g, t, e, v) { g.slow(e, 0.4, 3); g.breakArmor(e, v, 3); } },
  starfall: {
    attack(g, t, target, v) { if (t.count % 5 === 0) g.drop({ x: target.x, z: target.z, delay: 0.45, radius: t.s.splash, dmg: t.s.atk * v / 100, look: 'meteor', by: t }); },
  },
  wildfire: {
    hit: (g, t, e, v, dmg) => g.burn(e, dmg * 0.3, 3, t),
    fall(g, t, e, v) {
      if (e.burnT <= 0) return;
      const at = { x: e.x, z: e.z };
      g.later(0.12, () => { // 隔一下再炸，连着倒的一个接一个响
        const near = g.around(at, 1.1 * t.s.splash);
        g.blast(t, at, 1.1 * t.s.splash, t.s.atk * v / 100, 'fire');
        for (const o of near) g.burn(o, t.s.atk * 0.3, 3, t);
      });
    },
  },
  thunderseed: {
    hit(g, t, e, v) {
      if (e.seeded) return; // 一个怪身上同时只有一颗
      e.seeded = true;
      g.emit('seed', { x: e.x, z: e.z });
      g.later(2, () => { e.seeded = false; g.blast(t, { x: e.x, z: e.z }, 1.1 * t.s.splash, t.s.atk * v / 100, 'zap'); });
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

  // ---- 隐藏卡 ----
  dragoon(g, t, v, n) {
    if (!g.inRange(t).length) return false;
    for (let i = 0; i < n; i++) {
      g.later(i * 0.55, () => { // 每趟重新找怪最多的方向
        const target = g.crowd(t, 1.2);
        if (!target) return;
        const line = g.inLine(t, target, 7, 0.95);
        g.emit('charge', { pad: t.pad, x: line.x, z: line.z });
        for (const e of line.enemies) { g.freeze(e, 2); g.hurt(e, t.s.atk * v / 100, { by: t }); }
      });
    }
    return true;
  },
  sunfall(g, t, v, n) {
    const at = g.crowd(t, 1.5);
    if (!at) return false;
    const r = n * t.s.splash;
    g.drop({ ...at, delay: 0.7, radius: r, dmg: t.s.atk * v / 100, look: 'sunfall', by: t, land: () => g.zone({ ...at, r, time: 4, dps: t.s.atk * v / 1000, look: 'fire', by: t }) });
    return true;
  },
  blink(g, t, v, n) {
    const list = g.alive().sort(byHp);
    if (!list.length) return false;
    for (let i = 0; i < n; i++) {
      g.later(i * 0.13, () => { // 最强的几个轮着斩，倒下的换成还站着的
        const left = list.filter((o) => !o.dead).slice(0, n);
        const e = left[i % left.length] || g.alive().sort(byHp)[0];
        if (!e) return;
        g.emit('blink', { pad: t.pad, x: e.x, z: e.z, turn: i });
        g.hurt(e, t.s.atk * v / 100, { by: t });
      });
    }
    return true;
  },
  stampede(g, t, v, n) {
    if (!g.alive().length) return false;
    for (let i = 0; i < n; i++) g.later(i * 1.1, () => g.herd(t, t.s.atk * v / 100));
    return true;
  },
  twinbreath(g, t, v, n) {
    if (!g.inRange(t).length) return false;
    for (const [i, look] of ['breath', 'flame'].entries()) {
      g.later(i * 0.4, () => {
        const target = g.crowd(t, 1.2);
        if (!target) return;
        const line = g.inLine(t, target, 7, n);
        g.emit('line', { pad: t.pad, x: line.x, z: line.z, look, wide: n });
        for (const e of line.enemies) {
          if (look === 'breath') g.freeze(e, 1.5); else g.burn(e, t.s.atk * 0.4, 3, t);
          g.hurt(e, t.s.atk * v / 100, { by: t });
        }
      });
    }
    return true;
  },
  blizzard(g, t, v, n) {
    if (!g.alive().length) return false;
    g.zone({ ...g.at(t), r: 99, time: n, dps: t.s.atk * v / 100, look: 'blizzard', by: t, slow: 0.4 });
    return true;
  },
  icethorns(g, t, v, n) {
    const spots = g.spots(n, 1.7);
    if (!spots.length) return false;
    spots.forEach((at, i) => g.later(i * 0.15, () => g.zone({ ...at, r: 1.1 * t.s.splash, time: 5, dps: t.s.atk * v / 100, look: 'icethorn', by: t, trap: 1.2 })));
    return true;
  },
  starstorm(g, t, v, n) {
    if (!g.alive().length) return false;
    for (let i = 0; i < n; i++) {
      g.later(i * 0.18, () => {
        const list = g.alive();
        if (!list.length) return;
        const { x, z } = list[Math.floor(g.rng() * list.length)];
        g.drop({ x, z, delay: 0.5, radius: 1.2 * t.s.splash, dmg: t.s.atk * v / 100, look: 'starfall', by: t, land() { // 落地放一串闪电
          const first = g.around({ x, z }, 2.2)[0];
          if (first) g.chainLightning(t, first, 4, 0.8, true);
        } });
      });
    }
    return true;
  },
  volcano(g, t, v, n) {
    const at = g.crowd(t, 1.5);
    if (!at) return false;
    g.zone({ ...at, r: 0.9 * t.s.splash, time: 6, dps: t.s.atk * 0.4, look: 'volcano', by: t });
    for (let i = 0; i < n; i++) {
      g.later(0.4 + i * 5.2 / n, () => {
        const list = g.around(at, 3.6);
        const e = list[Math.floor(g.rng() * list.length)];
        const a = g.rng() * 6.28;
        const to = e ? { x: e.x, z: e.z } : { x: at.x + Math.cos(a) * 1.2, z: at.z + Math.sin(a) * 1.2 };
        g.drop({ ...to, from: at, delay: 0.55, radius: 1.1 * t.s.splash, dmg: t.s.atk * v / 100, look: 'lava', by: t });
      });
    }
    return true;
  },
  vinebind(g, t, v, n) {
    const list = g.alive().sort(byHp).slice(0, n);
    if (!list.length) return false;
    for (const e of list) {
      g.freeze(e, 3, 'vine');
      for (let i = 0; i < 6; i++) g.later(i * 0.5, () => { if (e.dead) return; g.emit('bind', { x: e.x, z: e.z, first: !i }); g.hurt(e, t.s.atk * v / 200, { by: t }); });
    }
    return true;
  },
};
