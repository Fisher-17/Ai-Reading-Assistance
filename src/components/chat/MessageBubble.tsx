import type { Message } from '../../types';

/** 单条消息气泡 */
export default function MessageBubble({ message }: { message: Message }) {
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
      </div>
    </div>
  );
}
