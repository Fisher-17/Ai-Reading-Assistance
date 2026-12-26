import { Fragment, useMemo } from 'react';
import type { Annotation, Block } from '../../types';
import { segmentBlock } from '../../core/segment';
import { ANNOTATION_MIME, encodeAnnotationIds } from '../../core/dnd';

/**
 * 段落渲染 + 标注层
 * ------------------------------------------------------------
 * 渲染流程：Block.text + 该段的标注 → segmentBlock() 切成互不重叠的小段 →
 * 无标注的段渲染成纯文本，有标注的段渲染成 <mark>。
 *
 * 重叠处理（本期方案）：最上层（最后创建）的颜色作为背景色，
 * 第二层用 inset 下边框露出来 —— 这样两条交叉标注都能被看见。
 *
 * 每个 <mark> 都是 draggable：拖到左栏输入框就变成"这次提问的依据"。
 * 代价：从高亮内部开始拖动鼠标时不会选中文字（浏览器判定为拖元素），
 * 想跨高亮选文字，从高亮外的文字开始拖即可。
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
            draggable
            onDragStart={(e) => {
              // 把这条标注的 id 放进 dataTransfer：拖到左边输入框即可作为提问依据
              e.dataTransfer.setData(ANNOTATION_MIME, encodeAnnotationIds([topId]));
              e.dataTransfer.effectAllowed = 'copy';
            }}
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
            {/* M7.3：AI 引用的角标 —— 与回答正文里的 [n] 同一个号，点它反跳回那条回答 */}
            {top.cite !== undefined && (
              <sup
                data-cite={top.cite}
                className="cite-badge"
                title={`回答里的引用 [${top.cite}]，点击跳到那条回答`}
                onClick={(e) => {
                  e.stopPropagation(); // 别触发 mark 的"打开批注菜单"
                  jumpToMessage(top.messageId);
                }}
              >
                {top.cite}
              </sup>
            )}
          </mark>
        );
      })}
    </p>
  );
}

/** 原文角标 → 对话气泡：照着 M4「气泡 → 原文闪烁」那条路反向走一遍 */
function jumpToMessage(messageId?: string): void {
  if (!messageId) return;
  const el = document.querySelector<HTMLElement>(`[data-message-id="${messageId}"]`);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.add('bubble-flash');
  window.setTimeout(() => el.classList.remove('bubble-flash'), 1600);
}
