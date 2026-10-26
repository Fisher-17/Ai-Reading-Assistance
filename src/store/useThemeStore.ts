import { create } from 'zustand';
import type { ThemeName } from '../types';

/**
 * 主题 Store
 * ------------------------------------------------------------
 * Zustand 的最小用法：create() 里返回「数据 + 修改数据的函数」。
 * 组件里 useThemeStore((s) => s.theme) 取值，只订阅变化的部分，不会全量重渲染。
 */

const STORAGE_KEY = 'ara.theme';

/** 从 localStorage 读取上次的主题，读不到就用系统偏好 */
function loadTheme(): ThemeName {
  const saved = localStorage.getItem(STORAGE_KEY) as ThemeName | null;
  if (saved === 'light' || saved === 'dark' || saved === 'sepia') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

interface ThemeState {
  theme: ThemeName;
  setTheme: (t: ThemeName) => void;
  /** 在 light → dark → sepia 之间循环，顶栏按钮用 */
  cycleTheme: () => void;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: loadTheme(),
  setTheme: (t) => {
    // 主题挂在 <html data-theme> 上，CSS 变量随属性切换自动生效
    document.documentElement.setAttribute('data-theme', t);
    localStorage.setItem(STORAGE_KEY, t);
    set({ theme: t });
  },
  cycleTheme: () => {
    const order: ThemeName[] = ['light', 'dark', 'sepia'];
    const next = order[(order.indexOf(get().theme) + 1) % order.length];
    get().setTheme(next);
  },
}));

/** 应用启动时立刻应用一次主题，避免首屏闪白 */
export function applyThemeOnBoot() {
  document.documentElement.setAttribute('data-theme', loadTheme());
}
