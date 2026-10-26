/**
 * 原文定位器自测（M4 核心）
 * ------------------------------------------------------------
 * 定位是"AI 反向标注"的成败关键：定位错了就会在错误的地方画高亮。
 * 这里覆盖：精确 / 附近段 / 空白差异 / 引号清理 / 退化匹配 / 找不到 / 消歧。
 */
import { locateQuote } from '../src/core/locate';
import type { Doc } from '../src/types';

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

const doc: Doc = {
  id: 'd1',
  title: '定位测试',
  sourceType: 'txt',
  createdAt: 0,
  blocks: [
    { id: 'd1#0', index: 0, text: '第一段：这里提到了关键句，需要被找到。' },
    { id: 'd1#1', index: 1, text: '第二段是无关内容。' },
    { id: 'd1#2', index: 2, text: '第三段也是无关内容。' },
    { id: 'd1#3', index: 3, text: '第四段再次出现关键句，用于消歧测试。' },
    { id: 'd1#4', index: 4, text: '第五段结束。' },
  ],
};

console.log('1) 精确命中');
const hit1 = locateQuote(doc, '第二段是无关内容。');
check('命中第1段', [hit1?.blockId, hit1?.start, hit1?.end], ['d1#1', 0, 9]);

console.log('2) 带 hint：优先在 hint 段找（消歧）');
const hit2 = locateQuote(doc, '关键句', 'd1#3');
check('命中 hint 附近的第3段', hit2?.blockId, 'd1#3');
const hit2b = locateQuote(doc, '关键句', 'd1#0');
check('hint 换到第0段则命中第0段', hit2b?.blockId, 'd1#0');

console.log('3) 空白差异：AI 多抄了空格/换行也要能找到');
const hit3 = locateQuote(doc, '第二段是 无关\n内容。');
check('忽略空白后命中', hit3?.blockId, 'd1#1');
check('偏移量正确', [hit3?.start, hit3?.end], [0, 9]);

console.log('4) 引号与首尾标点清理');
const hit4 = locateQuote(doc, '「第二段是无关内容。」');
check('去掉引号后命中', hit4?.blockId, 'd1#1');

console.log('5) 退化匹配：末尾多写了一句也要命中主体');
const hit5 = locateQuote(doc, '第二段是无关内容。这是模型自己加的一句');
check('退化命中', hit5?.blockId, 'd1#1');
check('只标到能匹配的部分', [hit5?.start, hit5?.end], [0, 9]); // 按句拆分后命中的是整句

console.log('6) 找不到 → 返回 null（宁缺勿错）');
check('未命中', locateQuote(doc, '这句话原文里根本没有'), null);
check('空字符串', locateQuote(doc, '   '), null);

console.log('7) 锚点冗余信息正确');
const hit7 = locateQuote(doc, '无关内容', 'd1#1');
check('quote 与原文一致', hit7?.quote, '无关内容');
check('prefix 前 8 字', hit7?.prefix, '第二段是');
check('suffix 后 8 字', hit7?.suffix, '。');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
