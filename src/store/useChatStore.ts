import { create } from 'zustand';
import type { Annotation, DraftQuote, LlmConfig, Message, Ref } from '../types';
import { uid } from '../core/id';
import { loadSettings, saveSettings } from '../core/storage';
import { buildUserContent } from '../core/context';
import { locateQuote } from '../core/locate';
import { SYSTEM_PROMPT_ANNOTATE, AnswerExtractor, parseAiReply } from '../services/aiProtocol';
import { streamChat, type ChatPayload } from '../services/llm';
import { streamMock } from '../services/mock';
import { useAnnStore } from './useAnnStore';
import { getDocState } from './useDocStore';

/**
 * 对话 Store（M3 建立，M4 增加「AI 反向标注」）
 * ------------------------------------------------------------
 * M4 的新流程：
 *   模型输出 JSON → AnswerExtractor 边流边把 answer 正文显示出来 →
 *   流结束后 parseAiReply() 解析 → locateQuote() 把每条引用还原成锚点 →
 *   addAnnotations() 落地成 AI 标注 → 消息上挂 refs（气泡里的跳转链接）。
 */
interface ChatState {
  config: LlmConfig;
  useMock: boolean;
  messages: Message[];
  streaming: boolean;
  draftQuote: DraftQuote | null;

  setConfig: (config: LlmConfig) => void;
  setUseMock: (v: boolean) => void;
  setDraftQuote: (q: DraftQuote | null) => void;
  send: (text: string, context: string, docId?: string) => Promise<void>;
  stop: () => void;
  clear: () => void;
}

/** 模块级保存 AbortController：点"停止"时中断 fetch 流 */
let controller: AbortController | null = null;

const settings = loadSettings();

export const useChatStore = create<ChatState>((set, get) => ({
  config: settings.config,
  useMock: settings.useMock,
  messages: [],
  streaming: false,
  draftQuote: null,

  setConfig: (config) => set({ config }),
  setUseMock: (useMock) => set({ useMock }),
  setDraftQuote: (draftQuote) => set({ draftQuote }),

  send: async (text, context, docId) => {
    if (get().streaming) return;

    // 记住用户选中的段（给定位当"大致位置"提示，可消歧）
    const hint = get().draftQuote;

    const userMessage: Message = {
      id: uid('msg'),
      role: 'user',
      text,
      createdAt: Date.now(),
      refs: [],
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
      draftQuote: null,
    }));

    const appendDelta = (chunk: string) =>
      set((state) => ({
        messages: state.messages.map((m) =>
          m.id === assistantId ? { ...m, text: m.text + chunk } : m,
        ),
      }));

    // 给模型看的最后一条用户消息要带上原文上下文；界面上仍然只显示问题本身
    const userContent = buildUserContent(text, context);

    // 组装历史：跳过本次的两条新消息（用带上下文的版本重新拼接），只保留有内容的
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

      // 解析失败（模型没按格式输出）：保留已经流出来的正文，正文为空才退回原始文本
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
              ? { ...m, text: `⚠️ 请求失败：${error.message}`, status: 'error' }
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
    // 中断后必须把那条消息的状态收尾，否则会一直显示"思考中…"和光标
    set((state) => ({
      messages: state.messages.map((m) =>
        m.status === 'streaming'
          ? { ...m, status: 'done', text: m.text || '（已停止生成）' }
          : m,
      ),
      streaming: false,
    }));
  },

  clear: () => set({ messages: [], draftQuote: null }),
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
      color: 'ai', // 具体色值由底部色板的 --hl-ai 决定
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

/** 配置变化时落盘（与 useAnnStore 同样的套路） */
useChatStore.subscribe((state) => {
  saveSettings({ config: state.config, useMock: state.useMock });
});
