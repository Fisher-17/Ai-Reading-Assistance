/**
 * 阅读包 · zip 层自测（用真实的 JSZip 打包，再走真实的 readZipEntries 解析）
 * ------------------------------------------------------------
 * 为什么要单独测这一层：
 * bundle.test.ts 测的是"路径 + 文本"，而真实场景中间还夹着一个 zip ——
 * 包内路径对不对、目录项要不要过滤、readZipEntries 能不能读出来，
 * 这些只有真的打一个 zip 才能暴露（"上层逻辑没错但导入没反应"多半就出在这层）。
 */
import JSZip from 'jszip';
import { buildBundleFiles, parseBundle, readZipEntries } from '../src/services/bundle';
import type { Annotation, Conversation, Doc } from '../src/types';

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

const doc: Doc = {
  id: 'doc1',
  title: '原文一',
  sourceType: 'txt',
  blocks: [
    { id: 'doc1#0', index: 0, text: '第一段' },
    { id: 'doc1#1', index: 1, text: '第二段' },
  ],
  createdAt: 1,
};
const ann: Annotation = {
  id: 'a1',
  docId: 'doc1',
  author: 'user',
  anchor: { blockId: 'doc1#1', start: 0, end: 3, quote: '第二段' },
  color: 'yellow',
  createdAt: 2,
  updatedAt: 2,
};
const conv: Conversation = {
  id: 'conv1',
  title: '一次提问',
  docIds: ['doc1'],
  messages: [
    { id: 'm1', role: 'user', text: '这段话什么意思？', createdAt: 3, refs: [], status: 'done' },
  ],
  createdAt: 3,
  updatedAt: 4,
  model: 'deepseek-chat',
};

/** 真的打一个 zip，返回它的二进制（Uint8Array 在 node 与浏览器下都能被 JSZip 读回） */
async function pack(files: { path: string; content: string }[]): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const f of files) zip.file(f.path, f.content);
  return zip.generateAsync({ type: 'uint8array' });
}

async function main() {
  console.log('1) 打包 → readZipEntries → parseBundle 完整往返');
  const zipped = await pack(
    buildBundleFiles({ conversation: conv, annotations: [ann], docs: [doc] }),
  );
  const entries = await readZipEntries(zipped as unknown as File);
  check('zip 里读出了条目', entries.length > 0, true);
  check(
    '目录项没有被当成文件',
    entries.every((e) => !e.path.endsWith('/')),
    true,
  );
  check('包含 manifest', entries.some((e) => e.path === 'manifest.json'), true);
  check('包含 docs/ 下的原文', entries.some((e) => e.path === 'docs/原文一.txt'), true);

  const result = await parseBundle(entries);
  check('解析成功', result.ok, true);
  if (result.ok) {
    check('原文回来了', result.bundle.docs.length, 1);
    check('docId 保住', result.bundle.docs[0].id, 'doc1');
    check('blockId 保住', result.bundle.docs[0].blocks.map((b) => b.id), ['doc1#0', 'doc1#1']);
    check('标注回来了', result.bundle.annotations.length, 1);
    check('标注位置保住', result.bundle.annotations[0].anchor.blockId, 'doc1#1');
    check('会话回来了', result.bundle.conversation?.title, '一次提问');
    check('会话消息回来了', result.bundle.conversation?.messages.length, 1);
  }

  console.log('2) 0 篇原文的空包也能读');
  const empty = await pack(buildBundleFiles({ conversation: null, annotations: [], docs: [] }));
  const emptyResult = await parseBundle(await readZipEntries(empty as unknown as File));
  check('空包解析成功', emptyResult.ok, true);
  check('无原文', emptyResult.ok ? emptyResult.bundle.docs.length : -1, 0);
  check('无会话', emptyResult.ok ? emptyResult.bundle.conversation : 'x', null);

  console.log('3) 不是阅读包的 zip → 给出原因，而不是崩掉');
  const junk = await pack([{ path: 'readme.txt', content: '这是个普通压缩包' }]);
  const junkResult = await parseBundle(await readZipEntries(junk as unknown as File));
  check('识别为失败', junkResult.ok, false);
  check('失败有原因', junkResult.ok ? '' : junkResult.reason.length > 0, true);

  console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
  if (fail > 0) process.exit(1);
}

// esbuild 打成 cjs 时不支持顶层 await，所以整体包一层 async 函数
void main();
