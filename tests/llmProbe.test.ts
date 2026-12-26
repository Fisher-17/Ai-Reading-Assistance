/**
 * 连接自检自测（不联网）
 * ------------------------------------------------------------
 * 自检的价值就在于"还没真连之前就能验证逻辑"，
 * 所以这里同样把 fetch 换成假的，覆盖：正常 JSON、不守协议、401、CORS、空回复。
 */
import { probeConnection, explainLlmError } from '../src/services/llm';
import type { LlmConfig } from '../src/types';

const cfg: LlmConfig = {
  baseURL: 'https://api.deepseek.com/v1',
  apiKey: 'sk-test',
  model: 'deepseek-chat',
  temperature: 0.3,
};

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

function fakeStream(text: string): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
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

function okReply(text: string) {
  globalThis.fetch = (async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    body: fakeStream(text),
  })) as unknown as typeof fetch;
}

function errorReply(status: number, statusText: string, detail: string) {
  globalThis.fetch = (async () => ({
    ok: false,
    status,
    statusText,
    text: async () => detail,
  })) as unknown as typeof fetch;
}

/** abort 在 Node 里的样子（与浏览器一致）：一个 DOMException */
function aborted() {
  return new DOMException('The operation was aborted.', 'AbortError');
}

/** 一直挂着，直到被 abort —— 模拟"服务不理我们" */
function hangReply() {
  globalThis.fetch = ((_url: string, init?: RequestInit) =>
    new Promise((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(aborted()));
    })) as unknown as typeof fetch;
}

/**
 * 响应头回来了、200 也给了，但**一个字都不吐** —— 当初"一直转圈"的元凶
 *
 * 假实现必须自己把 abort 接到流上：真实的 fetch 会在 abort 时打断正在读的流，
 * 而我们返回的是个假 Response，没人帮我们做这件事。
 */
function silentStream() {
  globalThis.fetch = ((_url: string, init?: RequestInit) => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        init?.signal?.addEventListener('abort', () => controller.error(aborted()));
      },
    }),
  })) as unknown as typeof fetch;
}

/** 吐了开头就卡住：服务是通的，只是慢 */
function stalledStream(head: string) {
  const encoder = new TextEncoder();
  globalThis.fetch = ((_url: string, init?: RequestInit) => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(`data: {"choices":[{"delta":{"content":${JSON.stringify(head)}}}]}\n\n`),
        );
        init?.signal?.addEventListener('abort', () => controller.error(aborted()));
      },
      // 不实现 pull 也不 close：卡在中途
    }),
  })) as unknown as typeof fetch;
}

/**
 * 断言：这个 Promise 必须在 deadline 毫秒内给出结论
 * 慢 = 测试失败。没有这层包裹，"永远转圈"这种 bug 只会让测试挂住，而不会报失败。
 */
async function within<T>(label: string, ms: number, run: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`超时未给出结论：${label}`)), ms);
  });
  try {
    return await Promise.race([run, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function main() {
console.log('1) 模型守协议：返回合法 JSON');
okReply('{"answer":"可用","annotations":[]}');
let r = await probeConnection(cfg);
check('连通', r.ok, true);
check('协议正常', r.jsonOk, true);
check('结论里说明反向标注可用', r.message.includes('反向标注可用'), true);
check('记录了延迟', r.latencyMs >= 0, true);

console.log('2) 连得上但不守协议：只回了纯文本 → 反向标注会失效，必须警告');
okReply('可用，请问有什么可以帮您？');
r = await probeConnection(cfg);
check('仍然算连通', r.ok, true);
check('协议判定为否', r.jsonOk, false);
check('给了可操作建议', r.message.includes('温度'), true);

console.log('3) 空回复');
okReply('');
r = await probeConnection(cfg);
check('回复为空要提示', r.message.includes('空的'), true);

console.log('4) 认证失败 / 模型名错误 → 翻译成人话');
errorReply(401, 'Unauthorized', 'invalid api key');
r = await probeConnection(cfg);
check('401 → Key 无效', r.message.startsWith('401：API Key 无效'), true);

errorReply(404, 'Not Found', 'model not exist');
r = await probeConnection(cfg);
check('404 → 地址或模型名', r.message.startsWith('404：地址或模型名不对'), true);

console.log('5) 连不上（CORS / 断网）：fetch 直接抛错');
globalThis.fetch = (async () => {
  throw new TypeError('Failed to fetch');
}) as unknown as typeof fetch;
r = await probeConnection(cfg);
check('判定为失败', r.ok, false);
check('提示跨域可能性', r.message.includes('CORS'), true);

console.log('6) 卡住三连：自检必须自带超时（曾经点下去永远停在「测试中…」）');
// 根因：streamChat 只负责把流读完，本身没有时间上限；
// 服务端连上了却不吐字时 reader.read() 永远不返回。
const fast = { firstByteMs: 120, timeoutMs: 400 };

hangReply(); // ① 连不上 / 响应头都不回
r = await within('卡在响应头', 3000, probeConnection(cfg, undefined, fast));
check('判定为失败', r.ok, false);
check('说的是"一个字都没回"', r.message.includes('一个字都没回'), true);
check('给了排查方向', r.message.includes('地址'), true);

silentStream(); // ② 连上了但不吐字（元凶）
r = await within('卡在正文', 3000, probeConnection(cfg, undefined, fast));
check('判定为失败', r.ok, false);
check('说的是"一个字都没回"', r.message.includes('一个字都没回'), true);

stalledStream('{"answer":"可'); // ③ 吐了开头就卡住
r = await within('卡在中途', 3000, probeConnection(cfg, undefined, { firstByteMs: 2000, timeoutMs: 150 }));
check('算连上（首字到了）', r.ok, true);
check('说的是"没生成完"', r.message.includes('没生成完'), true);

console.log('7) 用户取消 ≠ 服务出错');
silentStream();
const controller = new AbortController();
const pending = probeConnection(cfg, controller.signal, { firstByteMs: 5000, timeoutMs: 9000 });
setTimeout(() => controller.abort(), 60);
r = await within('取消', 3000, pending);
check('判定为失败', r.ok, false);
check('说的是"已取消"', r.message, '已取消测试');

console.log('8) 错误翻译的边界');
check('402 余额', explainLlmError(new Error('HTTP 402 xxx')).startsWith('402：'), true);
check('429 限流', explainLlmError(new Error('HTTP 429 xxx')).startsWith('429：'), true);
check('5xx', explainLlmError(new Error('HTTP 503 xxx')), '服务端出错（5xx），稍后再试');
check('未知错误原样保留', explainLlmError(new Error('奇怪的错误')), '奇怪的错误');
check('非 Error 对象也能处理', explainLlmError('boom'), 'boom');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
}

// esbuild 打成 cjs 时不支持顶层 await，所以整体包一层 async 函数
void main();
