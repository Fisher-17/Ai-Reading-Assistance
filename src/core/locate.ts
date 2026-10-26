import type { Anchor, Block, Doc } from '../types';
import { makeAnchor } from './anchor';

/**
 * 原文定位器（M4 的关键）
 * ------------------------------------------------------------
 * 为什么不让 AI 直接返回「第几段第几个字符」？
 * 因为大模型算字符偏移的能力很差，经常编造坐标 → 这就是"AI 幻觉坐标"问题。
 *
 * 本项目的策略（也是行业通用做法）：**让 AI 只返回逐字引用的原文片段，
 * 由前端用字符串匹配把片段还原成精确偏移**。
 * 好处：AI 只要"抄对一句话"就行，位置永远由我们算，绝不会飘。
 */

/** 搜索半径：优先在选中段落附近找（与发给模型的上下文范围一致） */
const SEARCH_RADIUS = 2;

/** 清理 AI 抄回来的片段：去掉包裹的引号与首尾空白/标点 */
function normalizeQuote(quote: string): string {
  return quote
    .trim()
    .replace(/^[「『“"'`《]*|[」』”"'`》]*$/g, '')
    .replace(/^[，。、；：！？,.!?;:\s]+|[，。、；：！？,.!?;:\s]+$/g, '');
}

/**
 * 在文档中定位一段原文，返回锚点；找不到返回 null（调用方直接丢弃，不落标注）
 * @param hintBlockId 已知的大致位置（用户选中的段），优先在它附近找，可消歧
 */
export function locateQuote(doc: Doc, quote: string, hintBlockId?: string): Anchor | null {
  const raw = quote.trim();
  const q = normalizeQuote(quote);
  if (!raw || !q) return null;

  const blocks = searchOrder(doc, hintBlockId);

  // ① 原样精确匹配（连标点都抄对了，这是最理想的情况，优先用它）
  for (const block of blocks) {
    const at = block.text.indexOf(raw);
    if (at >= 0) return makeAnchor(block, at, at + raw.length);
  }

  // ② 清洗首尾引号/标点后再精确匹配
  for (const block of blocks) {
    const at = block.text.indexOf(q);
    if (at >= 0) return makeAnchor(block, at, at + q.length);
  }

  // ③ 忽略空白差异（AI 常把换行/空格抄得不一样）：原文与清洗版都试一次
  for (const candidate of [raw, q]) {
    for (const block of blocks) {
      const hit = indexOfIgnoringSpace(block.text, candidate);
      if (hit) return makeAnchor(block, hit.start, hit.end);
    }
  }

  // ④ 按句拆分：模型常在末尾多写一句，逐句去找
  const pieces = q
    .split(/(?<=[。！？；!?;])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8);
  for (const piece of pieces) {
    for (const block of blocks) {
      const at = block.text.indexOf(piece);
      if (at >= 0) return makeAnchor(block, at, at + piece.length);
    }
  }

  // ⑤ 最后手段：逐步截短前缀（90% → 40%），能匹配多少标多少
  for (let ratio = 0.9; ratio >= 0.4; ratio -= 0.1) {
    const head = q.slice(0, Math.floor(q.length * ratio));
    if (head.length < 8) break;
    for (const block of blocks) {
      const at = block.text.indexOf(head);
      if (at >= 0) return makeAnchor(block, at, at + head.length);
    }
  }

  return null;
}

/** 搜索顺序：hint 段 → 附近段 → 其余段（越靠前越优先命中，天然消歧） */
function searchOrder(doc: Doc, hintBlockId?: string): Block[] {
  if (!hintBlockId) return doc.blocks;

  const index = doc.blocks.findIndex((b) => b.id === hintBlockId);
  if (index < 0) return doc.blocks;

  const near: Block[] = [doc.blocks[index]];
  for (let d = 1; d <= SEARCH_RADIUS; d += 1) {
    if (index - d >= 0) near.push(doc.blocks[index - d]);
    if (index + d < doc.blocks.length) near.push(doc.blocks[index + d]);
  }
  const rest = doc.blocks.filter((b) => !near.includes(b));
  return [...near, ...rest];
}

/** 忽略所有空白字符的匹配，并返回在原字符串中的真实下标 */
function indexOfIgnoringSpace(
  text: string,
  query: string,
): { start: number; end: number } | null {
  const chars: string[] = [];
  const map: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    if (!/\s/.test(text[i])) {
      chars.push(text[i]);
      map.push(i);
    }
  }

  const compactText = chars.join('');
  const compactQuery = query.replace(/\s+/g, '');
  const at = compactText.indexOf(compactQuery);
  if (at < 0) return null;

  const start = map[at];
  const end = map[at + compactQuery.length - 1] + 1; // end 是开区间，要 +1
  return { start, end };
}
