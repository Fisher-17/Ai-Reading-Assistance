/** Tailwind 配置：颜色名全部指向 CSS 变量，换主题只需改变量，不用改任何组件代码 */
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        surface: 'var(--surface)',
        'surface-2': 'var(--surface-2)',
        line: 'var(--border)',
        fg: 'var(--fg)',
        muted: 'var(--fg-muted)',
        accent: 'var(--accent)',
        'accent-fg': 'var(--accent-fg)',
      },
    },
  },
  plugins: [],
};
