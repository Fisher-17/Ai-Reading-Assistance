/**
 * segmentBlock 自测（M2 核心算法）
 * ------------------------------------------------------------
 * 当前没有装 Vitest，用 esbuild 现编现跑：
 *   node_modules\.bin\esbuild tests/segment.test.ts --bundle --platform=node --format=cjs --outfile=tests/.out.cjs --log-level=error
 *   node tests/.out.cjs
 * M6 引入 Vitest 后，把 check() 换成 expect() 即可，用例不用改。
 */
import { segmentBlock, groupByBlock } from '../src/core/segment';
import type { Annotation } from '../src/types';

function ann(id: string, start: number, end: number): Annotation {
  return {
    id,
    docId: 'd1',
    author: 'user',
    anchor: { blockId: 'b1', start, end, quote: '' },
    color: 'yellow',
    createdAt: 0,
    updatedAt: 0,
  };
}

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

const text = 'abcdefghijklmnop'; // 16 字符

console.log('1) 无标注：整段原样返回');
check('整段', segmentBlock(text, []), [{ text, annotationIds: [] }]);

console.log('2) 单条标注 0-5');
check(
  '切成两段',
  segmentBlock(text, [ann('A', 0, 5)]).map((s) => [s.text, s.annotationIds]),
  [['abcde', ['A']], ['fghijklmnop', []]],
);

console.log('3) 两条不相邻 2-5 / 8-10');
check(
  '切成五段',
  segmentBlock(text, [ann('A', 2, 5), ann('B', 8, 10)]).map((s) => [s.text, s.annotationIds]),
  [
    ['ab', []],
    ['cde', ['A']],
    ['fgh', []],
    ['ij', ['B']],
    ['klmnop', []],
  ],
);

console.log('4) 两条重叠 A:0-8 / B:4-12（本期难点）');
check(
  '重叠区同时挂两条',
  segmentBlock(text, [ann('A', 0, 8), ann('B', 4, 12)]).map((s) => [s.text, s.annotationIds]),
  [
    ['abcd', ['A']],
    ['efgh', ['A', 'B']],
    ['ijkl', ['B']],
    ['mnop', []],
  ],
);

console.log('5) 完全包含 A:2-14 / B:6-8');
check(
  '被包含区间',
  segmentBlock(text, [ann('A', 2, 14), ann('B', 6, 8)]).map((s) => [s.text, s.annotationIds]),
  [
    ['ab', []],
    ['cdef', ['A']],
    ['gh', ['A', 'B']],
    ['ijklmn', ['A']],
    ['op', []],
  ],
);

console.log('6) 越界标注应被忽略（start >= end 或超出文本长度）');
check(
  '无效区间跳过',
  segmentBlock(text, [ann('X', 5, 5), ann('Y', 10, 99)]).map((s) => [s.text, s.annotationIds]),
  [['abcdefghij', []], ['klmnop', ['Y']]],
);

console.log('7) 拼接后必须还原原文（防止切分丢字）');
const segs = segmentBlock(text, [ann('A', 0, 8), ann('B', 4, 12)]);
check('可还原', segs.map((s) => s.text).join(''), text);

console.log('8) groupByBlock 按段分组');
const grouped = groupByBlock([
  ann('A', 0, 1),
  { ...ann('C', 0, 1), anchor: { blockId: 'b2', start: 0, end: 1, quote: '' } },
]);
check('分组结果', {
  b1: grouped.get('b1')?.map((a) => a.id),
  b2: grouped.get('b2')?.map((a) => a.id),
}, { b1: ['A'], b2: ['C'] });

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
