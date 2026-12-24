// 特效里的小模型零件，fx.js 和 fx-hidden.js 共用。
import { ice, light } from './models/sculpt.js';

export const around = (n, fn) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; fn(Math.cos(a), Math.sin(a), a, i); } };
export const crystal = (b, p, h, r, o, paint = ice(0x4fb4f0, 0xf0fcff)) => b.lathe([[0, 0], [r * 0.8, 0], [r, h * 0.3], [r * 0.75, h * 0.72], [0, h]], paint, p, { sharp: true, seg: 6, ...o });
export const sprig = (b, p, len, w, o, paint = { ...light(0x3aa83a, 0xc8ff8a), glow: 0.4 }) => b.plate([[0, 0], [w * 0.45, len * 0.25], [w * 0.5, len * 0.5], [0, len], [-w * 0.5, len * 0.5], [-w * 0.45, len * 0.25]], 0.008, paint, p, { bevel: 0.007, ...o }); // 一片叶子
export const bloom = (b, r, paint, n = 5) => { around(n, (x, y) => b.ball(r * 0.46, paint, [x * r * 0.66, y * r * 0.66, 0], { s: [1, 1, 0.4] })); b.ball(r * 0.36, light(0xffd23a, 0xfff8c8), [0, 0, r * 0.15], { s: [1, 1, 0.7] }); }; // 一朵花，花心朝 +z
