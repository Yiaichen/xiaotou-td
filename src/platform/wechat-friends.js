// 微信好友榜。微信规定好友数据只能在单独的“开放数据域”里读，所以这个文件单独打成 friends/index.js，
// 游戏本体拿不到这里的任何数据：游戏发消息过来，这里把榜单画到共用画布上。
import { PITCH, drawRows, scrollLimit } from '../view/ranklist.js';

const KEY = 'stolen'; // 微信后台“排行榜配置”里的唯一标识也填这个
const MODE = { easy: '简单', hard: '困难', hell: '地狱' };
const sheet = wx.getSharedCanvas();
const g = sheet.getContext('2d');
const faces = {}; // 头像地址 → 图片，加载好之前是 null
let view = null; // { width, height, scale }，null 表示没在显示
let rows = null;
let notice = '';
let offset = 0;
let waiting = false;

function paint() { // 攒到下一帧一起画，滚动时不会一条消息画一次
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => {
    waiting = false;
    if (!view) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, sheet.width, sheet.height);
    g.setTransform(view.scale, 0, 0, view.scale, 0, 0);
    if (rows) drawRows(g, rows.map((r) => ({ ...r, face: faces[r.url] || null })), { width: view.width, height: view.height, offset });
    if (!notice) return;
    g.font = 'bold 30px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#b9aecb';
    g.fillText(notice, view.width / 2, Math.min(view.height - 30, (rows ? rows.length * PITCH : 0) + 60));
  });
}

function loadFace(url) {
  if (!url || url in faces) return;
  faces[url] = null;
  const image = wx.createImage();
  image.onload = () => { faces[url] = image; paint(); };
  image.src = url;
}

function read(list) { // 托管的数据 → { score, wave, mode }，坏数据当没有
  try {
    const v = JSON.parse(list.find((o) => o.key === KEY).value);
    return Number.isFinite(v.wxgame.score) ? { score: v.wxgame.score, wave: v.wave, mode: v.mode } : null;
  } catch { return null; }
}

// 只有比云端的成绩高才上报：换手机、删掉重装以后，本机纪录可能更低
function report(best, then) {
  if (!best) { then(); return; }
  wx.getUserCloudStorage({
    keyList: [KEY],
    success(res) {
      const old = read(res.KVDataList);
      if (old && old.score >= best.stolen) { then(); return; }
      const value = JSON.stringify({ wxgame: { score: best.stolen, update_time: Math.floor(Date.now() / 1000) }, wave: best.wave, mode: best.mode });
      wx.setUserCloudStorage({ KVDataList: [{ key: KEY, value }], complete: then });
    },
    fail: then,
  });
}

function load() {
  wx.getFriendCloudStorage({
    keyList: [KEY],
    success(res) {
      rows = res.data.map((o) => ({ ...read(o.KVDataList), name: o.nickname, url: o.avatarUrl })).filter((o) => o.score !== undefined)
        .sort((a, b) => b.score - a.score)
        .map((o) => ({ ...o, note: o.wave ? `${MODE[o.mode] || ''}第 ${o.wave} 波` : '' }));
      rows.forEach((r) => loadFace(r.url));
      notice = rows.length > 1 ? '' : rows.length ? '叫好友一起来玩，这里就能比了' : '还没有成绩，先去偷一局吧';
      paint();
      if (rows.length) markMe();
    },
    fail() { rows = null; notice = '没读到好友成绩，过一会儿再试'; paint(); },
  });
}
function markMe() {
  wx.getUserInfo({
    openIdList: ['selfOpenId'],
    lang: 'zh_CN',
    success(res) {
      const me = res.data[0];
      rows.forEach((r) => { r.me = r.url === me?.avatarUrl && r.name === me?.nickName; });
      paint();
    },
    fail() {},
  });
}

const HEAR = {
  show(m) {
    view = { width: m.width, height: m.height, scale: m.scale };
    offset = 0;
    notice = rows ? '' : '正在读取好友成绩…';
    paint();
    report(m.best, load);
  },
  scroll(m) {
    if (!view || !rows) return;
    offset = Math.max(0, Math.min(scrollLimit(rows.length, view.height), offset + m.by));
    paint();
  },
  hide() { view = null; },
  report(m) { report(m.best, () => {}); },
};
wx.onMessage((m) => HEAR[m.type]?.(m));
