/**
 * AI 协议自测（M4）
 * ------------------------------------------------------------
 * 覆盖两件事：
 * 1. parseAiReply 能否从"脏输出"里把 JSON 抠出来（模型经常加代码块、加寒暄）；
 * 2. AnswerExtractor 能否在流式过程中只吐出答案正文（而不是 JSON 花括号）。
 */
import { parseAiReply, AnswerExtractor, MAX_AI_ANNOTATIONS } from '../src/services/aiProtocol';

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

console.log('1) 标准 JSON');
const ok = parseAiReply('{"answer":"这是回答","annotations":[{"quote":"原文片段","note":"依据","intent":"evidence"}]}');
check('answer', ok?.answer, '这是回答');
check('标注条数', ok?.annotations.length, 1);
check('标注内容', ok?.annotations[0], { quote: '原文片段', note: '依据', intent: 'evidence' });

console.log('2) 带 ```json 代码块');
const fenced = parseAiReply('```json\n{"answer":"A","annotations":[]}\n```');
check('去掉代码块后解析', fenced?.answer, 'A');

console.log('3) 前后有多余寒暄');
const chatty = parseAiReply('好的，这是我的回答：\n{"answer":"B","annotations":[]}\n希望对你有帮助！');
check('抠出 JSON', chatty?.answer, 'B');

console.log('4) 脏数据 → 返回 null（不能抛异常）');
check('非 JSON', parseAiReply('我今天心情不错'), null);
check('空串', parseAiReply(''), null);
check('缺 answer 字段', parseAiReply('{"annotations":[]}'), null);
check('JSON 被截断', parseAiReply('{"answer":"未完'), null);

console.log('5) 数量上限保护');
const many = parseAiReply(
  JSON.stringify({
    answer: 'A',
    annotations: Array.from({ length: 20 }, (_, i) => ({ quote: `片段${i}` })),
  }),
);
check('被截断到上限', many?.annotations.length, MAX_AI_ANNOTATIONS);

console.log('6) intent 缺省为 evidence');
const intent = parseAiReply('{"answer":"A","annotations":[{"quote":"q","intent":"comment"}]}');
check('comment 保留', intent?.annotations[0].intent, 'comment');

console.log('7) 流式提取：只吐答案正文，不吐 JSON');
const raw = JSON.stringify({
  answer: '这段话讲了标注的价值。',
  annotations: [{ quote: '标注就是一个廉价而有效的把手', note: '核心论点' }],
});
const extractor = new AnswerExtractor();
let shown = '';
// 模拟网络分片：每 7 个字符来一次
for (let i = 0; i < raw.length; i += 7) shown += extractor.push(raw.slice(i, i + 7));
check('只显示答案', shown, '这段话讲了标注的价值。');
check('不含 JSON 花括号', shown.includes('{'), false);
check('提取完成标记', extractor.finished, true);

console.log('8) 流式提取：转义换行还原');
const raw2 = JSON.stringify({ answer: '第一行\n第二行', annotations: [] });
const e2 = new AnswerExtractor();
let shown2 = '';
for (const ch of raw2) shown2 += e2.push(ch);
check('换行被还原', shown2, '第一行\n第二行');

console.log('9) 流式提取：还没到 answer 之前不吐任何东西');
const e3 = new AnswerExtractor();
check('头部不输出', e3.push('{"annota'), '');
check('仍可继续', e3.push('tions":[],"answer":"出来了"}'), '出来了');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
