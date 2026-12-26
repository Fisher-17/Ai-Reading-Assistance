/**
 * 打开存档记录自测（需求 2.1 / 2.2）
 * ------------------------------------------------------------
 * 这条链路只有在"真服务端 + 真 store"一起跑才算数：
 *   HTTP 服务（server/index.mjs）→ 真实 records/ 文件 → 前端客户端 → 三个 store。
 * 中间的任意一层都可能在单独自测时正常、连起来却对不上（字段名、编码、id 关系）。
 *
 * 因此这里**不伪造 fetch**：起一个真的服务，只把相对 URL 补成绝对地址。
 */
import { promises as fsp } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// @ts-ignore —— 服务端是普通 .mjs，不参与 tsc 编译
import * as recordStore from '../server/recordStore.mjs';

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

const doc = (id: string, title: string) => ({
  id,
  title,
  sourceType: 'txt' as const,
  createdAt: 1,
  blocks: [{ id: `${id}#0`, index: 0, text: '第一段' }],
});

const ann = (id: string, docId: string) => ({
  id,
  docId,
  author: 'user' as const,
  anchor: { blockId: `${docId}#0`, start: 0, end: 3, quote: '第一段' },
  color: 'yellow' as const,
  createdAt: 2,
  updatedAt: 2,
});

const msg = (id: string, role: 'user' | 'assistant', createdAt: number) => ({
  id,
  role,
  text: `${role}:${id}`,
  createdAt,
  refs: [],
  status: 'done' as const,
});

const talk = (id: string, title: string, messages: unknown[], docIds: string[] = []) => ({
  id,
  title,
  docIds,
  messages,
  createdAt: 1,
  updatedAt: 30,
  model: '演示模式',
});

async function main() {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'ara-open-'));

  // ---- 模拟浏览器环境（store 的自动保存订阅会用到 window/localStorage） ----
  const mem = new Map<string, string>();
  Object.assign(globalThis, {
    window: globalThis,
    document: { documentElement: { style: { setProperty() {} } } },
    localStorage: {
      getItem: (k: string) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k: string, v: string) => mem.set(k, String(v)),
      removeItem: (k: string) => mem.delete(k),
    },
  });

  // ---- 起真服务，并把 fetch 接到它上面 ----
  const { createServer } = await import('../server/index.mjs');
  const server = createServer(root);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  const nodeFetch = globalThis.fetch;
  globalThis.fetch = ((input: string, init?: RequestInit) =>
    nodeFetch(`http://127.0.0.1:${port}${input}`, init)) as typeof fetch;

  // 这些要在环境就绪**之后**再加载（store 模块体里就有副作用）
  const { useAnnStore } = await import('../src/store/useAnnStore');
  const { useChatStore } = await import('../src/store/useChatStore');
  const { useDocStore } = await import('../src/store/useDocStore');
  const { archive } = await import('../src/services/archive');
  const { openTalkRecords, openTextRecords } = await import('../src/store/openRecords');

  /** 等防抖写入落地（会话 600ms、批注 400ms，留足余量） */
  const settle = () => new Promise((r) => setTimeout(r, 900));
  const archiveList = () => archive.list();

  console.log('1) 2.1 勾选文本 → 原文与它的批注一起回到界面');
  await recordStore.writeText(root, doc('doc1', 'A篇'), [ann('a1', 'doc1'), ann('a2', 'doc1')]);
  await recordStore.writeText(root, doc('doc2', 'B篇'), [ann('a3', 'doc2')]);

  const opened = await openTextRecords(['doc1', 'doc2']);
  check('打开 2 篇', opened.texts, 2);
  check('批注回来 3 条', opened.annotations, 3);
  check('界面里有两篇原文', useDocStore.getState().docs.map((d) => d.id), ['doc1', 'doc2']);
  check('当前停在第一篇', useDocStore.getState().activeDocId, 'doc1');
  check('批注按 id 去重后入库', useAnnStore.getState().annotations.length, 3);

  console.log('2) 重复勾选同一篇：不能复制出第二份');
  await openTextRecords(['doc1']);
  check('原文还是两篇', useDocStore.getState().docs.length, 2);
  check('批注还是三条', useAnnStore.getState().annotations.length, 3);

  console.log('3) 2.2 勾选对话 → 对话、它涉及的原文、那些原文的批注一起回来');
  await recordStore.writeText(root, doc('doc3', 'C篇'), [ann('a4', 'doc3')]);
  await recordStore.writeTalk(
    root,
    talk('c1', '关于 C 篇的讨论', [msg('c1m1', 'user', 10), msg('c1m2', 'assistant', 20)], ['doc3']),
  );
  const openedTalk = await openTalkRecords(['c1']);
  check('打开 1 条对话', openedTalk.talks, 1);
  check('涉及的原文跟着进来', openedTalk.texts, 1);
  check('那篇原文的批注也跟着进来', openedTalk.annotations, 1);
  check('界面停在刚打开的对话', useChatStore.getState().activeConvId, 'c1');
  check('消息都在', useChatStore.getState().messages.length, 2);

  console.log('4) 本地已有的对话：只补缺的消息，不能删除现有的');
  // 本地在c1里加一条存档里没有的消息
  useChatStore.setState({
    messages: [...useChatStore.getState().messages, msg('local1', 'user', 40)],
    conversations: useChatStore.getState().conversations.map((c) =>
      c.id === 'c1' ? { ...c, messages: [...c.messages!, msg('local1', 'user', 40)] } : c,
    ),
  });
  const again = await openTalkRecords(['c1']);
  check('不算"新打开"', again.talks, 0);
  check('本地那条消息还在', useChatStore.getState().messages.some((m) => m.id === 'local1'), true);
  check('没有重复添加打包里的消息', useChatStore.getState().messages.length, 3);

  console.log('5) 存档里没有的记录：安静地跳过，不报错');
  const nothing = await openTalkRecords(['不存在的id']);
  check('对话数 0', nothing.talks, 0);
  check('原文数 0', nothing.texts, 0);

  // ↓↓↓ 这一组是"退出界面 ≠ 删掉记录"的回归用例（关个标签就丢记录是血案）
  console.log('6) 关闭界面上的文本标签：存档里必须还在，而且能再勾回来');
  useDocStore.getState().closeDoc('doc1');
  check('界面上少了一篇', useDocStore.getState().docs.length, 2);
  await settle();
  const afterClose = await archiveList();
  check('记录一条没少', afterClose.texts.map((t) => t.id).sort(), ['doc1', 'doc2', 'doc3']);
  check('那篇的批注条数还在清单里', afterClose.texts.find((t) => t.id === 'doc1')?.annotationCount, 2);

  const reopenText = await openTextRecords(['doc1']);
  check('能重新装回界面', reopenText.texts, 1);
  check('批注没被重复添加', useAnnStore.getState().annotations.filter((a) => a.id === 'a1').length, 1);
  check('文件里的批注也还在', (await archive.text('doc1'))?.annotations.length, 2);

  console.log('7) 关闭界面上的会话：存档里也要还在，并且能再勾回来');
  useChatStore.getState().closeConversation('c1');
  check('会话列表空了', useChatStore.getState().conversations.length, 0);
  await settle();
  check('对话记录仍在', (await archiveList()).talks.map((t) => t.id), ['c1']);

  const reopenTalk = await openTalkRecords(['c1']);
  check('能重新装回界面', reopenTalk.talks, 1);
  check('消息还在（本地那条也算）', useChatStore.getState().messages.length, 3);

  console.log('8) 彻底删除：文件和界面一起清掉，且勾不回来');
  useDocStore.getState().removeDoc('doc1');
  useChatStore.getState().deleteConversation('c1');
  await settle();
  const afterDestroy = await archiveList();
  check('文本记录没了', afterDestroy.texts.map((t) => t.id).sort(), ['doc2', 'doc3']);
  check('对话记录没了', afterDestroy.talks.length, 0);
  check('再打开就是空的', (await openTextRecords(['doc1'])).texts, 0);
  check('这篇的批注也一起没了', useAnnStore.getState().annotations.some((a) => a.id === 'a1'), false);

  // 等自动保存的防抖写完再收摊：否则最后几笔会在服务关闭后才发出来，报一堆噪音
  await new Promise((r) => setTimeout(r, 900));
  server.close();
  await fsp.rm(root, { recursive: true, force: true });

  console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
  if (fail > 0) process.exit(1);
}

void main();
