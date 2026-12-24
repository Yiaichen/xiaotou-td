// 生成抖音小站的作品封面：assets/cover/douyin.png，1080×1920。需要本机有 bun 和 Chrome。
//   node tools/cover.mjs           正式出图
//   node tools/cover.mjs draft     快速看效果
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const root = new URL('..', import.meta.url).pathname;
const draft = process.argv.includes('draft');
const out = process.env.COVER_OUT || join(root, 'assets/cover');
const work = await mkdtemp(join(tmpdir(), 'thief-cover-'));

async function render(name, script, setup) {
  const page = join(work, `${name}.html`);
  await run('bun', ['build', join(root, script), '--outfile', join(work, `${name}.js`), '--target', 'browser', '--format', 'iife']);
  await writeFile(page, `<!doctype html><meta charset="utf-8"><body></body><script>${setup}</script><script src="${name}.js"></script>`);
  const args = ['--headless=new', '--use-angle=metal', '--enable-gpu', '--no-first-run', '--allow-file-access-from-files', '--virtual-time-budget=20000', `--user-data-dir=${join(work, name)}`, '--dump-dom', `file://${page}`];
  const { stdout, stderr } = await run(CHROME, args, { maxBuffer: 1e8, timeout: 100000 });
  const data = stdout.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/);
  if (!data) throw new Error(`没有出图：${stdout.slice(0, 300)}\n${stderr.slice(-1500)}`);
  return data[1];
}
try {
  await mkdir(out, { recursive: true });
  const hero = await render('hero', 'tools/logo/page.js', `window.LOGO=${JSON.stringify({ size: draft ? 1024 : 2048, passes: draft ? 48 : 260, title: true, bare: true })}`);
  const cover = await render('cover', 'tools/cover/page.js', `window.HERO='data:image/png;base64,${hero}'`);
  await writeFile(join(out, 'douyin.png'), Buffer.from(cover, 'base64'));
  console.log(`做好了：${join(out, 'douyin.png')}`);
} finally { await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
