import { create } from 'zustand';
import type { AiCitation, Anchor, Annotation, Conversation, DraftQuote, LlmConfig, Message, Ref } from '../types';
import { uid } from '../core/id';
import { loadSettings, saveSettings } from '../core/storage';
import { buildUserContent, buildUserRefs } from '../core/context';
import { landCitations } from '../core/cite';
import { trimHistory } from '../core/history';
import { mergeConversation as mergeInto } from '../core/mergeConversation';
import { SYSTEM_PROMPT_ANNOTATE, AnswerExtractor, parseAiReply } from '../services/aiProtocol';
import { streamChat, explainLlmError } from '../services/llm';
import { streamMock } from '../services/mock';
import { archive, warnArchive } from '../services/archive';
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
  /** M8：规则抓不出结构时，是否多花 1 次调用让模型重建目录 */
  weakRead: boolean;
  messages: Message[];
  streaming: boolean;
  /** 本次提问携带的原文引用：0 条、1 条或多条都可以 */
  draftQuotes: DraftQuote[];
  /** 历史会话（按更新时间倒序） */
  conversations: Conversation[];
  activeConvId: string | null;

  setConfig: (config: LlmConfig) => void;
  setUseMock: (v: boolean) => void;
  setWeakRead: (v: boolean) => void;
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
  /**
   * 从界面移走一条会话：**存档不动**（随时能在「对话记录」里勾回来）
   * @param id 会话 id
   */
  closeConversation: (id: string) => void;
  /** 彻底删除：连 records/ 里的记录文件一起删（不可恢复） */
  deleteConversation: (id: string) => void;
  /** 导入阅读包时插入一条会话（同 id 已存在则不动）并切过去 */
  importConversation: (conv: Conversation) => void;
  /**
   * 导入阅读包时把一条会话**并入**本地已有的那条（没有就等同于导入）
   * @returns 补进去的消息条数（0 表示包里的消息本地全有了）
   */
  mergeConversation: (conv: Conversation) => number;
}

/** 一次提问最多带几条引用：再多就会把上下文撑得很长（贵 + 容易超 token） */
export const MAX_DRAFT_QUOTES = 8;

/** 模块级保存 AbortController：点"停止"时中断 fetch 流 */
let controller: AbortController | null = null;

const settings = loadSettings();

export const useChatStore = create<ChatState>((set, get) => ({
  config: settings.config,
  useMock: settings.useMock,
  weakRead: settings.weakRead,
  messages: [],
  streaming: false,
  draftQuotes: [],
  conversations: [],
  activeConvId: null,

  setConfig: (config) => set({ config }),
  setUseMock: (useMock) => set({ useMock }),
  setWeakRead: (weakRead) => set({ weakRead }),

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

    // M7.4 历史裁剪：最近 4 轮原样，更早压成「结论 + 依据」，总量守预算。
    // 不裁剪的话，聊到第 10 轮就把 10 份长回答一起回传 —— 既烧 token，
    // 又让模型顺着自己早先的裸结论继续编（漂移）。
    const history = trimHistory(
      get().messages.filter((m) => m.id !== assistantId && m.id !== userMessage.id),
    );
    history.push({ role: 'user', content: userContent });

    controller = new AbortController();

    // M4：流式过程中只把 answer 正文显示出来，不把 JSON 花括号打到界面上
    const extractor = new AnswerExtractor();

    const onDone = (full: string) => {
      const parsed = parseAiReply(full);

      if (parsed) {
        // 定位 hint 的优先级：模型 blockHint（core/cite 内部）> 用户选区 > 当前阅读位置
        const { refs, failed } = applyCitations(parsed.citations, docId, {
          blockId: hint?.blockId ?? getDocState().readPositionBlockId ?? undefined,
        }, assistantId);
        set((state) => ({
          messages: state.messages.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: parsed.answer,
                  refs,
                  status: 'done',
                  // 失败可见：N 处引用没定位上，气泡底部会写明白，而不是静默消失
                  locateFailed: failed > 0 ? failed : undefined,
                }
              : m,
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
      void archive.saveTalk(conv).catch(warnArchive);
      return {
        conversations: [conv, ...state.conversations],
        activeConvId: conv.id,
        messages: conv.messages ?? [],
        draftQuotes: [],
      };
    }),

  mergeConversation: (conv) => {
    const state = get();
    const existing = state.conversations.find((c) => c.id === conv.id);
    if (!existing) {
      get().importConversation(conv);
      return conv.messages?.length ?? 0;
    }

    const merged = mergeInto(existing, conv);
    const added = merged.messages.length - existing.messages.length;
    if (added === 0) return 0; // 包里的消息本地全有了：一个字都不动

    set((s) => ({
      conversations: s.conversations.map((c) => (c.id === merged.id ? merged : c)),
      // 正在会话的就是它 → 界面要立刻看到补进来的消息
      messages: s.activeConvId === merged.id ? merged.messages : s.messages,
    }));
    void archive.saveTalk(merged).catch(warnArchive);
    return added;
  },

  switchConversation: (id) => {
    const conv = get().conversations.find((c) => c.id === id);
    if (!conv) return;
    set({ activeConvId: id, messages: conv.messages ?? [], draftQuotes: [] });
  },

  closeConversation: (id) =>
    set((state) => {
      // 只从界面的会话列表里移走：存档一个字都不动。
      // （彻底删除是 deleteConversation —— 那个才删 records/ 里的文件）
      const conversations = state.conversations.filter((c) => c.id !== id);
      if (state.activeConvId !== id) return { conversations };
      // 关掉的正是当前会话：切到剩下最新的一条，没有就置空
      const next = conversations[0];
      return {
        conversations,
        activeConvId: next?.id ?? null,
        messages: next?.messages ?? [],
        draftQuotes: [],
      };
    }),

  deleteConversation: (id) =>
    set((state) => {
      void archive.deleteTalk(id).catch(warnArchive);
      // 会话已经存档删除了， pending 的防抖写库必须一起撤掉，
      // 否则 600ms 后 persistConversation 会把它原样写回（界面上就是"删不掉"）
      cancelPendingPersist();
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

/** 同一处原文的判据：段 + 起止偏移（两条标注覆盖完全相同的字） */
const spanKey = (anchor: Anchor) => `${anchor.blockId}:${anchor.start}:${anchor.end}`;

/**
 * 把 AI 回答里的 citations 落地成标注 + 气泡引用（引用协议 v2，M7.3）
 * ------------------------------------------------------------
 * 三条防线：
 * 1. landCitations 定位不到（AI 抄错了）→ 丢弃并计数，绝不画一个错的高亮；
 * 2. 同一位置已有 AI 标注 → **复用**那条（不再画第二层），但引用照常列出，
 *    于是 [n] 依然点得动 —— 老协议这里是"直接跳过"，等于那个 [n] 点不动；
 * 3. 同一批里两条引用落在同一处 → 第二条复用第一条新建的标注。
 *
 * @returns refs 带 cite 序号（与正文里的 [n] 对应）+ failed 失败条数
 */
function applyCitations(
  citations: AiCitation[],
  docId: string | undefined,
  hint: { blockId?: string },
  messageId: string,
): { refs: Ref[]; failed: number } {
  if (!docId) return { refs: [], failed: 0 };
  const doc = getDocState().docs.find((d) => d.id === docId) ?? null;
  if (!doc) return { refs: [], failed: 0 };

  const { landed, failed } = landCitations(doc, citations, hint);
  if (landed.length === 0) return { refs: [], failed };

  // 已有的 AI 标注按位置索引：命中即复用
  const bySpan = new Map<string, string>();
  for (const ann of useAnnStore.getState().annotations) {
    if (ann.author !== 'ai') continue;
    bySpan.set(spanKey(ann.anchor), ann.id);
  }

  const created: Annotation[] = [];
  const refs: Ref[] = [];
  const now = Date.now();

  for (const item of landed) {
    const key = spanKey(item.anchor);
    let annotationId = bySpan.get(key);

    if (!annotationId) {
      const annotation: Annotation = {
        id: uid('ann'),
        docId: doc.id,
        author: 'ai',
        anchor: item.anchor,
        color: 'ai',
        note: item.note,
        createdAt: now,
        updatedAt: now,
        messageId,
        cite: item.cite, // 原文上的角标：[n] 与气泡 chip 同一个号
      };
      created.push(annotation);
      bySpan.set(key, annotation.id);
      annotationId = annotation.id;
    }

    refs.push({
      annotationId,
      docId: doc.id,
      blockId: item.anchor.blockId,
      snippet: item.anchor.quote,
      cite: item.cite,
    });
  }

  if (created.length > 0) useAnnStore.getState().addAnnotations(created);
  return { refs, failed };
}

/** 把当前会话写回数据库（消息变化后由下方防抖触发） */
async function persistConversation(id: string, messages: Message[]) {
  const state = useChatStore.getState();
  const existing = state.conversations.find((c) => c.id === id);
  // 会话已经被删掉了（删除动作抢在防抖写入之前完成）：绝不能再写回去，
  // 否则它就是"删了又回来"的那条。
  if (!existing) return;
  // 消息来自自己这条链路，也可能来自别人导来的阅读包 —— 没有正文的消息要容忍，
  // 不能因为一条脏消息就把整个落库流程炸了（这是在定时器里抛的，界面上看不到）
  const firstUser = messages.find((m) => m.role === 'user' && typeof m.text === 'string');

  // 标题：只有"还是占位标题（新对话）"时才继续用首条消息自动补。
  // 一旦有了正式标题就不能再覆盖 —— 否则刚从阅读包导入的会话，
  // 只要再发一条消息，标题就被改回"首条消息前 20 字"，看起来像导入信息丢了。
  const autoTitle = firstUser ? firstUser.text.slice(0, 20).trim() || '新对话' : '新对话';
  const keepTitle = existing?.title && existing.title !== '新对话';

  const conv: Conversation = {
    id,
    title: keepTitle ? existing.title : autoTitle,
    docIds: existing?.docIds ?? [],
    messages,
    createdAt: existing?.createdAt ?? Date.now(),
    updatedAt: Date.now(),
    model: state.useMock ? '演示模式' : state.config.model,
  };

  await archive.saveTalk(conv);
  // 同步列表（标题会随首条消息变化）
  useChatStore.setState((s) => ({
    conversations: [conv, ...s.conversations.filter((c) => c.id !== id)],
  }));
}

/** 撤销"还没落库的那一次写库"（删除会话时用） */
function cancelPendingPersist() {
  if (convTimer !== undefined) window.clearTimeout(convTimer);
  convTimer = undefined;
}

/** 配置落盘 + 会话防抖落盘 */
let convTimer: number | undefined;
let lastMessages: Message[] = [];

useChatStore.subscribe((state) => {
  saveSettings({ config: state.config, useMock: state.useMock, weakRead: state.weakRead });

  // 只在 messages 引用变化时才写库（避免其它 state 变动触发无谓写入）
  if (state.messages !== lastMessages) {
    lastMessages = state.messages;
    // 消息一变就把上一次的定时任务撤掉 —— 哪怕现在没有当前会话（会话刚被删掉），
    // 也不能让它晚一步把已删除的会话写回数据库
    cancelPendingPersist();

    const convId = state.activeConvId;
    if (!convId) return;
    // 流式过程中每一小段都会变，防抖 600ms 等它稳定后再写
    convTimer = window.setTimeout(() => void persistConversation(convId, lastMessages), 600);
  }
});
