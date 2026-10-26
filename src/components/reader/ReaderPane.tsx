/** 右栏占位：M1 支持导入，M2 支持标注，底部色板随之一同实现 */
export default function ReaderPane() {
  return (
    <div className="flex h-full flex-col bg-bg">
      <div className="flex h-9 items-center gap-1 border-b border-line bg-surface px-2 text-sm text-muted">
        <span className="rounded bg-surface-2 px-2 py-0.5">标签卡（M1）</span>
      </div>

      <div className="scroll-thin flex-1 overflow-auto p-8">
        <div className="mx-auto max-w-2xl">
          <p className="text-center text-sm text-muted">
            这里是阅读区。M1 阶段支持拖入 TXT / Markdown 并按段渲染。
          </p>
        </div>
      </div>

      <div className="h-12 shrink-0 border-t border-line bg-surface px-4">
        <div className="flex h-full items-center gap-2 text-xs text-muted">
          <span>底部横条色板（M2）</span>
          {['yellow', 'green', 'blue', 'pink', 'purple', 'ai'].map((c) => (
            <span key={c} className={`hl hl-${c} h-5 w-5 rounded`} title={c} />
          ))}
        </div>
      </div>
    </div>
  );
}
