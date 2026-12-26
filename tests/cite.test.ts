/**
 * 引用落地自测（M7.3）
 * ------------------------------------------------------------
 * landCitations 是「模型的引用 → 原文精确位置」的那一跳，也是这期最容易
 * 静默出错的地方（定位失败 = 高亮消失，界面上什么都不说）。
 * 这里覆盖：命中、失败计数、blockHint 消歧、序号保留。
 */
import { landCitations } from '../src/core/cite';
import type { AiCitation, Doc } from '../src/types';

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

/** 同一句话在两处出现 —— 专门用来测消歧 */
const doc: Doc = {
  id: 'd1',
  title: '引用落地测试',
  sourceType: 'txt',
  createdAt: 0,
  blocks: [
    { id: 'd1#0', index: 0, text: '第一章开头：锚点是定位用的坐标，这句话在后面还会出现一次。' },
    { id: 'd1#1', index: 1, text: '中间是一段无关内容。' },
    { id: 'd1#2', index: 2, text: '第二章结尾：锚点是定位用的坐标，这句话在前面已经出现过一次。' },
  ],
};

const cite = (id: number, quote: string, blockHint?: number): AiCitation => ({
  id,
  quote,
  blockHint,
  intent: 'evidence',
});

console.log('1) 全部命中');
const all = landCitations(doc, [cite(1, '锚点是定位用的坐标'), cite(2, '中间是一段无关内容。')]);
check('两条都落地', all.landed.length, 2);
check('失败数 0', all.failed, 0);
check('第 1 条落在第 0 段（文档顺序优先）', all.landed[0].anchor.blockId, 'd1#0');
check('序号被保留', all.landed.map((c) => c.cite), [1, 2]);

console.log('2) 定位失败 → 计入 failed，而不是静默消失');
const missed = landCitations(doc, [
  cite(1, '这句原文里根本没有'),
  cite(2, '中间是一段无关内容。'),
  cite(3, '另外一句也是编的'),
]);
check('只落地 1 条', missed.landed.length, 1);
check('失败数 2', missed.failed, 2);
check('落地的那条是真实的', missed.landed[0].anchor.blockId, 'd1#1');

console.log('3) blockHint：模型说它引的是第 2 段，就先在第 2 段找');
const hinted = landCitations(doc, [cite(1, '锚点是定位用的坐标', 2)]);
check('落在第 2 段而不是第 0 段', hinted.landed[0].anchor.blockId, 'd1#2');
const wrongHint = landCitations(doc, [cite(1, '锚点是定位用的坐标', 1)]);
check('blockHint 指错段时仍能全文兜底', wrongHint.landed.length, 1);
check('兜底落在文档里最靠前的那处', wrongHint.landed[0].anchor.blockId, 'd1#0');

console.log('4) 选区 hint：没有 blockHint 时以用户选区附近优先');
const bySelection = landCitations(doc, [cite(1, '锚点是定位用的坐标')], { blockId: 'd1#2' });
check('选区在第 2 段 → 落在第 2 段', bySelection.landed[0].anchor.blockId, 'd1#2');

console.log('5) 空输入');
const empty = landCitations(doc, []);
check('没有落地', empty.landed.length, 0);
check('也没有失败', empty.failed, 0);

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
