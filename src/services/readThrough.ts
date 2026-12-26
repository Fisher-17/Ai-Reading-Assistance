import type { ChatPayload } from './llm';
import type {
  DigestEvidence,
  DigestNextHint,
  DigestSection,
  DigestTerm,
  Doc,
  DocDigest,
  DocSkeleton,
  LlmConfig,
} from '../types';
import { locateQuote } from '../core/locate';
import { buildSkeleton, needsWeakRead } from '../core/digest/skeleton';
import { chunkBySkeleton, isSkeletonChunk } from '../core/digest/skeletonChunk';
import {
  WEAK_SYSTEM,
  WEAK_TEMPERATURE,
  buildSkeletonSample,
  parseWeakReply,
  weakUserPrompt,
} from '../core/digest/skeletonPrompt';
import { fingerprintDoc } from '../core/digest/fingerprint';
import { DEFAULT_MAX_CHUNKS, FULLTEXT_LIMIT, chunkDoc, totalChars, type Chunk } from '../core/digest/chunk';
import {
  DIGEST_PROTOCOL_VERSION,
  MAP_SYSTEM,
  REDUCE_SYSTEM,
  mapUserPrompt,
  parseMapReply,
  parseReduceReply,
  reduceUserPrompt,
  type DigestTermDraft,
  type MapCarry,
  type MapResult,
  type ReduceResult,
} from '../core/digest/prompt';
import { chatJson, isAbortError, isTimeoutError, type JsonCallResult } from './chatJson';
import { attachCoords } from '../core/digest/skeletonChunk';
import { buildTargetedOutline } from '../core/digest/targetedOutline';

/**
 * 通读编排（M7.1 的核心）
 * ------------------------------------------------------------
 * 流程：切分 → 逐片精读（并发受限）→ 汇总 → 落成 DocDigest
 *
 * 三条工程纪律：
 *   1. **单片失败不拖垮整轮**：记 failedChunks，继续读下一片；
 *   2. **汇总失败有兜底**：退化成"用各片摘要拼一份"，绝不让整轮白跑；
 *   3. **位置永远自己算**：模型给的证据句一律走 locateQuote 换块号，换不到就丢。
 */
// 直通阈值定义在 core/digest/chunk.ts：通读与上下文组装必须共用同一个判据，
// 否则会出现"通读说够短不用建档、上下文却没整本塞进去"的裂缝。这里转出一份，
// 让老的 import 路径继续可用。
export { FULLTEXT_LIMIT };
export const MAX_CHUNKS = DEFAULT_MAX_CHUNKS;
export const READ_CONCURRENCY = 2;
/** 通读要的是稳定复述，不是创意 —— 温度压低且与用户对话温度解耦 */
export const MAP_TEMPERATURE = 0.1;
/** 熔断阈值：一片未成却已连挂这么多片，就停下来别再烧钱 */
export const FAIL_FAST = 3;

/** skeleton = 抓结构（M8.2）：规则 0 次调用，不足时补 1 次弱通读 */
export type ReadPhase = 'skeleton' | 'chunk' | 'map' | 'reduce' | 'done';

export interface ReadProgress {
  phase: ReadPhase;
  done: number;
  total: number;
}

type JsonCaller = (
  config: LlmConfig,
  messages: ChatPayload[],
  options?: { temperature?: number; signal?: AbortSignal },
) => Promise<JsonCallResult>;

export interface ReadThroughOptions {
  concurrency?: number;
  signal?: AbortSignal;
  onProgress?: (p: ReadProgress) => void;
  /** 骨架不足时是否补一次弱通读，默认 true；false = 只用规则骨架 */
  weakRead?: boolean;
  /** M8.4：原文没变时复用上次骨架（省掉弱通读那一次调用）；docId 不符会被忽略 */
  skeleton?: DocSkeleton | null;
  /** 自测注入用；生产走 chatJson */
  call?: JsonCaller;
}

export async function readThrough(
  doc: Doc,
  config: LlmConfig,
  options: ReadThroughOptions = {},
): Promise<DocDigest> {
  const total = totalChars(doc);
  if (total === 0) throw new Error('这篇原文是空的，没有可通读的内容');

  // 短文档：整本塞进上下文就行，一次模型调用都不需要（这也是「先通读」最省的形态）
  if (total <= FULLTEXT_LIMIT) {
    options.onProgress?.({ phase: 'done', done: 1, total: 1 });
    return createFulltextDigest(doc, config.model);
  }

  const call: JsonCaller = options.call ?? chatJson;
  // ① 骨架先于切片：结构由文本决定，不由字数决定（M8）
  const resolution = await resolveSkeleton(doc, config, call, options);
  let skeleton = resolution.skeleton;

  // ② 按骨架切片；切不出来（无骨架 / 片数压不下来）就退回 M7 的预算切片
  let skeletonChunks = chunkBySkeleton(doc, skeleton);

  // P3：规则骨架"看着够用"（没触发过弱通读）却压不进片数上限 → 补一次弱通读校验。
  // 失败也无所谓：最坏情况只是多花一次调用，照样走 chunkDoc 的 coarse 老路。
  if (skeletonChunks.length === 0 && !resolution.weakAttempted && !resolution.fromCache && options.weakRead !== false) {
    skeleton = await attemptWeakRead(doc, config, call, options, skeleton);
    skeletonChunks = chunkBySkeleton(doc, skeleton);
  }

  let chunks: Chunk[] =
    skeletonChunks.length > 0 ? skeletonChunks : chunkDoc(doc, { maxChunks: MAX_CHUNKS });
  if (chunks.length === 0) throw new Error('切分后没有可精读的内容');
  // P3：coarse 兜底片也挂上骨架坐标（按块区间重叠取最合适的节点）——
  // 结构再粗也比没有强：大纲有层级、靶向细纲不缺席，coarse 照常向用户提示精度下降
  if (skeletonChunks.length === 0) chunks = attachCoords(chunks, skeleton);
  const results: (MapResult | null)[] = new Array(chunks.length).fill(null);
  let cursor = 0;
  let done = 0;
  let failed = 0;
  let ok = 0;
  /** 失败原因（只留前几条，报错时原样告诉用户，不吞） */
  const reasons: string[] = [];
  /**
   * 连续超时计数 → 降级成单并发
   * ------------------------------------------------------------
   * 并发的收益来自"服务有余力"，而一片接一片超时恰恰说明它没有。
   * 这时两路并发只是让两片互相排队，两片一起卡到超时 ——
   * 退成一路，至少有一片能先跑完，熔断判断也来得更早。
   */
  let slowHits = 0;
  let degrade = false;

  options.onProgress?.({ phase: 'map', done: 0, total: chunks.length });

  const worker = async (rank: number): Promise<void> => {
    for (;;) {
      if (options.signal?.aborted) throw abortError();
      // 判定为"慢/不通"之后只留 rank 0 继续搬砖，其余退出（cursor 是共享的，不会漏片）
      if (degrade && rank > 0) return;

      const i = cursor;
      cursor += 1;
      if (i >= chunks.length) return;

      try {
        const res = await call(
          config,
          [
            { role: 'system', content: MAP_SYSTEM },
            // M8.3：带上"你在全书的哪一节"；P2：再带上"上一片停在哪儿"
            { role: 'user', content: mapUserPrompt(doc, chunks[i], chunks.length, skeletonChunks[i]?.path, mapCarry(chunks, i)) },
          ],
          { temperature: MAP_TEMPERATURE, signal: options.signal },
        );
        results[i] = parseMapReply(res.raw);
        if (results[i] && skeletonChunks[i]) results[i]!.path = skeletonChunks[i].path;
        if (!results[i]) {
          // 原文留在控制台：字段名不对 / JSON 被截断都靠它定位
          console.warn(`[digest] 第 ${i + 1} 片解析失败，原始返回：`, res.raw.slice(0, 500));
          reasons.push(res.error ?? '模型没有按约定输出摘要/要点（可能是 JSON 被截断或字段不对）');
        }
      } catch (e) {
        if (isAbortError(e)) throw e;
        results[i] = null; // 单片失败：记一笔，继续
        reasons.push(e instanceof Error ? e.message : String(e));
        if (isTimeoutError(e)) {
          slowHits += 1;
          if (slowHits >= 2) degrade = true;
        }
      }

      if (results[i]) {
        ok += 1;
      } else {
        failed += 1;
      }

      done += 1;
      options.onProgress?.({ phase: 'map', done, total: chunks.length });

      // 熔断：一片都没成功却已经连挂 3 片，说明通道/配置有问题，
      // 继续跑下去只是把同样的错误重复几十遍、白烧钱。
      if (ok === 0 && failed >= FAIL_FAST && reasons.length > 0) {
        throw new Error(failMessage(failed, reasons[0], slowHits));
      }
    }
  };

  const workers = Math.max(1, Math.min(options.concurrency ?? READ_CONCURRENCY, chunks.length));
  await Promise.all(Array.from({ length: workers }, (_, rank) => worker(rank)));

  const usable = results.filter((r): r is MapResult => r !== null);
  if (usable.length === 0) {
    // 把第一手错因原样抛给用户：M7.1 首次实测就是因为这里太笼统，
    // 只看到"没有可用结果"，真正的 HTTP 400 被吞掉了。
    const detail = reasons[0]
      ? `原因：${reasons[0]}${slowHits > 0 ? '（已自动降为单并发仍失败）' : ''}`
      : '模型没有返回任何可用的精读结果';
    throw new Error(`${chunks.length} 片全部失败。${detail}`);
  }

  let reduced: ReduceResult | null = null;
  if (usable.length > 1) {
    options.onProgress?.({ phase: 'reduce', done: 0, total: 1 });
    try {
      const res = await call(
        config,
        [
          { role: 'system', content: REDUCE_SYSTEM },
          { role: 'user', content: reduceUserPrompt(doc, usable, skeleton) },
        ],
        { temperature: MAP_TEMPERATURE, signal: options.signal },
      );
      reduced = parseReduceReply(res.raw);
    } catch (e) {
      if (isAbortError(e)) throw e;
      reduced = null;
    }
  }
  if (!reduced) reduced = fallbackReduce(usable);
  options.onProgress?.({ phase: 'reduce', done: 1, total: 1 });

  const digest = assembleDigest({
    doc,
    model: config.model,
    chunks: skeletonChunks.length > 0 ? skeletonChunks : chunks,
    results,
    reduced,
    failedChunks: failed,
    skeleton,
  });
  options.onProgress?.({ phase: 'done', done: chunks.length, total: chunks.length });
  return digest;
}

/** 直通模式：没有档案内容，靠 mode 让上下文组装层整本塞原文 */
export function createFulltextDigest(doc: Doc, model: string): DocDigest {
  return baseDigest(doc, model, {
    mode: 'fulltext',
    progress: { done: 1, total: 1 },
  });
}

export interface AssembleInput {
  doc: Doc;
  model: string;
  chunks: Chunk[];
  results: (MapResult | null)[];
  reduced: ReduceResult;
  failedChunks: number;
  /** M8：本次通读依据的骨架（规则产出或弱通读补全） */
  skeleton?: DocSkeleton | null;
}

/** 把「分片 + 各片精读结果 + 汇总」拼成最终档案（Mock 也复用它，保证两条链路格式一致） */
export function assembleDigest(input: AssembleInput): DocDigest {
  const outline: DigestSection[] = [];

  input.chunks.forEach((chunk, i) => {
    const r = input.results[i];
    if (!r) return; // 失败片不产出 section，数量记在 failedChunks 里

    const node = isSkeletonChunk(chunk) ? chunk : null;
    outline.push({
      title: r.title,
      summary: r.summary,
      fromBlock: chunk.fromBlock,
      toBlock: chunk.toBlock,
      chapter: chunk.chapter,
      // M8.3：把骨架坐标回填到大纲 —— 大纲第一次能渲染出真实层级
      ...(node ? { nodeIndex: node.nodeIndex, level: node.level, path: node.path } : {}),
      keyPoints: r.keyPoints,
      evidence: localizeEvidence(input.doc, r.evidence, `${input.doc.id}#${chunk.fromBlock}`),
      // P0：前向任务标记与 evidence 走同一条 locateQuote 底线
      ...localizeNextHints(input.doc, chunk, r.nextHints),
    });
  });

  // P1：靶向细纲 —— 先落节点一句话，再按最终骨架组织（标题逐字、坐标锚定）
  const skeleton = attachNodeNotes(input.skeleton, input.reduced.nodeNotes);
  const targetedOutline = buildTargetedOutline({
    skeleton,
    outline,
    openPromises: input.reduced.openPromises,
    promisesChecked: input.reduced.promisesChecked,
  });

  return baseDigest(input.doc, input.model, {
    mode: 'digest',
    progress: { done: input.chunks.length, total: input.chunks.length },
    gist: input.reduced.gist,
    outline,
    skeleton,
    themes: input.reduced.themes,
    terms: localizeTerms(input.doc, input.reduced.terms),
    coarse: input.chunks.some((c) => c.coarse),
    failedChunks: input.failedChunks,
    openPromises: input.reduced.openPromises,
    promisesChecked: input.reduced.promisesChecked,
    ...(targetedOutline.length > 0 ? { targetedOutline } : {}),
  });
}

/**
 * ① 抓结构（M8.2）
 * ------------------------------------------------------------
 * 两步：先白拿规则骨架（0 次调用），不够再花 1 次弱通读。
 *
 * 关键的工程性质在 catch 里：**弱通读挂了不抛错、不阻塞**。
 * M7 的病根就是"最脆的环节被重复 N 次且无处可退"；
 * 这里把它压成 1 次，还给了它退路 —— 最坏情况只是"没有骨架"，精读照跑。
 *
 * 返回值带 weakAttempted / fromCache（P3）：切片阶段发现"骨架压不进片数上限"
 * 且弱通读还没试过时，才值得补那一次校验调用；缓存来的骨架不再花这笔钱。
 */
interface SkeletonResolution {
  skeleton: DocSkeleton;
  weakAttempted: boolean;
  /** 骨架来自 M8.4 的缓存复用 */
  fromCache: boolean;
}

async function resolveSkeleton(
  doc: Doc,
  config: LlmConfig,
  call: JsonCaller,
  options: ReadThroughOptions,
): Promise<SkeletonResolution> {
  // M8.4：原文没变 → 直接复用上次骨架，弱通读这次不用再跑了
  if (options.skeleton && options.skeleton.docId === doc.id && options.skeleton.nodes.length > 0) {
    return { skeleton: options.skeleton, weakAttempted: false, fromCache: true };
  }

  const rule = buildSkeleton(doc);
  if (!needsWeakRead(rule)) return { skeleton: rule, weakAttempted: false, fromCache: false };
  if (options.weakRead === false) return { skeleton: rule, weakAttempted: false, fromCache: false };

  return {
    skeleton: await attemptWeakRead(doc, config, call, options, rule),
    weakAttempted: true,
    fromCache: false,
  };
}

/**
 * 弱通读补结构（M8.2 抽出，P3 复用）
 * 失败不抛错、不阻塞：最坏情况只是"没有骨架"，精读照跑。
 */
async function attemptWeakRead(
  doc: Doc,
  config: LlmConfig,
  call: JsonCaller,
  options: ReadThroughOptions,
  rule: DocSkeleton,
): Promise<DocSkeleton> {
  options.onProgress?.({ phase: 'skeleton', done: 0, total: 1 });
  try {
    const res = await call(
      config,
      [
        { role: 'system', content: WEAK_SYSTEM },
        { role: 'user', content: weakUserPrompt(doc, buildSkeletonSample(doc)) },
      ],
      { temperature: WEAK_TEMPERATURE, signal: options.signal },
    );

    const weak = parseWeakReply(doc, res.raw);
    if (weak.length === 0) {
      console.warn('[digest] 弱通读没有给出可用节点，退回规则骨架');
      return { ...rule, weakFailed: true };
    }

    const merged = buildSkeleton(doc, { weak, model: config.model });
    options.onProgress?.({ phase: 'skeleton', done: 1, total: 1 });
    return merged;
  } catch (e) {
    if (isAbortError(e)) throw e;
    return { ...rule, weakFailed: true };
  }
}

/**
 * P2 前情提要：上一片的静态信息（骨架标题 + 结尾原文）。
 * 刻意不依赖前一片的模型结果 —— 并发池里那样做会把管线串行化，
 * 且 prompt 内容会随调度时序漂移（同样的书跑出不一样的提示词）。
 */
function mapCarry(chunks: Chunk[], index: number): MapCarry | undefined {
  if (index <= 0) return undefined;
  const prev = chunks[index - 1];
  const tail = prev.text.replace(/\s+/g, ' ').trim().slice(-120);
  const prevPath = isSkeletonChunk(prev) ? prev.path : undefined;
  const prevTitle = prevPath && prevPath.length > 0 ? prevPath[prevPath.length - 1] : prev.chapter;

  return {
    ...(prevTitle ? { prevTitle } : {}),
    ...(tail ? { prevTail: tail } : {}),
  };
}

/** 汇总阶段失败时的兜底：用各片摘要拼一份，宁可粗糙也不能没有档案 */
export function fallbackReduce(parts: MapResult[]): ReduceResult {
  const gist = parts
    .map((p) => p.summary)
    .filter((s) => s.length > 0)
    .slice(0, 3)
    .join(' ')
    .slice(0, 400);

  // nodeNotes 靠"标题逐字匹配骨架节点"才落得上，兜底阶段没有可靠标题，宁可不写
  const themes = parts.slice(0, 6).map((p) => ({
    title: p.title,
    summary: p.summary.slice(0, 200),
  }));

  const seen = new Set<string>();
  const terms: DigestTermDraft[] = [];
  outer: for (const p of parts) {
    for (const t of p.terms) {
      const key = t.term.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      terms.push(t);
      if (terms.length >= 10) break outer;
    }
  }

  return { gist, themes, terms, nodeNotes: [], openPromises: [], promisesChecked: false };
}

/**
 * 把汇总给的节点一句话挂到骨架上
 * ------------------------------------------------------------
 * 只认**逐字命中**骨架节点标题的条目：模型另起的名字一律丢弃。
 * 这与 evidence 必须逐字抄自原文是同一条纪律 —— 不猜、不映射、不"大概是这个"。
 */
function attachNodeNotes(
  skeleton: DocSkeleton | null | undefined,
  notes: { title: string; note: string }[] | undefined,
): DocSkeleton | null {
  if (!skeleton || !notes || notes.length === 0) return skeleton ?? null;

  const byTitle = new Map(notes.map((n) => [n.title, n.note]));
  let touched = false;

  const nodes = skeleton.nodes.map((node) => {
    const note = byTitle.get(node.title);
    if (!note) return node;
    touched = true;
    return { ...node, note };
  });

  return touched ? { ...skeleton, nodes } : skeleton;
}

/* ------------------------------ 内部工具 ------------------------------ */

function baseDigest(doc: Doc, model: string, patch: Partial<DocDigest>): DocDigest {
  const now = Date.now();
  return {
    docId: doc.id,
    version: DIGEST_PROTOCOL_VERSION,
    model,
    status: 'ready',
    mode: 'digest',
    progress: { done: 0, total: 0 },
    gist: '',
    outline: [],
    skeleton: null,
    themes: [],
    terms: [],
    index: null,
    coarse: false,
    failedChunks: 0,
    openPromises: [],
    fingerprint: fingerprintDoc(doc),
    createdAt: now,
    updatedAt: now,
    ...patch,
  };
}

/** 证据句 → 块号。定位失败的直接丢弃（绝不猜位置，与 M4 同一条底线） */
function localizeEvidence(doc: Doc, quotes: string[], hintBlockId: string): DigestEvidence[] {
  const out: DigestEvidence[] = [];
  for (const quote of quotes) {
    const anchor = locateQuote(doc, quote, hintBlockId);
    if (!anchor) continue;
    if (out.some((e) => e.blockId === anchor.blockId && e.quote === anchor.quote)) continue;
    out.push({ quote: anchor.quote, blockId: anchor.blockId });
  }
  return out;
}

/**
 * 前向任务标记 → 块号（P0）
 * ------------------------------------------------------------
 * anchor 必须真的落在本片区间内：locateQuote 有全书兜底搜索，
 * 命中跨片的说明模型抄的不是本片的许诺，宁丢勿错。
 * 一条都没落上的话连字段都不落档（空数组没有信息量）。
 */
function localizeNextHints(
  doc: Doc,
  chunk: Chunk,
  hints: MapResult['nextHints'] | undefined,
): { nextHints?: DigestNextHint[] } {
  if (!hints || hints.length === 0) return {};

  const out: DigestNextHint[] = [];
  const hintBlockId = `${doc.id}#${chunk.fromBlock}`;
  for (const hint of hints) {
    const anchor = locateQuote(doc, hint.anchor, hintBlockId);
    if (!anchor) continue;
    const block = doc.blocks.find((b) => b.id === anchor.blockId);
    if (!block || block.index < chunk.fromBlock || block.index > chunk.toBlock) continue;
    if (out.some((h) => h.blockId === anchor.blockId && h.claim === hint.claim)) continue;
    out.push({ claim: hint.claim, blockId: anchor.blockId });
  }
  return out.length > 0 ? { nextHints: out } : {};
}

/** 术语 → 出现过的块（检索层加权用；单术语最多记 20 处，避免索引过大） */
function localizeTerms(doc: Doc, terms: DigestTermDraft[]): DigestTerm[] {
  const merged = new Map<string, DigestTerm>();

  for (const t of terms) {
    const key = t.term.toLowerCase();
    const existing = merged.get(key);
    if (existing) {
      if (!existing.gloss && t.gloss) existing.gloss = t.gloss;
      continue;
    }
    merged.set(key, { term: t.term, gloss: t.gloss, blockIds: [] });
  }

  for (const term of merged.values()) {
    for (const block of doc.blocks) {
      if (term.blockIds.length >= 20) break;
      if (block.text.includes(term.term)) term.blockIds.push(block.id);
    }
  }

  return [...merged.values()];
}

function abortError(): Error {
  const err = new Error('已中断');
  err.name = 'AbortError';
  return err;
}

/**
 * 失败文案必须带上"下一步该干什么"
 * ------------------------------------------------------------
 * 只说"超时"时用户无从下手：改地址、换模型、等一等，三种应对完全不同。
 * 所以按首条错因给出对应的建议，让报错本身就是一份操作指引。
 */
function failMessage(failed: number, reason: string, slowHits: number): string {
  const advice = reason.includes('没有任何响应')
    ? '地址或网络不通：到设置里点「测试连接」确认'
    : slowHits > 0
      ? '已自动降为单并发仍然超时：换更快的模型，或先对较短的文档试一次'
      : '到设置里点「测试连接」确认地址、Key 与模型名';
  return `前 ${failed} 片全部失败，已停止。首个错误：${reason}（${advice}）`;
}
