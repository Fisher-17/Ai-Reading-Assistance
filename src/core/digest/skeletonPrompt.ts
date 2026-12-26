import type { Doc, TocNode } from '../../types';
import { locateQuote } from '../locate';
import { extractJson } from './prompt';
import { MAX_SKELETON_LEVEL, detectHeadings } from './skeleton';

/**
 * 弱通读（M8.2 · 全书 1 次调用）
 * ------------------------------------------------------------
 * 「弱」在三个地方，每一处都指向 M7 的同一个病根：
 *
 *   1. **输入弱**：不看全文，只喂"结构信号样本"（目录 + 疑似标题行 + 章首 + 均匀取样）；
 *   2. **输出弱**：不要摘要、不要证据，只要一棵树 —— 输出越短越不会被 max_tokens 截断；
 *   3. **失败弱**：挂了就退回 M8.1 的规则骨架，精读照跑（**失败是降级，不是全挂**）。
 *
 * M7 把最脆的环节重复了 N 次（29 片 → p²⁹，还是同因失败）；
 * 这里把它压成 1 次，而且这一次有退路。
 *
 * 位置的铁律仍然不变：**模型给的一律不采信，除非原文能自证**。
 * 具体做法见 parseWeakReply() 的「位置双签」。
 */
export const WEAK_SAMPLE_BUDGET = 6000;
/** 样本里单段最多给多少字（骨架只需要"这段大概是讲什么的"） */
export const SAMPLE_CLIP = 200;
/** 均匀取样最多补这么多段 */
export const SAMPLE_FILL_MAX = 12;
/** 与精读一致：要稳定复述，不要创意 */
export const WEAK_TEMPERATURE = 0.1;

export const WEAK_SYSTEM = `你在为一本书重建「目录结构」。用户会给你这本书的片段样本（[#n] 是段号，样本不连续）。
只输出一个 JSON 对象，不要输出 JSON 之外的任何文字，不要用代码块包裹：

{
  "nodes": [
    { "title": "标题，逐字抄自样本", "level": 1,
      "at": 42, "anchor": "该节点开头 12~30 字，逐字抄自 [#42]" }
  ]
}

严格规则：
1. title 与 anchor 必须**逐字**来自样本里的同一段：禁止改写、禁止概括、禁止自己起名；
2. level：1=篇/章，2=节，3=小节；最多 3 层，不要更细；
3. at 必须是样本里出现过的段号；anchor 必须真的出现在 [#at] 这一段里；
4. 按在书中出现的先后顺序排列；
5. 只输出你**有把握**的节点：拿不准就少写，绝不编造样本里没有的标题；
6. 只输出 JSON。`;

/** 弱通读的 user 消息 */
export function weakUserPrompt(doc: Doc, sample: string): string {
  return [
    `《${doc.title}》共 ${doc.blocks.length} 段。下面是它的片段样本（[#n] 是段号，样本不连续，段与段之间可能跳很远）。`,
    '',
    sample,
    '',
    '请只依据上面的样本重建这本书的目录结构。',
  ].join('\n');
}

/**
 * 结构信号样本
 * ------------------------------------------------------------
 * 装填顺序 = 信息量从高到低：
 *   ① 已知目录（一行，几乎不占预算却最有价值）
 *   ② 规则命中的疑似标题行（**全给**，这是最强的结构信号）
 *   ③ 每章首段（章节主旨通常写在开头）
 *   ④ 仍不满则均匀取样 —— 必须照顾中段与后段，只取开头会让模型以为书只有前半本
 */
export function buildSkeletonSample(doc: Doc, budget = WEAK_SAMPLE_BUDGET): string {
  const lines: string[] = [`《${doc.title}》共 ${doc.blocks.length} 段。`, ''];
  const taken = new Set<number>();
  let size = 0;

  const add = (i: number, tag?: string): void => {
    if (size >= budget) return;
    const block = doc.blocks[i];
    if (!block || taken.has(block.index)) return;
    const text = block.text.length > SAMPLE_CLIP ? `${block.text.slice(0, SAMPLE_CLIP)}…` : block.text;
    lines.push(`[#${block.index}]${tag ? `（${tag}）` : ''}${text}`);
    size += text.length;
    taken.add(block.index);
  };

  // ① 已知目录
  const chapters: string[] = [];
  doc.blocks.forEach((b, i) => {
    const name = b.chapter?.trim();
    if (!name) return;
    if (i > 0 && doc.blocks[i - 1]?.chapter?.trim() === name) return;
    chapters.push(name);
  });
  if (chapters.length > 0) {
    lines.push(`已知目录：${chapters.join(' / ')}`);
    lines.push('');
  }

  // ② 疑似标题行
  for (const h of detectHeadings(doc)) add(h.blockIndex, '疑似标题');
  lines.push('');

  // ③ 每章首段
  doc.blocks.forEach((b, i) => {
    if (!b.chapter) return;
    if (i > 0 && doc.blocks[i - 1]?.chapter === b.chapter) return;
    add(i, '章首');
  });
  lines.push('');

  // ④ 均匀取样补足
  if (size < budget && doc.blocks.length > 0) {
    const step = Math.max(1, Math.floor(doc.blocks.length / SAMPLE_FILL_MAX));
    for (let i = 0; i < doc.blocks.length && size < budget; i += step) add(i);
  }

  return lines.join('\n').trim();
}

/**
 * 解析弱通读结果 —— **位置双签**
 * ------------------------------------------------------------
 * 模型在这里被允许回传段号（样本里每段都带 [#n]，它只是照抄），
 * 但抄错照样会发生，所以两个签名必须同时成立才采信：
 *
 *   ① `at` 是真实存在的段号；
 *   ② `anchor` 能被 `locateQuote()` 定位到，**且命中的就是 [#at] 这一段**。
 *
 * 任一不成立 → 整节点丢弃。宁可少一个节点，不可标错一个位置
 * （与 M7.3「宁可少标，不可标错」同一条底线）。
 */
export function parseWeakReply(doc: Doc, raw: string): TocNode[] {
  const json = extractJson(raw);
  if (!json) return [];

  const list = Array.isArray(json.nodes) ? json.nodes : [];
  const out: TocNode[] = [];
  const seen = new Set<number>();

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const node = item as Record<string, unknown>;

    const title = str(node.title, 40);
    if (!title) continue;

    const at = Number(node.at);
    if (!Number.isInteger(at)) continue;
    const block = doc.blocks.find((b) => b.index === at);
    if (!block) continue; // ① 段号不存在
    if (seen.has(at)) continue;

    const anchor = str(node.anchor, 60) || title;
    const hit = locateQuote(doc, anchor, block.id);
    if (!hit || hit.blockId !== block.id) continue; // ② 定位不到 / 定位到了别的段

    seen.add(at);
    out.push({
      title,
      level: clampLevel(node.level),
      fromBlock: at,
      toBlock: at,
      path: [title],
    });
  }

  return out;
}

function str(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function clampLevel(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.min(Math.max(Math.floor(n), 1), MAX_SKELETON_LEVEL);
}
