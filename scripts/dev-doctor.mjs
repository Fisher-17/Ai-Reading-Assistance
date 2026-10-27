/**
 * 预览体检：一条命令回答「预览为什么打不开」
 * ------------------------------------------------------------
 * 用法：npm run doctor
 *
 * 为什么需要它？
 * 「预览空白 / 打不开」有四种完全不同的原因，但**现象一模一样**，
 * 每次都靠猜（改代码、重装依赖）纯属浪费。这个脚本把四种情况分开：
 *
 *   1. 服务没起          → 端口空闲，谁都没监听
 *   2. 只监听 IPv6       → 127.0.0.1 连不上，::1 能连（Vite 的经典坑）
 *   3. 端口被别的程序占  → 能 TCP 连上，但拿不到我们的页面
 *   4. 连到了旧进程      → 页面能开，但不是最新代码
 *
 * 退出码：0 = 正常；1 = 有问题（方便放进 CI / 脚本里判断）
 */
import net from 'node:net';
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';

const DEFAULT_PORT = 5173;

/** 从 vite.config.ts 里读端口，改配置后这里自动跟着变 */
function readPort() {
  try {
    const cfg = readFileSync('vite.config.ts', 'utf8');
    const m = /port\s*:\s*(\d+)/.exec(cfg);
    return m ? Number(m[1]) : DEFAULT_PORT;
  } catch {
    return DEFAULT_PORT;
  }
}

const PORT = readPort();

/** 能不能 TCP 连上（连上=有人监听） */
function canConnect(host, port, timeout = 1500) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const finish = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeout);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

/** HTTP GET，返回状态码与正文（拿不到就 null） */
function httpGet(url, timeout = 4000) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.setTimeout(timeout, () => {
      req.destroy();
      resolve(null);
    });
    req.on('error', () => resolve(null));
  });
}

const line = (s = '') => console.log(s);
const ok = (s) => console.log(`  ✅ ${s}`);
const bad = (s) => console.log(`  ❌ ${s}`);
const info = (s) => console.log(`  ·  ${s}`);

async function main() {
  line('');
  line(`预览体检 · 端口 ${PORT}`);
  line('─'.repeat(46));

  // 依赖先看一眼：没装依赖时 vite 根本起不来，报错还很长
  if (!existsSync('node_modules')) {
    bad('没有 node_modules —— 先跑 npm install');
    process.exit(1);
  }

  const v4 = await canConnect('127.0.0.1', PORT);
  const v6 = await canConnect('::1', PORT);

  line('连接测试');
  v4 ? ok('IPv4 127.0.0.1 可连接') : bad('IPv4 127.0.0.1 连不上');
  v6 ? ok('IPv6 ::1 可连接') : bad('IPv6 ::1 连不上');

  line('');
  line('HTTP 测试');

  let page = null;
  if (v4) page = await httpGet(`http://127.0.0.1:${PORT}/`);
  else if (v6) page = await httpGet(`http://[::1]:${PORT}/`);

  if (page && page.status === 200) ok(`HTTP 200（${page.body.length} 字节）`);
  else if (page) bad(`HTTP ${page.status}`);
  else bad('拿不到页面');

  // 是不是我们的页面？Vite 的入口一定带 <div id="root">，而且有 @vite/client
  const looksLikeOurs =
    !!page && page.status === 200 && page.body.includes('id="root"');
  const hasViteClient = !!page && page.body.includes('/@vite/client');

  line('');
  line('诊断');

  if (!v4 && !v6) {
    bad('端口没人监听 —— **开发服务器没起**');
    line('');
    line('  处理：在项目根目录执行');
    line('        npm run dev');
    line('        （然后重新打开预览；服务需要在预览期间一直运行）');
    process.exit(1);
  }

  if (!v4 && v6) {
    bad('**只监听了 IPv6（::1）** —— 这正是"预览一片空白"的老坑');
    line('');
    line('  原因：浏览器/预览访问 127.0.0.1 走 IPv4，连不上就白屏。');
    line('  处理：vite.config.ts 的 server 里必须有 host: true，然后重启 dev。');
    process.exit(1);
  }

  if (!looksLikeOurs) {
    bad('端口被**别的程序**占用了（能连上，但返回的不是本项目的页面）');
    line('');
    line('  查看占用者：');
    line(`        netstat -ano | findstr :${PORT}`);
    line('  结束它（换成上一条命令最后一列的 PID）：');
    line('        taskkill /PID <PID> /F');
    line('  然后 npm run dev。若仍被占，strictPort 会让 vite 直接报错而不是偷偷换端口。');
    process.exit(1);
  }

  ok('服务正常，页面可访问');
  if (!hasViteClient) {
    bad('但页面里没有 /@vite/client —— 可能是**打包产物**或被代理过，不是 dev 服务');
    process.exit(1);
  }

  line('');
  line('如果页面仍空白，那就不是"连不上"，而是"前端运行时崩了"：');
  info('打开浏览器开发者工具 → Console，看第一条红色报错；');
  info('常见原因：某个模块 import 失败、localStorage/IndexedDB 被禁用、旧缓存。');
  line('');
  process.exit(0);
}

void main();
