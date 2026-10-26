import type { Annotation, Segment } from '../types';

/**
 * 分段引擎：把「一个段落 + 若干标注区间」切成互不重叠的最小片段
 * ------------------------------------------------------------
 * 为什么要切？
 * 两条标注可能交叉（比如 0-10 和 5-15），DOM 不允许元素"半覆盖"，
 * 所以必须先把区间打散成一排首尾相接的小段，再逐段决定染什么色。
 *
 * 算法（扫描线思想的极简版）：
 *   1. 收集所有区间的端点 + 段落首尾，排序去重 → 切分点；
 *   2. 相邻切分点之间就是一个最小片段；
 *   3. 该片段被哪些区间覆盖 → annotationIds（可能多个，即重叠）。
 *
 * 复杂度 O(n log n)，n 为标注数。段落内标注通常 < 10 条，完全够用。
 */
export function segmentBlock(text: string, annotations: Annotation[]): Segment[] {
  // 越界的区间先"夹"回文本范围内（比如文本被截断时，标注至少还能显示剩下的部分），
  // 夹完仍然为空的（start >= end）才丢弃。
  const clamped = annotations
    .map((a) => ({
      ...a,
      anchor: {
        ...a.anchor,
        start: Math.min(Math.max(a.anchor.start, 0), text.length),
        end: Math.min(Math.max(a.anchor.end, 0), text.length),
      },
    }))
    .filter((a) => a.anchor.start < a.anchor.end);

  if (clamped.length === 0) return [{ text, annotationIds: [] }];

  const points = new Set<number>([0, text.length]);
  for (const a of clamped) {
    points.add(a.anchor.start);
    points.add(a.anchor.end);
  }

  const sorted = [...points].sort((x, y) => x - y);
  const segments: Segment[] = [];

  for (let i = 0; i < sorted.length - 1; i += 1) {
    const start = sorted[i];
    const end = sorted[i + 1];
    if (end <= start) continue;

    const ids = clamped
      .filter((a) => a.anchor.start <= start && a.anchor.end >= end)
      .map((a) => a.id);

    segments.push({ text: text.slice(start, end), annotationIds: ids });
  }

  return segments;
}

/** 把标注按 blockId 分组，避免每个段落渲染时都全量扫描一遍 */
export function groupByBlock(annotations: Annotation[]): Map<string, Annotation[]> {
  const map = new Map<string, Annotation[]>();
  for (const a of annotations) {
    const list = map.get(a.anchor.blockId);
    if (list) list.push(a);
    else map.set(a.anchor.blockId, [a]);
  }
  return map;
}
