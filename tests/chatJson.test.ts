/**
 * 通读后台调用的超时自测（不联网）
 * ------------------------------------------------------------
 * 背景：一次通读最坏要试 3 条通道（非流式+json → 非流式 → 流式）。
 * 老实现给每条通道都是 90 秒整请求超时 —— 一片要 4.5 分钟才判失败，
 * 熔断之前用户只能干等，而且报错只有一句"请求超时"，
 * 分不清是**地址不通**还是**模型太慢**（两者的处理方式完全不同）。
 *
 * 现在把超时拆成两类：
 *   · 首响应超时（默认 20 秒）→ 地址/网络问题，换通道也没用，立刻收工；
 *   · 整次超时（默认 60 秒）  → 服务在干活只是慢，跳过其余非流式通道，改试流式。
 * 这里用假的 fetch 把这两种"卡住"演出来。
 */
import { chatJson, DEFAULT_FIRST_BYTE_MS, DEFAULT_TIMEOUT_MS, resetJsonModeSupport } from '../src/services/chatJson';
import type { LlmConfig } from '../src/types';

const cfg: LlmConfig = {
  baseURL: 'http://localhost/v1',
  apiKey: 'test-key',
  model: 'test-model',
  temperature: 0.1,
};

const PAYLOAD = JSON.stringify({
  title: '第一章',
  summary: '讲了一件小事',
  keyPoints: ['要点一'],
  terms: [],
  evidence: [],
});

let pass = 0;
let fail = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a === b) {
    pass += 1;
    console.log(`  PASS  ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL  ${name}\n        实际 ${a}\n        期望 ${b}`);
  }
}
const ok = (name: string, cond: boolean) => check(name, cond, true);

const encoder = new TextEncoder();

/** 每一步的行为：正常 JSON / 流式 / 卡在响应头 / 卡在响应体 / 401 */
type Step = 'json' | 'sse' | 'hangHeaders' | 'hangBody' | '401';
let script: Step[] = [];
let calls = 0;

/** 一直挂着，直到被 abort —— 用来模拟"服务不理我们"或"生成不出完" */
function hang(signal?: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    signal?.addEventListener('abort', () => {
      const e = new Error('aborted');
      e.name = 'AbortError';
      reject(e);
    });
  });
}

function sseStream(text: string): ReadableStream<Uint8Array> {
  let sent = false;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent) {
        controller.close();
        return;
      }
      sent = true;
      controller.enqueue(
        encoder.encode(
          `data: {"choices":[{"delta":{"content":${JSON.stringify(text)}}}]}\n\ndata: [DONE]\n\n`,
        ),
      );
    },
  });
}

globalThis.fetch = (async (_url: string, init?: RequestInit) => {
  calls += 1;
  const step = script.shift() ?? 'json';
  const body = JSON.parse(String(init?.body ?? '{}'));

  if (step === '401') {
    return { ok: false, status: 401, statusText: 'Unauthorized', text: async () => 'invalid api key' };
  }
  if (step === 'hangHeaders') return hang(init?.signal ?? undefined);
  if (step === 'hangBody') {
    // 非流式：响应头到了、正文迟迟不来；流式：连上了但一个字都不吐
    if (body.stream) return { ok: true, status: 200, statusText: 'OK', body: sseStream('') };
    return { ok: true, status: 200, statusText: 'OK', text: () => hang(init?.signal ?? undefined) };
  }
  if (body.stream) {
    return { ok: true, status: 200, statusText: 'OK', body: sseStream(PAYLOAD) };
  }
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    text: async () => JSON.stringify({ choices: [{ message: { content: PAYLOAD } }] }),
  };
}) as unknown as typeof fetch;

async function main() {
  resetJsonModeSupport();

  console.log('0) 默认值');
  check('整次超时 60 秒', DEFAULT_TIMEOUT_MS, 60_000);
  check('首响应超时 20 秒', DEFAULT_FIRST_BYTE_MS, 20_000);

  console.log('1) 正常：非流式一次拿到 JSON');
  calls = 0;
  script = ['json'];
  let r = await chatJson(cfg, [{ role: 'user', content: '读这一段' }], { timeoutMs: 500, firstByteMs: 300 });
  check('解析成功', (r.data as { title?: string })?.title, '第一章');
  check('只发了一次请求', calls, 1);

  console.log('2) 首响应超时：服务根本不理 → 不再试其余通道');
  calls = 0;
  script = ['hangHeaders', 'json'];
  r = await chatJson(cfg, [{ role: 'user', content: '读这一段' }], { timeoutMs: 2000, firstByteMs: 120 });
  check('解析失败', r.data, null);
  ok('报的是"没有任何响应"', (r.error ?? '').includes('没有任何响应'));
  ok('报错里带上了地址', (r.error ?? '').includes('localhost/v1'));
  check('只发了一次请求（其余通道被跳过）', calls, 1);

  console.log('3) 整次超时：非流式卡住 → 跳过其余非流式，改走流式并成功');
  calls = 0;
  script = ['hangBody', 'sse'];
  r = await chatJson(cfg, [{ role: 'user', content: '读这一段' }], { timeoutMs: 150, firstByteMs: 2000 });
  check('最终解析成功', (r.data as { title?: string })?.title, '第一章');
  // ① 非流式+json 整体超时 ② 非流式（被跳过） ③ 流式
  check('发了两次请求（非流式只试一次）', calls, 2);

  console.log('4) 鉴权失败：换通道也没用 → 立即收工');
  calls = 0;
  script = ['401', 'json'];
  r = await chatJson(cfg, [{ role: 'user', content: '读这一段' }], { timeoutMs: 500, firstByteMs: 300 });
  check('解析失败', r.data, null);
  ok('翻译成人话', (r.error ?? '').startsWith('401：'));
  check('只发了一次请求', calls, 1);

  console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
  if (fail > 0) process.exit(1);
}

void main();
