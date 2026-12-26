/**
 * 发布包自带的服务器：静态页面 + 存档接口（零依赖，只用 Node 内置模块）
 * ------------------------------------------------------------
 * 两个必须自带它的理由：
 *
 * ① 主程序是 `<script type="module">`，浏览器在 **file:// 下按 CORS 拦掉 ES 模块**
 *    （经典 script 不拦）→ 双击 index.html 必然白屏。所以必须经 http 打开。
 * ② 自动存档写在 records/ 目录里，前端是通过 `/api/*` 和它通信的。
 *    开发时这套接口由 vite 插件提供；打包后没有 vite，就得由这个服务提供，
 *    否则用户"打完包就没法存档了"。
 *
 * 用法：node serve.mjs       （默认 http://127.0.0.1:5178，可用 PORT=xxxx 覆盖）
 *
 * 注意：本文件的**终端输出全部用 ASCII**。
 *   Windows 的 cmd 默认 GBK，UTF-8 中文会显示成乱码 —— 打包脚本、启动脚本同理。
 */
import { createServer } from 'node:http';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createArchiveMiddleware } from './archive-api.mjs';

/** 站点根目录 = 本脚本所在目录（index.html 就在旁边） */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)));
/** 存档目录：与脚本同级，用户能直接看到、能备份、能进 git */
const RECORDS = join(ROOT, 'records');
const START_PORT = Number(process.env.PORT ?? 5178);
const MAX_TRIES = 8; // 端口被占用时往后试几次，别让用户自己去改端口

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

async function serveStatic(req, res) {
  try {
    const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
    // 归一化后再校验前缀：挡住 ../ 逃逸出站点目录
    const target = join(ROOT, normalize(urlPath));
    if (!target.startsWith(ROOT)) {
      res.writeHead(403).end('403');
      return;
    }

    let file = target;
    const info = await stat(file).catch(() => null);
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
}

/** 存档接口（与开发时的 vite 插件同一份代码，只是换了宿主） */
const api = createArchiveMiddleware(RECORDS);

const server = createServer((req, res) => {
  // /api 一律交给存档层；它自己不认识的路径会回 404，不会漏到静态层
  if ((req.url ?? '').startsWith('/api/')) return api(req, res, () => serveStatic(req, res));
  void serveStatic(req, res);
});

function openBrowser(url) {
  const isWin = process.platform === 'win32';
  const cmd = isWin ? 'cmd' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  const args = isWin ? ['/c', 'start', '', url] : [url];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).unref();
}

async function main() {
  // 先把存档目录建出来：让用户第一眼就看到"东西会存在哪"
  await mkdir(RECORDS, { recursive: true });

  for (let i = 0; i < MAX_TRIES; i += 1) {
    const port = START_PORT + i;
    const ok = await new Promise((done) => {
      const onError = (e) => {
        if (e.code === 'EADDRINUSE') done(false);
        else throw e;
      };
      server.once('error', onError);
      server.listen(port, '127.0.0.1', () => {
        server.removeListener('error', onError);
        done(true);
      });
    });
    if (!ok) continue;

    const url = `http://127.0.0.1:${port}`;
    console.log('');
    console.log('  AI Reading Assistant');
    console.log('  -------------------------------------------');
    console.log(`  URL      : ${url}`);
    console.log(`  Records  : ${RECORDS}`);
    console.log('  Stop     : Ctrl+C (or close this window)');
    console.log('');
    openBrowser(url); // 绑定成功后再开浏览器，避免打开一个没起来的端口
    return;
  }

  console.error(`  Port ${START_PORT}~${START_PORT + MAX_TRIES - 1} all in use. Try: PORT=6000 node serve.mjs`);
  process.exit(1);
}

void main();
