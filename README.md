# 小偷塔防

小偷打怪偷钱的塔防小游戏：26 个单位（升级会变身，共 80 个形态，另有一个宝箱合成的终极形态）、10 张用满级红卡融合出来的隐藏卡、4 种品质、12 种羁绊、8 种特殊怪，4 张地图，简单 15 波、困难 30 波、无尽模式不限波数（每波怪随机带一个特性，越往后越难）。微信版叫《小偷塔防》，抖音版叫《小偷TD》（微信备案时，名字含英文要交软件著作权证书，所以微信用纯中文名）。一份玩法代码，先出微信小游戏，再投抖音小站。规则和结构见 [docs/design.md](docs/design.md)。

## 常用命令

| 做什么 | 命令 |
|---|---|
| 打包 | `npm run build`（需要本机有 bun） |
| 浏览器试玩 | `npm run serve`，打开 http://localhost:5178 |
| 规则测试 | `npm test` |
| 看整体平衡 | `npm run balance`（简单难度），`node tools/bots.mjs 40 hard`（困难难度），`40 hell`（无尽模式，代码里还叫 hell）；最后再加地图名，比如 `40 hard castle` |
| 看每个单位强弱 | `node tools/bots.mjs units`；隐藏卡用 `node tools/bots.mjs hidden` |
| 量一帧要算多久、画多少 | `npm run perf`（模拟 iPhone 微信那种没有编译加速的环境；改完画面跑一下，三角形和耗时别明显变多） |
| 重新生成音效和音乐 | `npm run sounds`（需要本机有 ffmpeg；只做一两个就在后面写名字：`node tools/sounds.mjs win lose`，背景音乐是 `music`） |
| 重新生成 logo | `npm run logo`（需要本机有 bun 和 Chrome），出图在 `assets/logo`：`logo.png` 带游戏名，`logo-icon.png` 不带字 |

- 网址后面加 `?seed=3` 可以固定随机结果，方便复现问题；加 `?map=snow` 直接看某张地图（`forest`、`snow`、`desert`、`castle`）。
- `http://localhost:5178/gallery.html` 是单位图鉴，能看每个单位的全部升级形态和技能，可以按品质、阵营、职业筛选。
- `http://localhost:5178/sounds.html` 是试听页，114 个音效点一下就响，背景音乐可以单独放，音量都和游戏里一样。
- `http://localhost:5178/wx-sim.html` 用假的微信接口跑微信包，能查出误用网页接口的问题，不能代替开发者工具和真机。加 `?gl=1` 模拟只有旧版 WebGL 的手机，加 `?menu=0` 模拟拿不到胶囊按钮位置；开了好友榜时，里面的好友是假的，加 `?friends=deny`（拒绝授权）、`undeclared`（后台没声明隐私）、`empty`（没有好友）或 `?sdk=3.0.0`（老版本微信）看各种情况。

## 在微信里打开

1. 先运行 `npm run build`。
2. 打开微信开发者工具，选「小游戏」，导入 `dist/wechat` 目录。
3. AppID 已经填在 `platforms/wechat/project.config.json`，导入时会自动带出来。要改就改这个文件再重新打包（`dist` 每次打包都会被覆盖）。

### 好友榜现在是关着的

后台登记的是“单机游戏”，所以微信包里没有好友榜，只有“我的战绩”。以后改成联网了，在 `platforms/wechat/game.json` 里加一行 `"openDataContext": "friends"` 再重新打包，好友榜就回来了，然后按下面的步骤在后台开通。

好友榜用到“微信朋友关系”，要用管理员账号登录 mp.weixin.qq.com 设置，没做之前好友榜会显示“暂时打不开”，别的不受影响。

前提：小游戏在后台登记的是“联网”。登记成“单机”时，等于承诺不处理任何用户信息，下面第 1 步会被锁住；要先到「版本管理 → 网络类型设置」改成联网模式。

1. 设置 → 基本设置 → 用户隐私保护指引：声明使用“微信朋友关系”，用途写“展示好友排行榜”，提交审核。
2. 设置 → 基本设置 → 隐私授权弹窗：开启（微信提供的弹窗，开了就关不掉）。

想让榜单也出现在微信搜索和游戏中心里，再到「游戏能力地图 → 社交能力 → 微信排行榜配置」加一条：唯一标识 `stolen`，整数型，降序，单位“金币”。这一步可做可不做。

AppSecret 和代码上传密钥不要放进这个目录，也不要写进代码：游戏本身用不到它们。

## 发到抖音小站

需要装好抖音小站CLI（`douyin-interact-bridge-cli`）并登录。作品名《小偷TD》，和微信版共用规则和画面。

1. `npm run build`，抖音版出在 `dist/douyin`。
2. `douyin-interact-bridge-cli check dist/douyin` 查规范，`douyin-interact-bridge-cli preview dist/douyin` 在抖音小站的模拟器里试玩。
3. `douyin-interact-bridge-cli upload dist/douyin --title 标题 --cover assets/cover/douyin.png` 传成草稿，别人看不到。作品编号记在 `dist/douyin/.douyin-interact-bridge-cli/state.json`，打包时会留着它；不要删 `dist`，删了再传就成了新作品。
4. 手机试过没问题，再 `douyin-interact-bridge-cli publish dist/douyin` 打开发布页，自己确认投稿。投稿后不能再改。

- `http://test.localhost:5178/dy-sim.html` 用假的抖音接口跑抖音版，窗口开成 390×761 看信息流，加 `?scene=detail` 并开成 390×844 看详情页，加 `&areas=1` 画出安全区。
- 封面用 `npm run cover` 重新生成（需要本机有 bun 和 Chrome），出图在 `assets/cover`，不会进包。
- 代码里加了以前没用过的汉字，要重跑 `tools/font/subset.py` 补进字体，漏了测试会报。

## 改东西去哪里

| 改什么 | 文件 |
|---|---|
| 单位的价格、伤害、攻速、射程、技能数值，羁绊加成 | `src/core/units.js` |
| 技能怎么生效 | `src/core/skills.js` |
| 隐藏卡的配方、数值和成长（`GROW`） | `src/core/units.js` |
| 难度（`MODES`）、特殊怪（`SPECIALS`）、无尽模式每波特性（`TRAITS`）和第 50 波以后的波次（`waveBeyond`）、人口、刷新价、移动单位的间隔（`moveEvery`）、金币、怪物血量、波次、宝箱、出卡概率 | `src/core/config.js` |
| 地图的路线、石台、宝库、名字、怪物生命倍数 | `src/core/maps.js` |
| 地图的画面 | 地面 `src/view/models/ground.js`，景物和灯光 `src/view/models/scenery.js`，传送门、宝库、石台 `src/view/models/world.js` |
| 单位、怪物的模型 | `src/view/models/` |
| 攻击和技能特效 | `src/view/fx.js`，隐藏卡的在 `src/view/fx-hidden.js` |
| 抖音信息流里的画面和玩法 | `src/scenes/feed.js` |
| 界面 | `src/view/hud.js`，榜单里一行的样子在 `src/view/ranklist.js` |
| 结算称号的名字、金币门槛和颜色（`TITLES`） | `src/core/config.js` |
| 玩法说明里的文字 | `src/view/help.js` |
| 微信好友榜 | `src/platform/wechat-friends.js` |
| 画面节奏、手机吃力时怎么降画质 | `src/pacer.js` |
| 音效的音量、多久能响一次、什么事件放什么声音，背景音乐的音量（`MUSIC`） | `src/sounds.js` |
| 音效本身怎么合成 | `tools/sounds/recipes.mjs`，改完运行 `npm run sounds` |
| 背景音乐的旋律、和弦、乐器 | `tools/sounds/music.mjs`，改完运行 `node tools/sounds.mjs music` |
| logo 的小偷模型、四个字的笔画、灯光和背景 | `tools/logo/` 里的 `model.js`、`title.js`、`page.js` |

想换成自己找的音乐，除了覆盖 `music.mp3`，还要把 `src/sounds.js` 里 `MUSIC` 的 `from` 和 `length` 改成新曲子的循环起点和长度（秒），并删掉 `test/audio.test.mjs` 里检查循环的那一条。

想换成自己找的音效，用同名的 44.1 kHz 单声道 MP3 覆盖 `assets/audio` 里的文件再打包；之后别再整批运行 `npm run sounds`，会被覆盖回去。

改完数值先跑 `npm run balance`，再跑 `npm test`。
