import { splitIntoBlocks } from './split';

/**
 * Markdown：先「去标记」再分段
 * ------------------------------------------------------------
 * ⚠️ 关键取舍：M1 阶段不把 Markdown 渲染成 HTML，而是还原成纯文本。
 * 原因：一旦渲染成 HTML，屏幕上看到的字符就和原始字符串不再是 1:1 对应，
 * M2 的「选区 → 段内字符偏移」就会错位。
 * 代价：看不到加粗/标题样式。对「阅读理解辅助」这个场景，可读性 > 排版。
 * （后续若要保留排版，必须改走「渲染后按 DOM 节点逐级累加偏移」的方案，成本高得多。）
 */
export function markdownToBlocks(raw: string, maxLen = 500): string[] {
  const text = raw
    .replace(/\r\n?/g, '\n')
    // 代码块：去掉围栏，保留代码内容
    .replace(/```[\s\S]*?```/g, (m) => `\n${m.replace(/```/g, '')}\n`)
    // 标题 / 引用 / 列表符号
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    // 图片丢弃，链接只保留文字
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    // 行内强调
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/`([^`]*)`/g, '$1')
    // 分隔线
    .replace(/^\s*([-*_])\1{2,}\s*$/gm, '');

  return splitIntoBlocks(text, { maxLen });
}
