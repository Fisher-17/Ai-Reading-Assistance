import type { Annotation, DraftQuote, Doc, Ref } from '../types';

/**
 * 送给 AI 的上下文组装
 * ------------------------------------------------------------
 * 关键约束：长文本绝不能整本塞进去（会超 token、也贵）。
 * 策略：以「每条引用所在的段落」为中心，前后各取 2 段（滑窗）；
 *       多条引用时把各自的滑窗**合并**，避免同一段重复出现。
 */
export const CONTEXT_RADIUS = 2;

/**
 * @param quotes 本次提问携带的引用：可以传 0 条（[] / null）、1 条或多条
 */
export function buildContext(
  doc: Doc | null,
  quotes: DraftQuote[] | DraftQuote | null,
): string {
  if (!doc) return '';

  const list = normalizeQuotes(quotes).filter((q) => doc.blocks.some((b) => b.id === q.blockId));
  if (list.length === 0) return '';

  // 被引用（选中或拖进来）的段落前面加 >>>，让模型知道重点在哪
  const marked = new Set(list.map((q) => q.blockId));
  const windows = list
    .map((q) => doc.blocks.findIndex((b) => b.id === q.blockId))
    .filter((i) => i >= 0)
    .map((i): [number, number] => [
      Math.max(0, i - CONTEXT_RADIUS),
      Math.min(doc.blocks.length - 1, i + CONTEXT_RADIUS),
    ]);

  const paragraphs: string[] = [];
  for (const [from, to] of mergeRanges(windows)) {
    for (let i = from; i <= to; i += 1) {
      const block = doc.blocks[i];
      paragraphs.push(marked.has(block.id) ? `>>> ${block.text}` : block.text);
    }
  }

  const selected = list.map((q) => `- ${q.text}${q.note ? `（我的批注：${q.note}）` : ''}`);
  return [`《${doc.title}》相关原文：`, ...paragraphs, '', '我选中的句子：', ...selected].join('\n');
}

/**
 * 用户气泡底部要列出的「我这次输入添加进来的标注」
 * ------------------------------------------------------------
 * 两条来源都算，一条都不能漏：
 * 1. **拖进输入框的标注** —— 引用里带着 annotationId（主要来源）；
 * 2. **选中的文字正好是一条已存在的标注** —— 引用本身没有 annotationId，
 *    但按「同段 + 逐字相同」能反查到标注对象，于是补上 id 一并列出。
 *
 * 反过来：既不是拖进来的、也查不到对应标注的纯选区，**不列** ——
 * 点了跳不动（没有标注可定位），列出来只会让人困惑。
 */
export function buildUserRefs(quotes: DraftQuote[], annotations: Annotation[] = []): Ref[] {
  const refs: Ref[] = [];

  for (const q of quotes) {
    const annotationId =
      q.annotationId ??
      annotations.find(
        (a) => a.docId === q.docId && a.anchor.blockId === q.blockId && a.anchor.quote === q.text,
      )?.id;

    if (!annotationId) continue;

    // 同一条标注可能被重复带入（拖一次又选一次），去重后再列
    if (refs.some((r) => r.annotationId === annotationId)) continue;

    refs.push({ docId: q.docId, blockId: q.blockId, snippet: q.text, annotationId });
  }

  return refs;
}

/** 把「用户问题 + 上下文」拼成一条用户消息正文 */
export function buildUserContent(text: string, context: string): string {
  if (!context) return text;
  return `【原文上下文】\n${context}\n\n【我的问题】\n${text}`;
}

/** 兼容"传一条"和"传多条"两种调用方式 */
function normalizeQuotes(input: DraftQuote[] | DraftQuote | null): DraftQuote[] {
  if (!input) return [];
  return Array.isArray(input) ? input : [input];
}

/** 合并区间：[[3,7],[5,9]] → [[3,9]]，相邻（差 1）也合并，避免出现两段重复正文 */
function mergeRanges(ranges: [number, number][]): [number, number][] {
  if (ranges.length === 0) return [];

  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [[...sorted[0]] as [number, number]];

  for (const range of sorted.slice(1)) {
    const last = merged[merged.length - 1];
    if (range[0] <= last[1] + 1) {
      last[1] = Math.max(last[1], range[1]);
    } else {
      merged.push([...range] as [number, number]);
    }
  }

  return merged;
}
