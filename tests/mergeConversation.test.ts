/**
 * 会话合并自测（从存档打开记录时的合并规则）
 * ----------------------------------------------------
 * 打开存档 = **往现有界面里加东西**，不能与已有的对话冲突：
 *   · 本地一条都不能丢（哪怕存档里没有）；
 *   · 存档里多出来的消息要补进去，而且**位置要对**（问答不能错配）；
 *   · 完全一样的消息不重复添加。
 */
import { mergeConversation } from '../src/core/mergeConversation';
import type { Conversation, Message } from '../src/types';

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

const msg = (id: string, role: 'user' | 'assistant', createdAt: number): Message => ({
  id,
  role,
  text: `${role}-${id}`,
  createdAt,
  refs: [],
  status: 'done',
});

const conv = (id: string, title: string, messages: Message[]): Conversation => ({
  id,
  title,
  docIds: ['doc1'],
  messages,
  createdAt: 1,
  updatedAt: 100,
  model: '演示模式',
});

console.log('1) 补消息：本地一条都不能丢');
const local = conv('c1', '我的标题', [msg('m1', 'user', 10), msg('m2', 'assistant', 20)]);
const incoming = conv('c1', '包里的标题', [msg('m2', 'assistant', 20), msg('m3', 'user', 30)]);
const merged = mergeConversation(local, incoming);
check('本地的 m1 还在', merged.messages.some((m) => m.id === 'm1'), true);
check('包里多出来的 m3 补进去了', merged.messages.some((m) => m.id === 'm3'), true);
check('重复的 m2 没有变成两条', merged.messages.filter((m) => m.id === 'm2').length, 1);
check('id 保持不变', merged.id, 'c1');
check('本地标题保留了（不被包里的覆盖）', merged.title, '我的标题');

console.log('2) 插入位置要正确：包里的提问早于本地，就该排到前面');
const later = conv('c1', 'x', [msg('b1', 'user', 50)]);
const earlier = conv('c1', 'x', [msg('a1', 'user', 5)]);
check(
  '按 createdAt 排序',
  mergeConversation(later, earlier).messages.map((m) => m.id),
  ['a1', 'b1'],
);

console.log('3) 内容完全一样：一条都不多，也不少');
const same = mergeConversation(local, { ...local });
check('消息数量不变', same.messages.length, 2);
check('消息顺序不变', same.messages.map((m) => m.id), ['m1', 'm2']);

console.log('4) docIds 取并集、更新时间取新的');
check(
  '并集',
  mergeConversation(conv('c1', 'x', []), { ...conv('c1', 'x', []), docIds: ['doc2'], updatedAt: 999 })
    .docIds.sort(),
  ['doc1', 'doc2'],
);
check(
  'updatedAt 取较大值',
  mergeConversation(conv('c1', 'x', []), { ...conv('c1', 'x', []), updatedAt: 999 }).updatedAt,
  999,
);

console.log('5) 本地还是占位标题时，用存档里那个更完整的标题');
check(
  '占位标题会被替换',
  mergeConversation({ ...conv('c1', '新对话', []), title: '新对话' }, conv('c1', '存档里的标题', [])).title,
  '存档里的标题',
);

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
