// 微信全服榜：成绩、昵称和获奖宣言存在微信云开发里，云函数在 platforms/wechat/cloud/board。
const PATIENCE = 10000; // 云端超过这么多毫秒没回话，就当没连上
const LIMIT = { name: 8, words: 10 }; // 昵称、获奖宣言最多几个字，和云函数里一致

export function createBoard(env) {
  if (!wx.cloud) return null; // 基础库低于 2.2.3
  wx.cloud.init({ env });
  let typing = null; // 正在用键盘输入：{ most, change, finish }
  const cut = (value) => [...value].slice(0, typing.most).join('');
  wx.onKeyboardInput?.(({ value }) => { if (typing) typing.change(cut(value)); });
  wx.onKeyboardComplete?.(({ value }) => { if (!typing) return; const [{ finish }, text] = [typing, cut(value)]; typing = null; finish(text); });
  return {
    limit: LIMIT,
    // data：{ map: 看哪张地图的榜, name: 想用的昵称, words: 想写的获奖宣言, runs: 各张地图最好的一局 }，除了 map 都可以不给。done：云函数的回答，没连上是 null
    ask(data, done) {
      let waiting = true;
      const end = (answer) => { if (!waiting) return; waiting = false; clearTimeout(timer); done(answer); };
      const timer = setTimeout(() => end(null), PATIENCE);
      wx.cloud.callFunction({ name: 'board', data, success: (r) => end(r.result || null), fail: (e) => { console.warn('全服榜没连上', e?.errMsg); end(null); } });
    },
    // 昵称和宣言算用户信息，先要玩家同意隐私指引。同意过就直接通过，不再弹窗
    agree(then) {
      if (!wx.requirePrivacyAuthorize) { then(true); return; }
      wx.requirePrivacyAuthorize({ success: () => then(true), fail: () => then(false) });
    },
    // 打开手机键盘。most：最多几个字；change：每输入一个字；finish：键盘收起了
    type(value, most, change, finish) {
      typing = { most, change, finish };
      // 拼音没选好字之前也占长度，所以这里放宽，超出的自己截掉
      wx.showKeyboard({ defaultValue: value, maxLength: 40, multiple: false, confirmHold: false, confirmType: 'done', fail() { typing = null; } });
    },
    hush() { typing = null; wx.hideKeyboard?.({ fail() {} }); },
  };
}
