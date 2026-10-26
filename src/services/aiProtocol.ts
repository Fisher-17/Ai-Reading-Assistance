import type { AiAnswer, AiAnnotationPayload } from '../types';

/**
 * AI 标注协议（M4 最核心的一份约定）
 * ------------------------------------------------------------
 * 思路：要求模型输出**严格 JSON**，其中必须包含"逐字引用的原文片段"。
 * 前端拿到片段后用 locateQuote() 还原成精确偏移 → 生成 AI 标注。
 *
 * 这样 AI 只需要"抄对一句话"，位置永远由我们算，不会出现幻觉坐标。
 */

export const SYSTEM_PROMPT_ANNOTATE = `你是一个阅读助手，帮助用户理解他正在阅读的文本。

回答时必须且只能输出一个 JSON 对象（不要输出 JSON 之外的任何文字，不要用代码块包裹）：

{
  "answer": "给用户的回答，纯文本",
  "annotations": [
    { "quote": "与原文逐字一致的连续片段", "note": "为什么引用这句话（一句话说明）", "intent": "evidence" }
  ]
}

严格规则：
1. quote 必须是【原文上下文】里真实出现的、逐字一致的连续片段；禁止改写、禁止省略标点、禁止跨段拼接；找不到就不写这条。
2. 长度控制在 8~60 字，一句话最好。
3. 每次回答提取 1~3 处最能支撑结论的引用。
4. intent：evidence = 回答依据；comment = 你对原文的主动批注。
5. 只输出 JSON。`;

/** 单条回答最多落地几条标注（防止模型一口气标 20 处把原文涂满） */
export const MAX_AI_ANNOTATIONS = 5;

/**
 * 解析 AI 的回复
 * ------------------------------------------------------------
 * 现实很脏：模型可能加 ```json 代码块、可能前面寒暄两句、可能末尾多写一段。
 * 所以这里是"尽力解析"：取第一个 { 到最后一个 } 之间的内容再 JSON.parse。
 * 解析失败返回 null —— 调用方会退化成"把原文当纯文本回答"，绝不抛异常崩掉界面。
 */
export function parseAiReply(raw: string): AiAnswer | null {
  const text = raw.trim();
  if (!text) return null;

  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;

  try {
    const json = JSON.parse(text.slice(start, end + 1)) as Partial<AiAnswer>;
    if (typeof json.answer !== 'string') return null;

    const annotations: AiAnnotationPayload[] = Array.isArray(json.annotations)
      ? json.annotations
          .filter((a): a is AiAnnotationPayload => !!a && typeof a.quote === 'string' && a.quote.trim().length > 0)
          .slice(0, MAX_AI_ANNOTATIONS)
          .map((a) => ({
            quote: a.quote,
            note: typeof a.note === 'string' ? a.note : undefined,
            intent: a.intent === 'comment' ? 'comment' : 'evidence',
          }))
      : [];

    return { answer: json.answer, annotations };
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
