/**
 * 存档仓库自测（对着真实磁盘跑，但用一个临时目录）
 * ------------------------------------------------------------
 * 这一层决定了"数据到底怎么存在 records/ 里"，所以必须验的是**文件内容**，
 * 不是"调用没报错"：
 *   · 同一个 id 反复保存，不会有越来越多的文件（重复存档必须在文件名层面被消掉）；
 *   · 保存原文时不能把已经存好的批注冲掉；
 *   · 单独重写批注时不能动原文；
 *   · 手工改坏的文件必须跳过，而不是让整个库打不开。
 */
// @ts-ignore —— 服务端是普通 .mjs，不参与 tsc 编译
import {
  defaultRoot,
  listRecords,
  readDigest,
  readState,
  readTalk,
  readText,
  removeTalk,
  removeText,
  writeDigest,
  writeDocAnnotations,
  writeTalk,
  writeText,
} from '../server/recordStore.mjs';
import { promises as fsp } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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
  blocks: [
    { id: `${id}#0`, index: 0, text: '第一段' },
    { id: `${id}#1`, index: 1, text: '第二段' },
  ],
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

const talk = (id: string, title: string, docIds: string[] = []) => ({
  id,
  title,
  docIds,
  messages: [
    { id: `${id}-m0`, role: 'user' as const, text: '提问', createdAt: 10, refs: [], status: 'done' as const },
  ],
  createdAt: 1,
  updatedAt: 20,
  model: '演示模式',
});

async function main() {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'ara-records-'));

  console.log('1) 空的存档：能读、能列，但不能崩');
  check('全量为空', await readState(root), {
    docs: [],
    annotations: [],
    conversations: [],
    // M7：通读档案是第四个集合，空目录里自然也是空数组
    digests: [],
  });
  check('列表为空', await listRecords(root), { texts: [], talks: [] });
  check('取不存在的记录', await readText(root, 'nope'), null);

  console.log('2) 保存原文 + 批注：一个 id 一个文件，重复保存不会越来越多');
  await writeText(root, doc('doc1', '原文一'), [ann('a1', 'doc1')]);
  const after1 = await fsp.readdir(path.join(root, 'texts'));
  check('第一次是一个文件', after1.length, 1);
  await writeText(root, doc('doc1', '原文一（改了标题）'));
  const after2 = await fsp.readdir(path.join(root, 'texts'));
  check('第二次还是那一个文件', after2.length, 1);
  check(
    '文件名没变',
    after2.sort(),
    after1.sort(),
  );

  console.log('3) 保存原文时不传批注 → 文件里已有的批注要保住');
  const kept = await readText(root, 'doc1');
  check('批注没被冲掉', kept?.annotations.map((a: { id: string }) => a.id), ['a1']);
  check('标题更新了', kept?.doc.title, '原文一（改了标题）');

  console.log('4) 只重写批注：不能动原文');
  await writeDocAnnotations(root, 'doc1', [ann('a1', 'doc1'), ann('a2', 'doc1')]);
  const afterAnn = await readText(root, 'doc1');
  check('批注变成两条', afterAnn?.annotations.map((a: { id: string }) => a.id), ['a1', 'a2']);
  check('原文标题没被误改', afterAnn?.doc.title, '原文一（改了标题）');
  check('给没存过的原文写批注 → 静默失败（批注无处依附）', await writeDocAnnotations(root, 'ghost', [ann('x', 'ghost')]), false);

  console.log('5) 对话记录：一条一个文件，删掉就真的没了');
  await writeTalk(root, talk('c1', '第一场讨论', ['doc1']));
  await writeTalk(root, talk('c2', '第二场讨论'));
  const state = await readState(root);
  check('两条对话都在', state.conversations.map((c: { id: string }) => c.id).sort(), ['c1', 'c2']);
  const list = await listRecords(root);
  check('对话摘要带涉及的原文 id', list.talks.find((t: { id: string }) => t.id === 'c1')?.docIds, ['doc1']);
  check('对话摘要带消息数', list.talks.find((t: { id: string }) => t.id === 'c2')?.messageCount, 1);
  check('单条对话可读', (await readTalk(root, 'c2'))?.conversation.title, '第二场讨论');
  check('删对话', await removeTalk(root, 'c2'), true);
  check('删完真的没了', await readTalk(root, 'c2'), null);
  check('删没存过的东西不报错', await removeTalk(root, 'c2'), false);

  console.log('6) 删文本记录：连它的批注一起消失');
  await removeText(root, 'doc1');
  check('文本没了', await readText(root, 'doc1'), null);
  check('批注跟着没了', (await readState(root)).annotations.length, 0);

  console.log('7) 全量快照：原文、批注、对话一起回来');
  await writeText(root, doc('docA', 'A篇'), [ann('an1', 'docA')]);
  await writeText(root, doc('docB', 'B篇'), []);
  await writeTalk(root, talk('cA', 'A对话', ['docA']));
  const all = await readState(root);
  check('原文两篇', all.docs.map((d: { id: string }) => d.id).sort(), ['docA', 'docB']);
  check('批注汇总', all.annotations.map((a: { id: string }) => a.id), ['an1']);
  // c1 是第 5 步留下的（还没删），所以这里应该是两条
  check('对话累计两条', all.conversations.map((c: { id: string }) => c.id).sort(), ['c1', 'cA']);

  console.log('8) 手工改坏的文件：跳过它，整个库照常可用');
  const textsDir = path.join(root, 'texts');
  await fsp.writeFile(path.join(textsDir, '坏了.json'), '{ 这不是 json');
  await fsp.writeFile(path.join(textsDir, '空壳.json'), '{}');
  const survived = await readState(root);
  check('坏文件不影响其余记录', survived.docs.map((d: { id: string }) => d.id).sort(), ['docA', 'docB']);
  check('列表也照常', (await listRecords(root)).texts.length, 2);

  console.log('9) 通读档案：一篇一份，删原文连档案一起删');
  const digest = (docId: string) => ({
    docId,
    version: 1,
    model: 'test',
    status: 'ready' as const,
    mode: 'digest' as const,
    progress: { done: 2, total: 2 },
    gist: '主旨',
    outline: [],
    themes: [],
    terms: [],
    index: null,
    coarse: false,
    failedChunks: 0,
    fingerprint: 'abc12345',
    createdAt: 1,
    updatedAt: 2,
  });

  await writeDigest(root, digest('docA'));
  check('档案可读', (await readDigest(root, 'docA'))?.digest.gist, '主旨');
  check('全量快照带上档案', (await readState(root)).digests.length, 1);
  check('取不存在的档案', await readDigest(root, 'nope'), null);

  await removeText(root, 'docA'); // docA 在第 7 步写过
  check('删原文后档案跟着消失（不留孤儿）', await readDigest(root, 'docA'), null);

  console.log('10) 默认目录名');
  check('默认在项目根下的 records/', path.basename(defaultRoot(' 项目根 ')), 'records');

  await fsp.rm(root, { recursive: true, force: true });

  console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
  if (fail > 0) process.exit(1);
}

void main();
