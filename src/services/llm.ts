import type { LlmConfig } from '../types';

/**
 * LLM 服务：手写 SSE 流式解析
 * ------------------------------------------------------------
 * 为什么不用官方 SDK？
 * 1. 只用 fetch 就能对接任何「OpenAI 兼容」服务：DeepSeek / 通义 / 智谱 / 月之暗面 / 本地 Ollama；
 * 2. 代码只有几十行，全部可见可控，出了问题好排查；
 * 3. 少一个依赖。
 *
 * SSE（Server-Sent Events）长这样，一行一条：
 *   data: {"choices":[{"delta":{"content":"你"}}]}
 *   data: {"choices":[{"delta":{"content":"好"}}]}
 *   data: [DONE]
 */

export interface ChatPayload {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface StreamHandlers {
  /** 每收到一小段文本就回调一次（用来做打字机效果） */
  onDelta: (chunk: string) => void;
  onDone: (full: string) => void;
  onError: (error: Error) => void;
}

/** M3 的系统提示词（M4 会追加"必须输出 JSON + 引用原文"的约束） */
export const SYSTEM_PROMPT =
  '你是一个阅读助手，帮助用户理解他正在阅读的文本。回答要简洁、基于原文，' +
  '如果用户提供了原文上下文，优先依据上下文作答，不要臆造原文中没有的内容。';

export async function streamChat(
  config: LlmConfig,
  messages: ChatPayload[],
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const url = `${config.baseURL.replace(/\/+$/, '')}/chat/completions`;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: config.temperature,
        stream: true,
      }),
      signal,
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status} ${res.statusText} ${detail.slice(0, 200)}`);
    }
    if (!res.body) throw new Error('响应没有内容流，可能该服务不支持 stream');

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let full = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      // stream: true 表示可能把一个字拆成两半（UTF-8 多字节），交给 decoder 累积处理
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? ''; // 最后一行可能不完整，留到下一轮再拼

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const data = trimmed.slice(5).trim();
        if (!data || data === '[DONE]') continue;

        try {
          const json = JSON.parse(data) as {
            choices?: { delta?: { content?: string } }[];
          };
          const delta = json.choices?.[0]?.delta?.content ?? '';
          if (delta) {
            full += delta;
            handlers.onDelta(delta);
          }
        } catch {
          // 单条数据不完整就跳过，下一轮会拼齐（不能因为一条脏数据中断整个流）
        }
      }
    }

    handlers.onDone(full);
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') {
      handlers.onDone(''); // 用户主动停止，不算错误
      return;
    }
    handlers.onError(e instanceof Error ? e : new Error(String(e)));
  }
}
