import type { Doc } from '../../types';

/** 标签卡：多文档同时打开（用户和 AI 后续可在多个文本上标注） */
interface TabBarProps {
  docs: Doc[];
  activeDocId: string | null;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
}

export default function TabBar({ docs, activeDocId, onSelect, onClose }: TabBarProps) {
  if (docs.length === 0) return null;

  return (
    <div className="flex h-9 shrink-0 items-stretch gap-1 overflow-x-auto border-b border-line bg-surface px-2">
      {docs.map((doc) => {
        const active = doc.id === activeDocId;
        return (
          <div
            key={doc.id}
            onClick={() => onSelect(doc.id)}
            title={`${doc.title}（${doc.blocks.length} 段）`}
            className={`group flex max-w-[180px] shrink-0 cursor-pointer items-center gap-1 rounded-t px-2 text-xs ${
              active
                ? 'bg-bg font-medium text-fg'
                : 'text-muted hover:bg-surface-2'
            }`}
          >
            <span className="truncate">{doc.title}</span>
            <span className="text-[10px] text-muted">{doc.blocks.length}</span>
            <button
              onClick={(e) => {
                e.stopPropagation(); // 阻止冒泡，否则点关闭会同时触发"选中该标签"
                onClose(doc.id);
              }}
              className="ml-0.5 rounded px-1 text-muted hover:bg-line hover:text-fg"
              title="关闭标签（记录仍留在 records/ 里，可随时从『文本记录』勾回）"
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
