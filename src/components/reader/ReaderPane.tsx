import { useMemo, useState } from 'react';
import { useDocStore } from '../../store/useDocStore';
import { useImportDocs } from '../../hooks/useImportDocs';
import BlockView from './BlockView';
import TabBar from './TabBar';

/**
 * 右栏：阅读区（M1）
 * ------------------------------------------------------------
 * 本期职责：显示已导入文档的标签卡 + 分段正文，支持「点击导入」与「拖拽导入」。
 * 后续：M2 在此之上加标注层，M5 加检索侧栏。
 */
export default function ReaderPane() {
  const docs = useDocStore((s) => s.docs);
  const activeDocId = useDocStore((s) => s.activeDocId);
  const setActiveDoc = useDocStore((s) => s.setActiveDoc);
  const removeDoc = useDocStore((s) => s.removeDoc);
  const importDocs = useImportDocs();

  // 拖放高亮态
  const [dragOver, setDragOver] = useState(false);

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeDocId) ?? null,
    [docs, activeDocId],
  );

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files.length > 0) {
      await importDocs(e.dataTransfer.files);
    }
  };

  return (
    <div
      className="flex h-full flex-col bg-bg"
      onDragOver={(e) => {
        e.preventDefault(); // 不阻止默认行为的话，浏览器会直接打开该文件
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      <TabBar
        docs={docs}
        activeDocId={activeDocId}
        onSelect={setActiveDoc}
        onClose={removeDoc}
      />

      <div className="scroll-thin relative flex-1 overflow-auto p-8">
        {activeDoc ? (
          <article className="mx-auto max-w-2xl text-[15px]">
            <h1 className="mb-6 text-lg font-semibold">{activeDoc.title}</h1>
            {activeDoc.blocks.map((block) => (
              <BlockView key={block.id} block={block} />
            ))}
          </article>
        ) : (
          <EmptyState />
        )}

        {dragOver && (
          <div className="pointer-events-none absolute inset-4 flex items-center justify-center rounded-lg border-2 border-dashed border-accent bg-surface/80 text-sm text-accent">
            松手即可导入 TXT / Markdown
          </div>
        )}
      </div>

      <div className="h-12 shrink-0 border-t border-line bg-surface px-4">
        <div className="flex h-full items-center gap-2 text-xs text-muted">
          <span>底部横条色板（M2）</span>
          {['yellow', 'green', 'blue', 'pink', 'purple', 'ai'].map((c) => (
            <span key={c} className={`hl hl-${c} h-5 w-5 rounded`} title={c} />
          ))}
          {activeDoc && (
            <span className="ml-auto">
              {activeDoc.blocks.length} 段 · 约 {countChars(activeDoc)} 字
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="mx-auto max-w-md text-center text-sm text-muted">
      <p className="mb-2">还没有导入任何文本</p>
      <p>点击顶栏「导入」，或把 .txt / .md 文件直接拖到这里</p>
    </div>
  );
}

function countChars(doc: { blocks: { text: string }[] }) {
  return doc.blocks.reduce((sum, b) => sum + b.text.length, 0);
}
