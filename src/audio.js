// 声音播放：读文件、限制同时响的数量、音效和音乐各自的开关、切后台。只播放现成的文件，不在运行时合成（抖音不允许）。
// source 由平台提供，见 src/platform/web.js；传 null 就是没有声音。
import { MUSIC, SOUNDS, createCues } from './sounds.js';

const MASTER = 0.82; // 放着音乐时两个督军同时登场也不爆音
const VOICES = [5, 7, 9]; // 各重要程度最多能用到第几路。安卓微信最多同时放 10 个，留 1 路给背景音乐

// MP3 开头有一小段编码产生的空白，跳过它，点下去才跟手
function leadIn(buffer) {
  const data = buffer.getChannelData?.(0);
  if (!data) return 0;
  const first = data.findIndex((v) => Math.abs(v) > 0.004) / buffer.sampleRate;
  return Math.min(0.12, Math.max(0, first - 0.002));
}

export function createAudio(source, { muted = false, music = true } = {}) {
  const cues = createCues();
  let ctx = null;
  let out = null;
  let clips = {}; // 名字 → { buffer, skip }
  let last = {}; // 每个声音上次开始的时刻
  let voices = []; // 正在响的声音各自什么时候结束
  let visible = true;
  let tune = null; // 解码好的背景音乐
  let loading = false;
  let song = null; // 正在放的背景音乐 { node, gain }
  let calm = false; // 结算画面里音乐放轻

  const ready = () => ctx && (!ctx.state || ctx.state === 'running');
  const warn = (what, error) => console.warn(`声音：${what}`, error);
  const decode = async (on, name) => {
    const bytes = await source.read(name);
    return new Promise((done, fail) => { on.decodeAudioData(bytes, done, fail)?.catch?.(fail); });
  };

  async function open() {
    ctx = source.open();
    const mine = ctx;
    out = ctx.createGain();
    out.gain.value = muted ? 0 : MASTER;
    out.connect(ctx.destination);
    clips = {};
    last = {};
    voices = [];
    tune = null;
    song = null;
    loading = false;
    for (const name of Object.keys(SOUNDS)) { // 一个一个来，不卡画面
      try {
        const buffer = await decode(mine, name);
        if (ctx !== mine) return;
        clips[name] = { buffer, skip: leadIn(buffer) };
      } catch (error) { warn(`${name} 没加载成`, error); }
    }
    await loadMusic();
  }

  // ---- 背景音乐 ----
  // 微信文档没写音量能不能渐变，不能就直接跳过去
  function fade(param, to) { if (param.setTargetAtTime) param.setTargetAtTime(to, ctx.currentTime, 0.12); else param.value = to; }
  const level = () => (calm ? MUSIC.calm : MUSIC.volume);

  async function loadMusic() { // 关着就不读，省 10 MB 内存
    if (!ctx || !music || loading) return;
    if (!tune) {
      const mine = ctx;
      loading = true;
      try {
        const buffer = await decode(mine, MUSIC.file);
        if (ctx !== mine) return;
        tune = buffer;
      } catch (error) { warn('背景音乐没加载成', error); }
      if (ctx === mine) loading = false;
    }
    playMusic();
  }
  function playMusic() {
    if (!music || !tune || song || !ready()) return;
    const node = ctx.createBufferSource();
    const gain = ctx.createGain();
    node.buffer = tune;
    node.loop = true;
    node.loopStart = MUSIC.from;
    node.loopEnd = MUSIC.from + MUSIC.length;
    node.connect(gain);
    gain.connect(ctx.destination);
    gain.gain.value = 0;
    node.start(0, MUSIC.from);
    song = { node, gain };
    fade(gain.gain, level());
  }
  function stopMusic() {
    if (!song) return;
    const { node, gain } = song;
    song = null;
    fade(gain.gain, 0);
    node.onended = () => { node.disconnect(); gain.disconnect(); };
    node.stop(ctx.currentTime + 0.6);
  }
  function setCalm(value) { calm = value; if (song) fade(song.gain.gain, level()); }

  // 平台要求玩家点过屏幕才能出声；来电、切后台以后也要自己恢复
  async function wake() {
    if (!ctx || !visible) return;
    if (!ready()) { try { await ctx.resume(); } catch (error) { warn('恢复失败', error); } }
    playMusic();
  }

  function start({ name, rate = 1, delay = 0 }) {
    const clip = clips[name];
    if (muted || !clip || !ready()) return;
    const [volume, gap, level] = SOUNDS[name];
    const now = ctx.currentTime;
    if (now - (last[name] ?? -9) < gap / 1000) return;
    voices = voices.filter((end) => end > now);
    if (voices.length >= VOICES[level]) return;
    last[name] = now;
    voices.push(now + delay + (clip.buffer.duration - clip.skip) / rate);
    const node = ctx.createBufferSource();
    const gain = ctx.createGain();
    node.buffer = clip.buffer;
    node.playbackRate.value = rate;
    gain.gain.value = volume;
    node.connect(gain);
    gain.connect(out);
    node.onended = () => { node.disconnect(); gain.disconnect(); };
    node.start(now + delay, clip.skip);
  }

  const reopen = () => open().catch((error) => warn('打不开音频', error));
  if (source) { reopen(); source.onBack?.(wake); }

  return {
    wake,
    onEvent(e) {
      if (e.type === 'end') setCalm(true);
      for (const cue of cues(e, ctx?.currentTime ?? 0) || []) start(cue);
    },
    restart() { setCalm(false); }, // 新开一局
    // 界面声音：第一次点按时要先等音频打开
    play(name) { if (ready()) start({ name }); else wake().then(() => start({ name })); },
    setMuted(value) { muted = value; if (out) out.gain.value = muted ? 0 : MASTER; },
    setMusic(value) { music = value; if (music) loadMusic(); else stopMusic(); },
    setVisible(value) {
      visible = value;
      if (!ctx) return;
      if (!visible) ctx.suspend()?.catch?.(() => {});
      else if (source.reopen?.()) { ctx.close()?.catch?.(() => {}); reopen(); wake(); } else wake();
    },
  };
}
