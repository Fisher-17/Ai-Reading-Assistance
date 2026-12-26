/**
 * 历史裁剪自测（M7.4）
 * ------------------------------------------------------------
 * 历史不裁剪的代价有两个：token 越滚越多（贵），
 * 以及模型顺着自己早先的裸结论继续编（漂移）。
 * 这里覆盖：保留轮数、老轮压缩形态（结论 + 依据）、预算闸门、脏消息过滤。
 */
import { HISTORY_BUDGET, KEEP_TURNS, trimHistory } from '../src/core/history';
import type { Message, Ref } from '../src/types';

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

let seq = 0;
const user = (text: string): Message => ({
  id: `u${(seq += 1)}`,
  role: 'user',
  text,
  createdAt: 0,
  refs: [],
  status: 'done',
});
const assistant = (text: string, refs: Ref[] = []): Message => ({
  id: `a${(seq += 1)}`,
  role: 'assistant',
  text,
  createdAt: 0,
  refs,
  status: 'done',
});
const ref = (snippet: string): Ref => ({
  docId: 'd1',
  blockId: 'd1#0',
  snippet,
});
/** 造 N 轮对话（一轮 = 一问一答） */
function turns(n: number, fill = ''): Message[] {
  const out: Message[] = [];
  for (let i = 0; i < n; i += 1) {
    out.push(user(`第${i + 1}问${fill}`));
    out.push(assistant(`第${i + 1}答。${fill}`, [ref(`原文依据${i + 1}`)]));
  }
  return out;
}

console.log('1) 空历史 / 只有一条');
check('空数组', trimHistory([]), []);
check('单条原样', trimHistory([user('你好')]), [{ role: 'user', content: '你好' }]);

console.log('2) 没超过保留轮数 → 原样，且回答里的 [n] 角标被剥掉');
const short = trimHistory([
  user('这段讲了什么'),
  assistant('它讲的是锚点定位[1][2]，后面还有补充。', [ref('锚点是坐标')]),
]);
check('两条都在', short.length, 2);
check('用户原样', short[0].content, '这段讲了什么');
check('回答剥掉序号', short[1].content, '它讲的是锚点定位，后面还有补充。');

console.log('3) 超过保留轮数 → 更早的轮压成「结论 + 依据」');
const many = trimHistory(turns(KEEP_TURNS + 3));
check('最近几轮原样保留（各 2 条）', many.length, (KEEP_TURNS + 3) * 2);
const oldest = many[1]; // 第 1 轮的回答
ok('老回答被压缩成结论', oldest.content.startsWith('结论：第1答'));
ok('老回答带上原文依据', oldest.content.includes('依据：原文依据1'));
ok('压缩后比原文短', oldest.content.length < '第1答。'.length + 40);
const recent = many[many.length - 1]; // 最后一轮的回答
check('最近一轮回答保持原样', recent.content, '第7答。');

console.log('4) 老轮的用户提问被截断，但问题本身还在');
const longQuestion = turns(1, '，'.padEnd(0, '') + '很'.repeat(400))[0];
const trimmedUser = trimHistory([longQuestion, ...turns(KEEP_TURNS + 1)])[1];
ok('超长提问被截断', trimmedUser.content.length <= 201);
ok('截断后仍是原文开头', trimmedUser.content.startsWith('第1问'));

console.log('5) 预算闸门：总量必须进预算，且丢的是最老的一头');
const fat = trimHistory(turns(30, '这'.repeat(300)));
const total = fat.reduce((n, p) => n + p.content.length, 0);
ok(`总量 ≤ ${HISTORY_BUDGET}（实际 ${total}）`, total <= HISTORY_BUDGET);
ok('保留的是最近的（最后是第 30 答）', fat[fat.length - 1].content.includes('第30答'));
ok('最老的已经被丢掉', !fat.some((p) => p.content.includes('第1答。')));

console.log('6) 脏消息过滤：空文本 / 失败轮 / 系统消息');
const dirty = trimHistory([
  { ...user(''), id: 'e1' },
  { ...assistant('失败的一轮', []), status: 'error' },
  { id: 's1', role: 'system', text: '系统提示', createdAt: 0, refs: [] },
  user('真正的问题'),
]);
check('只剩一条', dirty.length, 1);
check('留下的是那条真问题', dirty[0].content, '真正的问题');

console.log('7) 压缩时没有依据也不出错');
const noRefs = trimHistory([
  user('问'),
  assistant('答一句。', []),
  ...turns(KEEP_TURNS + 1),
]);
check('无依据时只有结论', noRefs[1].content, '结论：答一句。');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
