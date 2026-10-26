import { USER_COLORS } from '../../store/useAnnStore';
import type { ColorToken } from '../../types';

/**
 * 选区浮动工具条
 * ------------------------------------------------------------
 * 鼠标松开选中文字后，在选区上方弹出：点色块即以此色创建标注，点「批注」创建并打开批注框。
 * 定位：fixed + translate(-50%, -100%)，让工具条以选区中心为锚点浮在其正上方。
 */
interface SelectionToolbarProps {
  x: number;
  y: number;
  currentColor: ColorToken;
  onCreate: (color: ColorToken) => void;
  onCreateWithNote: () => void;
}

export default function SelectionToolbar({
  x,
  y,
  currentColor,
  onCreate,
  onCreateWithNote,
}: SelectionToolbarProps) {
  return (
    <div
      className="fixed z-40 -translate-x-1/2 -translate-y-full rounded-lg border border-line bg-surface px-2 py-1.5 shadow-lg"
      style={{ left: x, top: y - 6 }}
      onMouseDown={(e) => e.preventDefault()} // 防止点工具条时把选区弄丢
    >
      <div className="flex items-center gap-1.5">
        {USER_COLORS.map((c) => (
          <button
            key={c}
            title={`用${c}标注`}
            onClick={() => onCreate(c)}
            className={`hl hl-${c} h-6 w-6 rounded border ${
              c === currentColor ? 'border-accent ring-2 ring-accent' : 'border-line'
            }`}
          />
        ))}
        <div className="mx-1 h-6 w-px bg-line" />
        <button
          onClick={onCreateWithNote}
          className="rounded px-2 py-1 text-xs text-fg hover:bg-surface-2"
        >
          批注…
        </button>
      </div>
    </div>
  );
}
