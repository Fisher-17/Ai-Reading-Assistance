import { useMemo, useState } from 'react';
import type { Annotation, Block } from '../../types';
import { useAnnStore } from '../../store/useAnnStore';
import { ANNOTATION_MIME, encodeAnnotationIds } from '../../core/dnd';

/**
 * 检索标注面板（M5）
 * ------------------------------------------------------------
 * 需求 4.2「标注可以隐藏、检索」。
 * 搜索范围：当前文档的标注，按「原文片段 + 批注内容」匹配，可按作者过滤。
 * 点击结果 → 复用 M4 的 focusAnnotation()，滚到原文并闪烁。
 */
interface AnnotationListProps {
  blocks: Block[];
  annotations: Annotation[];
}

export default function AnnotationList({ blocks, annotations }: AnnotationListProps) {
  const focusAnnotation = useAnnStore((s) => s.focusAnnotation);
  const [query, setQuery] = useState('');
  const [author, setAuthor] = useState<'all' | 'user' | 'ai'>('all');

  // 段号对照表：blockId → 第几段（从 1 开始，符合人的阅读习惯）
  const indexById = useMemo(
    () => new Map(blocks.map((b, i) => [b.id, i + 1])),
    [blocks],
  );

  const results = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return annotations
      .filter((a) => (author === 'all' ? true : a.author === author))
      .filter((a) => {
        if (!keyword) return true;
        return (
          a.anchor.quote.toLowerCase().includes(keyword) ||
          (a.note ?? '').toLowerCase().includes(keyword)
        );
      })
      .sort((a, b) => a.createdAt - b.createdAt)
      .slice(0, 100); // 只显示前 100 条，防止长文档卡顿
  }, [annotations, author, query]);

  return (
    <div className="max-h-52 shrink-0 overflow-auto border-b border-line bg-surface px-3 py-2">
      <div className="mb-2 flex items-center gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="检索标注（原文或批注）"
          className="flex-1 rounded border border-line bg-bg px-2 py-1 text-xs outline-none focus:border-accent"
        />
        {(['all', 'user', 'ai'] as const).map((key) => (
          <button
            key={key}
            onClick={() => setAuthor(key)}
            className={`rounded px-2 py-1 text-xs ${
              author === key ? 'bg-accent text-accent-fg' : 'text-muted hover:bg-surface-2'
            }`}
          >
            {key === 'all' ? '全部' : key === 'user' ? '我的' : 'AI'}
          </button>
        ))}
      </div>

      {results.length === 0 ? (
        <p className="py-2 text-center text-xs text-muted">没有匹配的标注</p>
      ) : (
        <ul className="space-y-1">
          {results.map((a) => (
            <li key={a.id}>
              <button
                onClick={() => focusAnnotation(a.id)}
                draggable
                onDragStart={(e) => {
                  // 从列表里也能直接把标注拖进左栏输入框
                  e.dataTransfer.setData(ANNOTATION_MIME, encodeAnnotationIds([a.id]));
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                className="flex w-full items-start gap-2 rounded px-1 py-1 text-left hover:bg-surface-2"
                title="点击跳转到原文；拖到左栏输入框可作为提问依据"
              >
                <span className={`hl hl-${a.color} mt-1 h-3 w-3 shrink-0 rounded-sm`} />
                <span className="flex-1 text-xs">
                  <span className="text-muted">第{indexById.get(a.anchor.blockId) ?? '?'}段 · </span>
                  <span className="line-clamp-1">{a.anchor.quote}</span>
                  {a.note && <span className="block text-[11px] text-muted">批注：{a.note}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
