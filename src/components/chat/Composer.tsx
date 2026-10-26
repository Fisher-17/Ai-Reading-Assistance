import { useState } from 'react';
import type { DraftQuote } from '../../types';

/**
 * 输入区
 * ------------------------------------------------------------
 * 除了输入框，还有一个「已引用」chip：右栏选中文字后自动出现，
 * 发送时会连同附近段落一起作为上下文送给 AI。
 */
interface ComposerProps {
  streaming: boolean;
  quote: DraftQuote | null;
  onClearQuote: () => void;
  onSend: (text: string) => void;
  onStop: () => void;
}

export default function Composer({
  streaming,
  quote,
  onClearQuote,
  onSend,
  onStop,
}: ComposerProps) {
  const [text, setText] = useState('');

  const submit = () => {
    const value = text.trim();
    if (!value || streaming) return;
    onSend(value);
    setText('');
  };

  return (
    <div className="border-t border-line p-3">
      {quote && (
        <div className="mb-2 flex items-start gap-2 rounded border border-line bg-surface-2 px-2 py-1.5 text-xs">
          <span className="shrink-0 text-muted">已引用</span>
          <span className="line-clamp-2 flex-1 text-fg">“{quote.text}”</span>
          <button onClick={onClearQuote} className="shrink-0 text-muted hover:text-fg" title="移除引用">
            ×
          </button>
        </div>
      )}

      <div className="flex items-end gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Enter 发送，Shift+Enter 换行
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          rows={2}
          placeholder="就这段文字提问…（Enter 发送，Shift+Enter 换行）"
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
            disabled={!text.trim()}
            className="shrink-0 rounded bg-accent px-3 py-2 text-sm text-accent-fg disabled:opacity-40"
          >
            发送
          </button>
        )}
      </div>
    </div>
  );
}
