/**
 * 导出自测（M5）
 * ------------------------------------------------------------
 * export.ts 里的下载动作依赖浏览器 DOM，但"生成 Markdown"是纯函数，
 * 把它单独抽出来就能测试 —— 这也是一个通用技巧：
 * **把"计算"和"副作用"拆开，计算部分永远可测。**
 */
import { buildConversationMarkdown } from '../src/services/export';
import type { Conversation } from '../src/types';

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

const conv: Conversation = {
  id: 'c1',
  title: '关于标注的讨论',
  docIds: ['d1'],
  createdAt: 0,
  updatedAt: 0,
  model: '演示模式',
  messages: [
    { id: 'm1', role: 'user', text: '这段讲了什么？', createdAt: 0, refs: [], status: 'done' },
    {
      id: 'm2',
      role: 'assistant',
      text: '讲了标注的价值。',
      createdAt: 0,
      status: 'done',
      refs: [
        { docId: 'd1', blockId: 'd1#0', snippet: '标注就是一个廉价而有效的把手', annotationId: 'a1' },
      ],
    },
  ],
};

console.log('1) Markdown 基本结构');
const md = buildConversationMarkdown(conv);
check('含标题', md.startsWith('# 关于标注的讨论'), true);
check('含模型行', md.includes('> 模型：演示模式'), true);
check('含用户小节', md.includes('## 我'), true);
check('含 AI 小节', md.includes('## AI'), true);

console.log('2) AI 回答的「依据原文」要被导出');
check('含依据标题', md.includes('**依据原文：**'), true);
check('含引用片段', md.includes('“标注就是一个廉价而有效的把手”'), true);

console.log('3) 顺序：用户消息在 AI 消息之前');
check('顺序正确', md.indexOf('这段讲了什么？') < md.indexOf('讲了标注的价值。'), true);

console.log('4) 空会话也能生成（不崩）');
const empty = buildConversationMarkdown({ ...conv, messages: [] });
check('只有标题与模型', empty.split('\n').filter((l) => l.trim().length > 0).length, 2);

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
