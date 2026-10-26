import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * 可拖拽的左右分栏容器
 * ------------------------------------------------------------
 * 实现要点（M0 唯一有点"技术含量"的组件）：
 * 1. 用百分比宽度 + flex 布局，左侧 width: pct%，右侧 flex: 1；
 * 2. 拖动时把 mousemove/mouseup 挂在 window 上（而不是分隔条上），
 *    否则鼠标移出分隔条就会丢失事件；
 * 3. 拖动结束要清理监听，否则内存泄漏；
 * 4. 拖动时给 body 加 user-select: none，避免把文字一起选中（这在本项目里尤其重要，
 *    因为右栏后面要靠选区做标注）。
 */
interface SplitPaneProps {
  left: React.ReactNode;
  right: React.ReactNode;
  /** 左栏初始百分比 */
  initial?: number;
  min?: number;
  max?: number;
}

export default function SplitPane({
  left,
  right,
  initial = 35,
  min = 20,
  max = 65,
}: SplitPaneProps) {
  const [pct, setPct] = useState(initial);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const handleMouseDown = useCallback(() => {
    dragging.current = true;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';
  }, []);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragging.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const next = ((e.clientX - rect.left) / rect.width) * 100;
      setPct(Math.min(max, Math.max(min, next)));
    };
    const onUp = () => {
      if (!dragging.current) return;
      dragging.current = false;
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [min, max]);

  return (
    <div ref={containerRef} className="flex min-h-0 flex-1">
      <div style={{ width: `${pct}%` }} className="flex min-w-0 flex-col border-r border-line">
        {left}
      </div>

      {/* 分隔条：加宽命中区域，视觉上只有中间 1px 线 */}
      <div
        onMouseDown={handleMouseDown}
        className="group relative w-1.5 shrink-0 cursor-col-resize bg-transparent"
        title="拖动调整宽度"
      >
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-line group-hover:bg-accent" />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">{right}</div>
    </div>
  );
}
