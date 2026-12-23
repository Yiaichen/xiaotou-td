import { startApp } from './app.js';
import { createWebPlatform } from './platform/web.js';

// ?seed=数字 固定随机结果，方便复现问题
const seed = new URLSearchParams(location.search).get('seed');
window.thiefTD = startApp(createWebPlatform(document.getElementById('game')), seed ? { seed: Number(seed) } : {});
