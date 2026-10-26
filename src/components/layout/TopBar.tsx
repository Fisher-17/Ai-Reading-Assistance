import { useRef } from 'react';
import { useThemeStore } from '../../store/useThemeStore';
import { useImportDocs } from '../../hooks/useImportDocs';
import type { ThemeName } from '../../types';

/** 顶栏：应用名 + 菜单按钮 + 主题切换 */
const THEME_LABEL: Record<ThemeName, string> = {
  light: '浅色',
  dark: '夜间',
  sepia: '护眼',
};

export default function TopBar() {
  const theme = useThemeStore((s) => s.theme);
  const cycleTheme = useThemeStore((s) => s.cycleTheme);
  const importDocs = useImportDocs();

  // 用「隐藏的 input[type=file] + 按钮触发点击」实现自定义样式的文件选择
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-line bg-surface px-4">
      <div className="flex items-center gap-3">
        <span className="text-sm font-semibold tracking-wide">AI Reading Assistant</span>
        <span className="rounded bg-surface-2 px-2 py-0.5 text-xs text-muted">M1 阅读器</span>
      </div>

      <div className="flex items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.md,.markdown,text/plain,text/markdown"
          multiple
          className="hidden"
          onChange={async (e) => {
            if (e.target.files && e.target.files.length > 0) {
              await importDocs(e.target.files);
            }
            e.target.value = ''; // 清空，避免连续选同一文件时不再触发 change
          }}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          className="rounded bg-accent px-3 py-1.5 text-sm text-accent-fg"
          title="导入 TXT / Markdown"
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
          className="rounded px-3 py-1.5 text-sm text-muted hover:bg-surface-2"
          title="切换窗口颜色风格"
        >
          {THEME_LABEL[theme]}
        </button>
      </div>
    </header>
  );
}
