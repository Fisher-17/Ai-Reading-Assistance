import type { Anchor, Block, Doc } from '../types';
import { makeAnchor } from './anchor';

/**
 * 原文定位器（M4 的关键）
 * ------------------------------------------------------------
 * 为什么不让 AI 直接返回「第几段第几个字符」？
 * 因为大模型算字符偏移的能力很差，经常编造坐标 → 这就是"AI 幻觉坐标"问题。
 *
 * 本项目的策略（也是行业通用做法）：**让 AI 只返回逐字引用的原文片段，
 * 由前端用字符串匹配把片段还原成精确偏移**。
 * 好处：AI 只要"抄对一句话"就行，位置永远由我们算，绝不会飘。
 */

/** 搜索半径：优先在选中段落附近找（与发给模型的上下文范围一致） */
const SEARCH_RADIUS = 2;

/**
 * 各级匹配的松紧（M7.3 收紧 → M7.4 回调）
 * ------------------------------------------------------------
 * M7.3 一度把第 ⑤ 级收到「截到 70%、至少 12 字」，结果**漏标明显变多**：
 * 模型改写一个字、换一个标点，那一处引用就整个消失（气泡上变成"未定位"）。
 * 对使用者来说，"少标一条"的代价常常比"标偏一点"更大 ——
 * 因为标出来的仍然是对得上的那部分原文，点过去一看就知道对不对。
 *
 * 所以 M7.4 回调到 0.5 / 10 字，并把力气花在**更聪明的匹配**上：
 * 新增"忽略标点差异"这一级（实测里最多的一类漏标就是标点被换了），
 * 截短也从"只截尾"扩到"截尾 + 去头"。
 * 失败仍然计数、仍然显示 —— 收得松不等于悄悄乱标。
 */
const TRIM_RATIO_FLOOR = 0.5;
const TRIM_MIN_CHARS = 10;
/** 第 ③b 级（忽略标点）的最短长度：太短的字符串去掉标点后容易误命中 */
const PUNCT_MIN_CHARS = 6;
/** 第 ④ 级逐句匹配的最短句长 */
const SENTENCE_MIN_CHARS = 6;

/** 清理 AI 抄回来的片段：去掉包裹的引号与首尾空白/标点 */
function normalizeQuote(quote: string): string {
  return quote
    .trim()
    .replace(/^[「『“"'`《]*|[」』”"'`》]*$/g, '')
    .replace(/^[，。、；：！？,.!?;:\s]+|[，。、；：！？,.!?;:\s]+$/g, '');
}

/**
 * 在文档中定位一段原文，返回锚点；找不到返回 null（调用方直接丢弃，不落标注）
 * @param hintBlockId 已知的大致位置（用户选中的段），优先在它附近找，可消歧
 * @param blockHintIndex 模型回传的 [#n] 块号（引用协议 v2）：那一段排最前。
 *                      模型抄数字也会错，所以只当**搜索顺序**，不当坐标
 */
export function locateQuote(
  doc: Doc,
  quote: string,
  hintBlockId?: string,
  blockHintIndex?: number,
): Anchor | null {
  const raw = quote.trim();
  const q = normalizeQuote(quote);
  if (!raw || !q) return null;

  const blocks = searchOrder(doc, hintBlockId, blockHintIndex);

  // ① 原样精确匹配（连标点都抄对了，这是最理想的情况，优先用它）
  for (const block of blocks) {
    const at = block.text.indexOf(raw);
    if (at >= 0) return makeAnchor(block, at, at + raw.length);
  }

  // ② 清洗首尾引号/标点后再精确匹配
  for (const block of blocks) {
    const at = block.text.indexOf(q);
    if (at >= 0) return makeAnchor(block, at, at + q.length);
  }

  // ③ 忽略空白差异（AI 常把换行/空格抄得不一样）：原文与清洗版都试一次
  for (const candidate of [raw, q]) {
    for (const block of blocks) {
      const hit = indexOfIgnoringNoise(block.text, candidate, isSpace);
      if (hit) return makeAnchor(block, hit.start, hit.end);
    }
  }

  // ③b 忽略标点差异（M7.4 新增）：模型常把「，」抄成「、」、把引号换成另一副，
  // 逐字匹配就会全军覆没。这一级是实测里"漏标"的最大来源，成本却很低。
  for (const candidate of [raw, q]) {
    if (stripNoise(candidate, isNoise).length < PUNCT_MIN_CHARS) continue;
    for (const block of blocks) {
      const hit = indexOfIgnoringNoise(block.text, candidate, isNoise);
      if (hit) return makeAnchor(block, hit.start, hit.end);
    }
  }

  // ④ 按句拆分：模型常在末尾多写一句，逐句去找
  const pieces = q
    .split(/(?<=[。！？；!?;])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= SENTENCE_MIN_CHARS);
  for (const piece of pieces) {
    for (const block of blocks) {
      const at = block.text.indexOf(piece);
      if (at >= 0) return makeAnchor(block, at, at + piece.length);
    }
  }

  // ⑤ 最后手段：逐步截短（先截尾、再去头），能匹配多少标多少
  //    · 截尾：模型更常在后半段跑偏（自己补了一句）
  //    · 去头：开头常带「正如文中所说：」这类模型自己加的连接词
  for (let ratio = 0.9; ratio >= TRIM_RATIO_FLOOR; ratio -= 0.1) {
    const len = Math.floor(q.length * ratio);
    if (len < TRIM_MIN_CHARS) break;
    for (const candidate of [q.slice(0, len), q.slice(q.length - len)]) {
      for (const block of blocks) {
        const at = block.text.indexOf(candidate);
        if (at >= 0) return makeAnchor(block, at, at + candidate.length);
      }
    }
  }

  return null;
}

/**
 * 搜索顺序：blockHint 段 → hint 段附近 → 其余段（越靠前越优先命中，天然消歧）
 * 两个 hint 的优先级：模型 blockHint > 用户选区 —— 模型刚"看过"那段，它引用的多半在那里。
 */
function searchOrder(doc: Doc, hintBlockId?: string, blockHintIndex?: number): Block[] {
  const priority: Block[] = [];

  if (blockHintIndex !== undefined) {
    const hinted = doc.blocks.find((b) => b.index === blockHintIndex);
    if (hinted) priority.push(hinted);
  }

  if (hintBlockId) {
    const index = doc.blocks.findIndex((b) => b.id === hintBlockId);
    if (index >= 0) {
      const hint = doc.blocks[index];
      if (!priority.includes(hint)) priority.push(hint);
      for (let d = 1; d <= SEARCH_RADIUS; d += 1) {
        if (index - d >= 0) priority.push(doc.blocks[index - d]);
        if (index + d < doc.blocks.length) priority.push(doc.blocks[index + d]);
      }
    }
  }

  const rest = doc.blocks.filter((b) => !priority.includes(b));
  return [...priority, ...rest];
}

/**
 * 忽略"噪声字符"的匹配，并返回在原字符串中的真实下标
 * ------------------------------------------------------------
 * 做法：把原文和引用里被判定为噪声的字符（空白 / 标点）去掉，
 * 在"压缩串"上做 indexOf，再用 index map 换算回真实偏移。
 * 这样既放宽了匹配，又**不会算出错误的坐标** —— 位置永远来自原文。
 */
function indexOfIgnoringNoise(
  text: string,
  query: string,
  isNoiseChar: (ch: string) => boolean,
): { start: number; end: number } | null {
  const chars: string[] = [];
  const map: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    if (!isNoiseChar(text[i])) {
      chars.push(text[i]);
      map.push(i);
    }
  }

  const compactText = chars.join('');
  const compactQuery = stripNoise(query, isNoiseChar);
  const at = compactText.indexOf(compactQuery);
  if (at < 0 || compactQuery.length === 0) return null;

  const start = map[at];
  const end = map[at + compactQuery.length - 1] + 1; // end 是开区间，要 +1
  return { start, end };
}

function stripNoise(text: string, isNoiseChar: (ch: string) => boolean): string {
  let out = '';
  for (const ch of text) if (!isNoiseChar(ch)) out += ch;
  return out;
}

const isSpace = (ch: string) => /\s/.test(ch);

/** 标点 + 空白：中英文标点、各类引号括号（只去掉"样子"，不去掉字） */
const PUNCT = /[\s，。、；：！？…—～·,.!?;:'"‘’“”「」『』（）()《》〈〉【】\[\]{}]/;
const isNoise = (ch: string) => PUNCT.test(ch);
