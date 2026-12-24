import { startApp } from './app.js';
import { createHud } from './view/hud.js';
import { createWebPlatform } from './platform/web.js';

// ?seed=数字 固定随机结果，方便复现问题；?map=名字 直接看某一张地图，名字见 core/maps.js
const query = new URLSearchParams(location.search);
const seed = query.get('seed');
window.thiefTD = startApp(createWebPlatform(document.getElementById('game')), { hud: createHud, ...(seed && { seed: Number(seed) }), map: query.get('map') });
