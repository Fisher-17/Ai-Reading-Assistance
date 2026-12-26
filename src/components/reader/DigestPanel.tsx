import { useMemo } from 'react';
import type { DigestOutlineNode, DigestSection, Doc, DocDigest } from '../../types';

/**
 * 大纲节点的层级
 * ------------------------------------------------------------
 * M7 的档案里一节 = 一片，所以大纲只能是平的：问它"这本书分几部分"，
 * 它回答的是"我切了几刀"。M8.3 之后每节自带 `level / path / nodeIndex`，
 * 这里才第一次能把真实层级画出来。
 *
 * 旧档案（没有这三个字段）一律按 level 1 渲染 —— 退化成 M7 的扁平大纲，
 * 行为完全不变，不需要迁移数据。
 */
interface OutlineNode {
  section: DigestSection;
  level: number;
  /** 祖先标题（不含自己）；空 = 顶层 */
  ancestors: string[];
  /** 所属骨架节点给的一句话（M8.3 Reduce 产出） */
  note?: string;
}

function toOutlineNodes(digest: DocDigest): OutlineNode[] {
  return digest.outline.map((section) => {
    const path = section.path ?? [];
    const level = Math.min(Math.max(section.level ?? 1, 1), 3);
    const node =
      typeof section.nodeIndex === 'number' ? digest.skeleton?.nodes[section.nodeIndex] : undefined;

    return {
      section,
      level,
      ancestors: path.slice(0, Math.max(0, path.length - 1)),
      note: node?.note,
    };
  });
}

/** 前向标记核销状态 → 人话（P1：状态是算出来的，不许装懂） */
function promiseLabel(status: 'open' | 'closed' | 'unknown'): { text: string; className: string } {
  switch (status) {
    case 'open':
      return { text: '未兑现', className: 'text-accent' };
    case 'closed':
      return { text: '已兑现', className: 'text-muted' };
    default:
      return { text: '许诺', className: 'text-muted' };
  }
}

/** 骨架来源 → 人话（用户有权知道这份结构是怎么来的） */
function sourceLabel(digest: DocDigest): string {
  switch (digest.skeleton?.source) {
    case 'toc':
      return '结构来自原文目录';
    case 'weak':
      return '结构由模型重建';
    case 'hybrid':
      return '结构＝目录＋模型补全';
    case 'heuristic':
      return '结构由编号识别';
    default:
      return '';
  }
}

/**
 * 阅读档案面板（M7.1）
 * ------------------------------------------------------------
 * 展示「AI 通读之后到底读懂了什么」：
 *   主旨 → 主题（跨章节）→ 分片大纲（可点跳转）→ 术语表
 *
 * 为什么大纲要能点？
 *   这一段是给用户**验证**的：档案说得对不对，一点就知道。
 *   档案如果读错了，用户看得见、也才敢重跑。
 */
interface DigestPanelProps {
  doc: Doc;
  digest: DocDigest;
  onClose: () => void;
  onJump: (blockId: string) => void;
}

export default function DigestPanel({ doc, digest, onClose, onJump }: DigestPanelProps) {
  // block.index → block.id：大纲里存的是"第几段"，跳转要的是"哪一段"
  const idOfIndex = useMemo(() => {
    const map = new Map<number, string>();
    for (const block of doc.blocks) map.set(block.index, block.id);
    return map;
  }, [doc]);

  const chars = useMemo(() => doc.blocks.reduce((n, b) => n + b.text.length, 0), [doc]);

  const outline = useMemo(() => toOutlineNodes(digest), [digest]);
  const hasLevels = outline.some((n) => n.level > 1);
  const source = sourceLabel(digest);
  // P1：有靶向细纲就用节点级渲染（文本自己的结构），没有则退化成切片级大纲
  const targeted = digest.targetedOutline ?? [];

  return (
    <div className="scroll-thin absolute right-4 top-full z-30 mt-1 max-h-[70vh] w-[380px] overflow-auto rounded-lg border border-line bg-surface p-3 text-xs shadow-lg">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[13px] font-semibold">阅读档案</span>
        <button onClick={onClose} className="rounded px-1.5 text-muted hover:text-fg" title="收起">
          ×
        </button>
      </div>

      <p className="mb-3 text-[11px] leading-5 text-muted">
        {digest.model} · {digest.outline.length} 片 ·{' '}
        {new Date(digest.updatedAt).toLocaleString('zh-CN')}
        {digest.coarse && ' · 超长文档，章节级精度'}
        {digest.failedChunks > 0 && ` · ${digest.failedChunks} 片未成功`}
      </p>

      {source && (
        <p className="-mt-2 mb-3 text-[11px] leading-5 text-muted">
          {source}
          {digest.skeleton?.weakFailed && '（模型抓结构失败，已按规则结构继续）'}
        </p>
      )}

      {digest.mode === 'fulltext' ? (
        <p className="rounded bg-surface-2 p-2 leading-6 text-muted">
          全文 {chars.toLocaleString('zh-CN')} 字，在直通阈值内：提问时整本原文会直接进上下文，不需要建档。
        </p>
      ) : (
        <>
          {digest.gist && (
            <section className="mb-3">
              <h4 className="mb-1 text-[11px] font-semibold text-accent">全书主旨</h4>
              <p className="leading-6">{digest.gist}</p>
            </section>
          )}

          {digest.themes.length > 0 && (
            <section className="mb-3">
              <h4 className="mb-1 text-[11px] font-semibold text-accent">主题</h4>
              <ul className="space-y-1.5">
                {digest.themes.map((theme, i) => (
                  <li key={`${theme.title}-${i}`} className="leading-6">
                    <span className="font-medium">{theme.title}</span>
                    {theme.summary && <span className="text-muted">　{theme.summary}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {targeted.length > 0 ? (
            <TargetedOutlineSection nodes={targeted} idOfIndex={idOfIndex} onJump={onJump} />
          ) : outline.length > 0 ? (
            <section className="mb-3">
              <h4 className="mb-1 text-[11px] font-semibold text-accent">
                {hasLevels ? '结构大纲（点击跳转）' : '分片大纲（点击跳转）'}
              </h4>
              <ul className="space-y-1">
                {outline.map((node, i) => {
                  const sec = node.section;
                  const blockId = idOfIndex.get(sec.fromBlock) ?? '';
                  // 缩进 + 左侧竖线：层级一眼可见，不靠猜
                  const indent = (node.level - 1) * 12;
                  return (
                    <li
                      key={`${sec.title}-${i}`}
                      style={{ paddingLeft: `${indent}px` }}
                      className={node.level > 1 ? 'border-l border-line pl-2' : ''}
                    >
                      <button
                        onClick={() => blockId && onJump(blockId)}
                        className="w-full rounded px-1 py-1 text-left hover:bg-surface-2"
                        title={`第 ${sec.fromBlock}~${sec.toBlock} 段`}
                      >
                        {node.ancestors.length > 0 && (
                          <span className="block text-[10px] leading-4 text-muted">
                            {node.ancestors.join(' › ')}
                          </span>
                        )}
                        <span className="text-muted">第 {sec.fromBlock + 1} 段起 · </span>
                        <span className={node.level > 1 ? 'font-normal' : 'font-medium'}>
                          {sec.title}
                        </span>
                        {sec.evidence.length > 0 && (
                          <span className="ml-1 text-[10px] text-muted">
                            证据 {sec.evidence.length}
                          </span>
                        )}
                        {node.note && (
                          <span className="mt-0.5 block leading-5 text-muted">↳ {node.note}</span>
                        )}
                        {sec.summary && (
                          <span className="mt-0.5 block leading-5 text-muted">{sec.summary}</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {digest.terms.length > 0 && (
            <section>
              <h4 className="mb-1 text-[11px] font-semibold text-accent">术语</h4>
              <ul className="space-y-1">
                {digest.terms.map((t) => (
                  <li key={t.term} className="leading-6">
                    <button
                      onClick={() => t.blockIds[0] && onJump(t.blockIds[0])}
                      className="rounded px-1 font-medium hover:bg-surface-2"
                      title={t.blockIds.length > 0 ? '跳到第一次出现的位置' : '原文里没找到'}
                    >
                      {t.term}
                    </button>
                    {t.gloss && <span className="text-muted">　{t.gloss}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

/**
 * 靶向细纲（P1）：骨架节点 → 精读片 → 前向标记
 * ------------------------------------------------------------
 * 与切片级大纲的区别：每个骨架节点只出现一次，片挂在它下面；
 * 节点的前向许诺直接标出核销状态 —— 大纲第一次能回答
 * "作者许诺了什么、后文兑现了没有"，而不只是"每片讲了什么"。
 */
function TargetedOutlineSection({
  nodes,
  idOfIndex,
  onJump,
}: {
  nodes: DigestOutlineNode[];
  idOfIndex: Map<number, string>;
  onJump: (blockId: string) => void;
}) {
  const openCount = nodes.reduce(
    (n, node) => n + node.promises.filter((p) => p.status === 'open').length,
    0,
  );

  return (
    <section className="mb-3">
      <h4 className="mb-1 text-[11px] font-semibold text-accent">
        靶向细纲（点击跳转）
        {openCount > 0 && (
          <span className="ml-1 font-normal text-muted">· {openCount} 条许诺未兑现</span>
        )}
      </h4>
      <ul className="space-y-2">
        {nodes.map((node) => (
          <li
            key={node.nodeIndex}
            style={{ paddingLeft: `${(node.level - 1) * 12}px` }}
            className={node.level > 1 ? 'border-l border-line pl-2' : ''}
          >
            <div className="px-1">
              <span className={node.level > 1 ? 'font-normal' : 'font-medium'}>{node.title}</span>
              {node.note && (
                <span className="mt-0.5 block leading-5 text-muted">↳ {node.note}</span>
              )}
            </div>
            <ul className="mt-1 space-y-0.5">
              {node.entries.map((entry, i) => {
                const blockId = idOfIndex.get(entry.fromBlock) ?? '';
                return (
                  <li key={`${node.nodeIndex}-${i}`}>
                    <button
                      onClick={() => blockId && onJump(blockId)}
                      className="w-full rounded px-1 py-0.5 text-left hover:bg-surface-2"
                      title={`第 ${entry.fromBlock}~${entry.toBlock} 段`}
                    >
                      <span className="text-muted">第 {entry.fromBlock + 1} 段起 · </span>
                      <span>{entry.title}</span>
                      {entry.summary && (
                        <span className="block leading-5 text-muted">{entry.summary}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            {node.promises.length > 0 && (
              <ul className="mt-1 space-y-0.5 px-1">
                {node.promises.map((p, i) => {
                  const label = promiseLabel(p.status);
                  return (
                    <li key={`${p.blockId}-${i}`} className="leading-5">
                      <button
                        onClick={() => onJump(p.blockId)}
                        className="rounded px-0.5 hover:bg-surface-2"
                        title="跳到承载这句许诺的原文"
                      >
                        <span className="text-[10px] text-muted">↳ {label.text}</span>
                        <span className={`ml-1 ${label.className}`}>{p.claim}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
