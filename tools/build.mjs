// 打包：dist/ 是浏览器试玩，dist/wechat/ 用微信开发者工具打开，dist/douyin/ 交给抖音小站CLI。需要本机有 bun。
import { execFile } from 'node:child_process';
import { copyFile, cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const bundle = (entry, out, ...more) => run('bun', ['build', entry, '--outfile', out, '--target', 'browser', '--format', 'iife', '--minify', ...more]);
// 好友榜要读微信好友关系，后台登记成“单机游戏”时不能带。game.json 里写了 "openDataContext": "friends" 才打进包
const withFriends = !!JSON.parse(await readFile('platforms/wechat/game.json', 'utf8')).openDataContext;
// 全服榜要微信云开发。cloud.json 里填了云环境 ID 才打进包，云函数也一起放过去，在开发者工具里上传
const cloudEnv = JSON.parse(await readFile('platforms/wechat/cloud.json', 'utf8')).env.trim();

// Three.js 靠全局的 WebGL2RenderingContext 判断是不是 WebGL2。微信有 WebGL2，但没有这个全局名字，会被当成旧版，结果角色全不显示、颜色发白。
// 这里改成看接口有没有 WebGL2 才有的功能，只改微信包，不动 vendor 里的原文件
async function bundleWechat(out, env = cloudEnv) {
  await bundle('src/entry-wechat.js', out, '--define', `WITH_FRIENDS=${withFriends}`, '--define', `CLOUD_ENV=${JSON.stringify(env)}`);
  const code = await readFile(out, 'utf8');
  const check = /typeof WebGL2RenderingContext\s*(?:<|!==?)\s*"u(?:ndefined)?"\s*&&\s*([\w$]+)\.constructor\.name\s*===?\s*"WebGL2RenderingContext"/g;
  if ([...code.matchAll(check)].length !== 1) throw new Error('没找到 Three.js 判断 WebGL2 的那一句，微信里会显示不正常');
  await writeFile(out, code.replace(check, 'typeof $1.texStorage2D=="function"&&typeof $1.drawArraysInstanced=="function"'));
}

// 云函数放在 cloud 文件夹里，上传代码时不算进游戏包
async function projectConfig(out) {
  const config = JSON.parse(await readFile('platforms/wechat/project.config.json', 'utf8'));
  if (cloudEnv) Object.assign(config, { cloudfunctionRoot: 'cloud/', packOptions: { ignore: [{ type: 'folder', value: 'cloud' }] } });
  await writeFile(out, `${JSON.stringify(config, null, 2)}\n`);
}

// 抖音要能看懂的源码，不合并也不压缩，由它的 CLI 转换。只带入口用得到的文件
async function copyDouyin(out) {
  // 抖音小站CLI把“这是哪个作品”记在包里的 state.json，留着它，下次上传才是更新同一个作品
  const note = join(out, '.douyin-interact-bridge-cli/state.json');
  const state = await readFile(note).catch(() => null);
  await rm(out, { recursive: true, force: true });
  const files = new Set();
  const walk = async (file) => {
    if (files.has(file)) return;
    files.add(file);
    if (file.startsWith('vendor/')) return;
    const code = await readFile(file, 'utf8');
    const found = [...code.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|^import\s+)'(\.[^']+)'/gm)];
    await Promise.all(found.map(([, path]) => walk(normalize(join(dirname(file), path)))));
  };
  await walk('src/entry-douyin.js');
  await cp('platforms/douyin', out, { recursive: true });
  await Promise.all([...files, 'vendor/three/LICENSE'].map(async (file) => { await mkdir(dirname(join(out, file)), { recursive: true }); await copyFile(file, join(out, file)); }));
  await cp('assets/audio', join(out, 'audio'), { recursive: true });
  if (state) { await mkdir(dirname(note), { recursive: true }); await writeFile(note, state); }
}

await mkdir('dist/wechat', { recursive: true });
await Promise.all(['dist/audio', 'dist/wechat/audio', 'dist/wechat/friends', 'dist/wechat/cloud'].map((dir) => rm(dir, { recursive: true, force: true }))); // 改名或删掉的音效、关掉的排行榜不留在包里
await Promise.all([
  bundle('src/entry-web.js', 'dist/game.js'),
  bundleWechat('dist/wechat/game.js'),
  bundleWechat('dist/wx-world.js', 'sim'), // 带全服榜的微信包，只给 wx-sim.html?world=1 用
  bundle('tools/sim-cloud.js', 'dist/sim-cloud.js'),
  copyDouyin('dist/douyin'),
  withFriends && bundle('src/platform/wechat-friends.js', 'dist/wechat/friends/index.js'), // 好友榜，微信要求和游戏分开
  bundle('src/entry-gallery.js', 'dist/gallery.js'),
  copyFile('tools/pages/index.html', 'dist/index.html'),
  copyFile('tools/pages/wx-sim.html', 'dist/wx-sim.html'),
  copyFile('tools/pages/dy-sim.html', 'dist/dy-sim.html'),
  bundle('src/entry-sounds.js', 'dist/sounds.js'),
  copyFile('tools/pages/gallery.html', 'dist/gallery.html'),
  copyFile('tools/pages/sounds.html', 'dist/sounds.html'),
  cp('assets/audio', 'dist/audio', { recursive: true }),
  cp('assets/audio', 'dist/wechat/audio', { recursive: true }),
  copyFile('platforms/wechat/game.json', 'dist/wechat/game.json'),
  projectConfig('dist/wechat/project.config.json'),
  cloudEnv && cp('platforms/wechat/cloud', 'dist/wechat/cloud', { recursive: true }),
]);

const files = await readdir('dist/wechat', { recursive: true, withFileTypes: true });
const sizes = await Promise.all(files.filter((f) => f.isFile() && !f.parentPath.includes('dist/wechat/cloud')).map((f) => stat(`${f.parentPath}/${f.name}`)));
const mb = sizes.reduce((n, f) => n + f.size, 0) / 1024 / 1024;
console.log(`微信主包 ${mb.toFixed(2)} MB（上限 4 MB），${withFriends ? '带' : '不带'}好友榜，${cloudEnv ? '带' : '不带'}全服榜`);
if (mb > 3.9) { console.error('主包太大，微信上传会失败'); process.exit(1); }
