import { create } from 'zustand';
import type { DraftQuote, LlmConfig, Message } from '../types';
import { uid } from '../core/id';
import { loadSettings, saveSettings } from '../core/storage';
import { buildUserContent } from '../core/context';
import { SYSTEM_PROMPT, streamChat, type ChatPayload } from '../services/llm';
import { streamMock } from '../services/mock';

/**
 * 对话 Store（M3）
 * ------------------------------------------------------------
 * 职责：
 * 1. 保存消息流与流式状态；
 * 2. 保存 AI 连接配置（演示模式开关）；
 * 3. 保存"待发送的原文引用"（右栏选中文字后自动填入）。
 *
 * 消息目前只在内存里，M5 接入 IndexedDB 后加"会话"概念并持久化。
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
  send: (text: string, context: string) => Promise<void>;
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

  send: async (text, context) => {
    if (get().streaming) return;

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

    // 先把两条消息放进列表（用户消息 + 空占位），之后流式往占位里追加文字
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

    const finish = (status: Message['status']) =>
      set((state) => ({
        messages: state.messages.map((m) => (m.id === assistantId ? { ...m, status } : m)),
        streaming: false,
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

    const handlers = {
      onDelta: appendDelta,
      onDone: () => finish('done'),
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
      await streamMock([{ role: 'system', content: SYSTEM_PROMPT }, ...history], handlers, controller.signal);
    } else {
      await streamChat(
        get().config,
        [{ role: 'system', content: SYSTEM_PROMPT }, ...history],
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

/** 配置变化时落盘（与 useAnnStore 同样的套路） */
useChatStore.subscribe((state) => {
  saveSettings({ config: state.config, useMock: state.useMock });
});
