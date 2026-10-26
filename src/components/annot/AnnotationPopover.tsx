import { useEffect, useRef, useState } from 'react';
import { USER_COLORS, useAnnStore } from '../../store/useAnnStore';
import type { Annotation } from '../../types';

/**
 * 标注菜单（左键点击或右键都会打开）
 * ------------------------------------------------------------
 * 对应需求 4.3：更改颜色、调整高亮范围、编辑批注/注释（另加隐藏与删除）。
 */
interface AnnotationPopoverProps {
  annotation: Annotation;
  x: number;
  y: number;
  onClose: () => void;
  /** 请求"重新选中以调整范围"（由 ReaderPane 接管后续流程） */
  onRequestRange: (id: string) => void;
}

export default function AnnotationPopover({
  annotation,
  x,
  y,
  onClose,
  onRequestRange,
}: AnnotationPopoverProps) {
  const updateAnnotation = useAnnStore((s) => s.updateAnnotation);
  const removeAnnotation = useAnnStore((s) => s.removeAnnotation);
  const setUserColor = useAnnStore((s) => s.setUserColor);

  const [note, setNote] = useState(annotation.note ?? '');
  const ref = useRef<HTMLDivElement>(null);

  // 切换标注时同步输入框内容
  useEffect(() => setNote(annotation.note ?? ''), [annotation.id, annotation.note]);

  // 点击外部 / Esc 关闭
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    // 延迟一拍再监听：否则"打开菜单的那一次点击"会立刻把它关掉
    const timer = setTimeout(() => document.addEventListener('mousedown', onDown), 0);
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  // 贴边时不要把菜单顶出屏幕
  const left = Math.min(x, window.innerWidth - 260);
  const top = Math.min(y, window.innerHeight - 240);

  return (
    <div
      ref={ref}
      className="fixed z-50 w-60 rounded-lg border border-line bg-surface p-3 shadow-xl"
      style={{ left: Math.max(8, left), top: Math.max(8, top) }}
    >
      <div className="mb-2 flex items-center justify-between text-xs text-muted">
        <span>{annotation.author === 'ai' ? 'AI 标注' : '我的标注'}</span>
        <button onClick={onClose} className="rounded px-1 hover:bg-surface-2">
          ×
        </button>
      </div>

      <p className="mb-2 max-h-16 overflow-hidden text-xs leading-5 text-muted">
        “{trim(annotation.anchor.quote)}”
      </p>

      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="写点批注…"
        rows={3}
        className="mb-2 w-full resize-none rounded border border-line bg-bg p-2 text-xs outline-none focus:border-accent"
      />
      <button
        onClick={() => {
          updateAnnotation(annotation.id, { note: note.trim() || undefined });
          onClose();
        }}
        className="mb-3 w-full rounded bg-accent px-2 py-1.5 text-xs text-accent-fg"
      >
        保存批注
      </button>

      <div className="mb-2 flex items-center gap-1.5">
        {annotation.author === 'user' ? (
          USER_COLORS.map((c) => (
            <button
              key={c}
              title={c}
              onClick={() => {
                updateAnnotation(annotation.id, { color: c });
                setUserColor(c);
              }}
              className={`hl hl-${c} h-5 w-5 rounded border ${
                annotation.color === c ? 'border-accent ring-2 ring-accent' : 'border-line'
              }`}
            />
          ))
        ) : (
          <span className="text-[11px] text-muted">AI 标注颜色请在底部色板统一设置</span>
        )}
      </div>

      <div className="flex items-center gap-1 text-xs">
        <button
          onClick={() => {
            onRequestRange(annotation.id);
            onClose();
          }}
          className="rounded px-2 py-1 text-muted hover:bg-surface-2"
          title="重新选中一段文字来替换这条标注的范围"
        >
          调整范围
        </button>
        <button
          onClick={() => {
            updateAnnotation(annotation.id, { hidden: !annotation.hidden });
            onClose();
          }}
          className="rounded px-2 py-1 text-muted hover:bg-surface-2"
        >
          {annotation.hidden ? '取消隐藏' : '隐藏'}
        </button>
        <button
          onClick={() => {
            removeAnnotation(annotation.id);
            onClose();
          }}
          className="ml-auto rounded px-2 py-1 text-red-500 hover:bg-surface-2"
        >
          删除
        </button>
      </div>
    </div>
  );
}

function trim(text: string, max = 40) {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}
