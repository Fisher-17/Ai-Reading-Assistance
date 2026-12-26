import type { Doc } from '../../types';

/**
 * 文档指纹
 * ------------------------------------------------------------
 * 用途只有一个：判断「这份阅读档案还是不是当前这篇原文的」。
 *
 * 为什么不用全文哈希？
 *   1. 长文（几十万字）每次提问前都哈希一遍，纯属浪费；
 *   2. 我们真正要拦住的是「换了文件 / 重新导入 / 大幅改动」，
 *      不是「改了一个错别字」——后者重跑一遍昂贵的通读毫无意义。
 *
 * 所以取四个粗粒度特征：块数、总字数、首块开头、末块结尾。
 * 命中即认为没变化；不命中只把档案标记为 stale（提示用户），**绝不自动重建**。
 */
export function fingerprintDoc(doc: Doc): string {
  const blocks = doc.blocks;
  const total = blocks.reduce((n, b) => n + b.text.length, 0);
  const head = blocks[0]?.text.slice(0, 20) ?? '';
  const tail = blocks.length > 0 ? blocks[blocks.length - 1].text.slice(-20) : '';
  return fnv1a(`${doc.title}|${blocks.length}|${total}|${head}|${tail}`);
}

/** FNV-1a 32 位：实现三行，够散列，不需要引库 */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    // >>> 0 让每一轮都回到无符号 32 位（JS 的位运算是 32 位有符号）
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
