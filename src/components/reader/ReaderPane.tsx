import { useEffect, useMemo, useRef, useState } from 'react';
import { useDocStore } from '../../store/useDocStore';
import { useAnnStore } from '../../store/useAnnStore';
import { useChatStore } from '../../store/useChatStore';
import { useImportDocs } from '../../hooks/useImportDocs';
import { rangeToAnchors } from '../../core/anchor';
import { groupByBlock } from '../../core/segment';
import { uid } from '../../core/id';
import type { Annotation, ColorToken } from '../../types';
import BlockView from './BlockView';
import TabBar from './TabBar';
import DigestBar from './DigestBar';
import AnnotationList from './AnnotationList';
import ColorPalette from '../annot/ColorPalette';
import { useUiStore } from '../../store/useUiStore';
import SelectionToolbar from '../annot/SelectionToolbar';
import AnnotationPopover from '../annot/AnnotationPopover';

/** 模块级空数组：保持引用稳定，避免没有标注的段落每次渲染都触发 useMemo 重算 */
const EMPTY: Annotation[] = [];

/**
 * 右栏：阅读 + 标注（M2）
 * ------------------------------------------------------------
 * 交互流程：
 *   选中文字 → mouseup 记录 Range 并弹出浮动工具条 → 点色块/批注 →
 *   rangeToAnchors() 换算成 Anchor → 存入 useAnnStore → 段落重新分段渲染出 <mark>。
 *   已标注的文字：左键或右键打开菜单（改色 / 改范围 / 改批注 / 隐藏 / 删除）。
 */
export default function ReaderPane() {
  const docs = useDocStore((s) => s.docs);
  const activeDocId = useDocStore((s) => s.activeDocId);
  const setActiveDoc = useDocStore((s) => s.setActiveDoc);
  const closeDoc = useDocStore((s) => s.closeDoc);
  const importDocs = useImportDocs();

  const allAnnotations = useAnnStore((s) => s.annotations);
  const showAnnotations = useAnnStore((s) => s.showAnnotations);
  const userColor = useAnnStore((s) => s.userColor);
  const addAnnotations = useAnnStore((s) => s.addAnnotations);
  const updateAnnotation = useAnnStore((s) => s.updateAnnotation);
  const clearByDoc = useAnnStore((s) => s.clearByDoc);
  const unhideByDoc = useAnnStore((s) => s.unhideByDoc);

  // 选中的文字同时成为"待发送的引用"，左栏输入框会显示这个 chip
  const setSelectionQuote = useChatStore((s) => s.setSelectionQuote);

  const annSearchOpen = useUiStore((s) => s.annSearchOpen);

  const [dragOver, setDragOver] = useState(false);
  const [toolbar, setToolbar] = useState<{ x: number; y: number } | null>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** 「调整范围」模式下待更新的标注 id */
  const [pendingRangeId, setPendingRangeId] = useState<string | null>(null);

  const selectionRef = useRef<Range | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeDocId) ?? null,
    [docs, activeDocId],
  );

  const docAnnotations = useMemo(
    () => allAnnotations.filter((a) => a.docId === activeDocId),
    [allAnnotations, activeDocId],
  );

  // 两个层级都能隐藏：全局开关（底部色板）+ 单条 hidden 标记（右键菜单）
  const visibleAnnotations = useMemo(
    () => (showAnnotations ? docAnnotations.filter((a) => !a.hidden) : []),
    [docAnnotations, showAnnotations],
  );

  const grouped = useMemo(() => groupByBlock(visibleAnnotations), [visibleAnnotations]);
  const hiddenCount = useMemo(
    () => docAnnotations.filter((a) => a.hidden).length,
    [docAnnotations],
  );

  // M4：对话气泡里的「引用链接」指向某条标注 → 滚过去并闪三下
  const focusedAnnId = useAnnStore((s) => s.focusedAnnId);
  const focusSeq = useAnnStore((s) => s.focusSeq);
  useEffect(() => {
    if (!focusedAnnId) return;
    const el = document.querySelector<HTMLElement>(`[data-ann-id="${focusedAnnId}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('hl-flash');
    const timer = setTimeout(() => el.classList.remove('hl-flash'), 1600);
    return () => {
      clearTimeout(timer);
      el.classList.remove('hl-flash');
    };
    // 依赖 focusSeq 而不是 id：连点同一个链接时 id 不变，靠自增的序号重新触发
  }, [focusSeq, focusedAnnId]);

  /**
   * M7.3：上报「当前阅读位置」= 视口里第一个可见的段落
   * ------------------------------------------------------------
   * 没选文字时，这就是唯一的注意力信号：检索层拿它当位置先验，
   * 定位消歧拿它当兜底 hint（模型没回传 blockHint 时）。
   * 用「滚动 + rAF 节流」而不是 IntersectionObserver：
   * 判断的是"最靠上且底部露出来的那一段"，纯几何判断更简单也更稳。
   */
  const setReadPosition = useDocStore((s) => s.setReadPosition);
  useEffect(() => {
    const container = contentRef.current;
    if (!container || !activeDoc) return;

    let frame = 0;
    const report = () => {
      const blocks = container.querySelectorAll<HTMLElement>('[data-block-id]');
      const top = container.getBoundingClientRect().top + 8;
      for (const el of blocks) {
        if (el.getBoundingClientRect().bottom > top) {
          setReadPosition(el.dataset.blockId ?? null);
          return;
        }
      }
    };

    const onScroll = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(report);
    };

    onScroll(); // 切换文档后立刻上报一次，不等用户滚
    container.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      container.removeEventListener('scroll', onScroll);
      window.cancelAnimationFrame(frame);
    };
  }, [activeDoc, setReadPosition]);

  /** 鼠标松开：捕获选区，弹出浮动工具条 */
  const handleMouseUp = () => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      // 普通点击（没有选中任何文字）：收起工具条，并取消标注的选中态
      setToolbar(null);
      setSelectedId(null);
      selectionRef.current = null;
      return;
    }
    const range = selection.getRangeAt(0);
    if (!contentRef.current?.contains(range.commonAncestorContainer)) {
      setToolbar(null);
      return;
    }

    // 「调整范围」模式：把新选区直接写回那条标注
    if (pendingRangeId && activeDoc) {
      const anchors = rangeToAnchors(range, activeDoc.blocks);
      if (anchors.length > 0) {
        updateAnnotation(pendingRangeId, { anchor: anchors[0] });
      }
      setPendingRangeId(null);
      selection.removeAllRanges();
      setToolbar(null);
      return;
    }

    selectionRef.current = range.cloneRange();
    const rect = range.getBoundingClientRect();
    setToolbar({ x: rect.left + rect.width / 2, y: rect.top });

    // 同步给左侧输入框：选了什么就问什么（只取前 200 字，避免塞爆上下文）
    if (activeDoc) {
      const anchors = rangeToAnchors(range, activeDoc.blocks);
      if (anchors.length > 0) {
        setSelectionQuote({
          docId: activeDoc.id,
          blockId: anchors[0].blockId,
          text: selection.toString().trim().slice(0, 200),
        });
      }
    }
  };

  /** 用当前选区创建标注（跨段落选区会拆成多条） */
  const createAnnotation = (color: ColorToken, withNote: boolean) => {
    const range = selectionRef.current;
    if (!range || !activeDoc) return;

    const anchors = rangeToAnchors(range, activeDoc.blocks);
    if (anchors.length === 0) return;

    const now = Date.now();
    const list: Annotation[] = anchors.map((anchor) => ({
      id: uid('ann'),
      docId: activeDoc.id,
      author: 'user',
      anchor,
      color,
      createdAt: now,
      updatedAt: now,
    }));

    addAnnotations(list);
    window.getSelection()?.removeAllRanges();
    selectionRef.current = null;

    const pos = toolbar;
    setToolbar(null);
    if (withNote && pos) {
      setSelectedId(list[0].id);
      setMenu({ id: list[0].id, x: pos.x, y: pos.y });
    }
  };

  const openAnnotation = (id: string, x: number, y: number) => {
    setSelectedId(id);
    setMenu({ id, x, y });
  };

  /** 关闭菜单时必须同时清掉选中态，否则高亮会一直顶着那个蓝框 */
  const closeMenu = () => {
    setMenu(null);
    setSelectedId(null);
  };

  const menuAnnotation = menu
    ? (docAnnotations.find((a) => a.id === menu.id) ?? null)
    : null;

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files.length > 0) await importDocs(e.dataTransfer.files);
  };

  return (
    <div
      className="flex h-full flex-col bg-bg"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      <TabBar
        docs={docs}
        activeDocId={activeDocId}
        onSelect={setActiveDoc}
        onClose={closeDoc}
      />

      {/* M7.1：先让 AI 通读全文，之后的提问才有「全书视角」 */}
      <DigestBar />

      {annSearchOpen && activeDoc && (
        <AnnotationList blocks={activeDoc.blocks} annotations={docAnnotations} />
      )}

      <div
        ref={contentRef}
        onMouseUp={handleMouseUp}
        className="scroll-thin relative flex-1 overflow-auto p-8"
      >
        {activeDoc ? (
          <article className="mx-auto max-w-2xl text-[15px]">
            <h1 className="mb-6 text-lg font-semibold">{activeDoc.title}</h1>
            {activeDoc.blocks.map((block) => (
              <BlockView
                key={block.id}
                block={block}
                annotations={grouped.get(block.id) ?? EMPTY}
                selectedId={selectedId}
                onOpenAnnotation={openAnnotation}
              />
            ))}
          </article>
        ) : (
          <EmptyState />
        )}

        {dragOver && (
          <div className="pointer-events-none absolute inset-4 flex items-center justify-center rounded-lg border-2 border-dashed border-accent bg-surface/80 text-sm text-accent">
            松手即可导入 TXT / Markdown / EPUB
          </div>
        )}
      </div>

      {pendingRangeId && (
        <div className="flex items-center gap-2 border-t border-line bg-surface-2 px-4 py-2 text-xs text-accent">
          <span>请重新选中一段文字，作为这条标注的新范围</span>
          <button
            onClick={() => setPendingRangeId(null)}
            className="rounded border border-line px-2 py-0.5 text-muted"
          >
            取消
          </button>
        </div>
      )}

      <ColorPalette
        count={docAnnotations.length}
        hiddenCount={hiddenCount}
        onUnhide={() => activeDocId && unhideByDoc(activeDocId)}
        onClear={() => {
          if (!activeDocId) return;
          if (window.confirm('清空当前文档的所有标注？（原文不受影响）')) {
            clearByDoc(activeDocId);
          }
        }}
      />

      {toolbar && (
        <SelectionToolbar
          x={toolbar.x}
          y={toolbar.y}
          currentColor={userColor}
          onCreate={(c) => createAnnotation(c, false)}
          onCreateWithNote={() => createAnnotation(userColor, true)}
        />
      )}

      {menu && menuAnnotation && (
        <AnnotationPopover
          annotation={menuAnnotation}
          x={menu.x}
          y={menu.y}
          onClose={closeMenu}
          onRequestRange={(id) => setPendingRangeId(id)}
        />
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="mx-auto max-w-md text-center text-sm text-muted">
      <p className="mb-2">还没有导入任何文本</p>
      <p>点击顶栏「导入」，或把 .txt / .md / .epub / .pdf 文件直接拖到这里</p>
      <p className="mt-4 text-xs">导入后选中任意文字即可标注</p>
    </div>
  );
}
