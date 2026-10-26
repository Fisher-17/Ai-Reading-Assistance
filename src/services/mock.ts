import type { ChatPayload, StreamHandlers } from './llm';

/**
 * 演示模式（Mock）
 * ------------------------------------------------------------
 * 为什么要专门写它？
 * 课程答辩现场可能没网、没额度、Key 过期。有了它，整条链路（输入 → 流式气泡 → 停止）
 * 全部可演示，不会因为外部服务挂掉而"当场社死"。
 *
 * 它刻意模仿真实流式：逐字吐出，并响应 abort 信号。
 */
export async function streamMock(
  messages: ChatPayload[],
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const question = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  const hasContext = question.includes('【原文上下文】');

  const reply = [
    '【演示模式 · 离线假回答】',
    '',
    `我已收到你的问题：${trim(question.split('【我的问题】').pop() ?? question, 60)}`,
    hasContext
      ? '（并且读到了你选中的原文片段，真实模型会依据它作答。）'
      : '（这次没有附带原文，试试先在右栏选中一段文字再提问。）',
    '',
    '接入真实模型后，这里会是逐字流式输出的回答。',
  ].join('\n');

  try {
    let full = '';
    for (const ch of reply) {
      if (signal?.aborted) break;
      await sleep(12);
      full += ch;
      handlers.onDelta(ch);
    }
    handlers.onDone(full);
  } catch (e) {
    handlers.onError(e instanceof Error ? e : new Error(String(e)));
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function trim(text: string, max: number) {
  const t = text.trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}
