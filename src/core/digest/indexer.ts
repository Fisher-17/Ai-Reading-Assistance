import type { DigestIndex, DigestTerm, Doc, DocDigest } from '../../types';
import { fingerprintDoc } from './fingerprint';

/**
 * 轻量检索（M7.2）
 * ------------------------------------------------------------
 * 为什么不用 embedding？
 *   1. 要额外一个向量模型，Key / 依赖 / 体积都翻倍，课程项目不划算；
 *   2. 检索目标很窄——"用户这句话问的是原文哪几段"，词面重合度就够用；
 *   3. 纯函数、可单测、离线可跑，符合本项目"存档即唯一真源、不引运行时"的调性。
 *
 * 中文怎么切词？
 *   不引入分词库，用 **bigram（二字滑窗）**："信息检索" → 信息 / 息检 / 检索。
 *   好处：无需词表、对未登录词（人名、术语）天然有效；
 *   代价：索引体积约为原文的 2 倍 —— 只放内存，不落盘（见 DocDigest.index）。
 *
 * 打分：IDF 加权的词面重合 + 三个先验（覆盖率 / 长度 / 位置），细节见 retrieve()。
 */
export interface Hit {
  /** 段落下标（= Block.index） */
  blockIndex: number;
  blockId: string;
  score: number;
}

export interface RetrieveOptions {
  /** 返回几条，默认 8 */
  topK?: number;
  /** 焦点位置（用户选中/正在看的段）：附近段落加权，用户眼前的内容更可能是他要问的 */
  hintBlockIndex?: number;
  /** 档案术语表：命中术语的段落加权（把"用户问法"映射回"文档用词"） */
  terms?: DigestTerm[];
}

export const DEFAULT_TOP_K = 8;
/** 出现在超过这个比例的段落里的词，等于没有区分度，建索引时直接丢掉 */
export const STOP_DF_RATIO = 0.6;
/** 术语 / 章节命中给的加分（用于同分时压过其它段落） */
export const TERM_BONUS = 1.2;
export const CHAPTER_BONUS = 1;

/**
 * 切词：英文数字按词，中文按 bigram。
 * 单字（末尾落单的字）也保留 —— 它的 IDF 很低，自然被压下去，不需要额外处理。
 */
export function tokenize(text: string): string[] {
  const out: string[] = [];

  const words = text.toLowerCase().match(/[a-z0-9]+/g);
  if (words) for (const w of words) if (w.length >= 2) out.push(w);

  // 中文去掉一切非汉字，再滑窗取二字组
  const han = text.replace(/[^\u4e00-\u9fff]/g, '');
  for (let i = 0; i < han.length; i += 1) out.push(han.slice(i, i + 2));

  return out;
}

/** 建倒排索引（O(总字数)，4.7 万字毫秒级） */
export function buildIndex(doc: Doc): DigestIndex {
  const docs = doc.blocks.map((b) => ({ blockId: b.id, len: b.text.length, blockIndex: b.index }));

  const raw: Record<string, number[]> = {};
  doc.blocks.forEach((block, i) => {
    for (const term of tokenize(block.text)) {
      const list = raw[term];
      if (list) list.push(i);
      else raw[term] = [i];
    }
  });

  // 去掉"到处都是"的词：既省内存，也避免检索时被无意义的高频词刷榜
  const keepThreshold = docs.length >= 20 ? docs.length * STOP_DF_RATIO : Infinity;

  const postings: Record<string, number[]> = {};
  const df: Record<string, number> = {};
  for (const [term, list] of Object.entries(raw)) {
    const unique = new Set(list);
    if (unique.size > keepThreshold) continue;
    postings[term] = [...unique].sort((a, b) => a - b);
    df[term] = unique.size;
  }

  return { docs, postings, df };
}

/**
 * 检索：IDF 加权 + 三个先验
 * ------------------------------------------------------------
 * · 覆盖率：只靠一个高频词命中不能上榜（"的、我们"这类），命中词占比越高分越高；
 * · 长度：同样命中数下，短段落更"精确"，长段落被轻微压低；
 * · 位置：靠近用户焦点（选区）的段落加权 —— 这解决了"同名句子消歧"的一半问题。
 */
export function retrieve(
  doc: Doc,
  index: DigestIndex,
  query: string,
  options: RetrieveOptions = {},
): Hit[] {
  const topK = options.topK ?? DEFAULT_TOP_K;
  const tokens = new Set(tokenize(query));
  if (tokens.size === 0 || index.docs.length === 0) return [];

  const total = index.docs.length;
  const scores = new Map<number, number>();
  let matched = 0;

  for (const term of tokens) {
    const list = index.postings[term];
    if (!list) continue;
    matched += 1;
    const idf = Math.log(1 + total / (index.df[term] ?? 1));
    // postings 去重过，这里每个段落每次命中只加一次 idf；重复词由"多词命中"体现
    for (const pos of list) scores.set(pos, (scores.get(pos) ?? 0) + idf);
  }

  const coverage = 0.4 + 0.6 * (matched / tokens.size); // 最低 0.4，不至于一票否决

  const posByBlockIndex = new Map<number, number>();
  index.docs.forEach((d, i) => posByBlockIndex.set(d.blockIndex, i));
  const posById = new Map<string, number>();
  index.docs.forEach((d, i) => posById.set(d.blockId, i));

  // 章节名被问到 → 整章加权
  const chapterBoost = new Map<number, number>();
  for (const block of doc.blocks) {
    if (!block.chapter || !query.includes(block.chapter)) continue;
    const pos = posById.get(block.id);
    if (pos !== undefined) chapterBoost.set(pos, CHAPTER_BONUS);
  }

  // 术语被问到 → 该术语出现过的段落加权（"锚点"这类词用户会用自己的说法问）
  const termBoost = new Map<number, number>();
  for (const term of options.terms ?? []) {
    if (!term.term || !query.includes(term.term)) continue;
    for (const id of term.blockIds) {
      const pos = posById.get(id);
      if (pos !== undefined) termBoost.set(pos, (termBoost.get(pos) ?? 0) + TERM_BONUS);
    }
  }

  // 候选 = 词面命中的段 ∪ 章节命中的段 ∪ 术语命中的段。
  // 章节名通常**不在正文里**（它是导入时读到的标题），
  // 所以只看词面命中的话，"第3章讲了什么"会一条都找不到 —— 必须让章节自己能上榜。
  const positions = new Set<number>([
    ...scores.keys(),
    ...chapterBoost.keys(),
    ...termBoost.keys(),
  ]);
  if (positions.size === 0) return [];

  const hint = options.hintBlockIndex;
  const hits: Hit[] = [];

  for (const pos of positions) {
    const raw = scores.get(pos) ?? 0;
    const info = index.docs[pos];
    let score = raw * coverage * (1 / (1 + info.len / 2000));
    if (hint !== undefined) {
      const distance = Math.abs(info.blockIndex - hint);
      score *= 1 + 0.15 * Math.max(0, 1 - distance / 200);
    }
    score += chapterBoost.get(pos) ?? 0;
    score += termBoost.get(pos) ?? 0;

    hits.push({ blockIndex: info.blockIndex, blockId: info.blockId, score });
  }

  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, topK);
}

/**
 * 索引缓存：索引只放内存，但**不该每次提问都重建**。
 * 以原文指纹为失效判据 —— 原文一改（段数 / 字数 / 首尾变化）就自动重建。
 */
const cache = new Map<string, { fp: string; index: DigestIndex }>();

export function ensureIndex(doc: Doc, digest?: DocDigest | null): DigestIndex | null {
  if (doc.blocks.length === 0) return null;

  const fp = digest?.fingerprint ?? fingerprintDoc(doc);
  const hit = cache.get(doc.id);
  if (hit && hit.fp === fp) return hit.index;

  const index = buildIndex(doc);
  cache.set(doc.id, { fp, index });
  return index;
}

/** 自测 / 删除文档时用 */
export function clearIndexCache(docId?: string): void {
  if (docId) cache.delete(docId);
  else cache.clear();
}
