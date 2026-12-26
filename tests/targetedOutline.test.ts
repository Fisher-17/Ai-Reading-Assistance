/**
 * P1 靶向细纲自测（纯逻辑，不依赖网络）
 * ------------------------------------------------------------
 * buildTargetedOutline 的五条性质：
 *   1. 无骨架 / 无带坐标的片 → 空数组（细纲是增强，不是依赖）；
 *   2. 节点标题逐字来自骨架，条目按 nodeIndex 分桶且保持原文顺序；
 *   3. 节点区间 = 下属片区的并集；
 *   4. 前向标记聚合去重，附核销状态；
 *   5. 核销状态只信 promisesChecked —— 兜底汇总（false）时一律 unknown，
 *      绝不把"未核销"冒充"已兑现"。
 */
import { buildTargetedOutline } from '../src/core/digest/targetedOutline';
import type { DigestSection, DocSkeleton } from '../src/types';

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

const skeleton: DocSkeleton = {
  docId: 'd1',
  source: 'heuristic',
  version: 1,
  nodes: [
    { title: '第一章 绪论', level: 1, fromBlock: 0, toBlock: 3, path: ['第一章 绪论'] },
    { title: '1.1 背景', level: 2, fromBlock: 2, toBlock: 3, path: ['第一章 绪论', '1.1 背景'] },
    { title: '第二章 空节', level: 1, fromBlock: 4, toBlock: 5, path: ['第二章 空节'] },
  ],
  model: 'test',
  createdAt: 0,
};

function section(patch: Partial<DigestSection>): DigestSection {
  return {
    title: '片',
    summary: '摘要',
    fromBlock: 0,
    toBlock: 0,
    keyPoints: [],
    evidence: [],
    nodeIndex: 0,
    level: 1,
    path: ['第一章 绪论'],
    ...patch,
  };
}

console.log('1) 无骨架 / 无坐标片 → 空数组');
check('没有骨架', buildTargetedOutline({ skeleton: null, outline: [], openPromises: [] }), []);
check(
  '片都没挂到节点上（M7 兜底链路）',
  buildTargetedOutline({
    skeleton,
    outline: [{ ...section({ nodeIndex: undefined }), nodeIndex: undefined }],
    openPromises: [],
  }),
  [],
);

console.log('2) 分桶：标题逐字、条目有序、区间为并集');
const sections: DigestSection[] = [
  section({ title: '开篇', fromBlock: 0, toBlock: 1 }),
  section({ title: '背景一', fromBlock: 2, toBlock: 2, nodeIndex: 1, level: 2, path: ['第一章 绪论', '1.1 背景'] }),
  section({ title: '背景二', fromBlock: 3, toBlock: 3, nodeIndex: 1, level: 2, path: ['第一章 绪论', '1.1 背景'] }),
];
const outline = buildTargetedOutline({ skeleton, outline: sections, openPromises: [] });
check('节点数（空节被跳过）', outline.length, 2);
check('标题逐字来自骨架', outline.map((n) => n.title), ['第一章 绪论', '1.1 背景']);
check('首节点条目数', outline[0].entries.length, 1);
check('次节点条目数', outline[1].entries.length, 2);
check('次节点条目顺序', outline[1].entries.map((e) => e.title), ['背景一', '背景二']);
check('首节点区间并集', [outline[0].fromBlock, outline[0].toBlock], [0, 1]);
check('次节点区间并集', [outline[1].fromBlock, outline[1].toBlock], [2, 3]);
check('空节没有细纲节点', outline.some((n) => n.title === '第二章 空节'), false);

console.log('3) 前向标记：聚合去重 + 核销状态');
const withHints: DigestSection[] = [
  section({
    fromBlock: 0,
    toBlock: 1,
    nextHints: [
      { claim: '下文将讨论方法', blockId: 'd1#1' },
      { claim: '下文将讨论方法', blockId: 'd1#1' }, // 同键重复
      { claim: '另一条许诺', blockId: 'd1#0' },
    ],
  }),
];
const checked = buildTargetedOutline({
  skeleton,
  outline: withHints,
  openPromises: [{ claim: '另一条许诺', note: '还没写' }],
  promisesChecked: true,
});
check('去重后剩两条', checked[0].promises.length, 2);
check(
  '核销过的未兑现标记 → open',
  checked[0].promises.find((p) => p.claim === '另一条许诺')?.status,
  'open',
);
check(
  '核销过且不在未兑现清单 → closed',
  checked[0].promises.find((p) => p.claim === '下文将讨论方法')?.status,
  'closed',
);

const unchecked = buildTargetedOutline({
  skeleton,
  outline: withHints,
  openPromises: [], // 兜底汇总：openPromises 恒空
  promisesChecked: false,
});
check(
  '没核销过 → 一律 unknown（不许冒充已兑现）',
  unchecked[0].promises.map((p) => p.status),
  ['unknown', 'unknown'],
);

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
