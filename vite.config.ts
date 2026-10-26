import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// M0 阶段配置极简：只启用 React 插件，后续需要路径别名（@/）时再扩展
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    open: true,
  },
});
