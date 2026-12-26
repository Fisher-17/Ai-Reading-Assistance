/**
 * M7.2 自测：轻量检索 + 上下文三层注入
 * ------------------------------------------------------------
 * 这一层决定了「模型到底看见什么原文」，所以测的是**内容**，不是"函数没报错"：
 *   · 没选文字、没有档案时，上下文还空不空（这是 M7 最想根治的那条）；
 *   · 问 A 能不能召回含 A 的段落，而不是返回开头几段；
 *   · 选中的段落必须排在最前面且带 >>> 标记；
 *   · 预算必须守得住（长文不能把上下文撑爆）。
 */
import {
  BUNDLE_BUDGET,
  buildContextBundle,
  buildUserContent,
} from '../src/core/context';
import {
  DEFAULT_TOP_K,
  buildIndex,
  clearIndexCache,
  ensureIndex,
  retrieve,
  tokenize,
} from '../src/core/digest/indexer';
import type { Doc, DocDigest } from '../src/types';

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

/** 造一篇带章节、带关键词分布的文档 */
function makeDoc(blocks: number, len = 200, chapterEvery = 0): Doc {
  const id = 'doc1';
  return {
    id,
    title: '测试书',
    sourceType: 'txt',
    createdAt: 0,
    blocks: Array.from({ length: blocks }, (_, i) => ({
      id: `${id}#${i}`,
      index: i,
      text: `第${i}段：` + '铺'.repeat(Math.max(0, len - String(i).length - 4)),
      chapter: chapterEvery > 0 ? `第${Math.floor(i / chapterEvery) + 1}章` : undefined,
    })),
  };
}

/** 在某几段里塞入"独有关键词"，用来验证召回是否真的按内容 */
function inject(doc: Doc, at: number[], word: string): Doc {
  return {
    ...doc,
    blocks: doc.blocks.map((b) =>
      at.includes(b.index) ? { ...b, text: `${b.text}${word}。` } : b,
    ),
  };
}

const digestOf = (doc: Doc, patch: Partial<DocDigest> = {}): DocDigest => ({
  docId: doc.id,
  version: 1,
  model: 'test',
  status: 'ready',
  mode: 'digest',
  progress: { done: 4, total: 4 },
  gist: '这本书讲的是锚点定位与检索。',
  outline: [
    { title: '开场', summary: '介绍背景', fromBlock: 0, toBlock: 9, keyPoints: [], evidence: [] },
    { title: '方法', summary: '讲锚点', fromBlock: 10, toBlock: 19, keyPoints: [], evidence: [] },
  ],
  themes: [{ title: '锚点与定位', summary: '跨章节反复出现' }],
  terms: [{ term: '锚点', gloss: '定位用的坐标', blockIds: ['doc1#12', 'doc1#13'] }],
  index: null,
  coarse: false,
  failedChunks: 0,
  fingerprint: 'fp1',
  createdAt: 0,
  updatedAt: 0,
  ...patch,
});

/* ------------------------------ 1. 分词与索引 ------------------------------ */
console.log('1) 中文 bigram 分词：不引分词库也能切');
const tokens = tokenize('信息检索');
ok('二字词本身', tokens.includes('信息'));
ok('滑窗产生中间词', tokens.includes('息检'));
ok('跨词也能覆盖', tokens.includes('检索'));
ok('英文按词且转小写', tokenize('Transformer Model').includes('transformer'));
ok('数字按词', tokenize('GPT 4o').includes('4o'));

console.log('2) 倒排索引：高频词被丢掉，低频词保留');
const doc = inject(makeDoc(40, 200, 10), [12, 13, 30], '锚点定位');
const index = buildIndex(doc);
check('索引条目数 = 段数', index.docs.length, 40);
ok('独有词进了倒排', !!index.postings['锚点']);
ok('到处都是的词被丢掉（没有区分度）', !index.postings['铺铺']);
check('df 与 postings 一致', index.df['锚点'], index.postings['锚点'].length);

/* ------------------------------ 2. 检索 ------------------------------ */
console.log('3) 检索：按内容召回，不是返回开头几段');
const hits = retrieve(doc, index, '锚点定位是怎么回事', { topK: 5 });
ok('召回到了结果', hits.length > 0);
ok('前 3 条都落在含关键词的段上', hits.slice(0, 3).every((h) => [12, 13, 30].includes(h.blockIndex)));
check('条数不超过 topK', hits.length <= 5, true);
ok('分数递减', hits.every((h, i) => i === 0 || h.score <= hits[i - 1].score));

console.log('4) 检索：查无此词时不硬凑');
check('不相关的提问也能召回（有词面重合）', retrieve(doc, index, 'zzzz').length, 0);

console.log('5) 检索：术语加权 —— 问到档案术语，该术语出现过的段落加分');
const withTerm = retrieve(doc, index, '锚点', { topK: DEFAULT_TOP_K, terms: [{ term: '锚点', gloss: '', blockIds: ['doc1#12', 'doc1#13'] }] });
const withoutTerm = retrieve(doc, index, '锚点', { topK: DEFAULT_TOP_K });
const scoreOf = (list: typeof withTerm, i: number) => list.find((h) => h.blockIndex === i)?.score ?? 0;
ok('术语段分数被抬高', scoreOf(withTerm, 12) > scoreOf(withoutTerm, 12));

console.log('6) 检索：章节名被问到 → 整章加权');
const chaptered = makeDoc(30, 200, 10);
const chIndex = buildIndex(chaptered);
const chHits = retrieve(chaptered, chIndex, '第3章讲了什么', { topK: 30 });
ok('第 3 章（20~29 段）有段落上榜', chHits.some((h) => h.blockIndex >= 20));

console.log('7) 检索：焦点位置先验 —— 眼前的段落优先');
const near = retrieve(doc, index, '锚点', { topK: 40, hintBlockIndex: 30 });
const far = retrieve(doc, index, '锚点', { topK: 40, hintBlockIndex: 0 });
ok('hint 在 30 时，30 段排名不差于 hint 在 0 时', near.findIndex((h) => h.blockIndex === 30) <= far.findIndex((h) => h.blockIndex === 30));

console.log('8) 索引缓存：原文没变就复用，变了才重建');
clearIndexCache();
const a1 = ensureIndex(doc, digestOf(doc));
const a2 = ensureIndex(doc, digestOf(doc));
check('指纹一致 → 同一个对象（没重建）', a1 === a2, true);
const a3 = ensureIndex(doc, digestOf(doc, { fingerprint: 'fp2' }));
check('指纹变了 → 重建', a1 !== a3, true);
clearIndexCache();

/* ------------------------------ 3. 三层上下文 ------------------------------ */
console.log('9) 没有文档 → 上下文为空（不该瞎编）');
check('空', buildContextBundle({ doc: null, digest: null, question: 'x' }).text, '');

console.log('10) 短文档 → 直通模式：整本原文进上下文');
const shortDoc = makeDoc(20, 200); // 4000 字
const shortBundle = buildContextBundle({ doc: shortDoc, digest: digestOf(shortDoc), question: '讲了什么' });
ok('每段都带块号', shortBundle.text.includes('[#0]') && shortBundle.text.includes('[#19]'));
check('全部段落都进去了', shortBundle.blockIds.length, 20);
ok('提到"全文"', shortBundle.text.includes('全文'));

console.log('11) 长文档 + 有档案 → 三层都在，且上下文永不为空');
const longDoc = inject(makeDoc(300, 200), [50, 120, 260], '锚点定位');
const digest = digestOf(longDoc);
const bundle = buildContextBundle({ doc: longDoc, digest, question: '这本书讲了什么' });
ok('L1 档案层：主旨', bundle.text.includes('这本书讲的是锚点定位'));
ok('L1 档案层：主题', bundle.text.includes('锚点与定位'));
ok('L1 档案层：术语', bundle.text.includes('术语：锚点'));
ok('L1 档案层：大纲带块号区间', bundle.text.includes('[#0~#9]'));
ok('L4 兜底层：提问与原文用词不重合时也有真原文', bundle.layers.fallback > 0);
ok('上下文不为空（★ M7 要根治的就是这条）', bundle.text.length > 0);
ok('预算守得住', bundle.text.length < BUNDLE_BUDGET + 3000);

console.log('11.5) 提问命中原文用词 → 检索层真的召回含该词的段落');
const hitBundle = buildContextBundle({ doc: longDoc, digest, question: '锚点定位是怎么做的' });
ok('检索层有产出', hitBundle.layers.retrieval > 0);
ok('召回了第 50/120/260 段之一', ['[#50]', '[#120]', '[#260]'].some((t) => hitBundle.text.includes(t)));
ok('没有走兜底（检索已经够用）', hitBundle.layers.fallback === 0);
ok('每段都带块号', /\[#\d+\]/.test(hitBundle.text));

console.log('12) 长文档 + **没有档案** + 不选文字 → 检索层仍然给出原文');
const noDigest = buildContextBundle({ doc: longDoc, digest: null, question: '锚点定位怎么用' });
ok('没有档案也能带上原文（不再退回空上下文）', noDigest.text.length > 0);
ok('召回了含关键词的段落', noDigest.text.includes('锚点定位'));
check('档案层标记为 false', noDigest.layers.digest, false);
check('焦点层为 0（没选任何文字）', noDigest.layers.focus, 0);
check('没走兜底', noDigest.layers.fallback, 0);

console.log('13) 焦点层：选中的段落排在最前且带 >>> 标记');
const focused = buildContextBundle({
  doc: longDoc,
  digest,
  question: '锚点定位怎么用',
  quotes: [{ docId: longDoc.id, blockId: 'doc1#120', text: '锚点定位' }],
});
ok('选中段被标记 >>>', focused.text.includes('>>> [#120]'));
ok('滑窗带上了前后各 2 段', focused.text.includes('[#118]') && focused.text.includes('[#122]'));
ok('选中的句子也列出来', focused.text.includes('我选中的句子'));
check('焦点层条数 = 5（±2 段）', focused.layers.focus, 5);
ok('焦点段排在检索段之前', focused.text.indexOf('>>> [#120]') < focused.text.indexOf('[#260]'));

console.log('14) 预算：超长段落会被截断，不会把上下文撑爆');
const fatDoc: Doc = {
  id: 'fat',
  title: '长段书',
  sourceType: 'txt',
  createdAt: 0,
  blocks: Array.from({ length: 60 }, (_, i) => ({
    id: `fat#${i}`,
    index: i,
    text: `第${i}段：` + '很'.repeat(3000),
  })),
};
const fat = buildContextBundle({ doc: fatDoc, digest: null, question: '说了什么' });
ok('单段被截断（不会 3000 字全进）', !fat.text.includes('很'.repeat(2000)));
ok('总量受预算约束', fat.text.length < BUNDLE_BUDGET + 5000);

console.log('15) 拼进用户消息：问题永远在最后');
const content = buildUserContent('这本书讲了什么', bundle.text);
ok('有【原文上下文】', content.includes('【原文上下文】'));
ok('有【我的问题】', content.includes('【我的问题】'));
ok('问题在最后', content.trimEnd().endsWith('这本书讲了什么'));

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
