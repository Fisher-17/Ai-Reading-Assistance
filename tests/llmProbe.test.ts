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

console.log('6) 错误翻译的边界');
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
