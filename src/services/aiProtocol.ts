import type { AiAnswer, AiCitation } from '../types';

/**
 * AI 引用协议 v2（M7.3）
 * ------------------------------------------------------------
 * v1（M4）：{ answer, annotations: [{quote, note, intent}] }
 * v2（M7.3）：{ answer（正文里带 [1][2] 序号）, citations: [{id, quote, blockHint, note, intent}] }
 *
 * 为什么值得升级：
 *   v1 的引用只在气泡底部列一排"标注链接"，回答正文与原文**没有视觉关联**；
 *   v2 让每处依据在正文里就有 [n] 角标，点角标直达原文高亮 ——
 *   「回答句句落在原文上」第一次在界面上看得见。
 *
 * blockHint 的定位：上下文里每段都带 [#n] 块号（M7.2 铺好的地基），
 * 模型引用时顺手回传它看到的块号。它可能不准（模型抄数字也会错），
 * 所以只当**优先搜索顺序**用，绝不直接当坐标 —— 位置永远由 locateQuote 算。
 */
export const SYSTEM_PROMPT_ANNOTATE = `你是一个阅读助手，帮助用户理解他正在阅读的文本。

回答时必须且只能输出一个 JSON 对象（不要输出 JSON 之外的任何文字，不要用代码块包裹）：

{
  "answer": "给用户的回答，纯文本；每处结论或依据后面紧跟 [1]、[2] 这样的序号",
  "citations": [
    { "id": 1, "quote": "与原文逐字一致的连续片段", "blockHint": 12, "note": "为什么引用这句话（一句话说明）", "intent": "evidence" }
  ]
}

严格规则：
1. 正文里每处依据后用 [1] [2] 标记序号，序号与 citations 的 id 一一对应；没有原文依据的话不要说。
2. quote 必须是【原文上下文】里真实出现的、逐字一致的连续片段；禁止改写、禁止省略标点、禁止跨段拼接；找不到就不写这条。
3. blockHint 填这条引用所在上下文行的 [#n] 块号（只填数字）；不确定就不填。
4. quote 长度控制在 8~60 字，一句话最好。
5. 每次回答提取 2~6 条最能支撑结论的引用。
6. intent：evidence = 回答依据；comment = 你对原文的主动批注。
7. 只输出 JSON。`;

/** 单条回答最多落地几条引用（防止模型一口气标 20 处把原文涂满） */
export const MAX_AI_CITATIONS = 8;
/** @deprecated v1 时期的名字，保留导出让旧引用不炸 */
export const MAX_AI_ANNOTATIONS = MAX_AI_CITATIONS;

/** 模型吐出来的引用条目是"任意形状"：字段可能缺、可能不是字符串 */
type RawCitation = Record<string, unknown>;

/** quote 必须有内容，其余字段一律当作"可能有"处理 */
function hasQuote(item: unknown): item is RawCitation {
  return (
    !!item &&
    typeof item === 'object' &&
    typeof (item as RawCitation).quote === 'string' &&
    (item as RawCitation).quote!.toString().trim().length > 0
  );
}

/**
 * 解析 AI 的回复
 * ------------------------------------------------------------
 * 现实很脏：模型可能加 ```json 代码块、可能前面寒暄两句、可能末尾多写一段，
 * 还可能照旧输出 v1 的 annotations。所以这里是"尽力解析"：
 *   · 取第一个 { 到最后一个 } 之间再 JSON.parse；
 *   · citations 缺失时回落到 v1 的 annotations（按顺序补 id）；
 *   · 解析失败返回 null —— 调用方退化成"把原文当纯文本回答"，绝不抛异常崩界面。
 */
export function parseAiReply(raw: string): AiAnswer | null {
  const text = raw.trim();
  if (!text) return null;

  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;

  try {
    const json = JSON.parse(text.slice(start, end + 1)) as Partial<AiAnswer> & {
      citations?: unknown;
      annotations?: unknown;
    };
    if (typeof json.answer !== 'string') return null;

    // v2 优先；没有 citations 就把 v1 的 annotations 升格成 citations
    const source: unknown[] = Array.isArray(json.citations)
      ? json.citations
      : Array.isArray(json.annotations)
        ? json.annotations
        : [];

    const citations: AiCitation[] = source
      .filter(hasQuote)
      .slice(0, MAX_AI_CITATIONS)
      .map((item, i) => ({
        id: typeof item.id === 'number' && Number.isFinite(item.id) ? item.id : i + 1,
        quote: String(item.quote),
        note: typeof item.note === 'string' ? item.note : undefined,
        intent: item.intent === 'comment' ? ('comment' as const) : ('evidence' as const),
        blockHint:
          typeof item.blockHint === 'number' && Number.isFinite(item.blockHint)
            ? item.blockHint
            : undefined,
      }));

    return { answer: json.answer, citations };
  } catch {
    return null;
  }
}

/**
 * 流式答案提取器
 * ------------------------------------------------------------
 * 问题：模型输出的是 JSON，直接把流式的原始字符打到界面上会看到一堆花括号。
 * 办法：边收边扫，一旦出现 "answer": " 就开始往外吐答案正文，
 * 遇到未转义的结束引号就停止 —— 用户看到的始终是干净的流式回答。
 *
 * v2 之后 answer 里带 [1][2] 序号：照原样吐出去，
 * MessageBubble 渲染时再把 [n] 换成可点击的 chip。
 */
export class AnswerExtractor {
  private raw = '';
  private started = false;
  private closed = false;
  private cursor = 0;

  /** 喂入一小段原始流，返回"应该显示给用户"的新文本 */
  push(chunk: string): string {
    if (this.closed) return '';
    this.raw += chunk;

    if (!this.started) {
      const keyAt = this.raw.indexOf('"answer"');
      if (keyAt < 0) return '';
      const colonAt = this.raw.indexOf(':', keyAt + 8);
      if (colonAt < 0) return '';
      const quoteAt = this.raw.indexOf('"', colonAt + 1);
      if (quoteAt < 0) return '';
      this.started = true;
      this.cursor = quoteAt + 1; // 正文起点
    }

    // 找到第一个未转义的结束引号即答案结束
    let end = -1;
    for (let i = this.cursor; i < this.raw.length; i += 1) {
      const ch = this.raw[i];
      if (ch === '\\') {
        i += 1; // 跳过转义字符（如 \" 或 \n）
        continue;
      }
      if (ch === '"') {
        end = i;
        break;
      }
    }

    let stop = end < 0 ? this.raw.length : end;

    // 转义序列可能被分片截断（"\" 和 "n" 分两批到达）。
    // 若结尾是奇数个反斜杠，就把最后一个留到下一轮，保证成对处理。
    let trailing = 0;
    for (let i = stop - 1; i >= this.cursor; i -= 1) {
      if (this.raw[i] !== '\\') break;
      trailing += 1;
    }
    if (trailing % 2 === 1) stop -= 1;

    const out = this.raw.slice(this.cursor, stop);
    this.cursor = stop;
    if (end >= 0 && stop === end) this.closed = true;

    return unescapeJson(out);
  }

  /** 答案是否已经完整（用于判断是否需要回退显示原始文本） */
  get finished(): boolean {
    return this.closed;
  }
}

/** 把 JSON 字符串里的常见转义还原成正常字符 */
function unescapeJson(s: string): string {
  return s.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
}
