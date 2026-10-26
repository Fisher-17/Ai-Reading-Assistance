import type { ChatPayload, StreamHandlers } from './llm';

/**
 * 演示模式（Mock）
 * ------------------------------------------------------------
 * 为什么要专门写它？
 * 课程答辩现场可能没网、没额度、Key 过期。有了它，整条链路（输入 → 流式气泡 → AI 反向标注）
 * 全部可演示，不会因为外部服务挂掉而"当场社死"。
 *
 * 它刻意模仿真实流式：逐字吐出、输出与真实模型**同格式的 JSON**、响应 abort。
 * 引用片段直接从上下文里抽，保证 locateQuote() 一定命中 → 演示时一定看得到 AI 高亮。
 */
export async function streamMock(
  messages: ChatPayload[],
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  const question = lastUser.split('【我的问题】').pop()?.trim() ?? lastUser.trim();
  const context = /【原文上下文】\n([\s\S]*?)\n\n【我的问题】/.exec(lastUser)?.[1] ?? '';

  const quotes = pickQuotes(context);

  const payload = {
    answer: [
      '【演示模式 · 离线假回答】',
      '',
      `你的问题：${trim(question, 60)}`,
      quotes.length
        ? `我已把 ${quotes.length} 处原文标为你这次回答的依据（右侧会看到 AI 颜色的高亮）。`
        : '这次没有读到原文片段：试试先在右栏选中一段文字再提问，我就能把依据标出来。',
      '',
      '接入真实模型后，同样的流程会由模型给出回答与引用。',
    ].join('\n'),
    annotations: quotes.map((quote, i) => ({
      quote,
      note: i === 0 ? '演示：这是回答的主要依据' : '演示：补充依据',
      intent: 'evidence' as const,
    })),
  };

  const reply = JSON.stringify(payload);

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

/** 从上下文里挑 1~2 句真实原文作为引用（去掉 >>> 标记行与说明行） */
function pickQuotes(context: string): string[] {
  const lines = context
    .split('\n')
    // 去掉滑窗标记 >>>、列表符号 -、以及"我的批注"尾巴，还原成纯原文句子
    .map((l) =>
      l
        .replace(/^>>>\s*/, '')
        .replace(/^[-•]\s*/, '')
        .replace(/（我的批注：[^）]*）/g, '')
        .trim(),
    )
    .filter((l) => l.length > 0 && !l.startsWith('《') && !l.startsWith('我选中的句子'));

  const quotes: string[] = [];
  for (const line of lines) {
    const sentence = pickSentence(line);
    if (sentence && !quotes.includes(sentence)) quotes.push(sentence);
    if (quotes.length >= 2) break;
  }
  return quotes;
}

/** 取一句话（优先按句末标点切，实在没有就截 30 字） */
function pickSentence(text: string): string {
  const parts = text.split(/(?<=[。！？；])/).filter((s) => s.trim().length >= 8);
  const first = parts[0]?.trim();
  if (first) return first;
  return text.trim().slice(0, 30);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function trim(text: string, max: number) {
  const t = text.trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}
