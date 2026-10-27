import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// M0 阶段配置极简：只启用 React 插件，后续需要路径别名（@/）时再扩展
export default defineConfig({
  plugins: [react()],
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
