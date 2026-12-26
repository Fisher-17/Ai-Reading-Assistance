import type { Annotation, Block, DigestIndex, Doc, DocDigest, DraftQuote, Ref } from '../types';
import { FULLTEXT_LIMIT, totalChars } from './digest/chunk';
import { ensureIndex, retrieve } from './digest/indexer';

/**
 * 送给 AI 的上下文组装
 * ------------------------------------------------------------
 * 关键约束：长文本绝不能整本塞进去（会超 token、也贵）。
 * 策略：以「每条引用所在的段落」为中心，前后各取 2 段（滑窗）；
 *       多条引用时把各自的滑窗**合并**，避免同一段重复出现。
 *
 * 注意：M7.2 起主链路改用 buildContextBundle()（三层注入，见下）。
 * 本函数保留下来只作"焦点层"的实现，也让 M3 时期的行为与单测继续成立。
 */
export const CONTEXT_RADIUS = 2;

/* ==================================================================
 * M7.2：上下文三层注入
 * ----------------------------------------------------------------
 * 原来只有"用户选中的那 5 段"，于是：
 *   · 不选文字 → 上下文是空串，模型只能靠参数知识瞎答（R1）；
 *   · 选了文字 → 又只看得见那 5 段，跨章节的问题答不了（R2）。
 *
 * 三层合并后，"上下文为空"这件事被结构性消灭：
 *
 *   L1 档案层  通读产物：主旨 / 主题 / 术语 / 大纲   ← 有档案就**永不为空**
 *   L2 检索层  按问题召回的 Top-K 原文段落          ← 不再由鼠标决定，由问题决定
 *   L3 焦点层  用户选区 ±2 段                      ← 保留 M3 的行为，优先级最高
 *
 * 每段都带 [#n] 块号（n = Block.index）：
 *   它既是给模型的"引用坐标"，也是 M7.3 引用协议 v2 的地基。
 * ================================================================== */

/** 检索层默认召回几条 */
export const RETRIEVE_TOP_K = 8;
/** 上下文总预算（字符）：档案 + 检索 + 焦点，超出就停止追加检索结果 */
export const BUNDLE_BUDGET = 7000;
/** 档案层的预算（大纲很长，必须限流） */
export const DIGEST_LAYER_BUDGET = 1400;
/** 单段最多送多少字（PDF 里会有超长段） */
export const BLOCK_CLIP = 600;
/** 检索一无所获时的兜底段数 */
export const FALLBACK_BLOCKS = 8;

export interface ContextBundle {
  text: string;
  /** 这次真正送进模型的段落 id（UI 可据此提示"用了哪几段"） */
  blockIds: string[];
  /** 各层实际贡献的段数，便于自测与排查"模型到底看见了什么" */
  layers: { digest: boolean; retrieval: number; focus: number; fallback: number };
}

export interface BundleInput {
  doc: Doc | null;
  digest: DocDigest | null;
  /** 用户的问题：检索层靠它召回，没有它就退化成"焦点层 + 档案层" */
  question: string;
  quotes?: DraftQuote[] | DraftQuote | null;
  /**
   * 当前阅读位置（M7.3）：没有选区时，用户正在看的段落比第 1 段更可能是他要问的。
   * 只当检索的位置先验，不强制塞进上下文 —— 问题才该决定带哪些原文。
   */
  readPositionBlockId?: string | null;
  /** 索引可由调用方传入；不传则用 ensureIndex() 的缓存 */
  index?: DigestIndex | null;
  topK?: number;
  budget?: number;
}

export function buildContextBundle(input: BundleInput): ContextBundle {
  const doc = input.doc;
  const nothing: ContextBundle = {
    text: '',
    blockIds: [],
    layers: { digest: false, retrieval: 0, focus: 0, fallback: 0 },
  };
  if (!doc || doc.blocks.length === 0) return nothing;

  const quotes = normalizeQuotes(input.quotes ?? null).filter((q) =>
    doc.blocks.some((b) => b.id === q.blockId),
  );
  const marked = new Set(quotes.map((q) => q.blockId));
  const focus = focusIndicesOf(doc, quotes);

  const byIndex = new Map<number, Block>();
  for (const b of doc.blocks) byIndex.set(b.index, b);

  const head: string[] = [];
  const body: string[] = [];
  const used: string[] = [];
  let size = 0;
  let focusCount = 0;
  let retrievalCount = 0;
  let fallbackCount = 0;

  const push = (blockIndex: number, force = false): boolean => {
    const block = byIndex.get(blockIndex);
    if (!block) return false;
    if (!force && size > (input.budget ?? BUNDLE_BUDGET)) return false;
    const line = `${marked.has(block.id) ? '>>> ' : ''}[#${block.index}] ${clip(block.text, BLOCK_CLIP)}`;
    body.push(line);
    size += line.length;
    used.push(block.id);
    return true;
  };

  // ---- 直通模式：文档够短 → 整本原文进上下文，不再检索 ----
  // 这是"通读"最忠实的形态：模型真的看到了全文。
  if (totalChars(doc) <= FULLTEXT_LIMIT || input.digest?.mode === 'fulltext') {
    head.push(`《${doc.title}》全文（共 ${doc.blocks.length} 段，[#n] 是块号）：`);
    for (const block of doc.blocks) if (!push(block.index, true)) break;
    return assemble(doc, head, body, used, quotes, {
      digest: !!input.digest,
      retrieval: 0,
      focus: focus.length,
      fallback: 0,
    });
  }

  // ---- L1 档案层 ----
  const digestText = renderDigestLayer(doc, input.digest);
  if (digestText) {
    head.push(digestText);
    size += digestText.length;
  }

  head.push('');
  head.push('【相关原文】（[#n] 是块号，引用时请照抄块里的原句）：');

  // ---- L3 焦点层（优先级最高，先放） ----
  for (const i of focus) if (push(i, true)) focusCount += 1;

  // ---- L2 检索层 ----
  // 位置先验：选区 > 当前阅读位置 > 无。用户眼前的内容更可能是他要问的。
  const readPositionIndex = input.readPositionBlockId
    ? doc.blocks.find((b) => b.id === input.readPositionBlockId)?.index
    : undefined;

  const index = input.index ?? ensureIndex(doc, input.digest);
  const hits = index
    ? retrieve(doc, index, input.question, {
        topK: input.topK ?? RETRIEVE_TOP_K,
        hintBlockIndex: focus[0] ?? readPositionIndex,
        terms: input.digest?.terms,
      })
    : [];

  const taken = new Set(used);
  for (const hit of hits) {
    if (taken.has(hit.blockId)) continue;
    if (!push(hit.blockIndex)) break; // 预算用完就停，绝不硬塞
    retrievalCount += 1;
  }

  // ---- 兜底层：检索一无所获时，也不能让模型"裸答" ----
  // "这本书讲了什么"这类提问与原文用词几乎不重合，纯词面检索会一条都召不回。
  // 这时给"开头 + 每章首段"当代表样本，至少让模型看见真实的文字。
  if (retrievalCount === 0 && focusCount === 0) {
    head.push('（以下为各章开头的代表性段落：你的提问与原文用词没有直接重合）');
    for (const i of representativeIndices(doc)) {
      if (fallbackCount >= FALLBACK_BLOCKS) break;
      if (!push(i, true)) break;
      fallbackCount += 1;
    }
  }

  return assemble(doc, head, body, used, quotes, {
    digest: digestText.length > 0,
    retrieval: retrievalCount,
    focus: focusCount,
    fallback: fallbackCount,
  });
}

/**
 * 兜底样本：开头 + 每章首段（没有章节就均匀取样）
 * 为什么不是"前 N 段"？那样永远只代表开头，中段和后段一次都轮不上。
 */
function representativeIndices(doc: Doc, limit = FALLBACK_BLOCKS): number[] {
  const out: number[] = [];
  const seenChapters = new Set<string>();

  if (doc.blocks[0]) out.push(doc.blocks[0].index);

  for (const block of doc.blocks) {
    if (out.length >= limit) break;
    if (!block.chapter || seenChapters.has(block.chapter)) continue;
    seenChapters.add(block.chapter);
    if (!out.includes(block.index)) out.push(block.index);
  }

  // 没有章节结构的文档：均匀取样，照顾全书
  if (out.length < limit && doc.blocks.length > 0) {
    const step = Math.max(1, Math.floor(doc.blocks.length / limit));
    for (let i = 0; i < doc.blocks.length && out.length < limit; i += step) {
      const index = doc.blocks[i].index;
      if (!out.includes(index)) out.push(index);
    }
  }

  return out;
}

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

/* ---------------------- 三层上下文的内部工具 ---------------------- */

/** 把 head / body / 选中句子拼成最终文本 */
function assemble(
  doc: Doc,
  head: string[],
  body: string[],
  used: string[],
  quotes: DraftQuote[],
  layers: ContextBundle['layers'],
): ContextBundle {
  const lines = [...head, ...body];

  if (quotes.length > 0) {
    lines.push('');
    lines.push('我选中的句子：');
    for (const q of quotes) lines.push(`- ${q.text}${q.note ? `（我的批注：${q.note}）` : ''}`);
  }

  return {
    text: lines.join('\n').trim(),
    blockIds: [...new Set(used)].filter((id) => doc.blocks.some((b) => b.id === id)),
    layers,
  };
}

/** 焦点层：引用所在段落 ±CONTEXT_RADIUS，多引用时滑窗合并（与 M3 行为一致） */
function focusIndicesOf(doc: Doc, quotes: DraftQuote[]): number[] {
  if (quotes.length === 0) return [];

  const windows = quotes
    .map((q) => doc.blocks.findIndex((b) => b.id === q.blockId))
    .filter((i) => i >= 0)
    .map((i): [number, number] => [
      Math.max(0, i - CONTEXT_RADIUS),
      Math.min(doc.blocks.length - 1, i + CONTEXT_RADIUS),
    ]);

  const out: number[] = [];
  for (const [from, to] of mergeRanges(windows)) {
    for (let i = from; i <= to; i += 1) {
      const block = doc.blocks[i];
      if (block) out.push(block.index);
    }
  }
  return out;
}

/** 档案层：只送"全书视角"，不送原文（原文由检索层按需给） */
function renderDigestLayer(doc: Doc, digest: DocDigest | null): string {
  if (!digest || digest.status !== 'ready' || digest.mode === 'fulltext') return '';

  const lines: string[] = [
    `《${doc.title}》阅读档案（AI 已通读，共 ${digest.outline.length} 片）：`,
  ];
  if (digest.gist) lines.push(`主旨：${clip(digest.gist, 300)}`);

  if (digest.themes.length > 0) {
    lines.push('主题：');
    for (const theme of digest.themes.slice(0, 6)) {
      lines.push(`- ${theme.title}：${clip(theme.summary, 120)}`);
    }
  }

  const terms = digest.terms.filter((t) => t.blockIds.length > 0).slice(0, 12);
  if (terms.length > 0) {
    lines.push(`术语：${terms.map((t) => `${t.term}（${clip(t.gloss, 40)}）`).join('；')}`);
  }

  if (digest.outline.length > 0) {
    lines.push('大纲：');
    for (const sec of digest.outline.slice(0, 24)) {
      lines.push(
        `- [#${sec.fromBlock}~#${sec.toBlock}] ${sec.chapter ? `${sec.chapter} · ` : ''}${sec.title}：${clip(sec.summary, 80)}`,
      );
    }
  }

  // P0/P1：未兑现的前文许诺 —— 只有汇总真核销过（promisesChecked）才算数，
  // 兜底汇总的空清单不许被当成"全部兑现"而漏报
  if (digest.promisesChecked && (digest.openPromises?.length ?? 0) > 0) {
    const items = digest.openPromises!.slice(0, 5).map((p) => `${clip(p.claim, 60)}（${clip(p.note, 60)}）`);
    lines.push(`作者许诺但后文未兑现：${items.join('；')}`);
  }

  const text = lines.join('\n');
  return text.length > DIGEST_LAYER_BUDGET ? `${text.slice(0, DIGEST_LAYER_BUDGET)}…` : text;
}

function clip(text: string, max: number): string {
  const t = text.trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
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
