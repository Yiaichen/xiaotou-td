// 背景音乐：一段 64 秒、可以无缝循环的小调，全部合成。改完运行 node tools/sounds.mjs music。
// 速度 120，4/4 拍，32 小节：主题 → 主题加花 → 明亮的大调段 → 踮脚段，再接回开头。
import { note, RATE, Sound } from './synth.mjs';

const BEAT = 0.5; // 一拍的秒数
const BAR = BEAT * 4;
const BARS = 32;
export const LOOP = BAR * BARS;
export const EDGE = 0.25; // 文件前后各多留一小段循环内容。不管解码器在开头加多少空白，截出的 64 秒都首尾相接

// 每小节 8 个八分音符：音名开始一个音，- 延长，. 休止
const CHORDS = `Am Am Dm E7  Am F Dm|E7 Am    Am Am Dm E7  Am F Dm|E7 Am|G
                C G Am Em  F C Dm G        Am Am F E7  Dm Am F E7`.trim().split(/\s+/);
const TONES = { Am: ['A3', 'C4', 'E4'], Dm: ['A3', 'D4', 'F4'], E7: ['G#3', 'D4', 'E4'], F: ['A3', 'C4', 'F4'], C: ['G3', 'C4', 'E4'], G: ['G3', 'B3', 'D4'], Em: ['G3', 'B3', 'E4'] };
const THEME = [
  'A4 . C5 . E5 - D#5 E5', '. C5 . A4 . . . .', 'D5 . F5 . A5 - G#5 A5', '. F5 . D5 B4 . . .',
  'A4 . C5 . E5 - D#5 E5', '. A5 . F5 . C5 . .', 'D5 . F5 E5 D5 . B4 G#4', 'A4 - . . . . E4 G#4',
];
const LEAD = [ // 单簧管
  ...THEME, ...THEME.slice(0, 7), 'A4 . B4 . C5 . D5 .',
  'E5 - - D5 E5 - G5 -', 'D5 - - C5 B4 - D5 -', 'C5 - - B4 C5 - E5 -', 'B4 - - - G4 - B4 -',
  'A4 - C5 - F5 - E5 D5', 'E5 - - C5 G4 - C5 -', 'D5 - F5 - A5 - F5 -', 'G5 - - F5 D5 - B4 -',
  '. . . . . . . .', '. . . . G5 E5 C5 .', '. . . . . . . .', '. . . . E5 D5 B4 G#4',
  '. . . . . . F5 .', 'E5 - C5 - A4 - . .', 'F5 - E5 - D5 - C5 -', 'B4 . G#4 . E5 . . .',
];
const MARIMBA = [ // 第一遍主题不出现，后面在空档里应答
  ...Array(8).fill('. . . . . . . .'),
  '. C4 . E4 . C4 . E4', '. . . . C5 E5 A5 .', '. F4 . A4 . F4 . A4', '. . . . . G#4 B4 D5', '. C4 . E4 . C4 . E4', '. . . . A4 C5 F5 .', '. F4 . A4 . D4 . E4', '. . . . . . . .',
  'C5 G4 E4 G4 C5 G4 E4 G4', 'B4 G4 D4 G4 B4 G4 D4 G4', 'A4 E4 C4 E4 A4 E4 C4 E4', 'G4 E4 B3 E4 G4 E4 B3 E4', 'A4 F4 C4 F4 A4 F4 C4 F4', 'G4 E4 C4 E4 G4 E4 C4 E4', 'A4 F4 D4 F4 A4 F4 D4 F4', 'B4 G4 D4 G4 B4 G4 D4 G4',
  'A4 C5 E5 A5 . . . .', '. . . . . . . .', 'F4 A4 C5 F5 . . . .', '. . . . . . . .', 'D4 F4 A4 D5 . . . .', '. . . . . . E4 A4', 'A4 . C5 . A4 . F4 .', '. . . . . G#4 B4 D5',
];
const BASS = [ // 每小节 4 拍
  'A2 C3 E3 C3', 'A2 E3 C3 C#3', 'D3 F3 A3 F3', 'E3 D3 B2 G#2', 'A2 C3 E3 G3', 'F3 C3 A2 C3', 'D3 F3 E3 G#2', 'A2 E3 A2 .',
  'A2 C3 E3 C3', 'A2 E3 C3 C#3', 'D3 F3 A3 F3', 'E3 D3 B2 G#2', 'A2 C3 E3 G3', 'F3 C3 A2 C3', 'D3 F3 E3 G#2', 'A2 E3 G2 B2',
  'C3 G2 C3 E3', 'B2 G2 B2 D3', 'A2 E3 A2 C3', 'E3 B2 G2 E3', 'F3 C3 F3 A2', 'C3 G2 E3 C3', 'D3 A2 D3 F3', 'G2 B2 D3 G#2',
  'A2 . . E3', 'A2 . . G2', 'F2 . . C3', 'E3 . . G#2', 'D3 . F3 .', 'A2 C3 E3 C3', 'F3 E3 D3 C3', 'B2 G#2 E3 G#2',
];
if ([CHORDS, LEAD, MARIMBA, BASS].some((part) => part.length !== BARS)) throw new Error('每个声部都要写满 32 小节');

// 摇摆节奏：每拍后半个音推迟一点，走起来像踮着脚
const swing = (eighth) => (Math.floor(eighth / 2) + (eighth % 2 ? 0.6 : 0)) * BEAT;
export function* notesOf(bars, slots) { // 依次给出 [第几小节, 开始秒数, 时长, 音名]
  for (const [bar, line] of bars.entries()) {
    const cells = line.trim().split(/\s+/);
    if (cells.length !== slots) throw new Error(`第 ${bar + 1} 小节写了 ${cells.length} 格，应该是 ${slots} 格`);
    for (let i = 0; i < slots; i++) {
      if (cells[i] === '.' || cells[i] === '-') continue;
      let end = i + 1;
      while (cells[end] === '-') end += 1;
      const scale = 8 / slots;
      const at = bar * BAR + swing(i * scale);
      yield [bar, at, bar * BAR + swing(end * scale) - at, cells[i]];
    }
  }
}
export const PARTS = { LEAD, MARIMBA, BASS, CHORDS, TONES };

export function renderMusic() {
  const total = LOOP + 3; // 多出来的是最后几个音的余音，折回开头
  const mix = new Sound(total, 97);
  const part = (gain, make, wet = 0) => mix.layer(gain, (l) => { make(l); if (wet) l.room(0.9, wet); });

  part(0.6, (l) => { // 拨弦低音。手机放不出最低的频率，多给一些泛音
    for (const [, at, d, n] of notesOf(BASS, 4)) {
      const f = note(n);
      l.pluck({ at, d: Math.min(0.5, d), f, gain: 0.9, damp: 0.5, ring: 0.99 }).tone({ at, d: 0.34, f, wave: 'tri', gain: 0.5, decay: 1.8 }).tone({ at, d: 0.22, f: f * 2, gain: 0.35, decay: 2 }).tone({ at, d: 0.14, f: f * 3, gain: 0.16, decay: 2 });
    }
  }, 0.06);
  part(0.3, (l) => { // 单簧管：方波滤掉高频。短促的音轻，长音带一点颤
    for (const [bar, at, d, n] of notesOf(LEAD, 8)) {
      const bright = bar >= 16 && bar < 24;
      const long = d > 0.4;
      l.tone({ at, d: d * (long ? 0.96 : 0.72), f: note(n), wave: 'square', gain: bright ? 0.5 : 0.56, attack: long ? 0.03 : 0.012, hold: d * (long ? 0.55 : 0.3), decay: 1.5, vib: long ? [5.2, 0.005] : undefined });
      l.noise({ at, d: 0.03, f: 1800, gain: 0.05 });
    }
    l.filter('low', 1900, 0.75);
  }, 0.2);
  part(0.36, (l) => { // 马林巴
    for (const [bar, at, , n] of notesOf(MARIMBA, 8)) l.bell({ at, d: 0.42, f: note(n), gain: bar >= 16 && bar < 24 ? 0.42 : 0.62, parts: [1, 3.93, 9.2], soft: 2.4 }).noise({ at, d: 0.012, f: 1500, gain: 0.12 });
  }, 0.2);
  part(0.26, (l) => { // 拨弦和弦，落在每拍后半；大调段更满
    for (const [bar, name] of CHORDS.entries()) {
      const halves = name.split('|');
      for (let beat = 0; beat < 4; beat++) {
        if (bar < 24 ? beat % 2 === 0 && bar < 16 : beat !== 3) continue; // 主题段只在二、四拍，踮脚段更空
        const tones = TONES[halves[Math.min(halves.length - 1, Math.floor(beat / 2))]];
        tones.forEach((n, i) => l.pluck({ at: bar * BAR + swing(beat * 2 + 1) + i * 0.008, d: 0.28, f: note(n), gain: 0.55, damp: 0.7, ring: 0.985 }));
      }
    }
  }, 0.15);
  part(0.3, (l) => { // 响指、沙锤、小鼓
    for (let bar = 0; bar < BARS; bar++) {
      const t = bar * BAR;
      const quiet = bar >= 24 && bar < 28;
      for (const beat of [1, 3]) for (const [dt, g] of [[0, 0.5], [0.011, 1]]) l.noise({ at: t + beat * BEAT + dt, d: 0.07, f: 2300, q: 2.4, gain: 0.8 * g, decay: 3.5 });
      if (quiet) for (let beat = 0; beat < 4; beat++) l.tone({ at: t + beat * BEAT, d: 0.06, f: beat % 2 ? [760, 700] : [1010, 940], gain: 0.55, decay: 3 }).noise({ at: t + swing(beat * 2 + 1), d: 0.03, f: 6500, q: 0.9, gain: 0.14, decay: 2 }); // 踮脚段：滴答、滴答
      if (!quiet) for (const beat of [0, 2]) l.tone({ at: t + beat * BEAT, d: 0.14, f: [170, 70], gain: 0.75, bend: 0.5, decay: 2 }).noise({ at: t + beat * BEAT, d: 0.02, f: 900, gain: 0.3 });
      if (bar >= 8 && !quiet) for (let i = 0; i < 8; i++) l.noise({ at: t + swing(i), d: i % 2 ? 0.05 : 0.035, f: 6500, q: 0.9, gain: i % 2 ? 0.26 : 0.13, attack: 0.008, decay: 2 });
      if (bar === 15 || bar === 31) for (let i = 0; i < 8; i++) l.noise({ at: t + BEAT * 2 + i * BEAT / 4, d: 0.05, f: 3200, q: 0.8, gain: 0.12 + i * 0.05, decay: 2.5 });
    }
  }, 0.12);
  part(0.16, (l) => { // 每段开头一声三角铁
    for (const [bar, n] of [[8, 'E6'], [16, 'G6'], [24, 'A6']]) l.bell({ at: bar * BAR, d: 1.8, f: note(n), gain: 0.7, parts: [1, 2.41, 3.9] });
    ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6'].forEach((n, i) => l.tone({ at: 16 * BAR - 0.4 + i * 0.05, d: 0.6, f: note(n), wave: 'tri', gain: 0.45, decay: 3 }));
  }, 0.3);
  mix.filter('high', 60, 0.7);

  // 余音折回开头，整段变成真正的循环；再在前后各补一截
  const n = Math.round(LOOP * RATE);
  const loop = mix.out.slice(0, n);
  for (let i = n; i < mix.out.length; i++) loop[i - n] += mix.out[i];
  let power = 0;
  for (const x of loop) power += x * x;
  const gain = 10 ** (-19 / 20) / Math.sqrt(power / n);
  const knee = (x) => { const a = Math.abs(x); return a < 0.5 ? x : Math.sign(x) * (0.5 + 0.3 * Math.tanh((a - 0.5) / 0.3)); };
  const edge = Math.round(EDGE * RATE);
  return Float32Array.from({ length: n + edge * 2 }, (_, i) => knee(loop[(i - edge + n) % n] * gain));
}
