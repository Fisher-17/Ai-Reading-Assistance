import type { Anchor, Block } from '../types';

/**
 * 锚点引擎：把「用户在屏幕上选中的一段文字」转换成可存储的 Anchor
 * ------------------------------------------------------------
 * 核心公式：段内字符偏移 = Range(段起点 → 光标位置).toString().length
 *
 * 为什么这样算？
 * 段落里可能已经有 <mark> 高亮（文本被切成多个节点），
 * 直接用「第几个子节点的第几个字符」去算会随渲染方式变化而错乱；
 * 而 Range.toString() 只看「文本内容」，天然和 Block.text 对齐。
 */

/** 从任意节点向上找到所属段落元素（M1 已在每个 <p> 上埋了 data-block-id） */
export function closestBlockEl(node: Node | null): HTMLElement | null {
  if (!node) return null;
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement;
  return el ? el.closest<HTMLElement>('[data-block-id]') : null;
}

/** 计算 (node, offset) 在所属段落内的字符偏移 */
export function offsetInBlock(blockEl: HTMLElement, node: Node, offset: number): number {
  const range = document.createRange();
  range.selectNodeContents(blockEl);
  range.setEnd(node, offset);
  return range.toString().length;
}

/**
 * Range → Anchor[]
 * 跨段落的选区会拆成多条 Anchor（每条只落在一个 Block 内，这是刻意做的简化：
 * 单段偏移永远可控，跨段则由多条标注组合表达）。
 */
export function rangeToAnchors(range: Range, blocks: Block[]): Anchor[] {
  const startEl = closestBlockEl(range.startContainer);
  const endEl = closestBlockEl(range.endContainer);
  if (!startEl || !endEl) return [];

  const startId = startEl.dataset.blockId ?? '';
  const endId = endEl.dataset.blockId ?? '';
  const indexById = new Map(blocks.map((b, i) => [b.id, i]));
  const i0 = indexById.get(startId);
  const i1 = indexById.get(endId);
  if (i0 === undefined || i1 === undefined) return [];

  // 同段：一次搞定
  if (i0 === i1) {
    const block = blocks[i0];
    const start = offsetInBlock(startEl, range.startContainer, range.startOffset);
    const end = offsetInBlock(startEl, range.endContainer, range.endOffset);
    if (end <= start) return [];
    return [makeAnchor(block, start, end)];
  }

  // 跨段：首段取尾部 + 中间整段 + 末段取头部
  const [from, to] = i0 < i1 ? [i0, i1] : [i1, i0];
  const anchors: Anchor[] = [];
  for (let i = from; i <= to; i += 1) {
    const block = blocks[i];
    const start = i === from ? offsetInBlock(startEl, range.startContainer, range.startOffset) : 0;
    const end = i === to ? offsetInBlock(endEl, range.endContainer, range.endOffset) : block.text.length;
    if (end > start) anchors.push(makeAnchor(block, start, end));
  }
  return anchors;
}

/**
 * 生成锚点：除了偏移，还冗余存 quote/prefix/suffix。
 * 这三层冗余是"定位不丢"的保险：万一偏移因文本更新而失效，
 * 还能靠字面片段 + 前后文把位置找回来（M4 的 locate.ts 就靠它）。
 */
export function makeAnchor(block: Block, start: number, end: number): Anchor {
  return {
    blockId: block.id,
    start,
    end,
    quote: block.text.slice(start, end),
    prefix: block.text.slice(Math.max(0, start - 8), start),
    suffix: block.text.slice(end, end + 8),
  };
}

/** 锚点在给定文本中是否仍然有效（文本被改动后用于校验） */
export function isAnchorValid(anchor: Anchor, text: string): boolean {
  if (anchor.start < 0 || anchor.end > text.length || anchor.start >= anchor.end) return false;
  // 偏移对不上，但字面片段还在 → 重新定位一次（偏移漂移的常见修复手段）
  if (text.slice(anchor.start, anchor.end) !== anchor.quote) {
    const at = text.indexOf(anchor.quote);
    if (at < 0) return false;
    anchor.start = at;
    anchor.end = at + anchor.quote.length;
  }
  return true;
}
