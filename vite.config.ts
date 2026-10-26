import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// M0 阶段配置极简：只启用 React 插件，后续需要路径别名（@/）时再扩展
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // 监听所有地址（IPv4 + IPv6）。
    // 不加这一行时 Vite 只监听 [::1]，用 127.0.0.1 访问会连不上 ——
    // 表现为「预览窗口一片空白」，非常容易被误判成程序崩了。
    host: true,
    open: true,
  },
});
