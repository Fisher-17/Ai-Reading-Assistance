/**
 * 存档 HTTP 接口 + Vite 开发服务器插件
 * ------------------------------------------------------------
 * 只是一层很薄的"HTTP ↔ recordStore"转接：
 *   GET    /api/state               全量快照（启动时装载）
 *   GET    /api/records             两列摘要（文本记录 / 对话记录列表）
 *   GET    /api/text?id=xxx         单条文本记录（正文 + 批注）
 *   GET    /api/talk?id=xxx         单条对话记录
 *   GET    /api/digest?id=docId     一篇原文的通读档案（id 就是 docId）
 *   POST   /api/text                {doc}          保存原文（批注保留）
 *   POST   /api/text-annotations    {docId, annotations}  只覆盖批注
 *   POST   /api/talk                {conversation} 保存对话
 *   POST   /api/digest              {digest}       保存通读档案
 *   DELETE /api/text?id=xxx
 *   DELETE /api/talk?id=xxx
 *   DELETE /api/digest?id=docId
 *
 * 做成 connect 风格中间件（req, res, next）：
 * Vite 的 server.middlewares 和原生 http.createServer 都吃这一套，一份代码两处用。
 */
import nodePath from 'node:path';
import * as store from './recordStore.mjs';

/** 路由表：每个方法只干"取参数 → 调 recordStore → 吐 JSON"这一件事 */
async function handleApi(req, res, root) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = url.pathname;
  const id = url.searchParams.get('id') ?? '';

  const send = (status, payload) => {
    const body = JSON.stringify(payload);
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(body);
  };

  const readBody = async () => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const text = Buffer.concat(chunks).toString('utf8');
    return text ? JSON.parse(text) : {};
  };

  if (!path.startsWith('/api/')) return false;

  if (req.method === 'GET' && path === '/api/state') {
    return send(200, await store.readState(root)), true;
  }
  if (req.method === 'GET' && path === '/api/records') {
    return send(200, await store.listRecords(root)), true;
  }
  if (req.method === 'GET' && path === '/api/text') {
    return send(200, { record: await store.readText(root, id) }), true;
  }
  if (req.method === 'GET' && path === '/api/talk') {
    return send(200, { record: await store.readTalk(root, id) }), true;
  }
  if (req.method === 'GET' && path === '/api/digest') {
    return send(200, { record: await store.readDigest(root, id) }), true;
  }
  if (req.method === 'POST' && path === '/api/text') {
    const doc = (await readBody()).doc;
    await store.writeText(root, doc);
    return send(200, { ok: true }), true;
  }
  if (req.method === 'POST' && path === '/api/text-annotations') {
    const body = await readBody();
    return send(200, { ok: await store.writeDocAnnotations(root, body.docId, body.annotations ?? []) }), true;
  }
  if (req.method === 'POST' && path === '/api/talk') {
    const conversation = (await readBody()).conversation;
    await store.writeTalk(root, conversation);
    return send(200, { ok: true }), true;
  }
  if (req.method === 'POST' && path === '/api/digest') {
    const digest = (await readBody()).digest;
    if (!digest || typeof digest.docId !== 'string') {
      return send(400, { error: '缺少 digest.docId' }), true;
    }
    await store.writeDigest(root, digest);
    return send(200, { ok: true }), true;
  }
  if (req.method === 'DELETE' && path === '/api/text') {
    return send(200, { ok: await store.removeText(root, id) }), true;
  }
  if (req.method === 'DELETE' && path === '/api/talk') {
    return send(200, { ok: await store.removeTalk(root, id) }), true;
  }
  if (req.method === 'DELETE' && path === '/api/digest') {
    return send(200, { ok: await store.removeDigest(root, id) }), true;
  }

  send(404, { error: `没有这个接口：${path}` });
  return true;
}

/** 存档中间件：非 /api/ 的请求交给后面的中间件（dev 里是 Vite 自己） */
export function createArchiveMiddleware(root) {
  return (req, res, next) => {
    // 错误必须在这里兜住：这是防抖后台调用，抛出去了界面上什么都不会显示
    handleApi(req, res, root).then(
      (handled) => {
        if (!handled) next?.();
      },
      (e) => {
        console.error('[records] 存档接口出错：', e);
        if (res.writableEnded) return;
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: String(e?.message ?? e) }));
      },
    );
  };
}

/**
 * Vite 插件：开发时把存档接口挂在同一个端口上（免得再单独开一个服务）
 * 为什么挂载'pre'前面：要在 Vite 自己的静态资源处理之前吃掉 /api 请求。
 */
export function archivePlugin(root = store.defaultRoot()) {
  return {
    name: 'ara-archive-plugin',
    configureServer(server) {
      server.middlewares.use(createArchiveMiddleware(root));
      console.log(`[records] 自动存档目录：${nodePath.relative(process.cwd(), root) || '.'}`);
    },
  };
}

export default archivePlugin;
