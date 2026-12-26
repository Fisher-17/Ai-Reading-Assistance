import type { Conversation, Message } from '../types';

/**
 * 会话合并（纯函数：不看 store，不落库，方便自测）
 * ------------------------------------------------------------
 * 导入阅读包时，本地可能已经有同一条会话（同一个 id）—— 比如对方修改了之后再导回来，
 * 或者同一个包被导入了两次。
 *
 * 旧做法是"已存在就跳过"，结果用户看界面会觉得"对话没导进来"：
 * 一条新消息都没多，偏偏还弹了个"导入完成"。
 *
 * 现在的策略是**只补不动**：
 *   - 本地一条消息都不删（包括包里没有的那些 —— 那是用户自己后来的操作）；
 *   - 同 id 的消息以本地为准（不覆盖）；
 *   - 包里多出来的消息按 createdAt 插进正确位置（不能粗暴追加到末尾，
 *     否则问答对不上，流式的回答会跑到别的提问后面）；
 *   - docIds 取并集；更新时间取两者较新的那个。
 *
 * @returns 合并后的会话（调用方用 messages 的长度差判断"补进去了几条"）
 */
export function mergeConversation(local: Conversation, incoming: Conversation): Conversation {
  const known = new Set((local.messages ?? []).map((m) => m.id));
  const added: Message[] = (incoming.messages ?? []).filter((m) => !known.has(m.id));

  const messages =
    added.length > 0
      ? [...local.messages, ...added].sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))
      : local.messages;

  const localTitle = local.title?.trim();
  return {
    ...local,
    // 标题：本地还是占位标题时才用包里的（导入的标题通常更完整）
    title: localTitle && localTitle !== '新对话' ? localTitle : incoming.title || localTitle || '新对话',
    docIds: [...new Set([...(local.docIds ?? []), ...(incoming.docIds ?? [])])],
    messages,
    updatedAt: Math.max(local.updatedAt ?? 0, incoming.updatedAt ?? 0) || local.updatedAt,
  };
}
