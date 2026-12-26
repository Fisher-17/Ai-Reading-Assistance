import type { Doc, DocSkeleton, TocNode } from '../../types';
import {
  DEFAULT_CHUNK_BUDGET,
  DEFAULT_CHUNK_OVERLAP,
  DEFAULT_MAX_CHUNKS,
  sliceUnits,
  toUnits,
  type Chunk,
} from './chunk';

/**
 * 按骨架切片（M8.3）
 * ------------------------------------------------------------
 * M7 的切片边界是"2400 字预算"，于是 `assembleDigest()` 里一节 = 一片，
 * 大纲变成了**切片的镜像**：问它"这本书分几部分"，它回答的是"我切了几刀"。
 *
 * 这里把边界换成**骨架的叶子节点**：一片 = 一个语义节点。
 * 于是大纲第一次能反映原文自己的结构，而不是我们的字数控。
 *
 * 四条规则（顺序就是优先级）：
 *   1. **一个节点 = 一片**（这才是"按结构切"）；
 *   2. 节点超预算 → 按段落再切成**子片**，子片共享同一个 nodeIndex/path（同一节的第 1/2 片）；
 *   3. 节点过短（< MIN_NODE_CHARS）→ 与**同父**的下一个节点合并（跨父不合并，
 *      否则又变回 M7 那种"章节混在一片"）；
 *   4. 片数仍超上限 → **返回空数组**，由调用方退回 chunkDoc()（保留 M7 的降级路径）。
 *
 * 注意"节点"不是"叶子节点"：父节点自己也有正文（第一章开头那几段不属于任何小节），
 * 只按叶子切会**把这部分正文整段漏掉**。所以每个节点只拥有
 * "到自己第一个子节点之前"的那段区间，见 `nodeSegments()`。
 *
 * 位置（fromBlock/toBlock）仍然由这里算，模型不输出坐标 —— 与 M4/M7 同一条底线。
 */
export interface SkeletonChunk extends Chunk {
  /** 所属骨架节点在 `skeleton.nodes` 里的下标（-1 = 无骨架信息） */
  nodeIndex: number;
  level: number;
  /** 从根到该节点的标题路径，注入 prompt 当坐标 */
  path: string[];
  /** 同一节点内的第几片（0 起） */
  sub: number;
}

/** 短于此字数的小节不值得单独跑一次模型，与同父兄弟合并 */
export const MIN_NODE_CHARS = 200;

export interface SkeletonChunkOptions {
  budget?: number;
  overlap?: number;
  maxChunks?: number;
  minChars?: number;
}

export function isSkeletonChunk(chunk: Chunk): chunk is SkeletonChunk {
  return typeof (chunk as SkeletonChunk).nodeIndex === 'number';
}

/**
 * 按骨架切；**切不出来就返回空数组**，调用方负责退回 chunkDoc()。
 * 用"空数组"而不是抛错，是因为"这本书没有可用骨架"是常态（纯散文、无编号、弱通读也失败），
 * 它应该是降级，不是事故。
 */
export function chunkBySkeleton(
  doc: Doc,
  skeleton: DocSkeleton | null,
  options: SkeletonChunkOptions = {},
): SkeletonChunk[] {
  if (!skeleton || skeleton.nodes.length === 0 || doc.blocks.length === 0) return [];

  const budget = Math.max(200, options.budget ?? DEFAULT_CHUNK_BUDGET);
  const overlap = Math.max(0, options.overlap ?? DEFAULT_CHUNK_OVERLAP);
  const maxChunks = Math.max(1, options.maxChunks ?? DEFAULT_MAX_CHUNKS);
  const minChars = Math.max(0, options.minChars ?? MIN_NODE_CHARS);

  const groups = groupSegments(doc, nodeSegments(skeleton.nodes), minChars);
  if (groups.length === 0) return [];
  const units = toUnits(doc, budget);

  const out: SkeletonChunk[] = [];
  for (const group of groups) {
    const own = units.filter((u) => u.blockIndex >= group.fromBlock && u.blockIndex <= group.toBlock);
    if (own.length === 0) continue;

    // 复用 M7 的装载规则：段落原子、同章内重叠、超预算换片
    for (const [sub, draft] of sliceUnits(own, budget, overlap).entries()) {
      out.push({
        index: out.length,
        chapter: draft.chapter,
        fromBlock: draft.fromBlock,
        toBlock: draft.toBlock,
        text: draft.text,
        coarse: false,
        nodeIndex: group.nodeIndex,
        level: group.level,
        path: group.path,
        sub,
      });
    }
  }

  // 压不下来就别硬撑：交给 chunkDoc() 走它那条"放大预算重切"的老路
  if (out.length === 0 || out.length > maxChunks) return [];
  return out;
}

/**
 * 兜底分块的骨架标注（P3）
 * ------------------------------------------------------------
 * chunkDoc() 放大预算、甚至放弃章节边界时，片会打 coarse 标记，
 * 但**骨架本身仍然可靠** —— 结构识别不出来的是"怎么切"，不是"书分几部分"。
 * 这里按块区间重叠把每片挂回最合适的骨架节点，coarse 片也能带层级坐标：
 * 大纲有层级、靶向细纲不缺席，只是边界粒度粗一点（coarse 照常向用户提示）。
 *
 * 为什么不用"片的起点落在哪个节点里"这种简单规则：
 * 放大预算后的片经常横跨两三个节点，取**重叠最大**的节点最不误导。
 */
export function attachCoords(chunks: Chunk[], skeleton: DocSkeleton | null | undefined): Chunk[] {
  if (!skeleton || skeleton.nodes.length === 0 || chunks.length === 0) return chunks;

  return chunks.map((chunk) => {
    let bestIndex = -1;
    let bestOverlap = 0;
    skeleton.nodes.forEach((node, i) => {
      const overlap =
        Math.min(node.toBlock, chunk.toBlock) - Math.max(node.fromBlock, chunk.fromBlock) + 1;
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        bestIndex = i;
      }
    });
    if (bestIndex < 0) return chunk;

    const node = skeleton.nodes[bestIndex];
    // coarse 原样保留：坐标是标注，不是"结构恢复" —— 不许把粗片伪装成精切
    return { ...chunk, nodeIndex: bestIndex, level: node.level, path: node.path, sub: 0 };
  });
}

/* ------------------------------ 内部工具 ------------------------------ */

export interface Segment {
  nodeIndex: number;
  level: number;
  path: string[];
  fromBlock: number;
  toBlock: number;
  /** 父节点下标（-1 = 顶层）；只有同父的段才能合并 */
  parent: number;
  /** 这一段有多少字（合并判断用，由 groupSegments 填） */
  chars: number;
}

/**
 * 每个节点的"自有区间" = 从自己开头，到**第一个子节点开头之前**
 *
 * 为什么不是"叶子节点才有正文"：第一章开头往往有几段引子，它们不属于任何小节，
 * 只按叶子切就会把这几段整段漏掉 —— 切片必须**无遗漏地覆盖全书**。
 * 纯容器节点（自己一点正文都没有）在这里被跳过。
 */
export function nodeSegments(nodes: TocNode[]): Segment[] {
  const out: Segment[] = [];

  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    let end = node.toBlock;

    for (let j = i + 1; j < nodes.length; j += 1) {
      if (nodes[j].level <= node.level) break;
      end = nodes[j].fromBlock - 1;
      break;
    }

    if (end < node.fromBlock) continue; // 纯容器：正文全在子节点里

    out.push({
      nodeIndex: i,
      level: node.level,
      path: node.path,
      fromBlock: node.fromBlock,
      toBlock: end,
      parent: parentIndexOf(nodes, i),
      chars: 0,
    });
  }

  return out;
}

/** 合并过短的**同父**段：跨父不合并，否则又成了"章节混在一片" */
export function groupSegments(doc: Doc, segments: Segment[], minChars: number): Segment[] {
  const groups: Segment[] = [];

  for (const seg of segments) {
    const last = groups[groups.length - 1];
    const chars = charsOf(doc, seg.fromBlock, seg.toBlock);

    if (last && last.parent === seg.parent && last.chars < minChars) {
      // 合并后的坐标取第一个节点：它覆盖了后面这几节，用首节名当坐标最不容易误导
      last.toBlock = seg.toBlock;
      last.chars += chars;
      continue;
    }

    groups.push({ ...seg, chars });
  }

  return groups;
}

/** 最近一个比我浅的节点 = 我的父节点 */
function parentIndexOf(nodes: TocNode[], index: number): number {
  for (let i = index - 1; i >= 0; i -= 1) {
    if (nodes[i].level < nodes[index].level) return i;
  }
  return -1;
}

function charsOf(doc: Doc, fromBlock: number, toBlock: number): number {
  return doc.blocks
    .filter((b) => b.index >= fromBlock && b.index <= toBlock)
    .reduce((n, b) => n + b.text.length, 0);
}
