/**
 * AI 引用协议自测（M4 建立，M7.3 升级到 v2）
 * ------------------------------------------------------------
 * 覆盖三件事：
 * 1. parseAiReply 能否从"脏输出"里把 JSON 抠出来（模型经常加代码块、加寒暄）；
 * 2. v2 的 citations（id / blockHint / intent）能否正确读出，
 *    以及**老协议的 annotations 能否被升格**（现实里模型不听话，必须兼容）；
 * 3. AnswerExtractor 能否在流式过程中只吐出答案正文（而不是 JSON 花括号）。
 */
import { parseAiReply, AnswerExtractor, MAX_AI_CITATIONS } from '../src/services/aiProtocol';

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

console.log('1) v2 标准 JSON：正文 [n] + citations');
const v2 = parseAiReply(
  '{"answer":"这是回答[1]","citations":[{"id":1,"quote":"原文片段","blockHint":12,"note":"依据","intent":"evidence"}]}',
);
check('answer 原样保留（含序号）', v2?.answer, '这是回答[1]');
check('引用条数', v2?.citations.length, 1);
check('引用内容', v2?.citations[0], {
  id: 1,
  quote: '原文片段',
  note: '依据',
  intent: 'evidence',
  blockHint: 12,
});

console.log('2) 带 ```json 代码块');
const fenced = parseAiReply('```json\n{"answer":"A[1]","citations":[]}\n```');
check('去掉代码块后解析', fenced?.answer, 'A[1]');

console.log('3) 前后有多余寒暄');
const chatty = parseAiReply('好的：\n{"answer":"B","citations":[]}\n希望有帮助！');
check('抠出 JSON', chatty?.answer, 'B');

console.log('4) 脏数据 → 返回 null（不能抛异常）');
check('非 JSON', parseAiReply('我今天心情不错'), null);
check('空串', parseAiReply(''), null);
check('缺 answer 字段', parseAiReply('{"citations":[]}'), null);
check('JSON 被截断', parseAiReply('{"answer":"未完'), null);

console.log('5) 数量上限保护（5 → 8）');
const many = parseAiReply(
  JSON.stringify({
    answer: 'A',
    citations: Array.from({ length: 20 }, (_, i) => ({ id: i + 1, quote: `片段${i}` })),
  }),
);
check('被截断到上限', many?.citations.length, MAX_AI_CITATIONS);
check('上限是 8', MAX_AI_CITATIONS, 8);

console.log('6) 缺 id / blockHint 时的兜底');
const noId = parseAiReply('{"answer":"A","citations":[{"quote":"q1"},{"quote":"q2"}]}');
check('id 按顺序补', noId?.citations.map((c) => c.id), [1, 2]);
check('blockHint 缺省为 undefined', noId?.citations[0].blockHint, undefined);
check('intent 缺省为 evidence', noId?.citations[0].intent, 'evidence');
check('intent=comment 保留', parseAiReply('{"answer":"A","citations":[{"quote":"q","intent":"comment"}]}')?.citations[0].intent, 'comment');

console.log('7) 兼容 v1：模型照旧吐 annotations 也能用');
const v1 = parseAiReply('{"answer":"老协议","annotations":[{"quote":"原文片段","note":"依据"}]}');
check('annotations 被升格成 citations', v1?.citations.length, 1);
check('升格后内容一致', v1?.citations[0], {
  id: 1,
  quote: '原文片段',
  note: '依据',
  intent: 'evidence',
  blockHint: undefined,
});
check('没有 citations 也没有 annotations → 空数组', parseAiReply('{"answer":"A"}')?.citations, []);

console.log('8) 空引用的条目被丢弃');
const blank = parseAiReply('{"answer":"A","citations":[{"id":1,"quote":"   "},{"id":2,"quote":"真的"}]}');
check('只剩一条', blank?.citations.length, 1);
check('留下的是有内容的那条', blank?.citations[0].quote, '真的');

console.log('9) 流式提取：只吐答案正文（含 [n] 序号），不吐 JSON');
const raw = JSON.stringify({
  answer: '这段话讲了标注的价值[1]。',
  citations: [{ id: 1, quote: '标注就是一个廉价而有效的把手', blockHint: 3 }],
});
const extractor = new AnswerExtractor();
let shown = '';
for (let i = 0; i < raw.length; i += 7) shown += extractor.push(raw.slice(i, i + 7));
check('只显示答案（序号原样透出给界面渲染成 chip）', shown, '这段话讲了标注的价值[1]。');
check('不含 JSON 花括号', shown.includes('{'), false);
check('提取完成标记', extractor.finished, true);

console.log('10) 流式提取：转义换行还原');
const raw2 = JSON.stringify({ answer: '第一行\n第二行', citations: [] });
const e2 = new AnswerExtractor();
let shown2 = '';
for (const ch of raw2) shown2 += e2.push(ch);
check('换行被还原', shown2, '第一行\n第二行');

console.log('11) 流式提取：还没到 answer 之前不吐任何东西');
const e3 = new AnswerExtractor();
check('头部不输出', e3.push('{"citatio'), '');
check('仍可继续', e3.push('ns":[],"answer":"出来了"}'), '出来了');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
