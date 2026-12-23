// 控制画面节奏：什么时候该画下一帧，以及手机跟不上时一档一档地调低画质。
const GAP = { full: 10, calm: 30, still: 95 }; // 两帧至少隔几毫秒。full 只是把 120 赫兹的屏幕压回 60 帧
const SLOW = 21; // 平均每帧超过这么多毫秒（不到 48 帧）就算跟不上
const WATCH = 90; // 看多少帧再下结论
const SETTLE = 60; // 刚切换画面、刚调过档，先不算这几帧
const HELPED = 0.9; // 降到最低后，每帧时间要少掉一成以上才算有用
export const LEVELS = 3; // 0 最好，2 最省

export function createPacer(onLevel) {
  let last = 0;
  let rush = false;
  let level = 0;
  let first = 0; // 降档之前的平均帧时间
  let settled = false; // 已有结论，不再调
  let mode = '';
  let skip = SETTLE;
  let count = 0;
  let sum = 0;
  const restart = () => { skip = SETTLE; count = 0; sum = 0; };
  return {
    // now 毫秒。返回 false 表示这次先不画
    due(now, pace) {
      const gap = last ? now - last : Infinity;
      if (!rush && gap < GAP[pace]) return false;
      rush = false;
      last = now;
      if (pace !== mode) { mode = pace; restart(); }
      if (settled || pace !== 'full' || gap > 200) return true; // 偶尔一次大停顿（来电、切后台）不算
      if (skip > 0) { skip -= 1; return true; }
      sum += gap;
      count += 1;
      if (count < WATCH) return true;
      const mean = sum / count;
      if (level === LEVELS - 1) { // 降到底也没变快，说明不是画质拖的（比如省电模式把画面锁在 30 帧），恢复原样
        settled = true;
        if (mean > first * HELPED) { level = 0; onLevel(0); }
      } else if (mean > SLOW) {
        if (level === 0) first = mean;
        level += 1;
        onLevel(level);
      }
      restart();
      skip = mean > SLOW ? SETTLE : 0;
      return true;
    },
    hurry() { rush = true; },
    reset() { last = 0; restart(); },
  };
}
