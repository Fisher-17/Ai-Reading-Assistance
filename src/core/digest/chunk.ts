import type { Doc } from '../../types';

/**
 * 通读切片
 * ------------------------------------------------------------
 * 为什么不能"整本塞给模型"？
 *   上下文有限、按 token 计费、而且模型读太长反而抓不住重点。
 * 所以先切成若干"片"，每片单独精读一次，最后再汇总。
 *
 * 四条规则（顺序就是优先级）：
 *   1. **不跨章节**：章节是最天然的语义边界，跨章节的片会让摘要变成半截话；
 *   2. **段落是原子的**：绝不把一段话劈成两片（段落内部常有指代关系）；
 *   3. **单段超预算才切**：PDF 常出现整章一个"段"，此时按句号二次切；
 *   4. **片数有上限**：超长文档先放大预算重切，最后才放弃章节边界（`coarse` 标记）。
 *
 * 位置（fromBlock / toBlock）由这里算出来，模型永远不输出坐标 —— 与 M4 的 locate 原则一致。
 */
export interface Chunk {
  index: number;
  chapter?: string;
  /** 覆盖的 block 下标区间（含端点） */
  fromBlock: number;
  toBlock: number;
  text: string;
  /** true = 为了压到片数上限，预算被放大或跨了章节（精度下降，UI 要提示） */
  coarse: boolean;
}

export interface ChunkOptions {
  /** 每片字符预算 */
  budget?: number;
  /** 相邻片之间的重叠字数（同一章节内才重叠） */
  overlap?: number;
  /** 片数上限：超过就放大预算重切 */
  maxChunks?: number;
  /** 是否坚持不跨章节，默认 true */
  respectChapter?: boolean;
}

export const DEFAULT_CHUNK_BUDGET = 2400;
export const DEFAULT_CHUNK_OVERLAP = 120;
export const DEFAULT_MAX_CHUNKS = 40;

/**
 * 直通阈值：全文不超过这个字数，就"整本进上下文"，一次通读都不用做。
 * 放在这里（而不是 services 里）是因为**通读和上下文组装都要用同一个判据**，
 * 两边必须一致：通读认为"够短不用建档"，上下文就必须真的整本塞进去。
 */
export const FULLTEXT_LIMIT = 12000;

/** 切片入口：返回带 index / coarse 的最终结果 */
export function chunkDoc(doc: Doc, options: ChunkOptions = {}): Chunk[] {
  const baseBudget = Math.max(200, options.budget ?? DEFAULT_CHUNK_BUDGET);
  const overlap = Math.max(0, options.overlap ?? DEFAULT_CHUNK_OVERLAP);
  const maxChunks = Math.max(1, options.maxChunks ?? DEFAULT_MAX_CHUNKS);
  const baseRespect = options.respectChapter ?? true;

  let budget = baseBudget;
  let respectChapter = baseRespect;
  let drafts = slice(doc, budget, overlap, respectChapter);

  // 片数超上限 → 放大预算重切。预算随总字数一起长，所以两轮基本就收敛。
  for (let attempt = 0; attempt < 3 && drafts.length > maxChunks; attempt += 1) {
    const total = totalChars(doc);
    budget = Math.max(budget + 1, Math.ceil((total / maxChunks) * 1.2));
    // 章节边界是精度的来源，实在压不下来才放弃
    if (attempt >= 1) respectChapter = false;
    drafts = slice(doc, budget, overlap, respectChapter);
  }

  const coarse = budget > baseBudget || !respectChapter;
  return drafts.map((d, i) => ({ ...d, index: i, coarse }));
}

/** 文档总字数（判断要不要走直通模式也用它） */
export function totalChars(doc: Doc): number {
  return doc.blocks.reduce((n, b) => n + b.text.length, 0);
}

export interface Draft {
  fromBlock: number;
  toBlock: number;
  chapter?: string;
  text: string;
}

export interface Unit {
  blockIndex: number;
  chapter?: string;
  text: string;
}

/** 按预算把段落（必要时按句再切）变成"最小装载单元" */
export function toUnits(doc: Doc, budget: number): Unit[] {
  const units: Unit[] = [];
  for (const block of doc.blocks) {
    const text = block.text.trim();
    if (!text) continue;

    if (text.length <= budget) {
      units.push({ blockIndex: block.index, chapter: block.chapter, text });
      continue;
    }
    // 超长段（PDF 常见）：按句切，切完仍属同一个 block
    for (const piece of splitByBudget(text, budget)) {
      units.push({ blockIndex: block.index, chapter: block.chapter, text: piece });
    }
  }
  return units;
}

/**
 * 把单元装进片：能装就装，装不下就换片
 *
 * 实现说明：这里刻意用一组"平铺的游标变量"而不是一个 cur 对象。
 * 原因很实在 —— cur 一旦是 `X | null`，而赋值又发生在闭包里，
 * TypeScript 会把控制流分析收窄到 `null`，后面的属性访问全报 never。
 * 平铺成 number / string 之后既没有收窄问题，读起来也更直白。
 */
function slice(doc: Doc, budget: number, overlap: number, respectChapter: boolean): Draft[] {
  return sliceUnits(toUnits(doc, budget), budget, overlap, respectChapter);
}

/**
 * 把单元装进片：能装就装，装不下就换片
 *
 * M8.3：抽成"吃 units"的形式，是为了让**按骨架切片**能复用同一套装载规则
 * （段落原子、同章内重叠、超预算换片），只是喂进去的 units 先被骨架节点筛过一遍。
 * 一套规则两处用，比复制一份再各自漂移要安全。
 */
export function sliceUnits(
  units: Unit[],
  budget: number,
  overlap: number,
  respectChapter = true,
): Draft[] {
  const drafts: Draft[] = [];

  const EMPTY = -1;
  let from = EMPTY;
  let to = EMPTY;
  let chapter: string | undefined;
  let parts: string[] = [];
  let len = 0;

  const flush = () => {
    if (from < 0) return;
    drafts.push({ fromBlock: from, toBlock: to, chapter, text: parts.join('\n\n') });
  };
  const reset = () => {
    from = EMPTY;
    to = EMPTY;
    chapter = undefined;
    parts = [];
    len = 0;
  };
  const open = (u: Unit) => {
    from = u.blockIndex;
    to = u.blockIndex;
    chapter = u.chapter;
    parts = [u.text];
    len = u.text.length;
  };

  for (const u of units) {
    // 章节变了：立刻收片（片里只留同一章的内容）
    if (from >= 0 && respectChapter && chapter !== u.chapter) {
      flush();
      reset();
    }

    if (from < 0) {
      open(u);
      continue;
    }

    // +2 是段落之间的空行
    if (len + 2 + u.text.length <= budget) {
      parts.push(u.text);
      len += 2 + u.text.length;
      to = u.blockIndex;
    } else {
      flush();
      reset();
      open(u);
    }
  }
  flush();

  // 重叠只在同一章节内做：跨章重叠会把上一章结尾粘到下一章开头，反而干扰理解
  for (let i = 1; i < drafts.length && overlap > 0; i += 1) {
    const prev = drafts[i - 1];
    const curDraft = drafts[i];
    if (prev.chapter !== curDraft.chapter) continue;
    const tail = prev.text.slice(-overlap);
    if (tail) curDraft.text = `${tail}\n\n${curDraft.text}`;
  }

  return drafts;
}

/** 超长段落按句号切；单句本身超预算时硬切（与 importer/split.ts 的思路一致） */
function splitByBudget(text: string, budget: number): string[] {
  const sentences = text.split(/(?<=[。！？；…!?;])/);
  const out: string[] = [];
  let cur = '';

  for (const s of sentences) {
    if (!s) continue;
    if (cur && (cur + s).length > budget) {
      out.push(cur.trim());
      cur = s;
    } else {
      cur += s;
    }
    // 单句超长（没有标点的长串）
    while (cur.length > budget * 1.5) {
      out.push(cur.slice(0, budget));
      cur = cur.slice(budget);
    }
  }
  if (cur.trim()) out.push(cur.trim());

  return out.length > 0 ? out : [text];
}
