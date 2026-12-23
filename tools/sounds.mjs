// 生成全部音效和背景音乐：合成 → 44.1 kHz 单声道 MP3，放进 assets/audio。需要本机有 ffmpeg，平时打包不用跑。
//   node tools/sounds.mjs             全部重做
//   node tools/sounds.mjs win lose    只做这几个
//   node tools/sounds.mjs music       只做背景音乐
import { spawn } from 'node:child_process';
import { mkdir, readdir } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { RATE, Sound } from './sounds/synth.mjs';
import { RECIPES } from './sounds/recipes.mjs';
import { renderMusic } from './sounds/music.mjs';

const OUT = new URL('../assets/audio/', import.meta.url).pathname;
const wanted = process.argv.slice(2);
const all = ['music', ...Object.keys(RECIPES)];
const names = wanted.length ? wanted : all;
const unknown = names.filter((n) => !all.includes(n));
if (unknown.length) { console.error(`没有这些音效：${unknown.join('、')}`); process.exit(1); }

function encode(samples, file) {
  return new Promise((done, fail) => {
    const args = ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', RATE, '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', '-map_metadata', '-1', '-fflags', '+bitexact', '-id3v2_version', '0', file];
    const p = spawn('ffmpeg', args.map(String), { stdio: ['pipe', 'ignore', 'inherit'] });
    p.on('error', fail);
    p.on('exit', (code) => (code ? fail(new Error(`ffmpeg 出错：${file}`)) : done()));
    p.stdin.end(Buffer.from(samples.buffer));
  });
}

await mkdir(OUT, { recursive: true });
const queue = [...names];
async function work() {
  for (let name = queue.shift(); name; name = queue.shift()) {
    if (name === 'music') { await encode(renderMusic(), `${OUT}music.mp3`); continue; }
    const [, seconds, make] = RECIPES[name];
    const s = new Sound(seconds, Object.keys(RECIPES).indexOf(name) + 1);
    make(s);
    await encode(s.finish().out, `${OUT}${name}.mp3`);
  }
}
await Promise.all(Array.from({ length: Math.min(6, availableParallelism()) }, work));
console.log(`做好 ${names.length} 个声音`);
const extra = (await readdir(OUT)).filter((file) => !all.includes(file.replace(/\.mp3$/, '')));
if (extra.length) console.log(`assets/audio 里这些文件不是这里生成的，用不上可以删：${extra.join('、')}`);
