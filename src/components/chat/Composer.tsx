import { useState, type DragEvent } from 'react';
import type { DraftQuote } from '../../types';
import { ANNOTATION_MIME, decodeAnnotationIds } from '../../core/dnd';

/**
 * 输入区
 * ------------------------------------------------------------
 * 两个引用来源：
 * 1. 右栏选中文字 → 自动出现一条引用；
 * 2. 把右栏的标注（或从「检索标注」列表里）**拖进来** → 追加一条引用。
 *
 * 一次提问可以带 0 条（直接打字问）、1 条或多条引用 —— 全部列在输入框上方。
 */
interface ComposerProps {
  streaming: boolean;
  quotes: DraftQuote[];
  /** 输入框内容（受控）：上层要用它实时估算"这次会带上哪些原文" */
  value: string;
  onChange: (text: string) => void;
  /** M7.4：发送前告诉用户这次会参考什么（档案 / 相关段落 / 选区） */
  contextHint?: string;
  onRemoveQuote: (index: number) => void;
  onClearQuotes: () => void;
  /** 拖进来的标注 id 列表 → 由上层查成引用后加入 */
  onDropAnnotations: (ids: string[]) => void;
  onSend: (text: string) => void;
  onStop: () => void;
}

export default function Composer({
  streaming,
  quotes,
  value,
  onChange,
  contextHint,
  onRemoveQuote,
  onClearQuotes,
  onDropAnnotations,
  onSend,
  onStop,
}: ComposerProps) {
  const [dragOver, setDragOver] = useState(false);

  const submit = () => {
    const text = value.trim();
    if (!text || streaming) return;
    onSend(text);
    onChange('');
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault(); // 必须阻止默认行为，否则浏览器会把拖进来的文字插进输入框
    setDragOver(false);

    const ids = decodeAnnotationIds(e.dataTransfer.getData(ANNOTATION_MIME));
    if (ids.length === 0) return; // 拖进来的不是我们的标注，忽略
    onDropAnnotations(ids);
  };

  return (
    <div
      className={`border-t border-line p-3 ${dragOver ? 'bg-surface-2' : ''}`}
      onDragOver={(e) => {
        e.preventDefault(); // 不写这行，drop 事件根本不会触发
        e.dataTransfer.dropEffect = 'copy';
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        // 在输入框内部移动时（relatedTarget 还是自己的子元素）不要熄灭高亮，否则会疯狂闪烁
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(false);
      }}
      onDrop={handleDrop}
    >
      {quotes.length > 0 && (
        <div className="mb-2 flex flex-wrap items-start gap-1.5 rounded border border-line bg-surface-2 px-2 py-1.5 text-xs">
          <span className="shrink-0 py-0.5 text-muted">已引用 {quotes.length} 处</span>
          {quotes.map((q, i) => (
            <span
              key={`${q.annotationId ?? q.blockId}-${i}`}
              className="flex max-w-[220px] items-center gap-1 rounded bg-bg px-1.5 py-0.5"
              title={q.text}
            >
              {q.annotationId && (
                <span className="h-2 w-2 shrink-0 rounded-sm bg-accent" title="来自标注" />
              )}
              <span className="line-clamp-1">“{q.text}”</span>
              <button
                onClick={() => onRemoveQuote(i)}
                className="shrink-0 text-muted hover:text-fg"
                title="移除这条引用"
              >
                ×
              </button>
            </span>
          ))}
          <button
            onClick={onClearQuotes}
            className="py-0.5 text-muted underline-offset-2 hover:text-fg hover:underline"
            title="清空全部引用"
          >
            全清
          </button>
        </div>
      )}

      {contextHint && (
        <p className="mb-1 truncate text-[11px] text-muted" title={contextHint}>
          {contextHint}
        </p>
      )}

      <div
        className={`flex items-end gap-2 rounded ${
          dragOver ? 'ring-2 ring-accent' : ''
        }`}
      >
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            // Enter 发送，Shift+Enter 换行
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          rows={2}
          placeholder={
            dragOver
              ? '松手即把标注加入这次提问…'
              : '就这段文字提问…（也可把右栏标注拖进来；Enter 发送，Shift+Enter 换行）'
          }
          className="max-h-32 min-h-[42px] flex-1 resize-none rounded border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-accent"
        />
        {streaming ? (
          <button
            onClick={onStop}
            className="shrink-0 rounded border border-line px-3 py-2 text-sm text-muted hover:bg-surface-2"
          >
            停止
          </button>
        ) : (
          <button
            onClick={submit}
            disabled={!value.trim()}
            className="shrink-0 rounded bg-accent px-3 py-2 text-sm text-accent-fg disabled:opacity-40"
          >
            发送
          </button>
        )}
      </div>
    </div>
  );
}
