/**
 * 上下文组装自测（M3）
 * ------------------------------------------------------------
 * 重点验证"滑窗"：只送选中段落前后各 2 段，远处段落不能出现在上下文里。
 */
import {
  buildContext,
  buildUserContent,
  buildUserRefs,
  CONTEXT_RADIUS,
} from '../src/core/context';
import type { Annotation, Doc, DraftQuote } from '../src/types';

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

function makeDoc(): Doc {
  const id = 'doc1';
  return {
    id,
    title: '测试书',
    sourceType: 'txt',
    createdAt: 0,
    blocks: Array.from({ length: 11 }, (_, i) => ({
      id: `${id}#${i}`,
      index: i,
      text: `第${i}段内容`,
    })),
  };
}

const doc = makeDoc();

console.log('1) 没有选中任何文字 → 不塞原文');
check('空上下文', buildContext(doc, null), '');

console.log('2) 选中第 5 段 → 取 3~7 段（前后各 2 段）');
const quote: DraftQuote = { docId: 'doc1', blockId: 'doc1#5', text: '第5段内容' };
const ctx = buildContext(doc, quote);
check('含第3段', ctx.includes('第3段内容'), true);
check('含第7段', ctx.includes('第7段内容'), true);
check('不含第2段（超出滑窗）', ctx.includes('第2段内容'), false);
check('不含第8段（超出滑窗）', ctx.includes('第8段内容'), false);
check('选中段被标记 >>>', ctx.includes('>>> 第5段内容'), true);

console.log('3) 边界：选中第 0 段不应越界');
const ctxHead = buildContext(doc, { docId: 'doc1', blockId: 'doc1#0', text: '第0段内容' });
check('含第0段', ctxHead.includes('第0段内容'), true);
check('含第2段', ctxHead.includes('第2段内容'), true);
check('不含第3段', ctxHead.includes('第3段内容'), false);
check('滑窗半径', CONTEXT_RADIUS, 2);

console.log('4) 用户消息拼装');
check('无上下文', buildUserContent('问题', ''), '问题');
check(
  '有上下文',
  buildUserContent('问题', '原文'),
  '【原文上下文】\n原文\n\n【我的问题】\n问题',
);

console.log('5) 多条引用：滑窗合并，同一段不能重复出现');
const ctxTwo = buildContext(doc, [
  { docId: 'doc1', blockId: 'doc1#5', text: '第5段内容' },
  { docId: 'doc1', blockId: 'doc1#7', text: '第7段内容' },
]);
const countOf = (s: string, sub: string) => s.split(sub).length - 1;
check('含第3段（第一个滑窗的头）', ctxTwo.includes('第3段内容'), true);
check('含第9段（第二个滑窗的尾）', ctxTwo.includes('第9段内容'), true);
// 正文部分每段只能出现一次（"我选中的句子"里还会再列一遍，所以只数带 >>> 的正文行）
check('第5段正文只出现一次（滑窗已合并）', countOf(ctxTwo, '>>> 第5段内容'), 1);
check('第7段正文只出现一次', countOf(ctxTwo, '>>> 第7段内容'), 1);
check('两条引用都列出来', ctxTwo.includes('- 第5段内容') && ctxTwo.includes('- 第7段内容'), true);

console.log('6) 两条引用离得远 → 两段独立滑窗，中间的不带');
const ctxFar = buildContext(doc, [
  { docId: 'doc1', blockId: 'doc1#1', text: '第1段内容' },
  { docId: 'doc1', blockId: 'doc1#9', text: '第9段内容' },
]);
check('含第0段', ctxFar.includes('第0段内容'), true);
check('含第10段', ctxFar.includes('第10段内容'), true);
check('不含中间的第5段', ctxFar.includes('第5段内容'), false);

console.log('7) 引用可以有 0 条，也可以被过滤');
check('空数组 → 不塞原文', buildContext(doc, []), '');
check('段落不存在 → 退化为空', buildContext(doc, [{ docId: 'doc1', blockId: '不存在', text: 'x' }]), '');

console.log('8) 用户气泡底部的「我添加的标注」');
const anns: Annotation[] = [
  {
    id: 'a5',
    docId: 'doc1',
    author: 'user',
    color: 'yellow',
    note: undefined,
    createdAt: 0,
    hidden: false,
    anchor: { blockId: 'doc1#5', start: 0, end: 5, quote: '第5段内容', prefix: '', suffix: '' },
  },
];

check('没有引用 → 不列', buildUserRefs([], anns), []);
check(
  '拖进来的标注：带上 annotationId 列出',
  buildUserRefs([{ docId: 'doc1', blockId: 'doc1#5', text: '第5段内容', annotationId: 'a1' }], anns),
  [{ docId: 'doc1', blockId: 'doc1#5', snippet: '第5段内容', annotationId: 'a1' }],
);
check(
  '选区正好命中已有标注：反查出 id 后也要列（这样点了能跳）',
  buildUserRefs([{ docId: 'doc1', blockId: 'doc1#5', text: '第5段内容' }], anns),
  [{ docId: 'doc1', blockId: 'doc1#5', snippet: '第5段内容', annotationId: 'a5' }],
);
check(
  '既没拖过、也查不到标注的纯选区：不列（点了跳不动）',
  buildUserRefs([{ docId: 'doc1', blockId: 'doc1#7', text: '第7段内容' }], anns),
  [],
);
check(
  '同一条标注被重复带入（拖一次又选一次）→ 只列一次',
  buildUserRefs(
    [
      { docId: 'doc1', blockId: 'doc1#5', text: '第5段内容', annotationId: 'a5' },
      { docId: 'doc1', blockId: 'doc1#5', text: '第5段内容' },
    ],
    anns,
  ),
  [{ docId: 'doc1', blockId: 'doc1#5', snippet: '第5段内容', annotationId: 'a5' }],
);
check('不传标注库时也不崩（只列拖进来的）', buildUserRefs([
  { docId: 'doc1', blockId: 'doc1#5', text: '第5段内容', annotationId: 'a1' },
  { docId: 'doc1', blockId: 'doc1#7', text: '第7段内容' },
]), [{ docId: 'doc1', blockId: 'doc1#5', snippet: '第5段内容', annotationId: 'a1' }]);

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
