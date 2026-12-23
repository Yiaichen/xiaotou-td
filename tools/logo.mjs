// 生成 logo：assets/logo/logo.png（带游戏名）和 logo-icon.png（不带字，做头像用）。需要本机有 bun 和 Chrome。
//   node tools/logo.mjs           正式出图
//   node tools/logo.mjs draft     快速看效果
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const root = new URL('..', import.meta.url).pathname;
const draft = process.argv.includes('draft');
const out = process.env.LOGO_OUT || join(root, 'assets/logo');
const work = await mkdtemp(join(tmpdir(), 'thief-logo-'));

async function render(name, options) {
  const page = join(work, `${name}.html`);
  await writeFile(page, `<!doctype html><meta charset="utf-8"><body></body><script>window.LOGO=${JSON.stringify({ size: draft ? 1024 : 2048, passes: draft ? 48 : 260, ...options })}</script><script src="logo.js"></script>`);
  const args = ['--headless=new', '--use-angle=metal', '--enable-gpu', '--no-first-run', '--allow-file-access-from-files', `--user-data-dir=${join(work, name)}`, '--dump-dom', `file://${page}`];
  const { stdout, stderr } = await run(CHROME, args, { maxBuffer: 1e8, timeout: 100000 });
  const data = stdout.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/);
  if (!data) throw new Error(`没有出图：${stdout.slice(0, 300)}\n${stderr.slice(-1500)}`);
  await writeFile(join(out, `${name}.png`), Buffer.from(data[1], 'base64'));
}
try {
  await mkdir(out, { recursive: true });
  await run('bun', ['build', join(root, 'tools/logo/page.js'), '--outfile', join(work, 'logo.js'), '--target', 'browser', '--format', 'iife']);
  await render('logo', { title: true, sparkles: [[262, 262, 34], [905, 300, 26], [690, 62, 18]] });
  await render('logo-icon', { title: false, sparkles: [[232, 380, 36], [935, 408, 28], [700, 165, 18]] });
  console.log(`做好了：${out}`);
} finally { await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
