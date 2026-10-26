import { useThemeStore } from '../../store/useThemeStore';
import type { ThemeName } from '../../types';

/** 顶栏：应用名 + 主题切换 + 菜单占位（菜单在 M5 补全） */
const THEME_LABEL: Record<ThemeName, string> = {
  light: '浅色',
  dark: '夜间',
  sepia: '护眼',
};

export default function TopBar() {
  const theme = useThemeStore((s) => s.theme);
  const cycleTheme = useThemeStore((s) => s.cycleTheme);

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-line bg-surface px-4">
      <div className="flex items-center gap-3">
        <span className="text-sm font-semibold tracking-wide">AI Reading Assistant</span>
        <span className="rounded bg-surface-2 px-2 py-0.5 text-xs text-muted">M0 骨架</span>
      </div>

      <div className="flex items-center gap-2">
        {/* 菜单按钮先占位，M5 接真实功能 */}
        <button
          className="rounded px-3 py-1.5 text-sm text-muted hover:bg-surface-2"
          title="导入文件（M1 实现）"
        >
          导入
        </button>
        <button
          className="rounded px-3 py-1.5 text-sm text-muted hover:bg-surface-2"
          title="检索标注（M2 实现）"
        >
          检索标注
        </button>
        <button
          onClick={cycleTheme}
          className="rounded bg-accent px-3 py-1.5 text-sm text-accent-fg"
          title="切换窗口颜色风格"
        >
          {THEME_LABEL[theme]}
        </button>
      </div>
    </header>
  );
}
