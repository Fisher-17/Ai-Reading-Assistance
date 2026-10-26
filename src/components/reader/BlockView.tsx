import { Fragment, useMemo } from 'react';
import type { Annotation, Block } from '../../types';
import { segmentBlock } from '../../core/segment';

/**
 * 段落渲染 + 标注层
 * ------------------------------------------------------------
 * 渲染流程：Block.text + 该段的标注 → segmentBlock() 切成互不重叠的小段 →
 * 无标注的段渲染成纯文本，有标注的段渲染成 <mark>。
 *
 * 重叠处理（本期方案）：最上层（最后创建）的颜色作为背景色，
 * 第二层用 inset 下边框露出来 —— 这样两条交叉标注都能被看见。
 */
interface BlockViewProps {
  block: Block;
  annotations: Annotation[];
  selectedId: string | null;
  onOpenAnnotation: (id: string, x: number, y: number) => void;
}

export default function BlockView({
  block,
  annotations,
  selectedId,
  onOpenAnnotation,
}: BlockViewProps) {
  const segments = useMemo(
    () => segmentBlock(block.text, annotations),
    [block.text, annotations],
  );
  const map = useMemo(
    () => new Map(annotations.map((a) => [a.id, a])),
    [annotations],
  );

  return (
    <p
      data-block-id={block.id}
      data-block-index={block.index}
      className="mb-4 leading-7 tracking-wide"
    >
      {segments.map((seg, i) => {
        if (seg.annotationIds.length === 0) {
          return <Fragment key={i}>{seg.text}</Fragment>;
        }

        // annotationIds 按顺序 push，最后一个即"最上层"
        const topId = seg.annotationIds[seg.annotationIds.length - 1];
        const top = map.get(topId);
        if (!top) return <Fragment key={i}>{seg.text}</Fragment>;

        const second =
          seg.annotationIds.length > 1
            ? map.get(seg.annotationIds[seg.annotationIds.length - 2])
            : undefined;

        return (
          <mark
            key={i}
            data-ann-id={topId}
            className={`hl hl-${top.color} ${selectedId === topId ? 'hl-selected' : ''}`}
            style={
              second ? { boxShadow: `inset 0 -2px 0 var(--hl-${second.color})` } : undefined
            }
            title={top.note ? `批注：${top.note}` : undefined}
            onClick={(e) => onOpenAnnotation(topId, e.clientX, e.clientY)}
            onContextMenu={(e) => {
              e.preventDefault(); // 有标注的地方接管右键，弹出我们自己的菜单
              onOpenAnnotation(topId, e.clientX, e.clientY);
            }}
          >
            {seg.text}
          </mark>
        );
      })}
    </p>
  );
}
