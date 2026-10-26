import type { Block } from '../../types';

/**
 * 单个文本块的渲染
 * ------------------------------------------------------------
 * ★ data-block-id 是整条「标注」链路的起点：
 *   M2 里用户选中文字时，Selection 的容器节点会向上查找最近的 [data-block-id]，
 *   从而算出「这段的第几个字符到第几个字符」。所以这个属性必须在 M1 就加好。
 */
export default function BlockView({ block }: { block: Block }) {
  return (
    <p
      data-block-id={block.id}
      data-block-index={block.index}
      className="mb-4 leading-7 tracking-wide"
    >
      {block.text}
    </p>
  );
}
