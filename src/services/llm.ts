import type { LlmConfig } from '../types';
import { SYSTEM_PROMPT_ANNOTATE, parseAiReply } from './aiProtocol';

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

/**
 * 连接自检（「测试连接」按钮）
 * ------------------------------------------------------------
 * 为什么要单独做一个自检，而不是发一条普通提问去试？
 * 1. 普通提问要等模型读完上下文，慢；自检只问两个字，秒回；
 * 2. 自检不只测"能不能连上"，还测**模型守不守我们的 JSON 协议** ——
 *    这一条直接决定 M4「AI 反向标注」能不能生成高亮，光看 HTTP 200 是看不出来的。
 */
export interface ConnectionReport {
  ok: boolean;
  /** 首字延迟（毫秒）：发出请求 → 收到第一个字，最能反映"卡不卡" */
  latencyMs: number;
  /** 模型是否按 JSON 协议回答（false = 反向标注大概率失效） */
  jsonOk: boolean;
  /** 一句话结论，直接显示给用户 */
  message: string;
}

/** 自检用的最小请求：完全走生产同一条链路（同一个 system prompt + 流式） */
const PROBE_MESSAGES: ChatPayload[] = [
  { role: 'system', content: SYSTEM_PROMPT_ANNOTATE },
  { role: 'user', content: '【我的问题】\n这是一次连通性自检，请严格按规定输出 JSON，answer 里只写两个字：可用。' },
];

/**
 * 自检自己的两个超时
 * ------------------------------------------------------------
 * 为什么必须在自检这里再挂一次计时器？
 *   `streamChat` 只负责"把流读完"，**它本身没有时间上限**。
 *   而现实里最常见的一种卡法是：连上了、响应头也回了，但一个字都不吐
 *   （代理挂着不转发、模型名被服务端静默挂起、本地 Ollama 没起来又没被拒绝）。
 *   这时 `reader.read()` 永远不返回，界面就一直停在「测试中…」——
 *   **用户既看不到成功也看不到失败，只能关掉重开**。
 *
 * 两档语义沿用 chatJson 的口径（首字 = 通不通，整次 = 快不快），
 * 数值比通读更短：自检只问两个字，20 秒不吐字 / 45 秒没生成完就够判了。
 */
export const PROBE_FIRST_BYTE_MS = 20_000;
export const PROBE_TIMEOUT_MS = 45_000;

export interface ProbeOptions {
  /** 覆盖首字超时（自测用） */
  firstByteMs?: number;
  /** 覆盖整次超时（自测用） */
  timeoutMs?: number;
}

export async function probeConnection(
  config: LlmConfig,
  signal?: AbortSignal,
  options: ProbeOptions = {},
): Promise<ConnectionReport> {
  const firstByteMs = options.firstByteMs ?? PROBE_FIRST_BYTE_MS;
  const timeoutMs = options.timeoutMs ?? PROBE_TIMEOUT_MS;

  const started = Date.now();
  const elapsed = () => Date.now() - started;
  const seconds = (ms: number) => Math.round(ms / 1000);
  let firstDeltaAt = 0;
  let collected = '';

  const controller = new AbortController();
  let idleOut = false;
  let totalOut = false;
  const idleTimer = setTimeout(() => {
    idleOut = true;
    controller.abort();
  }, firstByteMs);
  const totalTimer = setTimeout(() => {
    totalOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);
  const clearTimers = () => {
    clearTimeout(idleTimer);
    clearTimeout(totalTimer);
    signal?.removeEventListener('abort', onAbort);
  };
  const cancelled = (): ConnectionReport => ({
    ok: false,
    latencyMs: elapsed(),
    jsonOk: false,
    message: '已取消测试',
  });

  try {
    await streamChat(
      config,
      PROBE_MESSAGES,
      {
        onDelta: (chunk) => {
          if (!firstDeltaAt) firstDeltaAt = elapsed();
          collected += chunk;
        },
        onDone: (full) => {
          collected = collected || full; // 有的服务一次性给完，onDelta 可能一次都没触发
        },
        onError: (error) => {
          throw error; // 交给下面的 catch 统一翻译成人话
        },
      },
      controller.signal,
    );
  } catch (e) {
    clearTimers();
    // 用户自己取消（关设置 / 点取消）不是服务的问题，别记到服务头上
    if (signal?.aborted) return cancelled();
    return {
      ok: false,
      latencyMs: firstDeltaAt || elapsed(),
      jsonOk: false,
      message: explainLlmError(e),
    };
  }
  clearTimers();

  // 超时不是异常：我们的 abort 会被 streamChat 当成"用户停止"而**正常结束**，
  // 所以两个计时器的账必须在这里结，指望 catch 是等不到的 —— 这正是原来一直转圈的原因。
  if (signal?.aborted) return cancelled();

  if (idleOut) {
    return {
      ok: false,
      latencyMs: elapsed(),
      jsonOk: false,
      message: `服务在 ${seconds(firstByteMs)} 秒内一个字都没回（连上了但不吐字）—— 多半是地址、网络或请求方式不对；本地 Ollama 需先设置 OLLAMA_ORIGINS=*`,
    };
  }

  if (totalOut) {
    const jsonOk = parseAiReply(collected) !== null;
    return {
      ok: firstDeltaAt > 0,
      latencyMs: firstDeltaAt || elapsed(),
      jsonOk,
      message:
        firstDeltaAt > 0
          ? `已连上（首字 ${firstDeltaAt}ms），但 ${seconds(timeoutMs)} 秒还没生成完 —— 服务太慢或模型名不对`
          : `服务在 ${seconds(timeoutMs)} 秒内没有生成任何内容（检查模型名是否正确）`,
    };
  }

  const latencyMs = firstDeltaAt || elapsed();
  const jsonOk = parseAiReply(collected) !== null;

  if (!collected.trim()) {
    return { ok: true, latencyMs, jsonOk: false, message: '已连上，但回复是空的（检查模型名是否正确）' };
  }
  if (!jsonOk) {
    return {
      ok: true,
      latencyMs,
      jsonOk: false,
      message: `已连上（首字 ${latencyMs}ms），但模型没有按 JSON 协议输出 —— AI 反向标注可能不生成高亮。建议把温度调到 0.2 或换更强的模型。`,
    };
  }
  return {
    ok: true,
    latencyMs,
    jsonOk: true,
    message: `已连上（首字 ${latencyMs}ms），JSON 协议正常，AI 反向标注可用。`,
  };
}

/**
 * 把报错翻译成人话
 * ------------------------------------------------------------
 * 浏览器给的原始信息极其有限：跨域失败在 JS 里只能看到一句
 * "Failed to fetch"（真正的 CORS 原因只出现在控制台里），
 * 所以必须自己按状态码给出可操作的建议。
 */
export function explainLlmError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);

  if (/failed to fetch|networkerror|load failed|fetch failed/i.test(msg)) {
    return '连不上服务：地址写错、断网，或被浏览器的跨域策略（CORS）拦下。本地 Ollama 需先设置 OLLAMA_ORIGINS=*';
  }
  if (msg.startsWith('HTTP 401')) return '401：API Key 无效、过期，或复制时带了空格';
  if (msg.startsWith('HTTP 402')) return '402：账户余额不足，充值后再试';
  if (msg.startsWith('HTTP 403')) return '403：没有权限访问这个模型（或受地区 / 白名单限制）';
  if (msg.startsWith('HTTP 404')) return '404：地址或模型名不对（检查 Base URL 与模型名）';
  if (msg.startsWith('HTTP 429')) return '429：请求太频繁或配额用尽，稍后再试';
  if (msg.startsWith('HTTP 5')) return '服务端出错（5xx），稍后再试';
  if (msg.includes('没有内容流')) return msg;

  return msg.slice(0, 200);
}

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
        // JSON 严格模式：不是所有「OpenAI 兼容」服务都认这个字段，默认关，
        // 打开后聊天链路没有降级梯队（撞上 400 就是失败），所以放在设置里给用户选。
        ...(config.jsonMode ? { response_format: { type: 'json_object' } } : {}),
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
