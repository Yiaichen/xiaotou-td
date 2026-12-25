// 全服排行榜：只排无尽模式，每张地图一张榜。每个玩家在每张榜上只留最好的一局：先比打到第几波，一样再比偷到的金币。
// 游戏传来 { map: 看哪张地图的榜, name: 想用的昵称, words: 想写的获奖宣言, runs: { 地图: { stolen, wave } } 自己在各张地图上最好的一局 }，
// 除了 map 都可以没有。先存，再把这张榜给回去。
const { createHash } = require('crypto');

const LIST = 'scores';
const MAPS = ['forest', 'snow', 'desert', 'castle']; // 要和游戏里一致（有测试）
const TOP = 50; // 榜单给前几名
const LONG = 8; // 昵称最多几个字
const PODIUM = 10; // 前几名能写获奖宣言
const SPEECH = 10; // 获奖宣言最多几个字
const FAR = 999; // 最多认到第几波
const RICH = 100000; // 平均每波最多偷这么多金币，超过的一定是改出来的。真人打到 195 波时平均 9213，越往后越多，所以留得宽
const noList = (e) => e.errCode === -502005 || /collection.*not.*exist/i.test(e.message || e.errMsg); // 集合还没建

// 去掉看不见的字符和叠在字上的符号，多个空格算一个
const tidy = (words) => String(words).replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Cs}\p{M}]/gu, '').replace(/\s+/g, ' ').trim();
const size = (words) => [...words].length;
const whole = (v, least, most) => Number.isInteger(v) && v >= least && v <= most;
const fair = (r) => !!r && whole(r.wave, 1, FAR) && whole(r.stolen, 0, r.wave * RICH);
// 排名次：波数多的在前，再比金币，都一样时先到的在前
const byRank = (a, b) => b.wave - a.wave || b.stolen - a.stolen || a.at - b.at;
const row = ({ player, map, name, words, stolen, wave, at }) => ({ player, map, name, words: words || '', stolen, wave, at });
// 给手机看的样子。前几名才带上宣言，掉出去就不显示，回来了还在
const show = ({ name, stolen, wave, words }, rank) => ({ name, stolen, wave, ...(rank <= PODIUM && { words: words || '' }) });

// 不存玩家的微信编号，只存算出来的一串，反推不回去
const scramble = (openid) => createHash('sha256').update(openid).digest('hex').slice(0, 32);

// checker：查昵称和宣言用的那个实例，有的云环境要单独一个，见 index.js
module.exports = (cloud, { checker = cloud, idOf = scramble } = {}) => {
  const db = cloud.database();
  const _ = db.command;
  const scores = () => db.collection(LIST);
  // 只有云函数写的才算数：手机直接写数据库的记录会被微信加上 _openid
  const ours = (more) => scores().where({ ...more, _openid: _.exists(false) });

  // 昵称和宣言会给所有人看，先过微信的内容检查。true 可以用，false 不能用，null 检查不了
  async function decent(openid, content, scene) {
    const ask = { openid, content, scene, version: 2 };
    // 先用小游戏专用的，不行再用通用的
    for (const check of [() => checker.openapi.wxa.game.contentSpam.msgSecCheck(ask), () => checker.openapi.security.msgSecCheck(ask)]) {
      try {
        const { result } = await check();
        if (result && result.suggest) return result.suggest === 'pass';
      } catch (e) { console.warn('文字检查没成功', e.errCode, e.errMsg || e.message); }
    }
    return null;
  }

  // 一张榜的前几名。云端收到几个排序条件时不按写的先后来（实测按字段名的字母顺序），所以每次只给一个，剩下的自己排
  async function leaders(map) {
    const { data } = await ours({ map }).orderBy('wave', 'desc').limit(TOP).get();
    if (data.length < TOP) return data.sort(byRank);
    // 人多时，最后那一波的人可能没取全，把这一波里金币最多的补上
    const edge = Math.min(...data.map((o) => o.wave));
    const tied = await ours({ map, wave: edge }).orderBy('stolen', 'desc').limit(TOP).get();
    return [...data.filter((o) => o.wave > edge), ...tied.data].sort(byRank).slice(0, TOP);
  }

  async function answer(openid, { map, name, words, runs }) {
    if (!MAPS.includes(map)) return { ok: false, reason: 'run' };
    const player = idOf(openid);
    const mine = {}; // 自己在每张榜上的那一条
    for (const o of (await ours({ player }).limit(MAPS.length).get()).data) mine[o.map] = row(o);
    const save = async (o) => { await scores().doc(`${player}-${o.map}`).set({ data: o }); mine[o.map] = o; };
    const ran = (m) => (runs && fair(runs[m]) ? runs[m] : null);

    let nick = (Object.values(mine)[0] || { name: '' }).name;
    if (name !== undefined) {
      const clean = tidy(name);
      if (!clean || size(clean) > LONG) return { ok: false, reason: 'name' };
      if (!nick && !MAPS.some(ran)) return { ok: false, reason: 'run' };
      if (clean !== nick) {
        const good = await decent(openid, clean, 1);
        if (!good) return { ok: false, reason: good === null ? 'busy' : 'name' };
        nick = clean;
      }
    }
    // 没起过昵称的人不存任何东西。改名时，几张榜上的一起改
    if (nick) await Promise.all(MAPS.map((m) => {
      const was = mine[m];
      const run = ran(m);
      const better = run && (!was || byRank({ ...run, at: 0 }, { ...was, at: 0 }) < 0) ? { stolen: run.stolen, wave: run.wave, at: Date.now() } : null;
      return better || (was && was.name !== nick) ? save(row({ ...was, player, map: m, name: nick, ...better })) : null;
    }));

    const data = await leaders(map);
    const me = mine[map];
    let rank = data.findIndex((o) => o.player === player) + 1;
    if (me && !rank) { // 没进前几名：数一数前面有几个人
      const { wave, stolen, at } = me;
      const ahead = await Promise.all([{ wave: _.gt(wave) }, { wave, stolen: _.gt(stolen) }, { wave, stolen, at: _.lt(at) }].map((more) => ours({ map, ...more }).count()));
      rank = ahead.reduce((sum, { total }) => sum + total, 1);
    }
    if (words !== undefined) {
      const clean = tidy(words);
      if (size(clean) > SPEECH) return { ok: false, reason: 'words' };
      if (!me || rank > PODIUM) return { ok: false, reason: 'rank' };
      if (clean !== me.words) { // 空的就是把原来那句去掉，不用检查
        const good = clean ? await decent(openid, clean, 2) : true;
        if (!good) return { ok: false, reason: good === null ? 'busy' : 'words' };
        await save({ ...me, words: clean });
        data[rank - 1].words = clean;
      }
    }
    return { ok: true, name: nick, list: data.map((o, i) => ({ ...show(o, i + 1), me: o.player === player })), mine: me ? { ...show(mine[map], rank), rank } : null };
  }

  return async (event) => {
    // 一个实例会同时接好几个玩家的请求，“现在是谁”只在刚进来时准，所以先记下来，后面不再读
    const { OPENID } = cloud.getWXContext();
    if (!OPENID) return { ok: false, reason: 'busy' };
    try { return await answer(OPENID, event || {}); } catch (e) {
      // 第一次用，先把集合建好。两个人同时第一次用时，后一个会建不成，但已经有了，照样再试一次
      const made = await db.createCollection(LIST).then(() => true, () => false);
      if (!made && !noList(e)) throw e;
      return answer(OPENID, event || {});
    }
  };
};
