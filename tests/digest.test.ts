/**
 * M7.1 通读自测
 * ------------------------------------------------------------
 * 覆盖四块纯逻辑（不需要网络）：切片、指纹、两阶段解析、通读编排。
 *
 * 编排部分用「注入假 call」的方式测：把 chatJson 换成一句话就返回固定 JSON 的函数，
 * 于是并发池、失败容错、兜底汇总这些分支都能在毫秒级跑完。
 */
import { chunkDoc, totalChars } from '../src/core/digest/chunk';
import { fingerprintDoc } from '../src/core/digest/fingerprint';
import { mapUserPrompt, parseMapReply, parseReduceReply } from '../src/core/digest/prompt';
import { chatJson, resetJsonModeSupport } from '../src/services/chatJson';
import { FULLTEXT_LIMIT, readThrough, type ReadProgress } from '../src/services/readThrough';
import type { Doc, LlmConfig } from '../src/types';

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
const ok = (name: string, condition: boolean) => check(name, condition, true);

/** 造一篇 blocks 段、每段 len 字的文档 */
function makeDoc(blocks: number, len = 100, chapterEvery = 0): Doc {
  const id = 'doc1';
  return {
    id,
    title: '测试书',
    sourceType: 'txt',
    createdAt: 0,
    blocks: Array.from({ length: blocks }, (_, i) => ({
      id: `${id}#${i}`,
      index: i,
      // 每段带不同前缀，方便断言"哪一段进了哪一片"
      text: `段${i}:` + '文'.repeat(Math.max(0, len - String(i).length - 2)),
      chapter: chapterEvery > 0 ? `第${Math.floor(i / chapterEvery) + 1}章` : undefined,
    })),
  };
}

const config: LlmConfig = { baseURL: 'http://x', apiKey: 'k', model: 'test-model', temperature: 0.3 };

const doc = makeDoc(11, 100);

/* ------------------------------ 1. 切片 ------------------------------ */
console.log('1) 切片：装得下就装，装不下就换片');
const chunks = chunkDoc(doc, { budget: 300, overlap: 0 });
ok('每片不超过预算', chunks.every((c) => c.text.length <= 300));
check('每片 2 段 → 11 段切出 6 片', chunks.length, 6);
check('第一片覆盖 0~1 段', [chunks[0].fromBlock, chunks[0].toBlock], [0, 1]);
check('最后一片覆盖到第 10 段', chunks[chunks.length - 1].toBlock, 10);
ok(
  '区间连续：下一片起点 = 上一片终点 + 1',
  chunks.every((c, i) => i === 0 || c.fromBlock === chunks[i - 1].toBlock + 1),
);
check('片内文字来自对应段落', chunks[0].text.startsWith('段0:'), true);

console.log('2) 切片：章节边界强制分开');
const chaptered = makeDoc(6, 100, 3); // 0~2 一章，3~5 一章
const chChunks = chunkDoc(chaptered, { budget: 1000, overlap: 0 });
check('两章 → 两片（预算再大也不合并）', chChunks.length, 2);
check('第一片只含第一章', [chChunks[0].fromBlock, chChunks[0].toBlock], [0, 2]);
check('第二片只含第二章', [chChunks[1].fromBlock, chChunks[1].toBlock], [3, 5]);

console.log('3) 切片：同章节内保留重叠，跨章节不重叠');
const overlapped = chunkDoc(doc, { budget: 300, overlap: 50 });
ok('第二片以第一片结尾的 50 字开头', overlapped[1].text.startsWith(overlapped[0].text.slice(-50)));
// budget 300 → 每片 2 段，于是第 1 章切出 [0,1]、[2]，第 2 章从下标 2 的片开始
const chOverlap = chunkDoc(chaptered, { budget: 300, overlap: 50 });
check('第 3 片才是第二章开头', chOverlap[2].chapter, '第2章');
ok('跨章不重叠（第二章开头还是段3）', chOverlap[2].text.startsWith('段3:'));

console.log('4) 切片：单段超预算 → 按句切，仍指向同一段');
const longDoc: Doc = {
  id: 'd2',
  title: '长段',
  sourceType: 'txt',
  createdAt: 0,
  blocks: [{ id: 'd2#0', index: 0, text: '这是一句话。'.repeat(200) }],
};
const longChunks = chunkDoc(longDoc, { budget: 300, overlap: 0 });
ok('超长段被切成多片', longChunks.length > 1);
ok('每片都不超预算', longChunks.every((c) => c.text.length <= 301));
ok('所有片都指向第 0 段', longChunks.every((c) => c.fromBlock === 0 && c.toBlock === 0));

console.log('5) 切片：片数上限 → 放大预算并标记 coarse');
const huge = makeDoc(100, 100);
const capped = chunkDoc(huge, { budget: 300, maxChunks: 5, overlap: 0 });
ok('片数被压到上限内', capped.length <= 5);
check('标记为粗粒度', capped.every((c) => c.coarse), true);

console.log('6) 切片：空文档');
check('空文档切出 0 片', chunkDoc({ ...doc, blocks: [] }), []);
check('总字数', totalChars(doc), doc.blocks.reduce((n, b) => n + b.text.length, 0));

/* ------------------------------ 2. 指纹 ------------------------------ */
console.log('7) 指纹：内容变则指纹变，未变则不变');
check('同一篇两次一致', fingerprintDoc(doc), fingerprintDoc(makeDoc(11, 100)));
ok('改标题就不同', fingerprintDoc(doc) !== fingerprintDoc({ ...doc, title: '另一本' }));
ok('段数变则不同', fingerprintDoc(doc) !== fingerprintDoc({ ...doc, blocks: doc.blocks.slice(0, 10) }));

/* ------------------------------ 3. 协议解析 ------------------------------ */
console.log('8) 精读结果解析');
const goodMap = JSON.stringify({
  title: '开场',
  summary: '这一片介绍了背景。',
  keyPoints: ['背景是战争', '主角是学生'],
  terms: [{ term: '锚点', gloss: '定位用的坐标' }],
  evidence: ['这一片介绍了背景。'],
});
check('干净 JSON', parseMapReply(goodMap)?.title, '开场');
check(
  '带寒暄与代码块也能解析',
  parseMapReply('好的，结果如下：\n```json\n' + goodMap + '\n```\n希望有帮助')?.keyPoints.length,
  2,
);
check('非法 JSON → null', parseMapReply('我觉得这段写得不错'), null);
check(
  '三项全空 → null',
  parseMapReply(JSON.stringify({ title: 'x', summary: '', keyPoints: [], evidence: [] })),
  null,
);
check(
  '超量要点被截断到 5 条',
  parseMapReply(JSON.stringify({ summary: 's', keyPoints: ['1', '2', '3', '4', '5', '6', '7'] }))
    ?.keyPoints.length,
  5,
);

console.log('8b) 前向任务标记解析（P0）');
const mapWithHints = JSON.stringify({
  summary: 's',
  keyPoints: [],
  evidence: [],
  nextHints: [
    { claim: '下文将讨论方法', anchor: '接下来先讨论方法' },
    { claim: '缺 anchor 的许诺' },
    { claim: '', anchor: '有 anchor 没许诺' },
  ],
});
check(
  'claim 与 anchor 缺一即丢',
  parseMapReply(mapWithHints)?.nextHints,
  [{ claim: '下文将讨论方法', anchor: '接下来先讨论方法' }],
);
check(
  '超过 3 条被截断',
  parseMapReply(
    JSON.stringify({
      summary: 's',
      nextHints: [1, 2, 3, 4, 5].map((i) => ({ claim: `h${i}`, anchor: `a${i}` })),
    }),
  )?.nextHints.length,
  3,
);
check('没给 nextHints 字段 → 空数组', parseMapReply(goodMap)?.nextHints, []);

console.log('8c) 前情提要（P2）');
const carryBook = makeDoc(3, 100);
const carryPrompt = mapUserPrompt(carryBook, { ...chunks[1] }, 6, ['第一章'], {
  prevTitle: '第一章 绪论',
  prevTail: '上一片的结尾原文',
});
ok('带 carry 时注入上一片标题与结尾', carryPrompt.includes('上一片「第一章 绪论」的结尾是：「上一片的结尾原文」'));
const plainPrompt = mapUserPrompt(carryBook, { ...chunks[0] }, 6);
ok('不带 carry 时不出现前情提要', !plainPrompt.includes('上一片'));
const chapterOnlyPrompt = mapUserPrompt(carryBook, { ...chunks[1] }, 6, undefined, { prevTitle: '第2章' });
ok('只有章节名也能当衔接参照', chapterOnlyPrompt.includes('上一片「第2章」刚刚讲完'));

console.log('9) 汇总结果解析');
const goodReduce = JSON.stringify({
  gist: '全书讲了一件事。',
  themes: [{ title: '主题一', summary: '说的是这回事' }],
  terms: [{ term: 'X', gloss: 'Y' }],
});
check('主旨', parseReduceReply(goodReduce)?.gist, '全书讲了一件事。');
check('主题数', parseReduceReply(goodReduce)?.themes.length, 1);
check('乱七八糟 → null', parseReduceReply('no json'), null);
check('主旨与主题都空 → null', parseReduceReply(JSON.stringify({ gist: '' })), null);

/* ------------------------------ 4. 通读编排 ------------------------------ */
async function main() {
  console.log('10) 短文档走直通模式，不调模型');
  let fulltextCalls = 0;
  const shortDoc = makeDoc(3, 200); // 600 字
  const fulltextDigest = await readThrough(shortDoc, config, {
    call: async () => {
      fulltextCalls += 1;
      return { data: null, raw: '' };
    },
  });
  check('模式为 fulltext', fulltextDigest.mode, 'fulltext');
  check('一次模型调用都没有', fulltextCalls, 0);
  check('指纹与原文一致', fulltextDigest.fingerprint, fingerprintDoc(shortDoc));
  ok('短文档确实在阈值内', totalChars(shortDoc) <= FULLTEXT_LIMIT);

  console.log('11) 长文档走通读：进度、大纲、兜底汇总');
  const longBook = makeDoc(40, 500); // 2 万字
  let mapCalls = 0;
  let reduceCalls = 0;
  let skeletonCalls = 0;
  const progressLog: ReadProgress[] = [];

  const longDigest = await readThrough(longBook, config, {
    concurrency: 3,
    onProgress: (p) => progressLog.push(p),
    call: async (_cfg, messages) => {
      // M8.2：通读先抓骨架（规则骨架不足时补 1 次弱通读），再逐片精读
      if (messages[0].content.includes('目录结构')) {
        skeletonCalls += 1;
        return { data: null, raw: '' };
      }
      if (messages[0].content.includes('逐片精读')) {
        mapCalls += 1;
        const content = JSON.stringify({
          title: `小标题${mapCalls}`,
          summary: '这一片讲了点东西。',
          keyPoints: ['要点'],
          terms: [],
          evidence: [],
        });
        return { data: JSON.parse(content), raw: content };
      }
      reduceCalls += 1;
      return { data: null, raw: '模型抽风了' }; // 故意让汇总失败，走兜底
    },
  });

  check('模式为 digest', longDigest.mode, 'digest');
  ok('每片都调了一次模型', mapCalls === longDigest.progress.total);
  check('汇总调用了一次', reduceCalls, 1);
  check('无结构可抓时补了一次弱通读', skeletonCalls, 1);
  ok('大纲片数 = 总片数', longDigest.outline.length === longDigest.progress.total);
  ok('汇总失败后仍有主旨（兜底）', longDigest.gist.length > 0);
  ok('每片都有精确段号区间', longDigest.outline.every((s) => s.fromBlock <= s.toBlock));
  ok('进度里出现过 map 阶段', progressLog.some((p) => p.phase === 'map'));
  ok('进度里出现过 reduce 阶段', progressLog.some((p) => p.phase === 'reduce'));
  check('没有失败片', longDigest.failedChunks, 0);

  console.log('12) 单片失败不拖垮整轮');
  let n = 0;
  const partial = await readThrough(longBook, config, {
    concurrency: 1,
    call: async (_cfg, messages) => {
      if (messages[0].content.includes('目录结构')) return { data: null, raw: '' }; // 弱通读失败 → 降级
      n += 1;
      if (n === 1) return { data: null, raw: '' }; // 第一片失败
      const content = JSON.stringify({ title: 'ok', summary: 's', keyPoints: [], evidence: [] });
      return { data: JSON.parse(content), raw: content };
    },
  });
  check('失败片被记账', partial.failedChunks, 1);
  ok('其余片仍然产出大纲', partial.outline.length >= partial.progress.total - 1);
  check('状态仍为 ready', partial.status, 'ready');

  console.log('13) 全部失败 → 抛错（交给 UI 提示）');
  let threw = false;
  try {
    await readThrough(longBook, config, { call: async () => ({ data: null, raw: '' }) });
  } catch {
    threw = true;
  }
  check('全部失败会抛错', threw, true);

  console.log('14) 空文档直接抛错');
  let emptyThrew = false;
  try {
    await readThrough({ ...shortDoc, blocks: [] }, config, {
      call: async () => ({ data: null, raw: '' }),
    });
  } catch {
    emptyThrew = true;
  }
  check('空文档抛错', emptyThrew, true);

  console.log('15) chatJson 通道降级（M7.1 实测踩坑：29 片全失败）');
  const realFetch = globalThis.fetch;
  const seen: string[] = [];
  const okBody = JSON.stringify({ choices: [{ message: { content: '{"ok":1}' } }] });
  const sseBody =
    `data: ${JSON.stringify({ choices: [{ delta: { content: '{"ok":2}' } }] })}\n\n` +
    'data: [DONE]\n\n';

  try {
    // ① 服务端不认 response_format → 400，应自动去掉它再试
    resetJsonModeSupport();
    seen.length = 0;
    globalThis.fetch = (async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      seen.push(body.response_format ? 'json' : body.stream ? 'stream' : 'plain');
      if (body.response_format) {
        return fakeResponse(400, '{"error":"response_format is not supported"}');
      }
      return fakeResponse(200, okBody);
    }) as typeof fetch;

    const r1 = await chatJson(config, [{ role: 'user', content: 'hi' }], { retries: 0 });
    check('400 后自动降级到普通非流式', seen, ['json', 'plain']);
    check('降级后拿到 JSON', r1.data, { ok: 1 });

    // ② 非流式一律返回空内容 → 应降级到流式（与聊天同一条路）
    resetJsonModeSupport();
    seen.length = 0;
    globalThis.fetch = (async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      seen.push(body.stream ? 'stream' : 'plain');
      if (body.stream) return fakeStreamResponse(sseBody);
      return fakeResponse(200, JSON.stringify({ choices: [{ message: { content: '' } }] }));
    }) as typeof fetch;

    const r2 = await chatJson(config, [{ role: 'user', content: 'hi' }], { retries: 0 });
    check('非流式空内容 → 走流式', seen, ['plain', 'plain', 'stream']);
    check('流式结果也能解析', r2.data, { ok: 2 });

    // ③ 三种通道全挂 → error 要带上第一手错因，而不是一句空话
    globalThis.fetch = (async () => fakeResponse(500, 'boom')) as typeof fetch;
    const r3 = await chatJson(config, [{ role: 'user', content: 'hi' }], { retries: 0 });
    ok('全失败时给出可读错因（不是一句"没有可用结果"）', !!r3.error && r3.error.includes('5xx'));
  } finally {
    globalThis.fetch = realFetch;
  }

  console.log('16) 弱通读失败 → 降级，通读照跑完（M8.2 的关键性质）');
  const degraded = await readThrough(longBook, config, {
    concurrency: 2,
    call: async (_cfg, messages) => {
      if (messages[0].content.includes('目录结构')) throw new Error('HTTP 500 boom');
      const content = JSON.stringify({
        title: '片',
        summary: '这片讲了点东西。',
        keyPoints: [],
        terms: [],
        evidence: [],
      });
      return { data: JSON.parse(content), raw: content };
    },
  });
  check('弱通读挂了，档案照样出', degraded.status, 'ready');
  check('降级被记账（UI 要提示）', degraded.skeleton?.weakFailed, true);
  ok('降级后大纲一片不少', degraded.outline.length === degraded.progress.total);

  console.log('17) 弱通读成功 → 节点进档案，且必须过位置双签');
  const weakReply = JSON.stringify({
    nodes: [
      { title: '第一章', level: 1, at: 0, anchor: '段0:文' },
      { title: '凭空捏造的一章', level: 1, at: 7, anchor: '这句原文里根本没有' },
      { title: '段号越界', level: 1, at: 999, anchor: '段0:文' },
    ],
  });
  const withWeak = await readThrough(longBook, config, {
    concurrency: 2,
    call: async (_cfg, messages) => {
      if (messages[0].content.includes('目录结构')) {
        return { data: JSON.parse(weakReply), raw: weakReply };
      }
      const content = JSON.stringify({
        title: '片',
        summary: '这片讲了点东西。',
        keyPoints: [],
        terms: [],
        evidence: [],
      });
      return { data: JSON.parse(content), raw: content };
    },
  });
  ok('过了双签的节点被采纳', withWeak.skeleton?.nodes.some((n) => n.title === '第一章'));
  check('编造的节点被丢弃', withWeak.skeleton?.nodes.some((n) => n.title === '凭空捏造的一章'), false);
  check('越界段号被丢弃', withWeak.skeleton?.nodes.some((n) => n.title === '段号越界'), false);
  check('来源标记为 weak（规则层没抓到任何结构）', withWeak.skeleton?.source, 'weak');

  console.log('18) 有骨架时：大纲带层级、精读带坐标、汇总带骨架（M8.3）');
  const pad = '文'.repeat(2500); // 让文档超过直通阈值，走通读管线
  const structBook: Doc = {
    id: 'doc2',
    title: '结构书',
    sourceType: 'txt',
    createdAt: 0,
    blocks: [
      '第一章 绪论',
      `绪论引子。${pad}`,
      '1.1 背景',
      `背景正文。${pad}`,
      '1.2 方法',
      `方法正文。${pad}`,
      '第二章 结论',
      `结论引子。${pad}`,
      '2.1 意义',
      `意义正文。${pad}`,
    ].map((text, i) => ({ id: `doc2#${i}`, index: i, text })),
  };

  const mapPrompts: string[] = [];
  let reducePrompt = '';
  let structWeakCalls = 0;
  const reduceReply = JSON.stringify({
    gist: '全书主旨。',
    themes: [{ title: '主题', summary: '说明' }],
    terms: [],
    nodeNotes: [
      { title: '1.1 背景', note: '这一节交代来龙去脉' },
      { title: '我编的节', note: '不该被采纳' },
    ],
    openPromises: [
      { claim: '下文将讨论方法', note: '后文各片摘要没有兑现方法细节' },
      { claim: '缺 note 的许诺', note: '' },
    ],
  });

  const structDigest = await readThrough(structBook, config, {
    concurrency: 2,
    call: async (_cfg, messages) => {
      const sys = messages[0].content;
      if (sys.includes('目录结构')) {
        structWeakCalls += 1;
        return { data: null, raw: '' };
      }
      if (sys.includes('逐片精读')) {
        mapPrompts.push(messages[1].content);
        const content = JSON.stringify({
          title: '片',
          summary: '这片讲了点东西。',
          keyPoints: [],
          terms: [],
          evidence: [],
          nextHints: [
            { claim: '下文将讨论方法', anchor: '方法正文。' },
            { claim: '编造的许诺', anchor: '原文里根本没有这句话' },
          ],
        });
        return { data: JSON.parse(content), raw: content };
      }
      reducePrompt = messages[1].content;
      return { data: JSON.parse(reduceReply), raw: reduceReply };
    },
  });

  check('规则骨架够用 → 一次弱通读都不发', structWeakCalls, 0);
  check('骨架来源为规则识别', structDigest.skeleton?.source, 'heuristic');
  ok(
    '大纲每节都带层级坐标',
    structDigest.outline.every((s) => (s.level ?? 0) > 0 && (s.path?.length ?? 0) > 0),
  );
  check('首节属于第一章', structDigest.outline[0].path?.[0], '第一章 绪论');
  ok(
    '出现了两级坐标（章 > 节）',
    structDigest.outline.some((s) => (s.path?.length ?? 0) === 2),
  );
  check(
    '切片覆盖全书：从首段到最后一段',
    [structDigest.outline[0].fromBlock, structDigest.outline[structDigest.outline.length - 1].toBlock],
    [0, structBook.blocks.length - 1],
  );
  ok('精读提示带上了全书坐标', mapPrompts.some((p) => p.includes('你在全书的位置：第一章 绪论')));
  ok('汇总提示带上了结构骨架', reducePrompt.includes('结构骨架'));
  // P2：第一片没有"上一片"，其余片都带前情提要
  ok('第一片不带前情提要', !mapPrompts[0].includes('上一片'));
  ok('后续片都带前情提要', mapPrompts.slice(1).every((p) => p.includes('上一片')));
  check(
    '逐字命中的节点一句话被采纳',
    structDigest.skeleton?.nodes.find((n) => n.title === '1.1 背景')?.note,
    '这一节交代来龙去脉',
  );
  check(
    '编造的节点标题不落档',
    structDigest.skeleton?.nodes.some((n) => n.note === '不该被采纳'),
    false,
  );

  console.log('18b) 前向任务标记端到端：定位、限本片、核销（P0）');
  const hintSections = structDigest.outline.filter((s) => s.nextHints && s.nextHints.length > 0);
  // 第 5 段超预算会被切成多个子片，每个覆盖该段的子片都合法保留标记
  ok(
    '标记只落在区间覆盖「方法正文」所在段的片上',
    hintSections.length >= 1 &&
      hintSections.every(
        (s) => s.fromBlock <= 5 && s.toBlock >= 5 && s.nextHints?.[0].blockId === 'doc2#5',
      ),
  );
  check(
    '标记落在正确段落',
    hintSections[0]?.nextHints?.[0],
    { claim: '下文将讨论方法', blockId: 'doc2#5' },
  );
  check(
    '编造的许诺（定位不到）不落档',
    structDigest.outline.some((s) => s.nextHints?.some((h) => h.claim === '编造的许诺')),
    false,
  );
  ok('汇总提示带上了前文许诺', reducePrompt.includes('前文许诺：下文将讨论方法'));
  check(
    '未兑现的许诺进档案',
    structDigest.openPromises,
    [{ claim: '下文将讨论方法', note: '后文各片摘要没有兑现方法细节' }],
  );

  console.log('18c) 靶向细纲端到端（P1）');
  check('汇总真的核销过', structDigest.promisesChecked, true);
  const targeted = structDigest.targetedOutline ?? [];
  ok('细纲非空（有骨架 + 有坐标片）', targeted.length > 0);
  check('节点标题逐字来自骨架（首个）', targeted[0]?.title, structDigest.skeleton?.nodes[0]?.title);
  ok(
    '许诺挂到了节点上且状态为 open（在未兑现清单里）',
    targeted.some((n) =>
      n.promises.some((p) => p.claim === '下文将讨论方法' && p.status === 'open'),
    ),
  );
  ok(
    '节点区间覆盖其条目区间',
    targeted.every((n) => n.entries.every((e) => e.fromBlock >= n.fromBlock && e.toBlock <= n.toBlock)),
  );
  check(
    '汇总失败走兜底 → promisesChecked 为 false',
    longDigest.promisesChecked,
    false,
  );
  check(
    '兜底链路（无坐标片）不出细纲',
    longDigest.targetedOutline ?? [],
    [],
  );

  console.log('19) 原文没变 → 复用上次骨架，弱通读一次都不发（M8.4）');
  let reuseWeakCalls = 0;
  const cachedSkeleton = {
    docId: longBook.id,
    source: 'weak' as const,
    version: 1,
    nodes: [
      { title: '第一章', level: 1, fromBlock: 0, toBlock: 9, path: ['第一章'] },
      { title: '1.1 节', level: 2, fromBlock: 10, toBlock: 19, path: ['第一章', '1.1 节'] },
      { title: '第二章', level: 1, fromBlock: 20, toBlock: 39, path: ['第二章'] },
    ],
    model: 'cached',
    createdAt: 0,
  };
  const reused = await readThrough(longBook, config, {
    concurrency: 2,
    skeleton: cachedSkeleton,
    call: async (_cfg, messages) => {
      if (messages[0].content.includes('目录结构')) {
        reuseWeakCalls += 1;
        return { data: null, raw: '' };
      }
      const content = JSON.stringify({
        title: '片',
        summary: '这片讲了点东西。',
        keyPoints: [],
        terms: [],
        evidence: [],
      });
      return { data: JSON.parse(content), raw: content };
    },
  });
  check('复用骨架 → 不再抓结构', reuseWeakCalls, 0);
  check('档案带着复用来的骨架', reused.skeleton?.nodes.length, cachedSkeleton.nodes.length);
  ok(
    '大纲按复用骨架回填了层级',
    reused.outline.every((s) => (s.level ?? 0) > 0),
  );

  console.log('20) P3：规则骨架够用但压不进上限 → 补一次弱通读 + coarse 片挂坐标');
  // 45 章 ×（章标题 + 章引言 + 小节标题 + 小节正文），规则骨架 90 节点、层级齐全，
  // 但叶子段 90 个 > 片数上限 40 → chunkBySkeleton 返回空，M8.2 又不会触发弱通读
  const manyBlocks: Doc['blocks'] = [];
  for (let c = 1; c <= 45; c += 1) {
    const body = '文'.repeat(220);
    const chapter = `第${c}章`;
    manyBlocks.push(
      { id: `doc3#${manyBlocks.length}`, index: manyBlocks.length, chapter, text: `第${c}章 标题` },
      { id: `doc3#${manyBlocks.length}`, index: manyBlocks.length, chapter, text: `${body}章引言结尾。` },
      { id: `doc3#${manyBlocks.length}`, index: manyBlocks.length, chapter, text: `${c}.1 小节标题` },
      { id: `doc3#${manyBlocks.length}`, index: manyBlocks.length, chapter, text: `${body}小节正文结尾。` },
    );
  }
  const manyBook: Doc = {
    id: 'doc3',
    title: '多章书',
    sourceType: 'txt',
    createdAt: 0,
    blocks: manyBlocks,
  };

  let manyWeakCalls = 0;
  const manyDigest = await readThrough(manyBook, config, {
    concurrency: 2,
    call: async (_cfg, messages) => {
      if (messages[0].content.includes('目录结构')) {
        manyWeakCalls += 1;
        return { data: null, raw: '' }; // 重试的弱通读也失败 → 走 coarse 老路
      }
      const content = JSON.stringify({ title: '片', summary: 's', keyPoints: [], terms: [], evidence: [] });
      return { data: JSON.parse(content), raw: content };
    },
  });

  check('切片失败且没试过弱通读 → 补了一次校验', manyWeakCalls, 1);
  ok('片数压回上限内', manyDigest.progress.total <= 40);
  check('仍如实标记 coarse', manyDigest.coarse, true);
  check('重试失败被记账', manyDigest.skeleton?.weakFailed, true);
  ok(
    'coarse 片也挂上了骨架坐标',
    manyDigest.outline.every((s) => (s.level ?? 0) > 0 && (s.path?.length ?? 0) > 0),
  );
  ok('coarse 档案也有靶向细纲', (manyDigest.targetedOutline?.length ?? 0) > 0);
  ok(
    '细纲节点区间覆盖其条目区间',
    (manyDigest.targetedOutline ?? []).every((n) =>
      n.entries.every((e) => e.fromBlock >= n.fromBlock && e.toBlock <= n.toBlock),
    ),
  );
}

/** 极简假响应：只实现 chatJson 用到的那几个字段（不依赖全局 Response） */
function fakeResponse(status: number, text: string): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status < 300 ? 'OK' : 'Error',
    text: async () => text,
  } as unknown as Response;
}

/** 假 SSE 响应：让 streamChat 能拿到一个"读完就结束"的 body */
function fakeStreamResponse(sse: string): Response {
  const bytes = new TextEncoder().encode(sse);
  let sent = false;
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    body: {
      getReader: () => ({
        read: async () => {
          if (sent) return { done: true, value: undefined };
          sent = true;
          return { done: false, value: bytes };
        },
      }),
    },
    text: async () => sse,
  } as unknown as Response;
}

main()
  .then(() => {
    console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
    if (fail > 0) process.exit(1);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
