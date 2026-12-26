/**
 * 独立存档服务（给 `npm run build` 之后预览用）
 * ------------------------------------------------------------
 * 开发时不需要它 —— Vite 插件已经把 /api 挂在同一端口上了；
 * 但 `vite preview` 只服务于静态产物，不认识 API，所以 dist 模式下要由它来提供两条路：
 *   · /api/*        存档读写（同一个 middleware）
 *   · 其它路径      dist/ 里的静态文件
 */
import http from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultRoot } from './recordStore.mjs';
import { createArchiveMiddleware } from './devPlugin.mjs';

// 兼容两种加载方式：直接 `node server/index.mjs`（有 import.meta.url），
// 以及被自测打包成单文件跑（bundle 里没有 import.meta.url，退回 argv[1]）
const currentFile =
  typeof import.meta.url === 'string'
    ? fileURLToPath(import.meta.url)
    : path.resolve(process.argv[1] ?? '.');
const here = path.dirname(currentFile);
const DIST = path.join(here, '..', 'dist');
const PORT = Number(process.env.PORT ?? 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

// SPA 的前端路由：找不到的路径都回退到 index.html
async function serveStatic(req, res) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let file = path.join(DIST, url.pathname);
  if (!file.startsWith(DIST)) {
    res.statusCode = 403;
    return res.end('Forbidden');
  }
  try {
    if ((await fs.stat(file)).isDirectory()) file = path.join(file, 'index.html');
  } catch {
    file = path.join(DIST, 'index.html');
  }
  try {
    const body = await fs.readFile(file);
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME[path.extname(file)] ?? 'application/octet-stream');
    res.end(body);
  } catch {
    res.statusCode = 404;
    res.end(`还没有构建产物：${DIST}\n先执行 npm run build`);
  }
}

export function createServer(root) {
  const api = createArchiveMiddleware(root);
  return http.createServer((req, res) => {
    if ((req.url ?? '').startsWith('/api/')) return api(req, res, () => serveStatic(req, res));
    void serveStatic(req, res);
  });
}

// 只有直接用 `node server/index.mjs` 打开时才真的开始监听；被自测 import 时不启动
// 只有"以普通文件方式被 node 直接执行"时才监听（自测打包后没有 import.meta.url）
const isEntry =
  typeof import.meta.url === 'string' && currentFile === path.resolve(process.argv[1] ?? '');
if (isEntry) {
  const root = defaultRoot();
  createServer(root).listen(PORT, () => {
    console.log(`[records] 预览服务已启动：http://localhost:${PORT}`);
    console.log(`[records] 自动存档目录：${root}`);
  });
}
