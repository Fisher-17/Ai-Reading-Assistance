import type { Doc, DocSkeleton } from '../../types';
import type { Chunk } from './chunk';

/**
 * 通读协议（两阶段）
 * ------------------------------------------------------------
 * 为什么要分 Map / Reduce 两次 prompt，而不是一个超长 prompt 搞定？
 *   1. 长文一次塞不下；
 *   2. 逐片精读的任务很单纯（"这段讲了什么 + 抄一句证据"），小模型也能干好；
 *   3. 汇总阶段只读摘要，token 可控，且能产出真正跨章节的主题。
 *
 * 与 M4 的 AI 标注协议一脉相承：**模型只输出内容，位置由前端算**。
 * 所以这里刻意不让模型输出 blockId / 字符偏移，它给不出来，给了也一定是错的。
 */
/**
 * M8.3：大纲带层级 → 2；
 * P0/P1：精读带 nextHints、汇总带 openPromises 核销、档案带靶向细纲 → 3。
 * （新字段均可选，旧档案仍能读；升版只是让旧档案在下次通读时自然重建、补齐新字段）
 */
export const DIGEST_PROTOCOL_VERSION = 3;

export interface DigestTermDraft {
  term: string;
  gloss: string;
}

/** 单片的精读结果 */
export interface MapResult {
  title: string;
  summary: string;
  keyPoints: string[];
  terms: DigestTermDraft[];
  /** 逐字抄自本片的证据句（后续由 locateQuote 落成块号） */
  evidence: string[];
  /**
   * P0 前向任务标记：作者在本片明确许诺的行文安排（"下文将…""接下来讨论…"）。
   * anchor 必须逐字抄自本片，落位校验与 evidence 走同一条 locateQuote 底线。
   */
  nextHints?: { claim: string; anchor: string }[];
  /**
   * M8.3：本片在骨架中的路径（由前端按骨架算出，不是模型给的）。
   * 有它，Reduce 才知道谁是谁的上级。
   */
  path?: string[];
}

/** 汇总阶段的结果 */
export interface ReduceResult {
  gist: string;
  themes: { title: string; summary: string }[];
  terms: DigestTermDraft[];
  /** M8.3：按骨架节点给出的一句话（标题由前端回查节点，不采信新起的名字） */
  nodeNotes: { title: string; note: string }[];
  /** P0：后文没有兑现的前向任务标记（兑现掉的已核销，不进清单） */
  openPromises: { claim: string; note: string }[];
  /**
   * P1：汇总阶段是否真的核销过许诺。
   * 模型按协议输出了 openPromises 字段（哪怕空数组）= 核销过；
   * 兜底汇总没见过任何许诺 = false，下游不许把"空清单"当成"全兑现"。
   */
  promisesChecked: boolean;
}

export const MAP_SYSTEM = `你在为一次长文阅读做「逐片精读」。用户会给你一本书的第 N 片内容（可能带章节名）。
只输出一个 JSON 对象，不要输出 JSON 之外的任何文字，不要用代码块包裹：

{
  "title": "这片的小标题，不超过 12 字",
  "summary": "3~5 句摘要，说清这片讲了什么",
  "keyPoints": ["要点，最多 5 条，每条一句话"],
  "terms": [ { "term": "术语/人名/概念", "gloss": "一句话解释" } ],
  "evidence": ["逐字抄自本片的关键句，8~60 字"],
  "nextHints": [ { "claim": "作者许诺下文要做什么，一句话转述", "anchor": "本片里承载这个许诺的原句，逐字抄" } ]
}

严格规则：
1. evidence 必须是本片里真实出现、逐字一致、不跨段的连续片段；禁止改写、禁止概括、禁止自己造句。抄不出来就留空数组。
2. nextHints 只收作者**明确写出**的行文安排（"下文将…""接下来讨论…""第X章会…"）；anchor 必须逐字抄自本片、不跨段；最多 3 条。作者没有许诺就留空数组，**禁止替作者安排后文**。
3. terms 只收真正重要的概念，最多 5 条；普通词汇不要收。
4. 若开头给出「上一片结尾」，把它当衔接参照：不要复述上一片的内容，本片 summary 只讲本片。
5. 不确定的地方就少写，绝不编造原文里没有的内容。
6. 只输出 JSON。`;

export const REDUCE_SYSTEM = `你在为一次长文阅读做「全书汇总」。用户会给你这本书的**结构骨架**和每一片的标题、摘要与要点。
只输出一个 JSON 对象，不要输出 JSON 之外的任何文字，不要用代码块包裹：

{
  "gist": "全书主旨，一段话，不超过 200 字",
  "themes": [ { "title": "主题名", "summary": "这个主题讲了什么（可跨章节）" } ],
  "terms": [ { "term": "全书核心术语", "gloss": "一句话解释" } ],
  "nodeNotes": [ { "title": "骨架里某个节点的标题，逐字抄", "note": "这个节点在全书里承担什么，一句话" } ],
  "openPromises": [ { "claim": "某片许诺的事情，逐字抄自给出的任务标记", "note": "后文兑现到什么程度/还没兑现，一句话" } ]
}

严格规则：
1. themes 给 3~6 条，按重要性排序，不要按章节顺序机械罗列。
2. terms 最多 10 条，只收贯穿全书的概念。
3. nodeNotes 的 title **必须逐字抄自给出的骨架**，不要改写、不要自己起名；抄不准就不写这条。
4. 只依据给出的摘要归纳，不要引入外部知识。
5. 各片若带「前文许诺」，themes 与 gist 必须回应这些许诺指向的内容；对照后文各片摘要，**没被兑现的许诺**逐条写进 openPromises（claim 逐字抄，note 说明缺什么），全部兑现了就留空数组。
6. 只输出 JSON。`;

/**
 * P2 前情提要（方案第 2 步「每块建立局部上下文」的折中落点）
 * ------------------------------------------------------------
 * 全部来自切片本身的静态信息（前一片的骨架标题 + 结尾原文），
 * **不依赖前一片的模型结果** —— 否则并发池里片 i 要等片 i-1，整条管线串行化。
 * 代价是"滞后一位"变成"参照上一片原文"：衔接信息是原文，不是压缩摘要，
 * 但换来确定性（prompt 内容不随调度时序变化）与零额外调用。
 */
export interface MapCarry {
  /** 上一片的骨架节点标题（末级）或章节名 */
  prevTitle?: string;
  /** 上一片结尾的原文（≤120 字） */
  prevTail?: string;
}

/**
 * 单片精读的 user 消息
 *
 * M8.3 的关键改动：把"你在全书的哪一节"写进去。
 * M7 的模型只有局部视野，于是 29 个片标题各起各的、粒度漂移
 * （有的写"概念界定"、有的写"作者的童年"）。有了统一坐标，
 * 每片第一次知道自己在全书的什么位置。
 * P2：再给"上一片停在哪儿"，治跨片指代与开头突兀。
 */
export function mapUserPrompt(
  doc: Doc,
  chunk: Chunk,
  total: number,
  path?: string[],
  carry?: MapCarry,
): string {
  const chapter = chunk.chapter ? `（章节：${chunk.chapter}）` : '';
  const where = path && path.length > 0 ? `你在全书的位置：${path.join(' > ')}。` : '';

  let carryLine = '';
  if (carry && (carry.prevTitle || carry.prevTail)) {
    const who = carry.prevTitle ? `上一片「${carry.prevTitle}」` : '上一片';
    carryLine = carry.prevTail
      ? `${who}的结尾是：「${carry.prevTail}」。`
      : `${who}刚刚讲完。`;
  }

  return [
    `《${doc.title}》共 ${total} 片，这是第 ${chunk.index + 1} 片${chapter}。`,
    ...(where ? [where] : []),
    ...(carryLine ? [carryLine] : []),
    '',
    chunk.text,
  ].join('\n');
}

/** 汇总阶段的 user 消息：只喂摘要，不喂原文（骨架可以喂，它是结构不是正文） */
export function reduceUserPrompt(
  doc: Doc,
  parts: MapResult[],
  skeleton?: DocSkeleton | null,
): string {
  const lines: string[] = [`《${doc.title}》，共 ${parts.length} 片。`, ''];

  if (skeleton && skeleton.nodes.length > 0) {
    lines.push('结构骨架（缩进表示层级）：');
    for (const node of skeleton.nodes.slice(0, 60)) {
      lines.push(`${'  '.repeat(Math.max(0, node.level - 1))}- ${node.title}`);
    }
    lines.push('');
  }

  parts.forEach((p, i) => {
    const where = p.path && p.path.length > 0 ? `（位置：${p.path.join(' > ')}）` : '';
    lines.push(`第 ${i + 1} 片 · ${p.title}${where}`);
    if (p.summary) lines.push(`摘要：${p.summary}`);
    if (p.keyPoints.length > 0) lines.push(`要点：${p.keyPoints.join('；')}`);
    // P0：前文许诺必须进汇总视野，Reduce 才有机会核销它们
    if (p.nextHints && p.nextHints.length > 0) {
      lines.push(`前文许诺：${p.nextHints.map((h) => h.claim).join('；')}`);
    }
    lines.push('');
  });
  return lines.join('\n').trim();
}

/** 解析单片精读结果；连摘要和要点都没给就算失败 */
export function parseMapReply(raw: string): MapResult | null {
  const json = extractJson(raw);
  if (!json) return null;

  const result: MapResult = {
    title: str(json.title, 24) || '未命名片段',
    summary: str(json.summary, 500),
    keyPoints: strArray(json.keyPoints, 5, 100),
    terms: termArray(json.terms, 5),
    evidence: strArray(json.evidence, 3, 120),
    // P0：claim 与 anchor 缺一不可 —— 缺 anchor 的许诺无法定位，进不了管线
    nextHints: hintArray(json.nextHints, 3),
  };

  if (!result.summary && result.keyPoints.length === 0 && result.evidence.length === 0) return null;
  return result;
}

/** 解析汇总结果；主旨和主题都空就算失败（调用方会退化成"用各片摘要拼一份"） */
export function parseReduceReply(raw: string): ReduceResult | null {
  const json = extractJson(raw);
  if (!json) return null;

  const themes = objArray(json.themes, 8)
    .map((t) => ({ title: str(t.title, 30), summary: str(t.summary, 300) }))
    .filter((t) => t.title.length > 0);

  const nodeNotes = objArray(json.nodeNotes, 40)
    .map((t) => ({ title: str(t.title, 40), note: str(t.note, 200) }))
    .filter((t) => t.title.length > 0 && t.note.length > 0);

  const openPromises = objArray(json.openPromises, 10)
    .map((t) => ({ claim: str(t.claim, 120), note: str(t.note, 200) }))
    .filter((t) => t.claim.length > 0 && t.note.length > 0);

  const result: ReduceResult = {
    gist: str(json.gist, 500),
    themes,
    terms: termArray(json.terms, 10),
    nodeNotes,
    openPromises,
    // 模型回没回 openPromises 字段（哪怕空数组）就是"核销过没有"的一手证据
    promisesChecked: Array.isArray(json.openPromises),
  };

  if (!result.gist && result.themes.length === 0) return null;
  return result;
}

/* ------------------------------ 解析工具 ------------------------------ */

/** 从脏输出里捞出第一个完整 JSON 对象（模型常加寒暄或代码块） */
export function extractJson(raw: string): Record<string, unknown> | null {
  const text = raw.trim();
  if (!text) return null;

  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;

  try {
    const value: unknown = JSON.parse(text.slice(start, end + 1));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

function str(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, max);
}

function strArray(value: unknown, limit: number, maxLen: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim().slice(0, maxLen))
    .filter((v) => v.length > 0)
    .slice(0, limit);
}

function objArray(value: unknown, limit: number): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v))
    .slice(0, limit);
}

function termArray(value: unknown, limit: number): DigestTermDraft[] {
  return objArray(value, limit)
    .map((t) => ({ term: str(t.term, 30), gloss: str(t.gloss, 120) }))
    .filter((t) => t.term.length > 0);
}

/** 前向任务标记：claim（转述）与 anchor（逐字引文）缺一即丢 */
function hintArray(value: unknown, limit: number): { claim: string; anchor: string }[] {
  return objArray(value, limit)
    .map((t) => ({ claim: str(t.claim, 120), anchor: str(t.anchor, 160) }))
    .filter((t) => t.claim.length > 0 && t.anchor.length > 0);
}
