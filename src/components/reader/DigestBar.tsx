import { useEffect, useMemo, useState } from 'react';
import { useDocStore } from '../../store/useDocStore';
import { useChatStore } from '../../store/useChatStore';
import { isDigestStale, useDigestStore } from '../../store/useDigestStore';
import { chunkDoc, totalChars } from '../../core/digest/chunk';
import { FULLTEXT_LIMIT } from '../../services/readThrough';
import DigestPanel from './DigestPanel';

/**
 * 「让 AI 通读全文」入口（M7.1）
 * ------------------------------------------------------------
 * 三种形态，同一根横条：
 *   ① 还没读    → 按钮 + 字数与预计片数（先让用户知道要花多少）
 *   ② 正在读    → 进度条 + 中断（可以随时喊停）
 *   ③ 已就绪    → 档案摘要 + 查看大纲 + 重新通读 + 删除档案
 *
 * 为什么默认手动触发，而不是导入就自动读？
 *   一次通读是十几到几十次模型调用。导入十篇文本就自动烧一遍，用户会先心疼钱。
 */
export default function DigestBar() {
  const docs = useDocStore((s) => s.docs);
  const activeDocId = useDocStore((s) => s.activeDocId);

  const digest = useDigestStore((s) => (activeDocId ? (s.digests[activeDocId] ?? null) : null));
  const reading = useDigestStore((s) => (activeDocId ? !!s.reading[activeDocId] : false));
  const progress = useDigestStore((s) => (activeDocId ? s.progress[activeDocId] : undefined));
  const error = useDigestStore((s) => (activeDocId ? s.errors[activeDocId] : ''));

  const start = useDigestStore((s) => s.start);
  const stop = useDigestStore((s) => s.stop);
  const remove = useDigestStore((s) => s.remove);
  const useMock = useChatStore((s) => s.useMock);

  const [panelOpen, setPanelOpen] = useState(false);
  const [pendingRemove, setPendingRemove] = useState(false);

  // 3 秒没确认就自动放下（与顶栏「关闭会话」的两次点击一致，不用 window.confirm：
  // 某些嵌入环境会静默拦截 confirm，表现为"点了毫无反应"）
  useEffect(() => {
    if (!pendingRemove) return;
    const timer = window.setTimeout(() => setPendingRemove(false), 3000);
    return () => window.clearTimeout(timer);
  }, [pendingRemove]);

  const doc = useMemo(() => docs.find((d) => d.id === activeDocId) ?? null, [docs, activeDocId]);

  // 只在"还没档案"时才算片数：chunkDoc 要遍历全文，白算一遍不值
  const estimate = useMemo(() => {
    if (!doc) return null;
    const chars = totalChars(doc);
    if (chars <= FULLTEXT_LIMIT) return { chars, chunks: 0, coarse: false };
    const chunks = chunkDoc(doc);
    return { chars, chunks: chunks.length, coarse: chunks.some((c) => c.coarse) };
  }, [doc]);

  // 切换文档时收起面板，避免看到上一篇的大纲
  useEffect(() => {
    setPanelOpen(false);
    setPendingRemove(false);
  }, [activeDocId]);

  if (!doc || !activeDocId) return null;

  const stale = isDigestStale(doc, digest);
  const percent =
    progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  // M8：通读分三步 —— 先抓结构（通常 0 次调用），再逐片精读，最后汇总
  const phaseLabel =
    progress?.phase === 'skeleton'
      ? '抓结构…'
      : progress?.phase === 'map'
        ? `精读 ${progress.done}/${progress.total} 片`
        : progress?.phase === 'reduce'
          ? '汇总全书…'
          : progress?.phase === 'done'
            ? '完成'
            : '准备中…';

  const jump = (blockId: string) => {
    const el = document.querySelector<HTMLElement>(`[data-block-id="${blockId}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('hl-flash');
    window.setTimeout(() => el.classList.remove('hl-flash'), 1600);
    setPanelOpen(false);
  };

  return (
    <div className="relative shrink-0 border-b border-line bg-surface">
      {reading ? (
        <div className="flex items-center gap-3 px-4 py-2 text-xs">
          <span className="shrink-0 text-accent">
            {useMock ? '演示模式：正在生成档案…' : 'AI 正在通读全文…'}
          </span>
          <div className="h-1 w-40 shrink-0 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full rounded-full bg-accent transition-all"
              style={{ width: `${Math.max(4, percent)}%` }}
            />
          </div>
          <span className="shrink-0 text-muted">{phaseLabel}</span>
          <button
            onClick={() => stop(doc.id)}
            className="ml-auto rounded border border-line px-2 py-0.5 text-muted hover:text-fg"
          >
            中断
          </button>
        </div>
      ) : digest && digest.status === 'ready' ? (
        <div className="flex flex-wrap items-center gap-2 px-4 py-1.5 text-xs">
          <span className="font-medium text-accent">阅读档案已就绪</span>
          <span className="text-muted">
            {digest.mode === 'fulltext' ? '全文直塞（免通读）' : `${digest.outline.length} 片`}
            {digest.coarse && ' · 章节级精度'}
            {digest.failedChunks > 0 && ` · ${digest.failedChunks} 片未成功`}
            {digest.skeleton && digest.skeleton.nodes.length > 0 && (
              <>
                {' · '}
                <span title="大纲的层级来自这份结构">
                  结构 {digest.skeleton.nodes.length} 节
                  {digest.skeleton.weakFailed && '（抓结构失败，已降级）'}
                </span>
              </>
            )}
            {' · '}
            {new Date(digest.updatedAt).toLocaleDateString('zh-CN')}
          </span>

          <button
            onClick={() => setPanelOpen((v) => !v)}
            className="rounded border border-line px-2 py-0.5 text-muted hover:bg-surface-2 hover:text-fg"
          >
            {panelOpen ? '收起大纲' : '查看大纲'}
          </button>
          <button
            onClick={() => void start(doc, { force: true })}
            className="rounded border border-line px-2 py-0.5 text-muted hover:bg-surface-2 hover:text-fg"
            title="重新通读会重新调用模型（长文需要几十次请求）"
          >
            重新通读
          </button>
          <button
            onClick={() => {
              if (!pendingRemove) {
                setPendingRemove(true);
                return;
              }
              setPendingRemove(false);
              setPanelOpen(false);
              remove(doc.id);
            }}
            className={`rounded px-2 py-0.5 ${
              pendingRemove
                ? 'bg-accent text-accent-fg'
                : 'border border-line text-muted hover:bg-surface-2 hover:text-fg'
            }`}
            title="删除档案不影响原文与标注；3 秒内再点一次确认"
          >
            {pendingRemove ? '确认删除' : '删除档案'}
          </button>

          {stale && (
            <span className="text-[11px] text-red-500" title="原文内容变了，档案里的摘要可能对不上">
              ⚠ 原文已变化，档案可能过期
            </span>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 px-4 py-2 text-xs">
          <button
            onClick={() => void start(doc)}
            className="rounded bg-accent px-2.5 py-1 text-xs font-medium text-accent-fg hover:opacity-90"
          >
            {useMock ? '让 AI 通读全文（演示）' : '让 AI 通读全文'}
          </button>

          <span className="text-muted">
            {!estimate
              ? ''
              : estimate.chunks > 0
                ? `全文 ${formatChars(estimate.chars)}字 · 预计 ${estimate.chunks} 片${
                    estimate.coarse ? '（超长，章节级精度）' : ''
                  }`
                : `全文 ${formatChars(estimate.chars)}字 · 在直通阈值内，提问时整本直接送入上下文`}
          </span>

          {error && (
            <span className="text-[11px] text-red-500" title={error}>
              通读失败：{error}
            </span>
          )}
        </div>
      )}

      {panelOpen && digest && (
        <DigestPanel doc={doc} digest={digest} onClose={() => setPanelOpen(false)} onJump={jump} />
      )}
    </div>
  );
}

function formatChars(n: number): string {
  return n >= 10000 ? `${(n / 10000).toFixed(1)} 万` : `${n}`;
}
