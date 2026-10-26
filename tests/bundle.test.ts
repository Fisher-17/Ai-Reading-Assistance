/**
 * 阅读包自测（不联网、不碰浏览器）
 * ------------------------------------------------------------
 * 核心思路：**导出 → 导入** 做一次往返（round trip），
 * 只要解析回来的 docId / blockId / 标注位置没变，标注就不会错位。
 */
import {
  BUNDLE_PATHS,
  buildBundleFiles,
  bundleName,
  docToText,
  parseBundleContents,
  pickExportConversation,
  rebuildDoc,
  safeFileName,
} from '../src/services/bundle';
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

const doc1: Doc = {
  id: 'doc1',
  title: '我的文章',
  sourceType: 'txt',
  blocks: [
    { id: 'doc1#0', index: 0, text: '第一段内容' },
    { id: 'doc1#1', index: 1, text: '第二段内容' },
  ],
  createdAt: 1,
};
const doc2: Doc = {
  id: 'doc2',
  title: '带非法字符/标题:第二篇',
  sourceType: 'md',
  blocks: [{ id: 'doc2#0', index: 0, text: '# 标题\n正文一段' }],
  createdAt: 2,
};

const ann1: Annotation = {
  id: 'a1',
  docId: 'doc1',
  author: 'user',
  anchor: { blockId: 'doc1#1', start: 0, end: 3, quote: '第二段' },
  color: 'yellow',
  createdAt: 3,
  updatedAt: 3,
};
const ann2: Annotation = {
  id: 'a2',
  docId: 'doc2',
  author: 'ai',
  anchor: { blockId: 'doc2#0', start: 0, end: 2, quote: '标题' },
  color: 'ai',
  note: '这是主题',
  createdAt: 4,
  updatedAt: 4,
};

const conv: Conversation = {
  id: 'conv1',
  title: '第一次提问',
  docIds: ['doc1', 'doc2'],
  messages: [
    {
      id: 'm1',
      role: 'user',
      text: '这段话什么意思？',
      createdAt: 5,
      refs: [],
      status: 'done',
    },
  ],
  createdAt: 5,
  updatedAt: 6,
  model: 'deepseek-chat',
};

console.log('1) 文件名清洗');
check('非法字符替换', safeFileName('带非法字符/标题:第二篇', 'txt'), '带非法字符_标题_第二篇.txt');
check('空标题兜底', safeFileName('   ', 'md'), '未命名.md');
check('包名带日期', /^阅读包-第一次提问-\d{8}$/.test(bundleName('第一次提问')), true);

console.log('2) 打包：文件清单');
const files = buildBundleFiles({
  conversation: conv,
  annotations: [ann1, ann2],
  docs: [doc1, doc2],
  exportedAt: '2026-10-26T00:00:00.000Z',
});
const paths = files.map((f) => f.path);
check('含清单', paths.includes(BUNDLE_PATHS.manifest), true);
check('含对话 md 与 json', paths.includes('conversation.md') && paths.includes('conversation.json'), true);
check('含标注', paths.includes(BUNDLE_PATHS.annotations), true);
check(
  '两篇原文都进了 docs/',
  paths.filter((p) => p.startsWith('docs/')).length,
  2,
);
check('非法字符已清洗', paths.some((p) => p === 'docs/带非法字符_标题_第二篇.md'), true);

const manifest = JSON.parse(files.find((f) => f.path === 'manifest.json')!.content);
check('清单记录了篇数/标注数/消息数', [manifest.counts.docs, manifest.counts.annotations, manifest.counts.messages], [2, 2, 1]);
check('清单记录了会话标题', manifest.conversation.title, '第一次提问');

console.log('3) 打包：原文可以是 0 篇，也可以没有对话');
const noDocs = buildBundleFiles({ conversation: null, annotations: [], docs: [] });
check(
  '0 篇原文 + 无对话 → 只有清单与标注文件',
  noDocs.map((f) => f.path).sort(),
  ['annotations.json', 'manifest.json'],
);

console.log('4) 往返：解析回来必须保住 id 与 blockId（否则标注全错位）');
const parsed = parseBundleContents(files);
check('解析成功', parsed.ok, true);
if (parsed.ok) {
  check('原文篇数', parsed.bundle.docs.length, 2);
  check('docId 保住', parsed.bundle.docs.map((d) => d.id), ['doc1', 'doc2']);
  check('blockId 保住', parsed.bundle.docs[0].blocks.map((b) => b.id), ['doc1#0', 'doc1#1']);
  check('正文还原', parsed.bundle.docs[0].blocks[0].text, '第一段内容');
  check('标注条数', parsed.bundle.annotations.length, 2);
  check('标注位置保住', [parsed.bundle.annotations[0].anchor.blockId, parsed.bundle.annotations[0].anchor.start], ['doc1#1', 0]);
  check('批注也在', parsed.bundle.annotations[1].note, '这是主题');
  check('会话恢复', parsed.bundle.conversation?.title, '第一次提问');
  check('会话消息恢复', parsed.bundle.conversation?.messages.length, 1);
}

console.log('5) 脏数据：一律返回「失败原因」，绝不抛异常');
check(
  '没有 manifest',
  parseBundleContents([{ path: 'docs/a.txt', content: 'x' }]).ok,
  false,
);
check('manifest 不是 JSON', parseBundleContents([{ path: 'manifest.json', content: 'oops' }]).ok, false);
check(
  '不是本应用的包',
  parseBundleContents([{ path: 'manifest.json', content: '{"app":"other","version":1,"docs":[]}' }]).ok,
  false,
);
check(
  '版本比应用新',
  parseBundleContents([{ path: 'manifest.json', content: '{"app":"ai-reading-assistant","version":99,"docs":[]}' }]).ok,
  false,
);

console.log('6) 清单列了原文但文件缺失 → 跳过这一篇，其余照常');
const broken = files.filter((f) => f.path !== 'docs/我的文章.txt');
const parsed2 = parseBundleContents(broken);
check('仍能解析', parsed2.ok, true);
check('缺的那篇被跳过', parsed2.ok ? parsed2.bundle.docs.length : -1, 1);
check('指向缺失原文的标注仍在（由导入层丢弃）', parsed2.ok ? parsed2.bundle.annotations.length : -1, 2);

console.log('7) 标注文件里有脏数据 → 过滤掉，不崩');
const dirtyAnn = files.map((f) =>
  f.path === 'annotations.json'
    ? { path: f.path, content: '[{"id":"a1","docId":"doc1","anchor":{"blockId":"doc1#1"}},null,{"bad":1}]' }
    : f,
);
const parsed3 = parseBundleContents(dirtyAnn);
check('只留合法的那条', parsed3.ok ? parsed3.bundle.annotations.length : -1, 1);

console.log('8) 嵌套一层文件夹也能认出来（用户常选外层目录）');
const nested = files.map((f) => ({ path: `阅读包-xxx/${f.path}`, content: f.content }));
check('嵌套后仍能解析', parseBundleContents(nested).ok, true);

console.log('9) 原文 → 文本 → 原文 不丢内容');
check('docToText', docToText(doc1), '第一段内容\n\n第二段内容');
check(
  'rebuildDoc 沿用原 id',
  rebuildDoc({ id: 'doc1', title: '我的文章', sourceType: 'txt', createdAt: 1 }, '甲\n\n乙').blocks.map(
    (b) => b.id,
  ),
  ['doc1#0', 'doc1#1'],
);

console.log('10) 导出时挑哪条会话（空会话不能让包里丢了对话）');
const emptyActive: Conversation = { ...conv, id: 'empty', title: '空会话', messages: [] };
check('当前会话有消息 → 用它', pickExportConversation(conv, [], [conv])?.id, 'conv1');
check('界面消息比会话里的新 → 用界面的', pickExportConversation(conv, [conv.messages[0], conv.messages[0]], [conv])?.messages.length, 2);
check(
  '当前是空会话 → 兜底取最近一条有消息的',
  pickExportConversation(emptyActive, [], [emptyActive, conv])?.id,
  'conv1',
);
check('全都没有消息 → 返回 null（包里就没有对话）', pickExportConversation(emptyActive, [], [emptyActive]), null);
check('没有激活会话但有历史 → 兜底取历史', pickExportConversation(null, [], [conv])?.id, 'conv1');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
