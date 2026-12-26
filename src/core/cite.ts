import type { AiCitation, Anchor, Doc } from '../types';
import { locateQuote } from './locate';

/**
 * 引用落地（引用协议 v2 的关键一步，M7.3）
 * ------------------------------------------------------------
 * 「落地」= 把模型给的 quote 变成精确的 Anchor：
 *   locateQuote（blockHint 段优先 → 选区附近 → 全文）→ 命中 → 可画高亮。
 *
 * 为什么单独抽成纯函数？
 *   1. useChatStore 里的同名逻辑要碰两个 store，没法单测；
 *      抽出来之后「定位成败 / blockHint 消歧 / 失败计数」全部可以离线验证。
 *   2. 定位失败在这里就是**可见的数字**（failed），不再是静默丢弃 ——
 *      气泡上会显示「N 处引用未能定位到原文」。
 *
 * 注意：这里不做去重、不建标注 —— 那些要碰标注库，留给调用方（useChatStore）。
 */
export interface LandedCitation {
  /** 与回答正文里 [n] 对应的序号 */
  cite: number;
  anchor: Anchor;
  note?: string;
  intent: 'evidence' | 'comment';
}

export interface LandResult {
  landed: LandedCitation[];
  /** 定位失败的条数：失败必须可见，不能悄悄消失 */
  failed: number;
}

export interface LandHint {
  /** 用户选区所在段（第二优先） */
  blockId?: string;
  /** 模型回传的 [#n] 块号（第一优先，来自 citations[].blockHint） */
  blockIndex?: number;
}

export function landCitations(
  doc: Doc,
  citations: AiCitation[],
  hint: LandHint = {},
): LandResult {
  const landed: LandedCitation[] = [];
  let failed = 0;

  for (const citation of citations) {
    const anchor = locateQuote(doc, citation.quote, hint.blockId, hint.blockIndex ?? citation.blockHint);
    if (!anchor) {
      failed += 1;
      continue;
    }
    landed.push({
      cite: citation.id,
      anchor,
      note: citation.note,
      intent: citation.intent,
    });
  }

  return { landed, failed };
}
