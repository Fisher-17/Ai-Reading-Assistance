/**
 * 生成可分发的 release 包
 * ------------------------------------------------------------
 * 产物：release/<name>/        ← 解压后双击 start-windows.bat（或 start-macos-linux.command）
 *       release/<name>.zip     ← 上面那个目录的压缩包
 *
 * 三件必须一起打包的东西：
 *   ① dist 构建产物
 *   ② 零依赖服务器 serve.mjs（file:// 下 ES 模块会被拦 → 必须经 http 打开）
 *   ③ 存档层 archive-api.mjs + recordStore.mjs（/api/* 读写 records/，
 *      否则"打包后没法存档"）
 *
 * 编码上的硬规矩：**启动脚本、README、以及所有终端输出一律 ASCII**。
 *   Windows 的 cmd 默认 GBK，UTF-8 中文在 bat 里会变成乱码指令；
 *   文件名也用英文 —— zip 里的中文名在部分解压软件下会变成问号。
 */
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import JSZip from 'jszip';

const root = resolve(process.cwd());
const pkg = JSON.parse(await readFile(`${root}/package.json`, 'utf8'));
// 目录名带日期：同一天反复打包会覆盖（内容一致，无害），不同天各留一份，便于回溯。
// 刻意**不做先删后建**：那样在部分环境（回收站/安全删除策略）会失败，
// 而"覆写 + 新目录"总是安全的。
const stamp = process.argv.includes('--no-date') ? '' : `-${new Date().toISOString().slice(0, 10)}`;
const name = `ai-reading-assistant-${pkg.version}${stamp}`;
const outDir = `${root}/release/${name}`;

await mkdir(outDir, { recursive: true });

// ① 构建产物
await cp(`${root}/dist`, outDir, { recursive: true });

// ② 服务器 + 存档层（改名成包内看得懂的名字；archive-api.mjs 内部 import ./recordStore.mjs）
await cp(`${root}/scripts/serve-dist.mjs`, `${outDir}/serve.mjs`);
await cp(`${root}/server/devPlugin.mjs`, `${outDir}/archive-api.mjs`);
await cp(`${root}/server/recordStore.mjs`, `${outDir}/recordStore.mjs`);

// ③ 一键启动脚本（纯 ASCII；bat 必须是 CRLF —— cmd 对纯 LF 的批处理文件
//    在处理多行 if/goto 时行为不稳，Windows 的行尾规矩就得照它的来）
const batLines = [
  '@echo off',
  'cd /d "%~dp0"',
  'where node >nul 2>nul',
  'if errorlevel 1 (',
  '  echo.',
  '  echo   Node.js was not found on this computer.',
  '  echo   Install it from https://nodejs.org , then run this file again.',
  '  echo.',
  '  pause',
  '  exit /b 1',
  ')',
  'node serve.mjs',
  'echo.',
  'echo   Server stopped. Press any key to close this window.',
  'pause >nul',
  '',
];
await writeFile(`${outDir}/start-windows.bat`, batLines.join('\r\n'), 'utf8');

const sh = `#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js was not found. Install it from https://nodejs.org , then run this file again."
  exit 1
fi
node serve.mjs
`;
await writeFile(`${outDir}/start-macos-linux.command`, sh, { mode: 0o755 });

const readme = `AI Reading Assistant ${pkg.version}
=========================================

HOW TO RUN
----------
1. Install Node.js 18+  ->  https://nodejs.org
2. Windows : double-click  start-windows.bat
   macOS   : double-click  start-macos-linux.command
   Linux   : bash start-macos-linux.command
   (or just:  node serve.mjs)
3. A browser window opens at http://127.0.0.1:5178 automatically.
   Keep this server window open while using the app; closing it stops the app.

WHY NOT JUST OPEN index.html
----------------------------
The app is built as ES modules. Browsers block ES modules over file:// (CORS),
so double-clicking index.html shows a blank page. It must be served over http.

WHERE MY DATA GOES
------------------
Everything (documents, highlights, notes, chats, reading digests) is saved as
plain JSON files in the "records/" folder next to this file - created on first
run. You can open, edit, back it up, or put it in git.

AI SETTINGS
-----------
Fill in your OpenAI-compatible endpoint (base URL / API key / model) in the
gear icon at the top-left of the chat panel. The key is stored in your
browser's localStorage and never leaves your machine except to that endpoint.
No model configured? Turn on "demo mode" in the same dialog to try it offline.

TROUBLESHOOTING
---------------
Port busy      : the server tries 5178, 5179, ... automatically.
                Or set one:  PORT=6000 node serve.mjs
Nothing saves  : check that the server window is still running -
                records are written through it (/api/*).
`;
await writeFile(`${outDir}/README.txt`, readme, 'utf8');

// ④ 打 zip（JSZip 在 Node 里也能用，省掉"机器上有没有 zip 命令"这个问题）
const zip = new JSZip();
const add = async (dir, prefix) => {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) await add(full, `${prefix}${entry.name}/`);
    else zip.file(`${prefix}${entry.name}`, await readFile(full));
  }
};
await add(outDir, `${name}/`);

const zipPath = `${root}/release/${name}.zip`;
const buffer = await zip.generateAsync({
  type: 'nodebuffer',
  compression: 'DEFLATE',
  compressionOptions: { level: 9 },
});
await writeFile(zipPath, buffer);

const mb = (n) => `${(n / 1024 / 1024).toFixed(2)} MB`;
console.log('');
console.log(`  folder : release/${name}/`);
console.log(`  zip    : release/${name}.zip  (${mb(buffer.length)})`);
console.log('');
