import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createGame } from '../src/core/game.js';
import { ENEMIES } from '../src/core/config.js';
import { HIDDEN_IDS, UNITS, UNIT_IDS } from '../src/core/units.js';
import { MUSIC, SOUNDS, createCues } from '../src/sounds.js';
import { createAudio } from '../src/audio.js';
import { BOTS } from '../tools/bots.mjs';
import { EDGE, LOOP, renderMusic } from '../tools/sounds/music.mjs';

const DIR = new URL('../assets/audio/', import.meta.url);
const files = readdirSync(DIR).filter((f) => f.endsWith('.mp3'));

// 一个单位单独对着厚血怪打一阵，收集所有事件
function duel(id, seconds = 30) {
  const g = createGame(11);
  g.state.lives = 1e6;
  g.state.popCap = 99;
  const events = [];
  const put = (pad, type) => { g.state.gold = 1e6; g.state.hand[0] = type; g.build(pad, 0); };
  put(5, id);
  for (let t = 0; t < seconds; t += 0.05) {
    if (g.state.phase === 'relic') g.pickRelic(0);
    for (const e of g.state.enemies) if (!e.tough && e.id % 3) { e.tough = true; e.hp *= 40; e.maxHp *= 40; }
    g.update(0.05);
    events.push(...g.takeEvents());
  }
  return events;
}

// 音效表里从 fire-lance 起是隐藏卡专用的，自动玩家很少凑得出来，单独测
const ALL = Object.keys(SOUNDS);
const [COMMON, SPECIAL] = [ALL.slice(0, ALL.indexOf('fire-lance')), ALL.slice(ALL.indexOf('fire-lance'))];

test('音效表和音频文件一一对应，格式符合两个平台的要求', () => {
  assert.deepEqual(files.map((f) => f.replace('.mp3', '')).sort(), [MUSIC.file, ...Object.keys(SOUNDS)].sort());
  for (const f of files) {
    const b = readFileSync(new URL(f, DIR));
    // MP3 帧头：MPEG1 Layer3、44.1 kHz、单声道。抖音只收 44.1 kHz MP3
    assert.ok(b[0] === 0xff && (b[1] & 0xfe) === 0xfa, `${f} 不是 MP3`);
    assert.equal((b[2] >> 2) & 3, 0, `${f} 不是 44.1 kHz`);
    assert.equal(b[3] >> 6, 3, `${f} 不是单声道`);
  }
  const total = files.reduce((n, f) => n + statSync(new URL(f, DIR)).size, 0);
  assert.ok(total < 1.6 * 1024 * 1024, `声音共 ${total} 字节，太大`);
});

test('游戏代码不在运行时合成声音，抖音不允许', () => {
  const code = ['audio.js', 'sounds.js', 'app.js', 'platform/web.js', 'platform/wechat.js'].map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).join('\n');
  const banned = /create(Oscillator|Buffer\b|BiquadFilter|IIRFilter|Convolver|Delay|DynamicsCompressor|WaveShaper|StereoPanner|Panner|ScriptProcessor|ConstantSource|PeriodicWave)|AudioWorklet/;
  assert.equal(code.match(banned), null);
});

test('打完整局，每个事件都有对应的声音', () => {
  const seen = new Set();
  const used = new Set();
  for (const [bot, seed, mode] of [['skilled', 1, 'hard'], ['skilled', 5, 'easy'], ['hunter', 2, 'hard'], ['thieves', 3, 'easy'], ['whiteOnly', 4, 'hard'], ['random', 6, 'easy'], ['saints', 2, 'hell'], ['whiteOnly', 3, 'hell']]) {
    const g = createGame(seed, mode);
    const cues = createCues();
    let r = seed;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    for (let i = 0; i < 3000 && !['won', 'lost'].includes(g.state.phase); i++) {
      if (g.state.phase === 'relic') g.pickRelic(0);
      BOTS[bot](g, rnd);
      g.update(0.25);
      for (const e of g.takeEvents()) {
        const list = cues(e, i * 0.25);
        assert.ok(Array.isArray(list), `${e.type} 没有安排声音`);
        for (const c of list) { assert.ok(SOUNDS[c.name], `${e.type} 用了不存在的声音 ${c.name}`); used.add(c.name); }
        if (list.length) seen.add(e.type);
      }
    }
  }
  for (const type of ['fire', 'hit', 'blast', 'steal', 'die', 'crit', 'build', 'upgrade', 'refresh', 'pop', 'synergy', 'relicOffer', 'relic', 'leak', 'boss', 'wave', 'end', 'cast', 'dodge', 'block', 'split']) assert.ok(seen.has(type), `${type} 没出过声`);
  assert.ok(used.size > COMMON.length * 0.6, `整局只用到 ${used.size} 种声音`);
});

test('移动单位有声音：跳起一声，落地一声', () => {
  const list = createCues()({ type: 'move', pad: 1, from: 2, unit: 'archer' }, 0);
  assert.ok(list.length === 2 && list.every((c) => SOUNDS[c.name]) && list[1].delay > 0.2);
});

test('26 个单位攻击都有声音', () => {
  for (const id of UNIT_IDS) {
    const cues = createCues();
    const attacks = duel(id, 24).filter((e) => e.pad === 5 && ['fire', 'line', 'spin', 'chain'].includes(e.type));
    const heard = attacks.flatMap((e) => cues(e, 0)).map((c) => c.name);
    assert.ok(heard.length > 0 && heard.every((n) => SOUNDS[n]), `${UNITS[id].name} 攻击没有声音：${heard[0]}`);
  }
});

test('9 个主动技能各有自己的声音', () => {
  const heard = new Set();
  for (const id of UNIT_IDS.filter((u) => UNITS[u].skill.active)) {
    const cues = createCues();
    const cast = duel(id, 40).find((e) => e.type === 'cast' && e.pad === 5);
    assert.ok(cast, `${UNITS[id].name} 没放出技能`);
    const [c] = cues(cast, 0);
    assert.ok(c && SOUNDS[c.name], `${UNITS[id].name}的技能没有声音`);
    heard.add(c.name);
  }
  assert.equal(heard.size, 9);
});

test('10 张隐藏卡：攻击、技能各有声音；融合和盗神合成的声音不一样；给它们做的音频都用上了', () => {
  const casts = new Set();
  const used = new Set();
  for (const id of HIDDEN_IDS) {
    const [a, b] = UNITS[id].parents;
    const g = createGame(11);
    Object.assign(g.state, { lives: 1e6, popCap: 99 });
    for (const [pad, type] of [[5, a], [6, b]]) { g.state.gold = 1e6; g.state.hand[0] = type; g.build(pad, 0); g.upgrade(pad); g.upgrade(pad); }
    g.fuse(5, 6);
    const cues = createCues();
    const heard = new Set();
    for (let t = 0; t < 32; t += 0.05) {
      if (g.state.phase === 'relic') g.pickRelic(0);
      for (const e of g.state.enemies) if (!e.tough) { e.tough = true; e.hp = e.maxHp *= 400; }
      g.update(0.05);
      for (const e of g.takeEvents()) for (const c of cues(e, t)) {
        assert.ok(SOUNDS[c.name], `${UNITS[id].name} 的 ${e.type} 用了不存在的声音 ${c.name}`);
        heard.add(e.type);
        used.add(c.name);
        if (e.type === 'cast' && e.unit === id) casts.add(c.name);
      }
    }
    for (const type of ['fusing', 'fuse', 'fire', 'cast']) assert.ok(heard.has(type), `${UNITS[id].name} 的 ${type} 没出声`);
  }
  assert.equal(casts.size, 10);
  assert.deepEqual(SPECIAL.filter((n) => !used.has(n) && !['grow', 'fuse-honor'].includes(n)), []);
  const one = (e) => createCues()(e, 0)[0].name;
  assert.deepEqual(['fusing', 'fuse'].map((type) => one({ type, unit: 'sunking', from: [1] })), ['fuse-start', 'fuse-hidden']);
  assert.deepEqual([one({ type: 'fusing', from: [1, 2] }), one({ type: 'fuse', unit: 'thief', from: [1, 2] })], ['synergy', 'fuse']);
  assert.deepEqual(['fusing', 'fuse'].map((type) => one({ type, unit: 'thief', level: 6, from: [1, 2] })), ['fuse-start', 'fuse-honor']); // 盗亦有道
  assert.equal(one({ type: 'grow', unit: 'sunking', kills: 50 }), 'grow');
  assert.ok(createCues()({ type: 'blink', turn: 11 }, 0)[0].rate <= 2);
});

test('每种怪倒下都有声音，特殊关有自己的开场', () => {
  const one = (e) => createCues()(e, 0)[0].name;
  for (const enemy of Object.keys(ENEMIES)) assert.ok(SOUNDS[one({ type: 'die', enemy })], enemy);
  assert.deepEqual([one({ type: 'wave', wave: 2, special: [] }), one({ type: 'wave', wave: 3, special: ['shade'] })], ['wave', 'special']);
  assert.deepEqual([one({ type: 'block', left: 3 }), one({ type: 'block', left: 0 })], ['block', 'shield-break']);
});

test('升到满级和变成盗圣各有专门的声音', () => {
  const name = (e) => createCues()({ type: 'upgrade', pad: 0, ...e }, 0)[0].name;
  assert.deepEqual([name({ unit: 'archer', level: 1, top: false }), name({ unit: 'archer', level: 2, top: true }), name({ unit: 'thief', level: 4, top: true })], ['upgrade', 'upgrade-top', 'upgrade-saint']);
});

test('连续偷钱音调一路升高，停一会儿后重新开始', () => {
  const cues = createCues();
  const rate = (t) => cues({ type: 'steal', pad: 0, gold: 2 }, t)[0].rate;
  const rates = [0, 0.4, 0.8, 1.2].map(rate);
  for (let i = 1; i < rates.length; i++) assert.ok(rates[i] > rates[i - 1]);
  assert.equal(rate(9), rates[0]);
});

// ---- 播放器：用假的音频接口检查 ----
function fakeSource({ state = 'suspended', reopen = false, missing = [] } = {}) {
  const log = { started: [], opened: 0, closed: 0, reads: [], music: [] }; // music：每次开始放的背景音乐
  const source = {
    log, ctx: null,
    open() {
      log.opened += 1;
      const node = () => ({ connect() {}, disconnect() {}, gain: { value: 1 } });
      const ctx = {
        state, currentTime: 0, destination: {},
        createGain: node,
        createBufferSource: () => ({ ...node(), playbackRate: { value: 1 }, connect(to) { this.to = to; }, stop() { this.stopped = true; }, start(when, offset) { if (this.loop) { log.music.push(this); return; } log.started.push({ name: this.buffer.name, when, offset, rate: this.playbackRate.value }); } }),
        decodeAudioData(bytes, done, fail) { if (bytes.bad) fail(new Error('坏文件')); else done({ name: bytes.name, duration: 0.5, sampleRate: 1000, getChannelData: () => Float32Array.from([...Array(20).fill(0), ...Array(480).fill(0.5)]) }); },
        async resume() { ctx.state = 'running'; }, async suspend() { ctx.state = 'suspended'; }, async close() { ctx.state = 'closed'; log.closed += 1; },
      };
      source.ctx = ctx;
      return ctx;
    },
    async read(name) { log.reads.push(name); if (missing.includes(name)) throw new Error('没有文件'); return { name }; },
    reopen: () => reopen,
  };
  return source;
}
const settle = async () => { for (let i = 0; i < Object.keys(SOUNDS).length * 8; i++) await null; }; // 声音是一个一个读的，等到读完
const names = (source) => source.log.started.map((s) => s.name);

test('第一次点按之前不出声，点按后才开始，并跳过 MP3 开头的空白', async () => {
  const source = fakeSource();
  const audio = createAudio(source);
  await settle();
  assert.equal(source.log.reads.length, Object.keys(SOUNDS).length + 1);
  assert.equal(source.log.music.length, 0);
  audio.onEvent({ type: 'wave', wave: 1 });
  assert.equal(source.log.started.length, 0);
  audio.play('tap');
  await settle();
  assert.deepEqual(names(source), ['tap']);
  assert.ok(source.log.started[0].offset > 0.01 && source.log.started[0].offset < 0.02);
});

test('静音后不出声，打开后恢复', async () => {
  const source = fakeSource({ state: 'running' });
  const audio = createAudio(source, { muted: true });
  await settle();
  audio.play('tap');
  await settle();
  assert.equal(source.log.started.length, 0);
  audio.setMuted(false);
  audio.play('tap');
  await settle();
  assert.deepEqual(names(source), ['tap']);
});

test('同一个声音不会挤在一起，满场开火时也给重要的声音留位置', async () => {
  const source = fakeSource({ state: 'running' });
  const audio = createAudio(source);
  await settle();
  for (let i = 0; i < 20; i++) audio.onEvent({ type: 'fire', look: 'arrow' });
  assert.equal(source.log.started.length, 1);
  for (const look of ['dagger', 'gem', 'coin', 'slash', 'holy', 'ice', 'snow', 'fire', 'zap', 'venom', 'petal', 'thorn']) audio.onEvent({ type: 'fire', look });
  const busy = source.log.started.length;
  assert.ok(busy <= 7, `小声音占了 ${busy} 路`);
  audio.onEvent({ type: 'cast', pad: 0, unit: 'king' });
  assert.equal(names(source).at(-1), 'cast-judge');
  for (const unit of UNIT_IDS.filter((id) => UNITS[id].skill.active)) audio.onEvent({ type: 'cast', pad: 0, unit });
  assert.ok(source.log.started.length + source.log.music.length <= 10, '安卓微信最多同时放 10 个');
});

test('切后台停，回来继续；iOS 高性能模式要重开一次', async () => {
  const plain = fakeSource({ state: 'running' });
  const a = createAudio(plain);
  await settle();
  a.setVisible(false);
  assert.equal(plain.ctx.state, 'suspended');
  a.setVisible(true);
  await settle();
  assert.equal(plain.ctx.state, 'running');
  assert.equal(plain.log.opened, 1);

  const ios = fakeSource({ state: 'running', reopen: true });
  const b = createAudio(ios);
  await settle();
  b.setVisible(false);
  b.setVisible(true);
  await settle();
  assert.deepEqual([ios.log.opened, ios.log.closed], [2, 1]);
  b.play('tap');
  await settle();
  assert.deepEqual(names(ios), ['tap']);
});

test('没有音频接口、缺文件都不影响游戏', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const none = createAudio(null);
  none.play('tap'); none.onEvent({ type: 'wave', wave: 1 }); none.setVisible(false); none.setVisible(true); none.setMuted(true);
  const source = fakeSource({ state: 'running', missing: ['tap'] });
  const audio = createAudio(source);
  await settle();
  audio.play('tap'); audio.play('no');
  await settle();
  assert.deepEqual(names(source), ['no']);
});

// ---- 背景音乐 ----
test('背景音乐首尾相接，循环位置和播放器一致', () => {
  assert.equal(MUSIC.length, LOOP);
  assert.equal(MUSIC.from, EDGE);
  const s = renderMusic();
  const n = LOOP * 44100;
  assert.equal(s.length, n + Math.round(EDGE * 44100) * 2);
  for (let i = 0; i + n < s.length; i++) assert.equal(s[i], s[i + n]); // 前后多留的部分就是循环内容本身，从哪里接都没有缝
  assert.ok(s.every((v) => Math.abs(v) < 0.85));
});

test('背景音乐默认打开，第一次点按后循环播放；开关只管音乐，不影响音效', async () => {
  const source = fakeSource();
  const audio = createAudio(source);
  await settle();
  audio.wake();
  await settle();
  const [first] = source.log.music;
  assert.deepEqual([first.loop, first.loopStart, first.loopEnd, first.to.gain.value], [true, MUSIC.from, MUSIC.from + MUSIC.length, MUSIC.volume]);
  audio.wake(); audio.play('tap');
  await settle();
  assert.equal(source.log.music.length, 1, '重复点按不会叠出第二份音乐');
  audio.setMusic(false);
  assert.ok(first.stopped);
  audio.play('no');
  await settle();
  assert.deepEqual(names(source), ['tap', 'no']);
  audio.setMusic(true);
  await settle();
  assert.equal(source.log.music.length, 2);
  audio.setMuted(true); // 关音效不关音乐
  assert.ok(!source.log.music[1].stopped && source.log.music[1].to.gain.value === MUSIC.volume);
});

test('音乐关着就不读文件，打开时再读；重开音频后音乐接着放', async () => {
  const source = fakeSource({ state: 'running', reopen: true });
  const audio = createAudio(source, { music: false });
  await settle();
  assert.ok(!source.log.reads.includes(MUSIC.file));
  audio.setVisible(false); audio.setVisible(true);
  await settle();
  assert.equal(source.log.music.length, 0);
  audio.setMusic(true); audio.setMusic(true);
  await settle();
  assert.equal(source.log.music.length, 1);
  audio.setVisible(false); audio.setVisible(true);
  await settle();
  assert.equal(source.log.music.length, 2);
});

test('结算时音乐放轻，再来一局恢复', async () => {
  const source = fakeSource({ state: 'running' });
  const audio = createAudio(source);
  await settle();
  const { gain } = source.log.music[0].to;
  audio.onEvent({ type: 'end', won: true });
  assert.equal(gain.value, MUSIC.calm);
  audio.restart();
  assert.equal(gain.value, MUSIC.volume);
});
