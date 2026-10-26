import { USER_COLORS, useAnnStore } from '../../store/useAnnStore';
import type { ColorToken } from '../../types';

/**
 * 底部横条色板
 * ------------------------------------------------------------
 * 两组颜色：
 * 1.「我的标注」：决定下一个标注用什么颜色（当前画笔）；
 * 2.「AI 标注」：决定 AI 标注的显示颜色 —— 改它，所有 AI 标注立即变色，
 *    原理是把 CSS 变量 --hl-ai 指向另一个色值，不需要遍历修改任何数据。
 */
interface ColorPaletteProps {
  /** 当前文档可见标注数 */
  count: number;
  /** 当前文档被隐藏的标注数 */
  hiddenCount: number;
  onClear: () => void;
  onUnhide: () => void;
}

export default function ColorPalette({
  count,
  hiddenCount,
  onClear,
  onUnhide,
}: ColorPaletteProps) {
  const userColor = useAnnStore((s) => s.userColor);
  const aiColor = useAnnStore((s) => s.aiColor);
  const showAnnotations = useAnnStore((s) => s.showAnnotations);
  const setUserColor = useAnnStore((s) => s.setUserColor);
  const setAiColor = useAnnStore((s) => s.setAiColor);
  const toggleShowAnnotations = useAnnStore((s) => s.toggleShowAnnotations);

  return (
    <div className="flex h-12 shrink-0 items-center gap-3 border-t border-line bg-surface px-4 text-xs">
      <div className="flex items-center gap-1.5">
        <span className="text-muted">我的标注</span>
        {USER_COLORS.map((c) => (
          <Swatch
            key={c}
            color={c}
            active={userColor === c}
            onClick={() => setUserColor(c)}
          />
        ))}
      </div>

      <div className="h-6 w-px bg-line" />

      <div className="flex items-center gap-1.5">
        <span className="text-muted">AI 标注</span>
        {USER_COLORS.map((c) => (
          <Swatch
            key={c}
            color={c}
            active={aiColor === c}
            onClick={() => setAiColor(c)}
          />
        ))}
        <span className={`hl hl-ai ml-1 h-5 w-5 rounded`} title="AI 标注实际显示效果" />
      </div>

      <div className="ml-auto flex items-center gap-2">
        {hiddenCount > 0 && (
          <button
            onClick={onUnhide}
            className="rounded px-2 py-1 text-muted hover:bg-surface-2"
            title="把所有隐藏的标注恢复显示"
          >
            恢复隐藏的 {hiddenCount} 条
          </button>
        )}
        <button
          onClick={toggleShowAnnotations}
          className="rounded px-2 py-1 text-muted hover:bg-surface-2"
          title="隐藏 / 显示全部标注"
        >
          {showAnnotations ? '隐藏标注' : '显示标注'}
        </button>
        <button
          onClick={onClear}
          className="rounded px-2 py-1 text-muted hover:bg-surface-2"
          title="清空当前文档的所有标注"
        >
          清空
        </button>
        <span className="text-muted">{count} 条标注</span>
      </div>
    </div>
  );
}

function Swatch({
  color,
  active,
  onClick,
}: {
  color: ColorToken;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      title={color}
      className={`hl hl-${color} h-6 w-6 rounded border ${
        active ? 'border-accent ring-2 ring-accent' : 'border-line'
      }`}
    />
  );
}
