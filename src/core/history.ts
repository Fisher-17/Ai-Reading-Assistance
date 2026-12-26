import type { Message } from '../types';
import type { ChatPayload } from '../services/llm';

/**
 * 历史裁剪与 token 预算（M7.4）
 * ------------------------------------------------------------
 * 为什么现在必须做这件事：
 *   提问时我们把整段会话原样塞给模型。聊到第 10 轮，历史里就有
 *   10 份「原文上下文 + 长回答」—— token 越滚越多（贵），
 *   而且越早的裸结论越占注意力，**模型会顺着自己早先的结论继续编**（漂移）。
 *
 * 两条规矩：
 *   1. **最近 KEEP_TURNS 轮原样保留**（用户正在追问的就是这几轮，必须完整）；
 *   2. 更早的轮压成「结论 + 依据」—— 依据（原文片段）留着，
 *      因为它是唯一能把模型拽回原文的东西；过程性的解释丢掉。
 *
 * 最后是预算闸门：从最老的一头开始丢，直到总量进预算。
 * 绝不丢最后一轮（用户刚说的那句在调用方另传，这里只管历史）。
 */

/** 历史回传预算（字符）：够装最近几轮的追问，又不至于吃掉整个上下文窗口 */
export const HISTORY_BUDGET = 3000;
/** 原样保留的轮数（一轮 = 一条用户消息 + 它的回答） */
export const KEEP_TURNS = 4;

/** 压缩后每句最多留多少字 */
const CONCLUSION_CLIP = 160;
const USER_CLIP = 200;
const EVIDENCE_CLIP = 40;
const MAX_EVIDENCE = 3;

export interface HistoryOptions {
  budget?: number;
  keepTurns?: number;
}

export function trimHistory(
  messages: Message[],
  options: HistoryOptions = {},
): ChatPayload[] {
  const budget = options.budget ?? HISTORY_BUDGET;
  const keepTurns = options.keepTurns ?? KEEP_TURNS;

  const usable = messages.filter(
    (m) =>
      (m.role === 'user' || m.role === 'assistant') &&
      m.text.trim().length > 0 &&
      m.status !== 'error', // 失败的那轮没有可回看的价值，留着只会污染上下文
  );

  // 从后往前数，找出"最近 keepTurns 轮"的起点
  let turns = 0;
  let split = 0;
  for (let i = usable.length - 1; i >= 0; i -= 1) {
    if (usable[i].role !== 'user') continue;
    turns += 1;
    split = i;
    if (turns > keepTurns) {
      split = i + 1;
      break;
    }
  }

  const payloads: ChatPayload[] = usable.map((m, i) =>
    i < split ? compress(m) : { role: m.role, content: stripCiteMarkers(m.text) },
  );

  // 预算闸门：从最老的一头开始丢
  let total = payloads.reduce((n, p) => n + p.content.length, 0);
  let drop = 0;
  while (total > budget && drop < payloads.length - 1) {
    total -= payloads[drop].content.length;
    drop += 1;
  }

  return payloads.slice(drop);
}

/** 把一轮老对话压成「结论 + 依据」 */
function compress(m: Message): ChatPayload {
  if (m.role === 'user') {
    return { role: 'user', content: clip(m.text, USER_CLIP) };
  }

  const parts: string[] = [];
  const conclusion = firstSentence(stripCiteMarkers(m.text));
  if (conclusion) parts.push(`结论：${clip(conclusion, CONCLUSION_CLIP)}`);

  const evidence = m.refs
    .map((r) => r.snippet.trim())
    .filter((s) => s.length > 0)
    .slice(0, MAX_EVIDENCE);
  if (evidence.length > 0) {
    parts.push(`依据：${evidence.map((s) => clip(s, EVIDENCE_CLIP)).join(' / ')}`);
  }

  return { role: 'assistant', content: parts.join('；') || '（这一轮没有留下可用结论）' };
}

/** 回答里的 [1][2] 只是界面角标，回传给模型反而会让它照着旧编号继续编 */
function stripCiteMarkers(text: string): string {
  return text.replace(/\[\d{1,2}\]/g, '');
}

function firstSentence(text: string): string {
  const pieces = text.split(/(?<=[。！？；!?;\n])/).map((s) => s.trim());
  return pieces.find((s) => s.length > 0) ?? '';
}

function clip(text: string, max: number): string {
  const t = text.trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}
