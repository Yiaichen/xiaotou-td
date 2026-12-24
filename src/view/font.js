// 界面用什么字体。电脑和微信用系统的；抖音里系统可能没有中文字体，要用包里带的，见 entry-douyin.js。
let family = 'sans-serif';
export const useFont = (name) => { family = `${JSON.stringify(name)}, sans-serif`; };
export const font = (size) => `bold ${size}px ${family}`;
