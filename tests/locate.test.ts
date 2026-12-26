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

console.log('8) M7.3 · blockHint：模型回传的块号排最前（消歧）');
// 「关键句」在第 0 段和第 3 段都出现；hint 段在 0 时命中 0，blockHint=3 时应命中 3
const hintBySelection = locateQuote(doc, '关键句', 'd1#0');
const hintByModel = locateQuote(doc, '关键句', 'd1#0', 3);
check('只有选区 hint 时命中第0段', hintBySelection?.blockId, 'd1#0');
check('blockHint 优先于选区', hintByModel?.blockId, 'd1#3');
check('blockHint 不存在时退回选区', locateQuote(doc, '关键句', 'd1#0', 99)?.blockId, 'd1#0');

console.log('9) 截短匹配：能标多少标多少（M7.4 回调到 50% / 10 字）');
// 改写过一个字（"找到"→"找的"）：逐句匹配落空，截短到 90% 后能对上 16 字 → 标到那 16 字。
// 注意首尾标点会被洗掉（"…找的。" → "…找的"，18 字），所以截短后是 16 而不是 17。
const nearlyRight = locateQuote(doc, '第一段：这里提到了关键句，需要被找的。');
check('截短后仍能命中', nearlyRight?.blockId, 'd1#0');
check('只标到能对上的那部分', [nearlyRight?.start, nearlyRight?.end], [0, 16]);

// 开头 16 字是原文、后面一多半是模型自己编的：M7.3 收到 70% 时会整条丢弃，
// 现在放宽到 50% → 标到能对上的那 16 字（点过去一看就知道对不对，比不标有用）。
const mostlyInvented = locateQuote(
  doc,
  '第一段：这里提到了关键句，需要被找到，另外我还要补充很多很多内容',
);
check('放宽后标到开头的真原文', mostlyInvented?.blockId, 'd1#0');
check('不把编出来的部分也算进去', [mostlyInvented?.start, mostlyInvented?.end], [0, 16]);

// 但仍然要有底线：整句都是编的，就不能标
check('完全编造 → 仍然丢弃', locateQuote(doc, '这句话是我凭空编出来的，原文里根本没有'), null);

console.log('10) M7.4 · 新增「忽略标点差异」：模型换了标点也要标得上');
const punctDiff = locateQuote(doc, '第一段：这里提到了关键句、需要被找到。');
check('顿号/逗号差异不影响命中', punctDiff?.blockId, 'd1#0');
check('偏移量按原文算', [punctDiff?.start, punctDiff?.end], [0, 18]);
const quoteDiff = locateQuote(doc, '“第一段：这里提到了关键句，需要被找到”');
check('引号差异不影响命中', quoteDiff?.blockId, 'd1#0');

console.log('11) M7.4 · 截短支持「去头」：模型在开头加了连接词');
const withLeadIn = locateQuote(doc, '正如文中所说：第一段：这里提到了关键句，需要被找到。');
check('仍能命中', withLeadIn?.blockId, 'd1#0');
// 去头后能对上的最长一段是"一段：这里提到了关键句，需要被找到"（从第 1 字起）
check('不把模型自己加的开头算进去', [withLeadIn?.start, withLeadIn?.end], [1, 18]);

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
