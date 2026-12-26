import { Fragment } from 'react';
import type { Message, Ref } from '../../types';
import MessageRefs from './MessageRefs';

/**
 * 单条消息气泡（M4 引用链接；M6 底部标注列表；M7.3 引用协议 v2）
 * ------------------------------------------------------------
 * M7.3 的两件事：
 * 1. 回答正文里的 [1][2] 渲染成可点击 chip —— 点它跳到原文对应高亮并闪烁；
 * 2. 定位失败的引用**说出来**（"N 处引用未能定位到原文"），不再静默消失。
 *
 * chip 只认"有对应引用"的序号：流式过程中 refs 还没落地，[n] 就是普通文字，
 * 回答完成后会自动变成 chip —— 不需要等消息结束再做一次渲染切换。
 */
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
        data-message-id={message.id}
        className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm leading-6 ${
          isUser
            ? 'bg-accent text-accent-fg'
            : message.status === 'error'
              ? 'bg-surface-2 text-red-500'
              : 'bg-surface-2 text-fg'
        }`}
      >
        {isUser || message.status === 'error' ? (
          message.text
        ) : (
          renderWithCites(message.text, message.refs, onJump)
        )}
        {message.status === 'streaming' && message.text && (
          <span className="ml-0.5 inline-block animate-pulse">▌</span>
        )}

        <MessageRefs refs={message.refs} isUser={isUser} onJump={onJump} />

        {message.locateFailed ? (
          <p className="mt-1.5 text-[11px] leading-4 text-amber-500">
            ⚠️ {message.locateFailed} 处引用未能定位到原文（模型可能改写了原文）
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** 正文里的 [n] → chip（只认有对应引用的序号） */
function renderWithCites(text: string, refs: Ref[], onJump?: (ref: Ref) => void) {
  const byCite = new Map<number, Ref>();
  for (const ref of refs) if (ref.cite !== undefined) byCite.set(ref.cite, ref);

  return text.split(/(\[\d{1,2}\])/).map((part, i) => {
    const matched = /^\[(\d{1,2})\]$/.exec(part);
    if (!matched) return <Fragment key={i}>{part}</Fragment>;

    const ref = byCite.get(Number(matched[1]));
    if (!ref || !onJump) return <Fragment key={i}>{part}</Fragment>;

    return (
      <button
        key={i}
        onClick={() => onJump(ref)}
        title="跳到原文中的这处依据"
        className="cite-chip"
      >
        {part}
      </button>
    );
  });
}
