/**
 * 文本切分：把一整篇纯文本切成「段落数组」（Block[] 的原料）
 * ------------------------------------------------------------
 * 为什么必须切段？
 * 1. 标注定位以段为单位（Block），段内偏移比全文偏移稳定得多；
 * 2. 段落是阅读的自然单位，也是后续送给 AI 的最小上下文单位。
 */
export interface SplitOptions {
  /** 单段最大长度，超过则按句再切（中文长段落很常见） */
  maxLen?: number;
}

export function splitIntoBlocks(raw: string, options: SplitOptions = {}): string[] {
  const maxLen = options.maxLen ?? 500;

  // 统一换行符：Windows 是 \r\n，Mac 老格式是 \r，先归一成 \n
  const normalized = raw.replace(/\r\n?/g, '\n');

  // 空行分段（允许空行里带空格/tab）
  const paragraphs = normalized.split(/\n\s*\n+/);

  const result: string[] = [];
  for (const p of paragraphs) {
    // 段内单个换行视为软换行（中英文混排时通常还是同一段），合并为空格
    const line = p
      .replace(/\n/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .trim();
    if (!line) continue;

    if (line.length <= maxLen) {
      result.push(line);
    } else {
      result.push(...splitLongParagraph(line, maxLen));
    }
  }
  return result;
}

/** 超长段落：先按句末标点切，再按 maxLen 累积合并；仍过长的硬切 */
function splitLongParagraph(line: string, maxLen: number): string[] {
  // (?<=...) 是零宽后行断言：在句末标点「之后」切开，保留标点本身
  const sentences = line.split(/(?<=[。！？；…!?;])/);
  const chunks: string[] = [];
  let current = '';

  for (const s of sentences) {
    if (!s) continue;

    if (current && (current + s).length > maxLen) {
      chunks.push(current.trim());
      current = s.trim();
    } else {
      current += s;
    }

    // 单句本身就超长（比如没有标点的长串），硬切成若干块
    while (current.length > maxLen * 1.5) {
      chunks.push(current.slice(0, maxLen));
      current = current.slice(maxLen);
    }
  }
  if (current.trim()) chunks.push(current.trim());

  return chunks.length > 0 ? chunks : [line];
}
