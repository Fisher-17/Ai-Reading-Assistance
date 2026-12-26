import type { LlmConfig } from '../types';
import { explainLlmError, streamChat, type ChatPayload } from './llm';

/**
 * 后台任务用的「要一段完整 JSON」的调用器
 * ------------------------------------------------------------
 * 通读一次要发几十个请求，所以这里不能像聊天那样"一条路走到黑"。
 * 现实里的「OpenAI 兼容」服务差异很大，同一份配置下三种情况都常见：
 *   · 只认 stream:true（部分代理、部分本地网关）
 *   · 认 stream:false 但**不支持 response_format**（直接 400）
 *   · 两种都认，但非流式会返回空 content
 *
 * 所以这里做**通道降级**：按下面的顺序试，第一个能解析出 JSON 的就赢。
 *     ① 非流式 + response_format   ← 最省钱、最稳，优先
 *     ② 非流式（去掉 response_format）
 *     ③ 流式（和聊天主链路同一条路，聊天通了这里就一定能通）
 *
 * 这也是 M7.1 首次实测踩到的坑：只有 ① 时，服务端一个 400 就让 29 片全部失败，
 * 而界面上只显示"模型没有返回可用结果"——把真正的错因吞掉了。
 *
 * 聊天主链路仍然走 streamChat，本文件只服务于后台任务。
 */
export interface JsonCallOptions {
  /** 覆盖配置里的温度：通读要稳定复述，默认 0.1 */
  temperature?: number;
  /** 在三种通道之外再额外重试几轮，默认 0（通道本身已经是三级兜底） */
  retries?: number;
  /** 是否尝试 response_format: json_object，默认 true */
  jsonMode?: boolean;
  signal?: AbortSignal;
  /**
   * 整次请求的超时，默认 60 秒。
   * 原来给 90 秒：单片最坏要试 3 条通道，90×3 = 4.5 分钟才判一片失败，
   * 熔断之前用户只能干等。60 秒对一次 2400 字的精读已经很宽松。
   */
  timeoutMs?: number;
  /**
   * **首响应超时**（连上之后多久必须开始有动静），默认 20 秒。
   * 它和 timeoutMs 是两件事：
   *   · 20 秒连一个字节都没回来 → 地址/网络/请求方式有问题，换通道也一样不通；
   *   · 60 秒还没生成完 → 服务在正常工作，只是慢，换流式可能就好。
   * 分开之后，"配错地址"不再需要等满 3×90 秒才被发现。
   */
  firstByteMs?: number;
}

/** 默认值集中放这里：readThrough 与自测都引用同一份，免得两处各写各的 */
export const DEFAULT_TIMEOUT_MS = 60_000;
export const DEFAULT_FIRST_BYTE_MS = 20_000;

export interface JsonCallResult {
  /** 已解析出的 JSON 对象；解析不出来为 null */
  data: unknown;
  /** 模型原始输出（用于二次解析 / 排查） */
  raw: string;
  /** 全部通道都失败时的**第一条**错因，会原样显示给用户 */
  error?: string;
}

/**
 * 部分「OpenAI 兼容」服务并不支持 response_format，一律 400。
 * 第一次撞上就记住，之后不再发这个字段 —— 免得每一片都白撞一次。
 */
let responseFormatSupported = true;

/** 自测用：把"不支持"的判定复位 */
export function resetJsonModeSupport(): void {
  responseFormatSupported = true;
}

interface Attempt {
  stream: boolean;
  jsonMode: boolean;
  label: string;
}

export async function chatJson(
  config: LlmConfig,
  messages: ChatPayload[],
  options: JsonCallOptions = {},
): Promise<JsonCallResult> {
  const queue = buildAttempts(options);
  const temperature = options.temperature ?? 0.1;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const firstByteMs = options.firstByteMs ?? DEFAULT_FIRST_BYTE_MS;

  let firstError = '';
  let lastRaw = '';
  /** 非流式这条路上已经整体超时过 → 剩下的非流式通道基本同理，跳过 */
  let skipNonStream = false;

  for (const attempt of queue) {
    if (options.signal?.aborted) throw abortError();
    if (!attempt.stream && skipNonStream) continue;

    try {
      const raw = attempt.stream
        ? await callStream(config, messages, temperature, options.signal, timeoutMs, firstByteMs)
        : await callNonStream(
            config,
            messages,
            temperature,
            attempt.jsonMode,
            options.signal,
            timeoutMs,
            firstByteMs,
          );

      lastRaw = raw;
      const data = extractJson(raw);
      if (data) return { data, raw };

      firstError ||= raw.trim() ? '模型返回的内容不是合法 JSON' : '模型返回了空内容';
    } catch (e) {
      if (isAbortError(e)) throw e;

      if (e instanceof HttpError) {
        // 400 且带了 response_format：多半就是它不被支持，关掉之后不再发
        if (e.status === 400 && attempt.jsonMode) responseFormatSupported = false;
        // 鉴权 / 地址 / 模型名这类问题换通道也没用，直接收工
        if (e.permanent) return { data: null, raw: lastRaw, error: explainLlmError(e) };
      }

      // 首响应超时 = 这个地址根本没在理我们。三条通道指向同一个 baseURL，
      // 再各等一轮只是把 20 秒重复三遍 —— 直接收工，把时间还给用户。
      if (isTimeoutError(e) && e.kind === 'idle') {
        console.warn(`[digest] ${attempt.label}：${e.message}（不再试其余通道）`);
        return { data: null, raw: lastRaw, error: e.message };
      }
      // 整次超时：服务在干活，只是慢。非流式那条路既然超时了，
      // 剩下"换个非流式姿势"也没意义，只保留流式再试一次。
      if (isTimeoutError(e) && !attempt.stream) skipNonStream = true;

      firstError ||= explainLlmError(e);
      // 通道降级属于预期内，只在控制台留痕，方便排查"到底哪一条路不通"
      console.warn(`[digest] ${attempt.label}失败：`, explainLlmError(e));
    }
  }

  return { data: null, raw: lastRaw, error: firstError || '模型没有返回可用内容' };
}

/** 通道顺序：能省则省，最后一定留一条"和聊天一样"的路 */
function buildAttempts(options: JsonCallOptions): Attempt[] {
  const attempts: Attempt[] = [];
  const jsonMode = options.jsonMode !== false;

  if (jsonMode && responseFormatSupported) {
    attempts.push({ stream: false, jsonMode: true, label: '非流式 + response_format' });
  }
  attempts.push({ stream: false, jsonMode: false, label: '非流式' });
  attempts.push({ stream: true, jsonMode: false, label: '流式' });

  for (let i = 0; i < Math.max(0, options.retries ?? 0); i += 1) {
    attempts.push({ stream: false, jsonMode: false, label: '非流式（重试）' });
    attempts.push({ stream: true, jsonMode: false, label: '流式（重试）' });
  }

  return attempts;
}

async function callNonStream(
  config: LlmConfig,
  messages: ChatPayload[],
  temperature: number,
  jsonMode: boolean,
  signal: AbortSignal | undefined,
  timeoutMs: number,
  firstByteMs: number,
): Promise<string> {
  const url = `${config.baseURL.replace(/\/+$/, '')}/chat/completions`;

  // 自己造一个 controller：同时管"用户点中断"、"整次超时"和"首响应超时"
  const controller = new AbortController();
  let timedOut = false;
  let idleOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  // 首响应：连上之后迟迟不回第一个字节，多半是地址不通/请求方式不被接受
  const idleTimer = setTimeout(() => {
    idleOut = true;
    controller.abort();
  }, firstByteMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  try {
    const body: Record<string, unknown> = {
      model: config.model,
      messages,
      temperature,
      stream: false,
    };
    if (jsonMode) body.response_format = { type: 'json_object' };

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(idleTimer); // 有响应了，剩下的时间归"生成快慢"管

    const text = await res.text();
    if (!res.ok) {
      throw new HttpError(res.status, `HTTP ${res.status} ${res.statusText} ${text.slice(0, 200)}`, text);
    }

    let payload: unknown;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Error(`服务返回的不是 JSON：${text.slice(0, 120)}`);
    }

    const content = (payload as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]
      ?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      throw new Error('模型返回了空内容（可能该服务只支持流式输出）');
    }
    return content;
  } catch (e) {
    // 顺序要紧：先判首响应（它是"根本没理我们"），再判整次超时（"在干但慢"）
    if (idleOut) throw idleTimeoutError(firstByteMs, url);
    if (timedOut) throw totalTimeoutError(timeoutMs);
    throw e;
  } finally {
    clearTimeout(timer);
    clearTimeout(idleTimer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/**
 * 流式兜底：复用聊天同一条链路，只把 delta 攒成整串。
 * 这样"聊天能用、通读不能用"的情况就彻底消失了。
 */
function callStream(
  config: LlmConfig,
  messages: ChatPayload[],
  temperature: number,
  signal: AbortSignal | undefined,
  timeoutMs: number,
  firstByteMs: number,
): Promise<string> {
  const controller = new AbortController();
  let timedOut = false;
  let idleOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  // 流式的"首响应"= 第一个 delta。连上却迟迟不吐字，和地址不通是同一类问题。
  const idleTimer = setTimeout(() => {
    idleOut = true;
    controller.abort();
  }, firstByteMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  const cleanup = () => {
    clearTimeout(timer);
    clearTimeout(idleTimer);
    signal?.removeEventListener('abort', onAbort);
  };

  return new Promise<string>((resolve, reject) => {
    void streamChat(
      { ...config, temperature },
      messages,
      {
        onDelta: () => {
          clearTimeout(idleTimer); // 开始吐字了，说明服务是通的
        },
        onDone: (full) => {
          cleanup();
          if (signal?.aborted) return reject(abortError());
          if (idleOut) return reject(idleTimeoutError(firstByteMs, config.baseURL));
          if (timedOut) return reject(totalTimeoutError(timeoutMs));
          resolve(full);
        },
        onError: (e) => {
          cleanup();
          if (idleOut) return reject(idleTimeoutError(firstByteMs, config.baseURL));
          reject(e);
        },
      },
      controller.signal,
    );
  });
}

/**
 * 超时必须能"自报家门"
 * ------------------------------------------------------------
 * 只说一句"请求超时"，用户无法判断该去改地址还是该换更快的模型 ——
 * 而这两种情况的处理方式完全不同。所以分成两类，交给上层区别对待：
 *   · idle  = 连上后一直没有动静 → 地址/网络问题，重试无用
 *   · total = 有动静但没跑完   → 服务在干活，换条通道也许就好了
 */
export class TimeoutError extends Error {
  readonly kind: 'idle' | 'total';
  constructor(kind: 'idle' | 'total', message: string) {
    super(message);
    this.name = 'TimeoutError';
    this.kind = kind;
  }
}

export function isTimeoutError(e: unknown): e is TimeoutError {
  return e instanceof TimeoutError || (e instanceof Error && e.name === 'TimeoutError');
}

function idleTimeoutError(ms: number, url: string): TimeoutError {
  return new TimeoutError(
    'idle',
    `服务在 ${Math.round(ms / 1000)} 秒内没有任何响应（${url}）—— 多半是地址、网络或请求方式不对`,
  );
}

function totalTimeoutError(ms: number): TimeoutError {
  return new TimeoutError('total', `请求超时（${Math.round(ms / 1000)} 秒）：服务有响应但没跑完，可能太慢`);
}

/** 从脏输出里捞第一个完整 JSON 对象 */
function extractJson(raw: string): unknown {
  const text = raw.trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const value: unknown = JSON.parse(text.slice(start, end + 1));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    return value;
  } catch {
    return null;
  }
}

export class HttpError extends Error {
  readonly status: number;
  readonly body: string;
  constructor(status: number, message: string, body: string) {
    super(message);
    this.status = status;
    this.body = body;
  }

  /** 这些状态码换通道 / 重试都一样 */
  get permanent(): boolean {
    return this.status === 401 || this.status === 403 || this.status === 404;
  }
}

/** 中断与失败必须分开：中断是用户意图，不该被当成错误记进档案 */
export function isAbortError(e: unknown): boolean {
  return (
    (e instanceof DOMException && e.name === 'AbortError') ||
    (e instanceof Error && e.name === 'AbortError')
  );
}

function abortError(): Error {
  const err = new Error('已中断');
  err.name = 'AbortError';
  return err;
}
