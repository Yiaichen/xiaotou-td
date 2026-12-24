import { startApp } from './app.js';
import { createHud } from './view/hud.js';
import { createFriends, createWechatPlatform } from './platform/wechat.js';

// WITH_FRIENDS 由打包脚本填：platforms/wechat/game.json 里有 openDataContext 才是 true，否则好友榜的代码不会进包
startApp(createWechatPlatform({ friends: WITH_FRIENDS ? createFriends : null }), { hud: createHud });
