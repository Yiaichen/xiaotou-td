// 音效合成工具。只在做素材时用，不进小游戏包：抖音不允许运行时合成声音，所以全部离线算好存成 MP3。
export const RATE = 44100;
const TAU = Math.PI * 2;

const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const note = (name) => 261.6256 * 2 ** ((SEMITONES[name[0]] + (name[1] === '#' ? 1 : 0)) / 12 + Number(name.at(-1)) - 4);

// 随时间变化的量：数字表示不变，[a, b] 从 a 滑到 b，函数自己算（x 从 0 到 1）
const glide = (v, bend = 1) => {
  if (typeof v === 'function') return v;
  return Array.isArray(v) ? (x) => v[0] * (v[1] / v[0]) ** (x ** bend) : () => v;
};

// 锯齿和方波的跳变处做平滑，不然高音会有杂音
function blep(p, dp) {
  if (p < dp) { const t = p / dp; return t + t - t * t - 1; }
  if (p > 1 - dp) { const t = (p - 1) / dp; return t * t + t + t + 1; }
  return 0;
}
const WAVES = {
  sine: (p) => Math.sin(p * TAU),
  tri: (p) => 1 - 4 * Math.abs(((p + 0.25) % 1) - 0.5),
  saw: (p, dp) => 2 * p - 1 - blep(p, dp),
  square: (p, dp) => (p < 0.5 ? 1 : -1) + blep(p, dp) - blep((p + 0.5) % 1, dp),
};

// 状态变量滤波器，截止频率可以逐个采样地变
function makeFilter(type, q) {
  let a = 0;
  let b = 0;
  return (x, f) => {
    const g = Math.tan(Math.PI * Math.min(f, RATE * 0.45) / RATE);
    const k = 1 / q;
    const a1 = 1 / (1 + g * (g + k));
    const v3 = x - b;
    const v1 = a1 * a + g * a1 * v3;
    const v2 = b + g * a1 * a + g * g * a1 * v3;
    a = 2 * v1 - a;
    b = 2 * v2 - b;
    return type === 'low' ? v2 : type === 'band' ? v1 * k : x - k * v1 - v2;
  };
}

// 起音、保持、衰减，结尾一定回到 0，不会有“啪”的一声
const envelope = (d, attack, hold, decay) => (t) => {
  if (t < attack) return t / attack;
  const x = (t - attack - hold) / (d - attack - hold);
  return x <= 0 ? 1 : x >= 1 ? 0 : (1 - x) ** decay;
};

const FORMANTS = { a: [730, 1090, 2440], e: [530, 1840, 2480], i: [290, 2290, 3010], o: [570, 840, 2410], u: [320, 870, 2240] };

export class Sound {
  constructor(seconds, seed = 1) {
    this.out = new Float32Array(Math.ceil(seconds * RATE));
    let r = (seed * 7919 + 17) % 2147483647;
    this.rand = (a = 0, b = 1) => { r = (r * 16807) % 2147483647; return a + (r / 2147483647) * (b - a); };
  }

  // 把一段声音写进来，sample(x, t) 返回第 t 秒的值，x 是进度
  write(at, d, sample) {
    const from = Math.round(at * RATE);
    const n = Math.floor(d * RATE);
    for (let i = 0; i < n && from + i < this.out.length; i++) this.out[from + i] += sample(i / n, i / RATE);
    return this;
  }

  // fm: [频率倍数, 强度, 强度衰减]；vib: [每秒几次, 幅度]
  tone({ at = 0, d, f, wave = 'sine', gain = 1, attack = 0.003, hold = 0, decay = 2.5, bend = 1, fm, vib }) {
    const freq = glide(f, bend);
    const env = envelope(d, attack, hold, decay);
    const shape = WAVES[wave];
    let phase = 0;
    let mod = 0;
    return this.write(at, d, (x, t) => {
      let hz = freq(x) * (vib ? 1 + Math.sin(t * vib[0] * TAU) * vib[1] : 1);
      if (fm) { mod += hz * fm[0] / RATE; hz += hz * fm[0] * fm[1] * (1 - x) ** (fm[2] ?? 2) * Math.sin(mod * TAU); }
      const dp = Math.abs(hz) / RATE;
      phase = (((phase + hz / RATE) % 1) + 1) % 1;
      return shape(phase, dp) * env(t) * gain;
    });
  }

  noise({ at = 0, d, f = 2000, type = 'band', q = 1, gain = 1, attack = 0.002, hold = 0, decay = 2.5, bend = 1 }) {
    const cut = glide(f, bend);
    const env = envelope(d, attack, hold, decay);
    const filter = makeFilter(type, q);
    return this.write(at, d, (x, t) => filter(this.rand(-1, 1), cut(x)) * env(t) * gain);
  }

  // 拨弦：弓弦、竖琴
  pluck({ at = 0, d, f, gain = 1, damp = 0.5, ring = 0.996 }) {
    let soft = 0; // 先磨掉尖锐的高频，听起来是弦不是沙沙声
    const line = Float32Array.from({ length: Math.round(RATE / f) }, () => (soft += (this.rand(-1, 1) - soft) * 0.35) * 2);
    const env = envelope(d, 0.001, 0, 0.6);
    let i = 0;
    return this.write(at, d, (x, t) => {
      const j = (i + 1) % line.length;
      const y = line[i];
      line[i] = (line[i] * (1 - damp * 0.5) + line[j] * damp * 0.5) * ring;
      i = j;
      return y * env(t) * gain;
    });
  }

  // 金属、水晶：几个不成整数倍的泛音，越高的衰减越快
  bell({ at = 0, d, f, gain = 1, parts = [1, 2.76, 5.4, 8.9], soft = 1, attack = 0.001 }) {
    parts.forEach((ratio, i) => { if (f * ratio < 16000) this.tone({ at, d: d / (1 + i * 0.55), f: f * ratio, gain: gain / (1 + i * soft), decay: 3.2, attack }); });
    return this;
  }

  // 嗓音：锯齿波加气声，过三个共振峰。size 越小声音越像小个子
  voice({ at = 0, d, f, vowel = 'a', to = vowel, size = 1, breath = 0.2, gain = 1, attack = 0.012, hold = 0, decay = 1.6, bend = 1, vib, rough = 0 }) {
    const freq = glide(f, bend);
    const env = envelope(d, attack, hold, decay);
    const bands = FORMANTS[vowel].map((hz, i) => ({ f: glide([hz / size, FORMANTS[to][i] / size]), run: makeFilter('band', 5 + i * 2), g: [1, 0.75, 0.4][i] }));
    let phase = 0;
    let shake = 0;
    return this.write(at, d, (x, t) => {
      if (rough) shake += (this.rand(-1, 1) - shake) * 0.02;
      const hz = freq(x) * (vib ? 1 + Math.sin(t * vib[0] * TAU) * vib[1] : 1) * (1 + shake * rough * 6);
      phase = (phase + hz / RATE) % 1;
      const src = WAVES.saw(phase, hz / RATE) + this.rand(-1, 1) * breath;
      return bands.reduce((sum, b) => sum + b.run(src, b.f(x)) * b.g, 0) * env(t) * gain * 1.6;
    });
  }

  // 单独做一层再混进来，方便只给这一层加效果
  layer(gain, make, at = 0) {
    const l = new Sound(this.out.length / RATE - at, 1);
    l.rand = this.rand;
    make(l);
    const from = Math.round(at * RATE);
    for (let i = 0; i < l.out.length && from + i < this.out.length; i++) this.out[from + i] += l.out[i] * gain;
    return this;
  }

  each(run) { for (let i = 0; i < this.out.length; i++) this.out[i] = run(this.out[i], i); return this; }
  filter(type, f, q = 0.8, bend = 1) { const cut = glide(f, bend); const run = makeFilter(type, q); const n = this.out.length; return this.each((x, i) => run(x, cut(i / n))); }
  drive(k) { const top = Math.tanh(k); return this.each((x) => Math.tanh(x * k) / top); }
  shake(hz, depth) { return this.each((x, i) => x * (1 - depth * (0.5 + 0.5 * Math.sin((i / RATE) * hz * TAU)))); }

  // 回声空间：time 是余音秒数，wet 是余音比例
  room(time = 0.6, wet = 0.25) {
    const dry = this.out.slice();
    const sum = new Float32Array(dry.length);
    for (const ms of [29.7, 37.1, 41.1, 43.7, 53.3]) {
      const buf = new Float32Array(Math.round(ms * RATE / 1000));
      const back = 10 ** (-3 * ms / 1000 / time);
      let low = 0;
      for (let i = 0; i < dry.length; i++) { const k = i % buf.length; const y = buf[k]; low += (y - low) * 0.55; buf[k] = dry[i] + low * back; sum[i] += y / 5; }
    }
    for (const ms of [5, 1.7]) {
      const buf = new Float32Array(Math.round(ms * RATE / 1000));
      for (let i = 0; i < sum.length; i++) { const k = i % buf.length; const y = buf[k] - 0.6 * sum[i]; buf[k] = sum[i] + 0.6 * y; sum[i] = y; }
    }
    return this.each((x, i) => x + sum[i] * wet * 2.2);
  }

  // 响度：先去掉手机喇叭放不出来的低音，再取最响的 60 毫秒
  static loudness(samples) {
    const cut = makeFilter('high', 0.7);
    const size = Math.round(RATE * 0.06);
    let best = 0;
    let sum = 0;
    const power = Float32Array.from(samples, (x) => cut(x, 250) ** 2);
    for (let i = 0; i < power.length; i++) { sum += power[i] - (i >= size ? power[i - size] : 0); best = Math.max(best, sum / size); }
    return 10 * Math.log10(best || 1e-9);
  }

  // 去直流、收尾、统一响度。峰值留 1.5 dB 余量，免得压成 MP3 后破音
  finish(target = -15) {
    this.filter('high', 35, 0.7);
    const tail = Math.min(this.out.length, Math.round(RATE * 0.012));
    for (let i = 0; i < tail; i++) this.out[this.out.length - 1 - i] *= i / tail;
    const gain = 10 ** ((target - Sound.loudness(this.out)) / 20);
    const limit = 0.84;
    return this.each((x) => {
      const y = x * gain;
      const a = Math.abs(y);
      return a < 0.55 ? y : Math.sign(y) * (0.55 + (limit - 0.55) * Math.tanh((a - 0.55) / (limit - 0.55)));
    });
  }
}
