import { startApp } from './app.js';
import { createHud } from './view/hud.js';
import { createFriends, createWechatPlatform } from './platform/wechat.js';
import { createBoard } from './platform/wechat-board.js';

// 这两个由打包脚本填，没开的榜代码不会进包：
// WITH_FRIENDS：platforms/wechat/game.json 里有 openDataContext 才是 true。CLOUD_ENV：platforms/wechat/cloud.json 里的云环境 ID，空的就没有全服榜
startApp(createWechatPlatform({ friends: WITH_FRIENDS ? createFriends : null, world: CLOUD_ENV ? createBoard(CLOUD_ENV) : null }), { hud: createHud });
