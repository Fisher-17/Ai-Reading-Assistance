/**
 * 上下文组装自测（M3）
 * ------------------------------------------------------------
 * 重点验证"滑窗"：只送选中段落前后各 2 段，远处段落不能出现在上下文里。
 */
import { buildContext, buildUserContent, CONTEXT_RADIUS } from '../src/core/context';
import type { Doc, DraftQuote } from '../src/types';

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

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
