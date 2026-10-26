import { create } from 'zustand';
import type { Annotation, Conversation, DraftQuote, LlmConfig, Message, Ref } from '../types';
import { uid } from '../core/id';
import { loadSettings, saveSettings } from '../core/storage';
import { buildUserContent, buildUserRefs } from '../core/context';
import { locateQuote } from '../core/locate';
import { SYSTEM_PROMPT_ANNOTATE, AnswerExtractor, parseAiReply } from '../services/aiProtocol';
import { streamChat, explainLlmError, type ChatPayload } from '../services/llm';
import { streamMock } from '../services/mock';
import { deleteConversation, saveConversation } from '../services/db';
import { useAnnStore } from './useAnnStore';
import { getDocState } from './useDocStore';

/**
 * 对话 Store（M3 建立，M4 增加 AI 反向标注，M5 增加「会话」概念）
 * ------------------------------------------------------------
 * M5 的新职责：
 *   conversations[] = 历史会话列表；activeConvId = 当前会话；messages = 当前会话的消息。
 *   新建 / 切换 / 删除会话都在这里，消息变更后防抖写库（db.conversations）。
 */
interface ChatState {
  config: LlmConfig;
  useMock: boolean;
  messages: Message[];
  streaming: boolean;
  /** 本次提问携带的原文引用：0 条、1 条或多条都可以 */
  draftQuotes: DraftQuote[];
  /** 历史会话（按更新时间倒序） */
  conversations: Conversation[];
  activeConvId: string | null;

  setConfig: (config: LlmConfig) => void;
  setUseMock: (v: boolean) => void;
  /** 右栏选中文字：替换掉旧的"选区引用"（拖进来的标注引用保留） */
  setSelectionQuote: (q: DraftQuote | null) => void;
  /** 拖入标注：追加一条（同一条标注或同一段文字不会重复添加） */
  addDraftQuote: (q: DraftQuote) => void;
  removeDraftQuote: (index: number) => void;
  clearDraftQuotes: () => void;
  send: (text: string, context: string, docId?: string) => Promise<void>;
  stop: () => void;
  clear: () => void;

  hydrateConversations: (list: Conversation[]) => void;
  /** 新建会话，返回新会话 id */
  newConversation: () => string;
  switchConversation: (id: string) => void;
  deleteConversation: (id: string) => void;
  /** 导入阅读包时插入一条会话（同 id 已存在则不动）并切过去 */
  importConversation: (conv: Conversation) => void;
}

/** 一次提问最多带几条引用：再多就会把上下文撑得很长（贵 + 容易超 token） */
export const MAX_DRAFT_QUOTES = 8;

/** 模块级保存 AbortController：点"停止"时中断 fetch 流 */
let controller: AbortController | null = null;

const settings = loadSettings();

export const useChatStore = create<ChatState>((set, get) => ({
  config: settings.config,
  useMock: settings.useMock,
  messages: [],
  streaming: false,
  draftQuotes: [],
  conversations: [],
  activeConvId: null,

  setConfig: (config) => set({ config }),
  setUseMock: (useMock) => set({ useMock }),

  setSelectionQuote: (quote) =>
    set((state) => ({
      // 选区代表"当前的注意力焦点"，只保留最新的一条；
      // 但用户拖进来的标注引用要留着，这样"选中一段 + 拖两条标注"可以同时成立
      draftQuotes: [
        ...state.draftQuotes.filter((q) => q.annotationId),
        ...(quote ? [quote] : []),
      ],
    })),

  addDraftQuote: (quote) =>
    set((state) => {
      const duplicated = state.draftQuotes.some((q) =>
        q.annotationId && quote.annotationId
          ? q.annotationId === quote.annotationId // 同一条标注
          : q.blockId === quote.blockId && q.text === quote.text, // 同一段同样的文字
      );
      if (duplicated) return {};
      if (state.draftQuotes.length >= MAX_DRAFT_QUOTES) return {}; // 防止上下文被撑爆
      return { draftQuotes: [...state.draftQuotes, quote] };
    }),

  removeDraftQuote: (index) =>
    set((state) => ({ draftQuotes: state.draftQuotes.filter((_, i) => i !== index) })),

  clearDraftQuotes: () => set({ draftQuotes: [] }),

  send: async (text, context, docId) => {
    if (get().streaming) return;

    // 记住引用所在的第一段（给定位当"大致位置"提示，可消歧）
    const hint = get().draftQuotes[0];

    // 用户气泡底部要列出"这次输入添加进来的标注"：
    // 拖进输入框的 + 选区正好命中已有标注的（所以要带上标注库一起查）
    const userRefs = buildUserRefs(get().draftQuotes, useAnnStore.getState().annotations);
    // 没有当前会话就自动建一个（用户不需要先点"新建"才能说话）
    const convId = get().activeConvId ?? get().newConversation();

    const userMessage: Message = {
      id: uid('msg'),
      role: 'user',
      text,
      createdAt: Date.now(),
      refs: userRefs,
      status: 'done',
    };
    const assistantId = uid('msg');
    const placeholder: Message = {
      id: assistantId,
      role: 'assistant',
      text: '',
      createdAt: Date.now(),
      refs: [],
      status: 'streaming',
    };

    set((state) => ({
      messages: [...state.messages, userMessage, placeholder],
      streaming: true,
      draftQuotes: [], // 发出后清空：引用是"这一次提问"的，不该留到下一次
      // 记录这次会话引用了哪些文档（导出/回溯用）
      conversations: state.conversations.map((c) =>
        c.id === convId && docId && !c.docIds.includes(docId)
          ? { ...c, docIds: [...c.docIds, docId] }
          : c,
      ),
    }));

    const appendDelta = (chunk: string) =>
      set((state) => ({
        messages: state.messages.map((m) =>
          m.id === assistantId ? { ...m, text: m.text + chunk } : m,
        ),
      }));

    const userContent = buildUserContent(text, context);

    const history: ChatPayload[] = get()
      .messages.filter(
        (m) => m.id !== assistantId && m.id !== userMessage.id && m.text.trim().length > 0,
      )
      .map((m) => ({ role: m.role, content: m.text }));
    history.push({ role: 'user', content: userContent });

    controller = new AbortController();

    // M4：流式过程中只把 answer 正文显示出来，不把 JSON 花括号打到界面上
    const extractor = new AnswerExtractor();

    const onDone = (full: string) => {
      const parsed = parseAiReply(full);

      if (parsed) {
        const refs = applyAiAnnotations(parsed.annotations, docId, hint?.blockId, assistantId);
        set((state) => ({
          messages: state.messages.map((m) =>
            m.id === assistantId ? { ...m, text: parsed.answer, refs, status: 'done' } : m,
          ),
          streaming: false,
        }));
        return;
      }

      set((state) => ({
        messages: state.messages.map((m) =>
          m.id === assistantId
            ? { ...m, text: m.text.trim() || full || '（模型没有返回可解析的内容）', status: 'done' }
            : m,
        ),
        streaming: false,
      }));
    };

    const handlers = {
      onDelta: (chunk: string) => {
        const visible = extractor.push(chunk);
        if (visible) appendDelta(visible);
      },
      onDone,
      onError: (error: Error) => {
        set((state) => ({
          messages: state.messages.map((m) =>
            m.id === assistantId
              ? { ...m, text: `⚠️ ${explainLlmError(error)}`, status: 'error' }
              : m,
          ),
          streaming: false,
        }));
      },
    };

    if (get().useMock) {
      await streamMock(
        [{ role: 'system', content: SYSTEM_PROMPT_ANNOTATE }, ...history],
        handlers,
        controller.signal,
      );
    } else {
      await streamChat(
        get().config,
        [{ role: 'system', content: SYSTEM_PROMPT_ANNOTATE }, ...history],
        handlers,
        controller.signal,
      );
    }
  },

  stop: () => {
    controller?.abort();
    controller = null;
    set((state) => ({
      messages: state.messages.map((m) =>
        m.status === 'streaming'
          ? { ...m, status: 'done', text: m.text || '（已停止生成）' }
          : m,
      ),
      streaming: false,
    }));
  },

  clear: () => set({ messages: [], draftQuotes: [] }),

  hydrateConversations: (list) =>
    set((state) => {
      if (list.length === 0) return { conversations: [] };
      const latest = list[0]; // 已从数据库按 updatedAt 倒序取出
      return {
        conversations: list,
        activeConvId: state.activeConvId ?? latest.id,
        messages: state.messages.length > 0 ? state.messages : latest.messages ?? [],
      };
    }),

  newConversation: () => {
    const now = Date.now();
    const conv: Conversation = {
      id: uid('conv'),
      title: '新对话',
      docIds: [],
      messages: [],
      createdAt: now,
      updatedAt: now,
      model: get().useMock ? '演示模式' : get().config.model,
    };
    set((state) => ({
      conversations: [conv, ...state.conversations],
      activeConvId: conv.id,
      messages: [],
      draftQuotes: [],
    }));
    return conv.id;
  },

  importConversation: (conv) =>
    set((state) => {
      // 已有同 id 会话就什么都不做：导入不该覆盖用户现有的记录
      if (state.conversations.some((c) => c.id === conv.id)) return {};
      void saveConversation(conv);
      return {
        conversations: [conv, ...state.conversations],
        activeConvId: conv.id,
        messages: conv.messages ?? [],
        draftQuotes: [],
      };
    }),

  switchConversation: (id) => {
    const conv = get().conversations.find((c) => c.id === id);
    if (!conv) return;
    set({ activeConvId: id, messages: conv.messages ?? [], draftQuotes: [] });
  },

  deleteConversation: (id) =>
    set((state) => {
      void deleteConversation(id);
      const conversations = state.conversations.filter((c) => c.id !== id);
      if (state.activeConvId !== id) return { conversations };
      // 删掉的正是当前会话：切到剩下最新的一条，没有就置空
      const next = conversations[0];
      return {
        conversations,
        activeConvId: next?.id ?? null,
        messages: next?.messages ?? [],
      };
    }),
}));

/**
 * 把 AI 返回的引用落地成标注
 * ------------------------------------------------------------
 * 两条防线：
 * 1. locateQuote 找不到（AI 抄错了）→ 丢弃，绝不画一个错的高亮；
 * 2. 同一位置已有 AI 标注 → 去重，避免重复提问把原文涂满。
 */
function applyAiAnnotations(
  payload: { quote: string; note?: string }[],
  docId: string | undefined,
  hintBlockId: string | undefined,
  messageId: string,
): Ref[] {
  if (!docId) return [];
  const doc = getDocState().docs.find((d) => d.id === docId) ?? null;
  if (!doc) return [];

  const created: Annotation[] = [];
  const refs: Ref[] = [];

  for (const item of payload) {
    const anchor = locateQuote(doc, item.quote, hintBlockId);
    if (!anchor) continue; // 定位失败就跳过，宁缺勿错

    const duplicated = useAnnStore
      .getState()
      .annotations.some(
        (a) =>
          a.author === 'ai' &&
          a.anchor.blockId === anchor.blockId &&
          a.anchor.start === anchor.start &&
          a.anchor.end === anchor.end,
      );
    if (duplicated) continue;

    const now = Date.now();
    const annotation: Annotation = {
      id: uid('ann'),
      docId: doc.id,
      author: 'ai',
      anchor,
      color: 'ai',
      note: item.note,
      createdAt: now,
      updatedAt: now,
      messageId,
    };
    created.push(annotation);
    refs.push({
      annotationId: annotation.id,
      docId: doc.id,
      blockId: anchor.blockId,
      snippet: anchor.quote,
    });
  }

  if (created.length > 0) useAnnStore.getState().addAnnotations(created);
  return refs;
}

/** 把当前会话写回数据库（消息变化后由下方防抖触发） */
async function persistConversation(id: string, messages: Message[]) {
  const state = useChatStore.getState();
  const existing = state.conversations.find((c) => c.id === id);
  const firstUser = messages.find((m) => m.role === 'user');

  const conv: Conversation = {
    id,
    title: firstUser ? firstUser.text.slice(0, 20) : '新对话',
    docIds: existing?.docIds ?? [],
    messages,
    createdAt: existing?.createdAt ?? Date.now(),
    updatedAt: Date.now(),
    model: state.useMock ? '演示模式' : state.config.model,
  };

  await saveConversation(conv);
  // 同步列表（标题会随首条消息变化）
  useChatStore.setState((s) => ({
    conversations: [conv, ...s.conversations.filter((c) => c.id !== id)],
  }));
}

/** 配置落盘 + 会话防抖落盘 */
let convTimer: number | undefined;
let lastMessages: Message[] = [];

useChatStore.subscribe((state) => {
  saveSettings({ config: state.config, useMock: state.useMock });

  // 只在 messages 引用变化时才写库（避免其它 state 变动触发无谓写入）
  if (state.messages !== lastMessages) {
    lastMessages = state.messages;
    const convId = state.activeConvId;
    if (!convId) return;
    window.clearTimeout(convTimer);
    // 流式过程中每一小段都会变，防抖 600ms 等它稳定后再写
    convTimer = window.setTimeout(() => void persistConversation(convId, lastMessages), 600);
  }
});
