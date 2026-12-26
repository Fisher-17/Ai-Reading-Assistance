import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-ignore —— 服务端是普通 .mjs（不参与 tsc 编译），只在这里引入用来挂载接口
import { archivePlugin } from './server/devPlugin.mjs';

// M0 阶段配置极简：只启用 React 插件，后续需要路径别名（@/）时再扩展
export default defineConfig({
  // archivePlugin：把「自动存档」的读写接口挂在同一个端口，
  // 所有数据即时写进项目根目录的 records/ 文件夹（因此不再有导出按钮）
  plugins: [react(), archivePlugin()],
  // 相对路径引用资源（./assets/... 而不是 /assets/...）：
  // 绝对地址只在"网站根目录"下才对，放到子目录或直接双击打开（file://）时
  // 浏览器会去磁盘根找 /assets/... → 404 → 白屏。
  base: './',
  // pdfjs-dist（PDF 解析）用了 top-level await，默认的 es2020 目标会让构建直接失败
  build: { target: 'es2022' },
  optimizeDeps: { esbuildOptions: { target: 'es2022' } },
  server: {
    port: 5173,
    // ① 监听所有地址（IPv4 + IPv6）。
    //    不加这一行时 Vite 只监听 [::1]，用 127.0.0.1 访问会连不上 ——
    //    表现为「预览窗口一片空白」，非常容易被误判成程序崩了。
    host: true,
    // ② 端口被占用时**直接报错**，绝不偷偷换到 5174。
    //    预览窗口的地址是写死指向 5173 的：Vite 悄悄换端口后，
    //    预览要么空白、要么连到上一次残留的旧进程（改了代码却不生效），
    //    两种情况都极难看出原因。宁可启动失败，也要让问题当场暴露。
    strictPort: true,
    open: true,
  },
});
