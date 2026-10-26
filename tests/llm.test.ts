/**
 * llm.ts / mock.ts 自测（不联网）
 * ------------------------------------------------------------
 * 思路：把 fetch 换成假的，喂给它"故意被截断的 SSE 分片"，
 * 验证缓冲区拼接、[DONE] 处理、错误与中断四条路径。
 * 运行方式同 tests/segment.test.ts（esbuild 现编现跑）。
 */
import { streamChat } from '../src/services/llm';
import { streamMock } from '../src/services/mock';
import type { LlmConfig } from '../src/types';

const cfg: LlmConfig = {
  baseURL: 'http://localhost/v1/',
  apiKey: 'test-key',
  model: 'test-model',
  temperature: 0,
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

/** 造一个分多次吐出的字节流，用来模拟网络分片 */
function fakeStream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let i = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (i < chunks.length) controller.enqueue(encoder.encode(chunks[i++]));
      else controller.close();
    },
  });
}

function sse(content: string) {
  return `data: {"choices":[{"delta":{"content":"${content}"}}]}\n\n`;
}

async function main() {
  console.log('1) 正常流式：逐字拼接');
  globalThis.fetch = (async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    body: fakeStream([sse('你'), sse('好'), sse('吗'), 'data: [DONE]\n\n']),
  })) as unknown as typeof fetch;

  let got = '';
  const full1 = await new Promise<string>((resolve) => {
    void streamChat(cfg, [{ role: 'user', content: 'hi' }], {
      onDelta: (c) => {
        got += c;
      },
      onDone: resolve,
      onError: (e) => resolve(`ERROR:${e.message}`),
    });
  });
  check('增量流', got, '你好吗');
  check('完整文本', full1, '你好吗');

  console.log('2) 分片被截断在 data: 中间（缓冲区必须跨轮拼接）');
  globalThis.fetch = (async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    body: fakeStream([
      'data: {"choices":[{"delta":{"content":"前"}}]}\n\nda',
      'ta: {"choices":[{"delta":{"content":"后"}}]}\n\ndata: [DONE]\n\n',
    ]),
  })) as unknown as typeof fetch;

  const full2 = await new Promise<string>((resolve) => {
    void streamChat(cfg, [{ role: 'user', content: 'hi' }], {
      onDelta: () => {},
      onDone: resolve,
      onError: (e) => resolve(`ERROR:${e.message}`),
    });
  });
  check('跨分片还原', full2, '前后');

  console.log('3) HTTP 错误：应走 onError 而不是崩溃');
  globalThis.fetch = (async () => ({
    ok: false,
    status: 401,
    statusText: 'Unauthorized',
    text: async () => 'invalid api key',
    body: null,
  })) as unknown as typeof fetch;

  const full3 = await new Promise<string>((resolve) => {
    void streamChat(cfg, [{ role: 'user', content: 'hi' }], {
      onDelta: () => {},
      onDone: () => resolve('不应该走到 onDone'),
      onError: (e) => resolve(`ERROR:${e.message}`),
    });
  });
  check('错误信息含状态码', full3.startsWith('ERROR:HTTP 401'), true);

  console.log('4) 用户中断（abort）：视为正常结束，不算错误');
  globalThis.fetch = (async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    body: fakeStream(Array.from({ length: 20 }, () => sse('字'))),
  })) as unknown as typeof fetch;

  const controller = new AbortController();
  const result4 = await new Promise<string>((resolve) => {
    void streamChat(
      cfg,
      [{ role: 'user', content: 'hi' }],
      {
        onDelta: () => {
          // 收到第一个字就中断
          if (!controller.signal.aborted) controller.abort();
        },
        onDone: () => resolve('DONE'),
        onError: (e) => resolve(`ERROR:${e.message}`),
      },
      controller.signal,
    );
  });
  check('中断后走 onDone', result4, 'DONE');

  console.log('5) 演示模式：离线也能流式吐字');
  let mockAll = '';
  const mockFull = await new Promise<string>((resolve) => {
    void streamMock(
      [{ role: 'user', content: '【我的问题】\n这段话讲了什么？' }],
      {
        onDelta: (c) => {
          mockAll += c;
        },
        onDone: resolve,
        onError: (e) => resolve(`ERROR:${e.message}`),
      },
    );
  });
  check('有输出', mockAll.length > 0, true);
  check('完整内容一致', mockFull === mockAll, true);
  check('带演示模式标记', mockAll.includes('演示模式'), true);

  console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
  if (fail > 0) process.exit(1);
}

void main();
