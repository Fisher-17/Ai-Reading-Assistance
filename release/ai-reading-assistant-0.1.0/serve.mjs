/**
 * 随发布包一起带走的静态服务器（零依赖，只用 Node 内置模块）
 * ------------------------------------------------------------
 * 为什么必须有它：
 *   index.html 里的主程序是 `<script type="module">`，而浏览器在
 *   **file:// 协议下会按 CORS 规则拦掉 ES 模块**（经典 script 不拦）。
 *   直接双击打开 index.html → 模块根本没被加载 → 一片白屏。
 *   所以 ES 模块应用必须经 http 打开，这个脚本就是那个最小的 http。
 *
 * 用法：node serve.mjs   （默认 http://127.0.0.1:5178，端口可用环境变量 PORT 覆盖）
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** 网站根目录 = 本脚本所在目录（index.html 就在旁边） */
const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PORT = Number(process.env.PORT ?? 5178);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

const server = createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
    // 归一化后再校验前缀：挡住 ../ 逃逸出网站目录
    const target = join(ROOT, normalize(urlPath));
    if (!target.startsWith(ROOT)) {
      res.writeHead(403).end('403');
      return;
    }

    let file = target;
    const info = await stat(file).catch(() => null);
    // 目录 → 找 index.html；文件不存在 → 回退 index.html（前端路由）
    if (!info || info.isDirectory()) file = join(ROOT, 'index.html');

    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(body);
  } catch (e) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`404 ${e instanceof Error ? e.message : String(e)}`);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('');
  console.log('  AI 阅读助手已启动：http://127.0.0.1:' + PORT);
  console.log('  关闭窗口或按 Ctrl+C 即停止。');
  console.log('');
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`\n  端口 ${PORT} 被占用。换个端口：PORT=5179 node serve.mjs\n`);
    process.exit(1);
  }
  console.error(e);
  process.exit(1);
});
