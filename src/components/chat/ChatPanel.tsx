import { useEffect, useMemo, useRef, useState } from 'react';
import { useChatStore } from '../../store/useChatStore';
import { useDocStore } from '../../store/useDocStore';
import { useAnnStore } from '../../store/useAnnStore';
import { buildContextBundle } from '../../core/context';
import { getDigest } from '../../store/useDigestStore';
import type { Ref } from '../../types';
import MessageBubble from './MessageBubble';
import Composer from './Composer';
import SettingsDialog from './SettingsDialog';
import ChatSearch from './ChatSearch';
import { useUiStore } from '../../store/useUiStore';

/** 左栏：对话区（M3） */
export default function ChatPanel() {
  const messages = useChatStore((s) => s.messages);
  const streaming = useChatStore((s) => s.streaming);
  const draftQuotes = useChatStore((s) => s.draftQuotes);
  const send = useChatStore((s) => s.send);
  const stop = useChatStore((s) => s.stop);
  const clear = useChatStore((s) => s.clear);
  const removeDraftQuote = useChatStore((s) => s.removeDraftQuote);
  const clearDraftQuotes = useChatStore((s) => s.clearDraftQuotes);
  const addDraftQuote = useChatStore((s) => s.addDraftQuote);
  const config = useChatStore((s) => s.config);
  const useMock = useChatStore((s) => s.useMock);
  const setConfig = useChatStore((s) => s.setConfig);
  const setUseMock = useChatStore((s) => s.setUseMock);
  const weakRead = useChatStore((s) => s.weakRead);
  const setWeakRead = useChatStore((s) => s.setWeakRead);

  const docs = useDocStore((s) => s.docs);
  const activeDocId = useDocStore((s) => s.activeDocId);
  const setActiveDoc = useDocStore((s) => s.setActiveDoc);

  // M4：点气泡里的引用链接 → 切到对应文档 + 让原标注处闪烁
  const annotations = useAnnStore((s) => s.annotations);
  const focusAnnotation = useAnnStore((s) => s.focusAnnotation);
  const showAnnotations = useAnnStore((s) => s.showAnnotations);
  const toggleShowAnnotations = useAnnStore((s) => s.toggleShowAnnotations);

  const [showSettings, setShowSettings] = useState(false);
  const [draft, setDraft] = useState('');
  /** M7.4：发送前先告诉用户"这次会带上哪些原文"，避免"AI 到底看了什么"全靠猜 */
  const [contextHint, setContextHint] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  const chatSearchOpen = useUiStore((s) => s.chatSearchOpen);
  const newConversation = useChatStore((s) => s.newConversation);

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeDocId) ?? null,
    [docs, activeDocId],
  );

  // 新消息或流式追加时自动滚到底部
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  /** 上下文以"引用所在文档"为准（可能不是当前激活的文档） */
  const contextDoc = useMemo(
    () =>
      draftQuotes[0]
        ? (docs.find((d) => d.id === draftQuotes[0].docId) ?? activeDoc)
        : activeDoc,
    [draftQuotes, docs, activeDoc],
  );

  // M7.4：边打字边估算这次会带上什么（250ms 防抖 —— 检索是纯前端计算，但要遍历索引，
  // 每个按键都跑一遍会在长文上感觉到卡）
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!contextDoc) {
        setContextHint('');
        return;
      }
      const bundle = buildContextBundle({
        doc: contextDoc,
        digest: getDigest(contextDoc.id),
        question: draft,
        quotes: draftQuotes,
        readPositionBlockId: useDocStore.getState().readPositionBlockId,
      });

      const parts: string[] = [];
      if (bundle.layers.digest) parts.push('档案');
      if (bundle.layers.focus > 0) parts.push(`选区 ${bundle.layers.focus} 段`);
      if (bundle.layers.retrieval > 0) parts.push(`${bundle.layers.retrieval} 个相关段落`);
      if (bundle.layers.fallback > 0) parts.push(`${bundle.layers.fallback} 个代表段落`);
      setContextHint(parts.length > 0 ? `本次将参考：${parts.join(' + ')}` : '');
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draft, draftQuotes, contextDoc]);

  const handleSend = (text: string) => {

    // M7.2 三层上下文：档案层（全书视角，有档案就永不为空）
    //              + 检索层（按问题召回最相关的段落）
    //              + 焦点层（选区 ±2 段，优先级最高）
    // 于是"一个字都不选"也能带着原文去提问。
    const bundle = buildContextBundle({
      doc: contextDoc,
      digest: getDigest(contextDoc?.id ?? null),
      question: text,
      quotes: draftQuotes,
      // 没选文字时，"正在看的那一段"当成注意力信号喂给检索层
      readPositionBlockId: useDocStore.getState().readPositionBlockId,
    });

    void send(text, bundle.text, contextDoc?.id);
  };

  /** 拖进输入框的标注 id → 查成引用加进去（可能被拖多条，也可能拖到别的东西） */
  const handleDropAnnotations = (ids: string[]) => {
    for (const id of ids) {
      const ann = annotations.find((a) => a.id === id);
      if (!ann) continue;
      addDraftQuote({
        docId: ann.docId,
        blockId: ann.anchor.blockId,
        text: ann.anchor.quote,
        annotationId: ann.id,
        note: ann.note,
      });
    }
  };

  const handleJump = (ref: Ref) => {
    if (ref.docId !== activeDocId) setActiveDoc(ref.docId);
    if (!showAnnotations) toggleShowAnnotations(); // 全局隐藏时先打开，否则跳过去看不到
    if (ref.annotationId) focusAnnotation(ref.annotationId);
  };

  return (
    <div className="flex h-full flex-col bg-surface">
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-line px-3 text-xs">
        <span className="font-medium">对话</span>
        <span className="rounded bg-surface-2 px-1.5 py-0.5 text-muted">
          {useMock ? '演示模式' : config.model}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={() => newConversation()}
            className="rounded px-2 py-1 text-muted hover:bg-surface-2"
            title="新建对话"
          >
            ＋
          </button>
          <button
            onClick={() => setShowSettings(true)}
            className="rounded px-2 py-1 text-muted hover:bg-surface-2"
            title="AI 连接设置"
          >
            ⚙
          </button>
          <button
            onClick={clear}
            className="rounded px-2 py-1 text-muted hover:bg-surface-2"
            title="清空当前对话"
          >
            清空
          </button>
        </div>
      </div>

      {chatSearchOpen && <ChatSearch />}

      <div ref={listRef} className="scroll-thin flex-1 space-y-3 overflow-auto p-3">
        {messages.length === 0 ? (
          <p className="mt-8 text-center text-xs leading-6 text-muted">
            先在右栏导入文本、选中一段文字，
            <br />
            或把原文中的标注<b>拖进下面的输入框</b>，
            <br />
            再在这里提问，AI 会基于这些原文回答。
            <br />
            <br />
            当前为{useMock ? '演示模式（离线假回答）' : `真实模型 ${config.model}`}
            ，可在 ⚙ 里切换。
          </p>
        ) : (
          messages.map((m) => <MessageBubble key={m.id} message={m} onJump={handleJump} />)
        )}
      </div>

      <Composer
        streaming={streaming}
        quotes={draftQuotes}
        value={draft}
        onChange={setDraft}
        contextHint={contextHint}
        onRemoveQuote={removeDraftQuote}
        onClearQuotes={clearDraftQuotes}
        onDropAnnotations={handleDropAnnotations}
        onSend={handleSend}
        onStop={stop}
      />

      {showSettings && (
        <SettingsDialog
          config={config}
          useMock={useMock}
          weakRead={weakRead}
          onSave={(c, m, w) => {
            setConfig(c);
            setUseMock(m);
            setWeakRead(w);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
