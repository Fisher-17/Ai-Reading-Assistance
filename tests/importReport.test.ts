/**
 * 导入报告文案自测
 * ------------------------------------------------------------
 * 重点守住一件事：**"包里没有会话"与"本地已存在被跳过"必须说不同的话**。
 * 之前两者都显示"本地已有，未覆盖"，用户完全无法判断到底发生了什么。
 */
import { describeImport, type ImportReport } from '../src/core/importReport';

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

const base: ImportReport = {
  docs: 1,
  annotations: 2,
  conversation: 'imported',
  conversationTitle: '一次提问',
  bundleMessages: 3,
  skippedDocs: 0,
  skippedAnnotations: 0,
  orphanAnnotations: 0,
};

console.log('1) 会话三种状态，说的话必须不同');
const none = describeImport({ ...base, conversation: 'none', conversationTitle: '', bundleMessages: 0 });
const imported = describeImport(base);
const exists = describeImport({ ...base, conversation: 'exists' });

check('包里没有会话 → 明说包里没有', none.includes('这个阅读包里没有对话记录'), true);
check('包里没有会话 → 不再误报"本地已有"', none.includes('本地已有'), false);
check('已导入 → 报标题与条数', imported.includes('已恢复「一次提问」（3 条消息）'), true);
check('已存在 → 说明未覆盖且给办法', exists.includes('未覆盖') && exists.includes('请先删除'), true);
check('三种状态文案互不相同', new Set([none, imported, exists]).size, 3);

console.log('2) 跳过与丢弃要如实汇报');
const mixed = describeImport({
  ...base,
  docs: 0,
  annotations: 1,
  skippedDocs: 2,
  skippedAnnotations: 4,
  orphanAnnotations: 5,
});
check('跳过篇数', mixed.includes('跳过 2 篇已存在'), true);
check('跳过标注数', mixed.includes('跳过 4 条已存在'), true);
check('丢弃标注数', mixed.includes('丢弃 5 条原文缺失'), true);
check('新增为 0 也照实说', mixed.includes('原文：新增 0 篇'), true);

console.log('3) 一切顺利时不啰嗦（不加括号）');
const clean = describeImport(base);
check('原文行无括号', clean.includes('原文：新增 1 篇（'), false);
check('标注行无括号', clean.includes('标注：新增 2 条（'), false);

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
