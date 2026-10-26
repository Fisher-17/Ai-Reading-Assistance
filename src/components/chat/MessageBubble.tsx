import type { Message, Ref } from '../../types';

/** 单条消息气泡（M4：增加引用链接） */
export default function MessageBubble({
  message,
  onJump,
}: {
  message: Message;
  onJump?: (ref: Ref) => void;
}) {
  const isUser = message.role === 'user';

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm leading-6 ${
          isUser
            ? 'bg-accent text-accent-fg'
            : message.status === 'error'
              ? 'bg-surface-2 text-red-500'
              : 'bg-surface-2 text-fg'
        }`}
      >
        {message.text || (message.status === 'streaming' ? '思考中…' : '')}
        {message.status === 'streaming' && message.text && (
          <span className="ml-0.5 inline-block animate-pulse">▌</span>
        )}

        {message.refs.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1 border-t border-line pt-2">
            {message.refs.map((ref, i) => (
              <button
                key={ref.annotationId ?? `${ref.blockId}-${i}`}
                onClick={() => onJump?.(ref)}
                title="跳转到原文中的这处标注"
                className="max-w-full truncate rounded bg-bg px-1.5 py-0.5 text-[11px] text-accent hover:bg-surface"
              >
                「{ref.snippet.length > 18 ? `${ref.snippet.slice(0, 18)}…` : ref.snippet}」
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
