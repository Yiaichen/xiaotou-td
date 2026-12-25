// 假的微信云开发：数据存在内存里，只实现全服榜的云函数用到的那几样。测试和 wx-sim.html 用它跑真的云函数代码。
const TEST = { gt: (v, x) => v > x, lt: (v, x) => v < x, exists: (v, x) => (v !== undefined) === x };
const fits = (doc, want) => Object.entries(want).every(([key, x]) => (x?.op ? TEST[x.op](doc[key], x.x) : doc[key] === x));
const copy = (v) => JSON.parse(JSON.stringify(v));

// check：检查昵称，返回 pass 或 risky，抛错就是检查不了；general：通用的那个检查接口，不给就和 check 一样
export function createFakeCloud({ check = () => 'pass', general = check, made = true } = {}) {
  const box = { docs: new Map(), made, openid: 'player', calls: [] };
  const missing = () => { if (!box.made) throw Object.assign(new Error('collection not exists'), { errCode: -502005 }); };
  const query = (want = {}, orders = [], most = 100) => ({
    where: (w) => query(w, orders, most),
    orderBy: (key, way) => query(want, [...orders, [key, way === 'desc' ? -1 : 1]], most),
    limit: (n) => query(want, orders, n),
    doc: (id) => ({ async set({ data }) { missing(); if ('_id' in data) throw new Error('不能更新 _id'); box.calls.push('set'); box.docs.set(id, { _id: id, ...copy(data) }); } }),
    async get() {
      missing();
      const list = [...box.docs.values()].filter((d) => fits(d, want));
      // 真的云端（PostgreSQL 环境）收到几个排序条件时，按字段名的字母顺序来，不按写的先后
      const real = [...orders].sort(([a], [b]) => (a < b ? -1 : 1));
      list.sort((a, b) => { for (const [key, way] of real) if (a[key] !== b[key]) return (a[key] < b[key] ? -1 : 1) * way; return 0; });
      return { data: copy(list.slice(0, most)) };
    },
    async count() { missing(); return { total: [...box.docs.values()].filter((d) => fits(d, want)).length }; },
  });
  const op = (name) => (x) => ({ op: name, x });
  const look = (name, fn) => async (ask) => { box.calls.push(name); return { errCode: 0, result: { suggest: await fn(ask.content, ask), label: 100 } }; };
  box.cloud = {
    getWXContext: () => ({ OPENID: box.openid }),
    database: () => ({ command: { gt: op('gt'), lt: op('lt'), exists: op('exists') }, collection: () => query(), async createCollection() { box.made = true; box.calls.push('create'); } }),
    openapi: { wxa: { game: { contentSpam: { msgSecCheck: look('game', check) } } }, security: { msgSecCheck: look('general', general) } },
  };
  return box;
}
