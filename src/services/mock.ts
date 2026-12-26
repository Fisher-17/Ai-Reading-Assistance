import type { ChatPayload, StreamHandlers } from './llm';
import type { Doc, DocDigest, DocSkeleton } from '../types';
import { chunkDoc, totalChars, type Chunk } from '../core/digest/chunk';
import { SKELETON_VERSION, buildSkeleton } from '../core/digest/skeleton';
import type { MapResult } from '../core/digest/prompt';
import {
  FULLTEXT_LIMIT,
  MAX_CHUNKS,
  assembleDigest,
  createFulltextDigest,
  fallbackReduce,
  type ReadProgress,
} from './readThrough';

/**
 * 演示模式（Mock）
 * ------------------------------------------------------------
 * 为什么要专门写它？
 * 课程答辩现场可能没网、没额度、Key 过期。有了它，整条链路（输入 → 流式气泡 → AI 反向标注）
 * 全部可演示，不会因为外部服务挂掉而"当场社死"。
 *
 * 它刻意模仿真实流式：逐字吐出、输出与真实模型**同格式的 JSON**、响应 abort。
 * 引用片段直接从上下文里抽，保证 locateQuote() 一定命中 → 演示时一定看得到 AI 高亮。
 */
export async function streamMock(
  messages: ChatPayload[],
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  const question = lastUser.split('【我的问题】').pop()?.trim() ?? lastUser.trim();
  const context = /【原文上下文】\n([\s\S]*?)\n\n【我的问题】/.exec(lastUser)?.[1] ?? '';

  // M7.3：演示模式也走协议 v2 —— 正文带 [n]、citations 带 blockHint，
  // 否则演示时看到的"高亮 + 角标"和真实模型不一致，等于没演示到。
  const picks = pickQuotes(context);
  const marks = picks.map((_, i) => `[${i + 1}]`).join('');

  const payload = {
    answer: [
      '【演示模式 · 离线假回答】',
      '',
      `你的问题：${trim(question, 60)}`,
      picks.length
        ? `我已把 ${picks.length} 处原文标为这次回答的依据${marks}（右侧会看到 AI 颜色的高亮，点角标可跳到这条回答）。`
        : '这次没有读到原文片段：先在右栏导入文本并让 AI 通读全文，或选中一段文字再提问，我就能把依据标出来。',
      '',
      '接入真实模型后，同样的流程会由模型给出回答与引用。',
    ].join('\n'),
    citations: picks.map((p, i) => ({
      id: i + 1,
      quote: p.quote,
      blockHint: p.blockHint,
      note: i === 0 ? '演示：这是回答的主要依据' : '演示：补充依据',
      intent: 'evidence' as const,
    })),
  };

  const reply = JSON.stringify(payload);

  try {
    let full = '';
    for (const ch of reply) {
      if (signal?.aborted) break;
      await sleep(12);
      full += ch;
      handlers.onDelta(ch);
    }
    handlers.onDone(full);
  } catch (e) {
    handlers.onError(e instanceof Error ? e : new Error(String(e)));
  }
}

/**
 * 演示模式：通读全文
 * ------------------------------------------------------------
 * 断网 / 没 Key / 答辩现场，点「让 AI 通读全文」也必须能走完整个流程：
 * 进度条照走、档案照建、大纲照出。
 *
 * 做法：不调模型，直接把每片的第一句当摘要与证据 ——
 * 走的是和生产完全相同的 assembleDigest()，所以格式、定位、落盘都一致。
 */
export async function readThroughMock(
  doc: Doc,
  options: { signal?: AbortSignal; onProgress?: (p: ReadProgress) => void } = {},
): Promise<DocDigest> {
  const total = totalChars(doc);
  if (total === 0) throw new Error('这篇原文是空的，没有可通读的内容');

  // 短文档连"假装读"都不用：直接走直通模式
  if (total <= FULLTEXT_LIMIT) {
    options.onProgress?.({ phase: 'done', done: 1, total: 1 });
    return createFulltextDigest(doc, 'mock（演示模式）');
  }

  const chunks = chunkDoc(doc, { maxChunks: MAX_CHUNKS });
  const results: (MapResult | null)[] = [];

  for (let i = 0; i < chunks.length; i += 1) {
    if (options.signal?.aborted) {
      const err = new Error('已中断');
      err.name = 'AbortError';
      throw err;
    }
    await sleep(120); // 让进度条肉眼可见地走起来
    results.push(fakeMapResult(chunks[i]));
    options.onProgress?.({ phase: 'map', done: i + 1, total: chunks.length });
  }

  const usable = results.filter((r): r is MapResult => r !== null);
  options.onProgress?.({ phase: 'reduce', done: 1, total: 1 });

  return assembleDigest({
    doc,
    model: 'mock（演示模式）',
    chunks,
    results,
    reduced: fallbackReduce(usable),
    failedChunks: 0,
    skeleton: mockSkeleton(doc),
  });
}

/**
 * 演示模式的假骨架
 * ------------------------------------------------------------
 * 先走真实的规则骨架（M8.1 是纯函数，断网也能跑）；
 * 一本没标题的演示文本会一点结构都没有，那就按片造几个假节点 ——
 * 目的是让大纲面板在演示时**有层级可看**，格式与真骨架完全一致。
 */
export function mockSkeleton(doc: Doc): DocSkeleton {
  const rule = buildSkeleton(doc);
  if (rule.nodes.length >= 2) return rule;

  const nodes = chunkDoc(doc, { maxChunks: 8 }).map((c) => {
    const title = c.text.slice(0, 12).trim() || `第 ${c.index + 1} 节`;
    return { title, level: 1, fromBlock: c.fromBlock, toBlock: c.toBlock, path: [title] };
  });

  return {
    docId: doc.id,
    source: 'weak',
    version: SKELETON_VERSION,
    nodes,
    model: 'mock（演示模式）',
    createdAt: Date.now(),
  };
}

/** 假精读结果：拿片里的第一句当摘要与证据（一定是原文子串，locate 必中） */
function fakeMapResult(chunk: Chunk): MapResult {
  const sentences = chunk.text
    .split(/(?<=[。！？；])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8);

  const first = sentences[0] ?? chunk.text.trim().slice(0, 60);

  return {
    title: chunk.chapter ?? `第 ${chunk.index + 1} 片`,
    summary: `（演示模式）${first.slice(0, 100)}`,
    keyPoints: sentences.slice(0, 2).map((s) => s.slice(0, 60)),
    terms: [],
    evidence: first.length >= 8 ? [first.slice(0, 60)] : [],
  };
}

/**
 * 从上下文里挑 1~2 句真实原文作为引用
 * ------------------------------------------------------------
 * M7.2 起上下文里每一行都带 [#n] 块号，档案层还有"主旨/主题/术语"这些说明行。
 * 所以优先**只认原文行**（以 [#n] 开头），把块号和大纲行挡在门外 ——
 * 否则演示模式会把 "[#57] 原文…" 整个当成引用去 locate，一条高亮都落不上。
 */
/**
 * 从上下文里挑 1~2 句真实原文作为引用，并记住它出自哪个块
 * ------------------------------------------------------------
 * M7.2 起上下文里每一行都带 [#n] 块号 → 顺手把它记作 blockHint，
 * 演示模式下定位就和生产链路一样"先在 hint 段里找"，落点必中。
 * M7.3 起同时挡住档案层的说明行（主旨/主题/大纲）——
 * 否则演示模式会把 "[#57] 原文…" 整个当引用去 locate，一条高亮都落不上。
 */
function pickQuotes(context: string): { quote: string; blockHint?: number }[] {
  const raw = context.split('\n');

  // 只认"带块号的原文行"：档案层的说明行一条都不许进来
  const numbered: { quote: string; blockHint: number }[] = [];
  for (const line of raw) {
    const m = /^>>>?\s*\[#(\d+)\]\s*(.*)$/.exec(line) ?? /^\[#(\d+)\]\s*(.*)$/.exec(line);
    if (!m) continue;
    const text = m[2].trim();
    if (text) numbered.push({ quote: text, blockHint: Number(m[1]) });
  }

  const fallback =
    numbered.length > 0
      ? []
      : // 老格式（无块号）的兜底：去掉列表符号与批注尾巴
        raw
          .map((l) =>
            l
              .replace(/^>>>\s*/, '')
              .replace(/^[-•]\s*/, '')
              .replace(/（我的批注：[^）]*）/g, '')
              .trim(),
          )
          .filter((l) => l.length > 0 && !l.startsWith('《') && !l.startsWith('我选中的句子'))
          .map((quote): { quote: string; blockHint?: number } => ({ quote }));

  const out: { quote: string; blockHint?: number }[] = [];
  for (const item of numbered.length > 0 ? numbered : fallback) {
    const sentence = pickSentence(item.quote);
    if (!sentence || out.some((o) => o.quote === sentence)) continue;
    out.push({ quote: sentence, blockHint: item.blockHint });
    if (out.length >= 2) break;
  }
  return out;
}

/** 取一句话（优先按句末标点切，实在没有就截 30 字） */
function pickSentence(text: string): string {
  const parts = text.split(/(?<=[。！？；])/).filter((s) => s.trim().length >= 8);
  const first = parts[0]?.trim();
  if (first) return first;
  return text.trim().slice(0, 30);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function trim(text: string, max: number) {
  const t = text.trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}
