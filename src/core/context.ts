import type { DraftQuote, Doc } from '../types';

/**
 * 送给 AI 的上下文组装
 * ------------------------------------------------------------
 * 关键约束：长文本绝不能整本塞进去（会超 token、也贵）。
 * 策略：以「用户选中的段落」为中心，前后各取 2 段（滑窗）。
 */
export const CONTEXT_RADIUS = 2;

export function buildContext(doc: Doc | null, quote: DraftQuote | null): string {
  if (!doc || !quote) return '';

  const index = doc.blocks.findIndex((b) => b.id === quote.blockId);
  if (index < 0) return '';

  const from = Math.max(0, index - CONTEXT_RADIUS);
  const to = Math.min(doc.blocks.length, index + CONTEXT_RADIUS + 1);

  const paragraphs = doc.blocks
    .slice(from, to)
    .map((b) => (b.id === quote.blockId ? `>>> ${b.text}` : b.text));

  return [`《${doc.title}》相关原文：`, ...paragraphs, '', `我选中的句子：${quote.text}`].join('\n');
}

/** 把「上下文 + 问题」拼成一条用户消息正文 */
export function buildUserContent(text: string, context: string): string {
  if (!context) return text;
  return `【原文上下文】\n${context}\n\n【我的问题】\n${text}`;
}
