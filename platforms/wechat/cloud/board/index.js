// 全服排行榜的云函数入口。逻辑在 board.js，分开是为了不连云端也能测试
const cloud = require('wx-server-sdk');
const createBoard = require('./board.js');

const env = cloud.DYNAMIC_CURRENT_ENV;
cloud.init({ env }); // 读写榜单：用控制台里“API Key 设置”给的那把钥匙

// 昵称和宣言的内容检查，PostgreSQL 环境只认腾讯云账号的密钥。密钥填在云函数的环境变量里，不写进代码
const { CHECK_SECRET_ID: secretId, CHECK_SECRET_KEY: secretKey } = process.env;
if (!secretId || !secretKey) console.warn('没有填 CHECK_SECRET_ID 和 CHECK_SECRET_KEY，昵称和宣言可能检查不了，也就存不上');
const checker = secretId && secretKey ? cloud.createNewInstance({ env, secretId, secretKey }) : cloud;

exports.main = createBoard(cloud, { checker });
