import type { Doc, DocSkeleton, SkeletonSource, TocNode } from '../../types';

/**
 * 骨架抽取（M8.1 · 规则层，0 次模型调用）
 * ------------------------------------------------------------
 * 为什么要先把"结构"单独抽出来？
 *   M7 的大纲是**切片的镜像**：`assembleDigest()` 里一节 = 一片，
 *   而片的边界是 2400 字预算算出来的 —— 大纲回答的是"我切了几刀"，
 *   不是"这本书分几部分"。骨架让结构先于切片存在、由文本自身决定。
 *
 * 三个来源，按可信度从高到低（能用 0 次调用拿到的，绝不花 token）：
 *   S1 导入期目录  `Block.chapter`（EPUB heading / PDF 书签）→ level 1 框架
 *   S2 规则启发式  `detectHeadings()`：编号 / Markdown # / 短行形态
 *   S3 弱通读      1 次模型调用（M8.2，由调用方通过 options.weak 传入）
 *
 * 两条铁律：
 *   1. **位置永远由前端算**：弱通读给的节点必须过"位置双签"才被采信，
 *      这里只接收已校验的节点；
 *   2. **骨架必须能自证**：`validateSkeleton()` 会修重叠、补空洞、压层级，
 *      修不了的就丢 —— 因为骨架要拿去切片，一个错位节点会让后面所有片的归属全错。
 */
export const SKELETON_VERSION = 1;
/** 层级上限：实测小模型爱编 5~7 层，一律压到 3 层 */
export const MAX_SKELETON_LEVEL = 3;
/** 形态类标题的长度上限（超过就当正文） */
export const HEADING_MAX_LEN = 30;
/** 硬上限：连编号类标题也不能超过这个长度 */
export const HEADING_HARD_MAX_LEN = 40;
/** 少于这么多节点，或全是 level 1，就认为"骨架不足"，需要弱通读补全 */
export const SKELETON_MIN_NODES = 3;
/** 纯规则产出的骨架记这个模型名 */
export const RULE_MODEL = 'rule';

export interface HeadingHit {
  blockIndex: number;
  title: string;
  level: number;
}

/** 标题的识别依据：排查"为什么这段被当成标题"时看它 */
export type HeadingKind = 'markdown' | 'chapter' | 'section' | 'number' | 'cjk' | 'letter' | 'shape';

export interface HeadingMatch {
  title: string;
  /** 0 = 形态类，层级待定（由 detectHeadings 参照上一个标题推定） */
  level: number;
  kind: HeadingKind;
}

/* ------------------------------ 识别规则 ------------------------------ */

const RE_MARKDOWN = /^(#{1,6})[ \t]*(.+)$/;
const RE_CHAPTER = /^第[ \t]*[0-9０-９一二三四五六七八九十百千]+[ \t]*[章篇部编卷]/;
const RE_SECTION = /^第[ \t]*[0-9０-９一二三四五六七八九十百千]+[ \t]*节/;
const RE_NUMBER = /^(\d{1,3}(?:[.．]\d{1,3}){0,2})[.、． \t　][ \t]*(\S.*)$/;
const RE_CJK_NUM = /^(?:[（(][一二三四五六七八九十]+[）)]|[一二三四五六七八九十]+[、.．])[ \t]*\S/;
const RE_LETTER = /^[（(]?[A-Za-z][）)、.．][ \t]*\S/;
/** 以这些字符结尾的一定是正文，不是标题 */
const TAIL_PUNCT = '。！？；：，、…,.!?;:）)】」』》';
/** "2023年"这类数字开头的正文，不能当成编号标题 */
const RE_YEAR = /^(?:19|20)\d{2}[ \t]*[年月日号]/;

/**
 * 判断一段文字是不是标题行
 *
 * 顺序就是优先级：先排掉明显不是的（页码 / 句号结尾 / 年份），
 * 再按"有没有明确编号"给层级，最后才轮到最不可靠的形态特征。
 */
export function detectHeading(text: string): HeadingMatch | null {
  const raw = (text ?? '').trim();
  if (!raw) return null;
  if (raw.length > HEADING_HARD_MAX_LEN) return null;
  if (/^\d+$/.test(raw)) return null; // 纯数字：PDF 里八成是页码
  if (RE_YEAR.test(raw)) return null;
  if (TAIL_PUNCT.includes(raw[raw.length - 1])) return null; // 收尾带标点 = 正文

  const md = raw.match(RE_MARKDOWN);
  if (md && md[2].trim()) {
    return { title: md[2].trim(), level: Math.min(md[1].length, MAX_SKELETON_LEVEL), kind: 'markdown' };
  }

  if (RE_CHAPTER.test(raw)) return { title: raw, level: 1, kind: 'chapter' };
  if (RE_SECTION.test(raw)) return { title: raw, level: 2, kind: 'section' };

  const num = raw.match(RE_NUMBER);
  if (num && !/^[年月日号页]/.test(num[2])) {
    const depth = num[1].split(/[.．]/).length;
    return { title: raw, level: Math.min(depth, MAX_SKELETON_LEVEL), kind: 'number' };
  }

  if (RE_CJK_NUM.test(raw)) return { title: raw, level: 2, kind: 'cjk' };
  if (RE_LETTER.test(raw)) return { title: raw, level: 3, kind: 'letter' };

  // 形态类：短、不带句末标点、无编号。层级不由自己说了算，交给 detectHeadings 参照上文推定。
  if (raw.length <= HEADING_MAX_LEN) return { title: raw, level: 0, kind: 'shape' };
  return null;
}

/**
 * 扫全文找标题
 *
 * 形态类标题（level 0）的层级 = 上一个标题的层级 + 1。
 * 这条经验规则来自真实排版：小节标题通常紧接着它所属的章/节出现，
 * 且大多没有编号 —— 没有这条，无编号的小节会全部平铺成 level 1。
 */
export function detectHeadings(doc: Doc): HeadingHit[] {
  const out: HeadingHit[] = [];
  let prevLevel = 0;

  for (const block of doc.blocks) {
    const hit = detectHeading(block.text);
    if (!hit) continue;
    const level = hit.level > 0 ? hit.level : Math.min(prevLevel + 1, MAX_SKELETON_LEVEL);
    out.push({ blockIndex: block.index, title: hit.title, level });
    prevLevel = level;
  }

  return out;
}

/* ------------------------------ 来源转换 ------------------------------ */

/** S1：导入期目录（`Block.chapter`）—— 连续同名的段合成一个 level 1 节点 */
export function chaptersToNodes(doc: Doc): TocNode[] {
  const out: TocNode[] = [];
  let cur: TocNode | null = null;

  for (const block of doc.blocks) {
    const name = block.chapter?.trim();
    if (!name) continue;

    if (cur && cur.title === name) {
      cur.toBlock = block.index;
      continue;
    }
    cur = { title: name, level: 1, fromBlock: block.index, toBlock: block.index, path: [name] };
    out.push(cur);
  }

  return out;
}

/** S2：规则识别出的标题行 —— 每个标题一个节点，区间先等于自己这一段 */
export function headingsToNodes(doc: Doc): TocNode[] {
  return detectHeadings(doc).map((h) => ({
    title: h.title,
    level: h.level,
    fromBlock: h.blockIndex,
    toBlock: h.blockIndex,
    path: [h.title],
  }));
}

/* ------------------------------ 构建与校验 ------------------------------ */

export interface BuildSkeletonOptions {
  /** S3 弱通读产出的节点（M8.2）；必须已过「位置双签」校验 */
  weak?: TocNode[];
  /** 模型名：规则产出留空即记 'rule' */
  model?: string;
}

/**
 * 三源合并 → 校验 → 骨架
 *
 * 合并策略只有一条：**同起点同层级时保留先来的**，而先来的永远是 S1/S2。
 * 这样弱通读（S3）只能补空，永远改不掉目录和编号已经说清楚的结构 ——
 * D1「能用 0 次调用拿到的不花 token」在数据层面落实。
 */
export function buildSkeleton(doc: Doc, options: BuildSkeletonOptions = {}): DocSkeleton {
  const chapterNodes = chaptersToNodes(doc);
  const headingNodes = headingsToNodes(doc);
  const base = [...chapterNodes, ...headingNodes];
  const weak = options.weak ?? [];

  const nodes = validateSkeleton([...base, ...weak], doc.blocks.length);

  let source: SkeletonSource = 'heuristic';
  if (weak.length > 0 && base.length > 0) source = 'hybrid';
  else if (weak.length > 0) source = 'weak';
  else if (chapterNodes.length > 0) source = 'toc';

  return {
    docId: doc.id,
    source,
    version: SKELETON_VERSION,
    nodes,
    model: options.model ?? RULE_MODEL,
    createdAt: Date.now(),
  };
}

/**
 * 骨架校验 + 补全：过不了自证的节点一律丢弃
 * ------------------------------------------------------------
 * 五件事，顺序不能换：
 *   1. 清洗：去空、裁区间、**只按起点排序**（稳定排序 → 同起点保持输入顺序）；
 *   2. 同起点只留**输入顺序里靠前的那个** —— 也就是 S1/S2 优先于 S3。
 *      只按起点排序很关键：若再按层级排，弱通读给的 level 1 会挤掉同段的
 *      真实小节标题，正好违背"弱通读只能补空、改不掉已有结构"；
 *   3. 层级不跳级（1 → 3 会压成 1 → 2），并压到上限 3 层；
 *   4. 收尾：遇到第一个"同级或更高层"的节点就结束 → **全书无空洞**；
 *   5. 拼路径：按层级栈拼出 `["第3章","3.2 论证结构"]`。
 */
export function validateSkeleton(nodes: TocNode[], blockCount: number): TocNode[] {
  const last = blockCount - 1;
  if (last < 0) return [];

  const cleaned = nodes
    .filter((n) => !!n && typeof n.title === 'string' && Number.isFinite(n.fromBlock))
    .map((n) => ({
      title: n.title.trim(),
      level: clampLevel(n.level),
      fromBlock: Math.max(0, Math.floor(n.fromBlock)),
      toBlock: last,
      path: [] as string[],
    }))
    .filter((n) => n.title.length > 0 && n.fromBlock <= last)
    // 只按起点排：稳定排序让同起点的节点保持"谁先传进来谁在前面"，
    // 于是 S1/S2（先传）永远压过 S3 弱通读（后传）。
    .sort((a, b) => a.fromBlock - b.fromBlock);

  const kept: TocNode[] = [];
  const stack: TocNode[] = [];

  for (const n of cleaned) {
    if (kept.length > 0 && kept[kept.length - 1].fromBlock === n.fromBlock) continue;

    // 弹到"比我浅"为止，栈顶就是我的父节点
    while (stack.length > 0 && stack[stack.length - 1].level >= n.level) stack.pop();
    const parent = stack.length > 0 ? stack[stack.length - 1] : null;

    const node: TocNode = {
      title: n.title,
      // 不跳级：父是 1 层，子最多 2 层（弱通读爱直接给 3 层）
      level: parent ? Math.min(n.level, parent.level + 1) : 1,
      fromBlock: n.fromBlock,
      toBlock: last,
      path: [],
    };
    kept.push(node);
    stack.push(node);
  }

  if (kept.length === 0) return [];

  // 第一个节点之前的段落（封面 / 前言）归入第一节，保证骨架从第 0 段起覆盖
  kept[0].fromBlock = 0;

  for (let i = 0; i < kept.length; i += 1) {
    let end = last;
    for (let j = i + 1; j < kept.length; j += 1) {
      if (kept[j].level <= kept[i].level) {
        end = kept[j].fromBlock - 1;
        break;
      }
    }
    kept[i].toBlock = Math.max(kept[i].fromBlock, Math.min(end, last));
  }

  const pathStack: TocNode[] = [];
  for (const n of kept) {
    while (pathStack.length > 0 && pathStack[pathStack.length - 1].level >= n.level) pathStack.pop();
    n.path = [...pathStack.map((p) => p.title), n.title];
    pathStack.push(n);
  }

  return kept;
}

/** 骨架够不够用：不够就值得花一次弱通读去补（M8.2 的触发条件） */
export function needsWeakRead(skeleton: DocSkeleton | null): boolean {
  if (!skeleton || skeleton.nodes.length < SKELETON_MIN_NODES) return true;
  return skeleton.nodes.every((n) => n.level <= 1);
}

function clampLevel(level: number): number {
  const n = Number.isFinite(level) ? Math.floor(level) : 1;
  return Math.min(Math.max(n, 1), MAX_SKELETON_LEVEL);
}
