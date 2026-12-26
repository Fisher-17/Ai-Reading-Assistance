import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * 通用下拉菜单（顶栏的「会话」「导出」都用它）
 * ------------------------------------------------------------
 * 关闭逻辑与标注菜单一致：延迟注册 mousedown 监听，
 * 否则"点开菜单的那一次点击"会立刻把它关掉。
 */
export default function Dropdown({
  label,
  title,
  children,
  onOpenChange,
}: {
  label: string;
  title?: string;
  children: ReactNode;
  /** 开合变化时通知调用方（比如"每次打开都把勾选状态重置成默认值"） */
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const changeOpen = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) changeOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') changeOpen(false);
    };
    const timer = setTimeout(() => document.addEventListener('mousedown', onDown), 0);
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => changeOpen(!open)}
        title={title}
        className={`rounded px-3 py-1.5 text-sm hover:bg-surface-2 ${
          open ? 'bg-surface-2 text-fg' : 'text-muted'
        }`}
      >
        {label}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-1 max-h-80 w-64 overflow-auto rounded border border-line bg-surface py-1 shadow-xl">
          {children}
        </div>
      )}
    </div>
  );
}

/** 菜单项（统一间距与 hover 效果） */
export function MenuItem({
  children,
  onClick,
  danger,
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`block w-full px-3 py-1.5 text-left text-sm hover:bg-surface-2 ${
        danger ? 'text-red-500' : 'text-fg'
      }`}
    >
      {children}
    </button>
  );
}
