/** 左栏占位：M3 开始接入真实对话 */
export default function ChatPanel() {
  return (
    <div className="flex h-full flex-col bg-surface">
      <div className="border-b border-line px-4 py-2 text-sm font-medium">对话</div>
      <div className="flex flex-1 items-center justify-center p-6">
        <p className="text-center text-sm text-muted">
          这里是对话区。
          <br />
          M3 阶段将接入 AI 流式对话，并在气泡里显示原文标注链接。
        </p>
      </div>
      <div className="border-t border-line p-3">
        <div className="rounded border border-line bg-surface-2 px-3 py-2 text-sm text-muted">
          输入框（M3）
        </div>
      </div>
    </div>
  );
}
