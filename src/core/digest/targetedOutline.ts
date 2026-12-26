import type {
  DigestNextHint,
  DigestOutlineEntry,
  DigestOutlineNode,
  DigestSection,
  DocSkeleton,
  PromiseStatus,
} from '../../types';

/**
 * 靶向细纲（P1：方案第 5 步「逐块逐标记生成大纲」的落点）
 * ------------------------------------------------------------
 * M8.3 的大纲解决了"层级"，但仍然是**按切片组织的**——一节 = 一片，
 * 同一个骨架节点被切成几片就在大纲里出现几次，祖先路径靠重复渲染。
 *
 * 靶向细纲改成**按文本自身的结构组织**：
 *   骨架节点（逐字标题）→ 精读片（块级条目）→ 前向标记（带核销状态）
 * 三层全部用块号坐标锚定，不引入任何模型新起的名字。
 *
 * 两条纪律（沿用 P0 / M4）：
 *   1. 标题一律逐字抄骨架节点，模型的话只进 note 和 entries；
 *   2. 兑现状态是**算出来的**，不是模型说的：openPromises 是"未兑现清单"，
 *      不在其中 = 已兑现 —— 但前提是汇总阶段真的核销过（promisesChecked）。
 */

export interface TargetedOutlineInput {
  skeleton: DocSkeleton | null | undefined;
  outline: DigestSection[];
  /** 未兑现许诺的 claim 集合（openPromises） */
  openPromises: { claim: string; note: string }[];
  /** 汇总阶段是否真的核销过（兜底汇总 / 旧档案 = false） */
  promisesChecked?: boolean;
}

/** 没有骨架 / 没有带坐标的片（M7 老链路）时返回 []：细纲是增强，不是依赖 */
export function buildTargetedOutline(input: TargetedOutlineInput): DigestOutlineNode[] {
  const { skeleton, outline, openPromises, promisesChecked } = input;
  if (!skeleton || skeleton.nodes.length === 0) return [];

  // 按节点分桶；没挂到节点上的片（兜底预算切片）进不了细纲，不硬塞
  const byNode = new Map<number, DigestSection[]>();
  for (const section of outline) {
    if (typeof section.nodeIndex !== 'number') continue;
    const bucket = byNode.get(section.nodeIndex);
    if (bucket) bucket.push(section);
    else byNode.set(section.nodeIndex, [section]);
  }
  if (byNode.size === 0) return [];

  const openClaims = new Set(openPromises.map((p) => p.claim));
  const nodes: DigestOutlineNode[] = [];

  skeleton.nodes.forEach((node, nodeIndex) => {
    const sections = byNode.get(nodeIndex);
    if (!sections || sections.length === 0) return; // 空节点不进细纲（没有可靶向的内容）

    const entries: DigestOutlineEntry[] = sections.map((s) => ({
      title: s.title,
      summary: s.summary,
      fromBlock: s.fromBlock,
      toBlock: s.toBlock,
      keyPoints: s.keyPoints,
    }));

    // 节点下的前向标记：聚合 + 去重（claim+blockId 同键）
    const promises: DigestOutlineNode['promises'] = [];
    for (const section of sections) {
      for (const hint of section.nextHints ?? []) {
        if (promises.some((p) => p.claim === hint.claim && p.blockId === hint.blockId)) continue;
        promises.push({ ...hint, status: promiseStatus(hint, openClaims, promisesChecked) });
      }
    }

    nodes.push({
      nodeIndex,
      title: node.title,
      level: node.level,
      path: node.path,
      fromBlock: Math.min(...sections.map((s) => s.fromBlock)),
      toBlock: Math.max(...sections.map((s) => s.toBlock)),
      ...(node.note ? { note: node.note } : {}),
      entries,
      promises,
    });
  });

  return nodes;
}

/**
 * 兑现状态：unknown（没核销过）/ open（在未兑现清单里）/ closed（核销过且不在清单里）
 * 注意不能反过来用"不在清单"推断已兑现 —— 兜底汇总的 openPromises 恒为空。
 */
function promiseStatus(
  hint: DigestNextHint,
  openClaims: Set<string>,
  promisesChecked: boolean | undefined,
): PromiseStatus {
  if (!promisesChecked) return 'unknown';
  return openClaims.has(hint.claim) ? 'open' : 'closed';
}
