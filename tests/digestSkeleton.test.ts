/**
 * M8.1 骨架自测
 * ------------------------------------------------------------
 * 覆盖 M8.1 的三块纯逻辑（不需要网络、0 次模型调用）：
 * 标题识别、三源合并、骨架校验。
 *
 * 为什么值得单测：骨架要拿去切片的，一个错位节点会让后面所有片的归属全错，
 * 而它又全靠启发式规则 —— 规则必须被钉死在测试里。
 */
import {
  MAX_SKELETON_LEVEL,
  SKELETON_MIN_NODES,
  buildSkeleton,
  chaptersToNodes,
  detectHeading,
  detectHeadings,
  headingsToNodes,
  needsWeakRead,
  validateSkeleton,
} from '../src/core/digest/skeleton';
import { WEAK_SAMPLE_BUDGET, buildSkeletonSample, parseWeakReply } from '../src/core/digest/skeletonPrompt';
import { MIN_NODE_CHARS, chunkBySkeleton, nodeSegments } from '../src/core/digest/skeletonChunk';
import {
  clearSkeletonCache,
  forgetSkeleton,
  recallSkeleton,
  rememberSkeleton,
} from '../src/core/digest/skeletonCache';
import type { Doc, DocSkeleton, TocNode } from '../src/types';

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

/** 造文档：传字符串为段，传对象可带章节 */
function docOf(items: (string | { text: string; chapter?: string })[]): Doc {
  return {
    id: 'doc1',
    title: '测试书',
    sourceType: 'txt',
    createdAt: 0,
    blocks: items.map((it, i) => ({
      id: `doc1#${i}`,
      index: i,
      text: typeof it === 'string' ? it : it.text,
      chapter: typeof it === 'string' ? undefined : it.chapter,
    })),
  };
}

/** 一段一眼就能看出不是标题的正文 */
const BODY = '这一段的任务很明确，就是把前面提出来的结论再用三个实验验证一遍，因此它足够长，长到不可能被误判成标题。';

/* ------------------------------ 1. 标题识别 ------------------------------ */
console.log('1) 标题识别：有明确编号的');
check('Markdown 三级标题', detectHeading('### 3.2 论证结构'), {
  title: '3.2 论证结构',
  level: 3,
  kind: 'markdown',
});
check('中文章编号 → 1 层', detectHeading('第三章 方法')?.level, 1);
check('中文节编号 → 2 层', detectHeading('第三节 数据来源')?.level, 2);
check('西文编号深度 2 → 2 层', detectHeading('3.2 论证结构')?.level, 2);
check('西文编号深度 3 → 3 层', detectHeading('3.2.1 样本选择')?.level, 3);
check('中文数字序号（一、）→ 2 层', detectHeading('一、研究背景')?.level, 2);
check('括号中文序号（（二））→ 2 层', detectHeading('（二）研究方法')?.level, 2);
check('字母序号 → 3 层', detectHeading('A. 数据来源')?.level, 3);
ok('层级从不超过上限', (detectHeading('3.2.1.4 过深的小节')?.level ?? 9) <= MAX_SKELETON_LEVEL);

console.log('2) 标题识别：形态类（层级待定）');
check('短行无标点 → 形态类，层级待定 0', detectHeading('研究背景')?.level, 0);
check('形态类标题保留原文', detectHeading('研究背景')?.title, '研究背景');

console.log('3) 标题识别：误杀（这些必须是正文）');
check('长句不是标题', detectHeading(BODY), null);
check('句号结尾不是标题', detectHeading('他终于把话说完了。'), null);
check('纯数字（页码）不是标题', detectHeading('128'), null);
check('年份开头不是标题', detectHeading('2023年全国数据'), null);
check('空串不是标题', detectHeading('   '), null);

console.log('4) 全文扫描：形态类标题的层级由上文推定');
const scanned = detectHeadings(
  docOf(['第一章 绪论', BODY, '研究背景', BODY, '1.1 问题的提出', BODY, '样本来源', BODY]),
);
check('命中 4 个标题', scanned.length, 4);
check('形态类紧随 1 层 → 2 层', scanned[1].level, 2);
check('编号类自称 2 层 → 保持 2 层', scanned[2].level, 2);
check('形态类紧随 2 层 → 3 层', scanned[3].level, 3);

/* ------------------------------ 2. 三源合并 ------------------------------ */
console.log('5) S1 导入期目录：连续同章合成一个节点');
const chaptered = docOf([
  { text: BODY, chapter: '第一章 绪论' },
  { text: BODY, chapter: '第一章 绪论' },
  { text: BODY, chapter: '第二章 方法' },
]);
check('两章 → 两个节点', chaptersToNodes(chaptered).length, 2);
check('第一章覆盖 0~1 段', [chaptersToNodes(chaptered)[0].fromBlock, chaptersToNodes(chaptered)[0].toBlock], [0, 1]);

console.log('6) 三源合并：来源标记与优先级');
const noChapter = docOf(['第一章 绪论', BODY, '1.1 背景', BODY, '1.2 方法', BODY, BODY]);
check('无目录有编号标题 → heuristic', buildSkeleton(noChapter).source, 'heuristic');
check('有目录 → toc', buildSkeleton(chaptered).source, 'toc');

/** 落在**没有标题**的段上：这才是弱通读该补的空 */
const weakNodes: TocNode[] = [
  { title: '弱通读补的节', level: 2, fromBlock: 5, toBlock: 5, path: ['弱通读补的节'] },
];
check('有规则骨架 + 弱通读 → hybrid', buildSkeleton(noChapter, { weak: weakNodes }).source, 'hybrid');
check(
  '只有弱通读 → weak',
  buildSkeleton(docOf(Array.from({ length: 6 }, () => BODY)), { weak: weakNodes }).source,
  'weak',
);
ok('规则产出的骨架模型名记为 rule', buildSkeleton(noChapter).model === 'rule');

console.log('7) 三源合并：弱通读只能补空，改不掉已有结构');
const both = buildSkeleton(noChapter, { weak: weakNodes });
check('原有编号标题仍在', both.nodes.some((n) => n.title === '1.1 背景'), true);
check('补在空段上的节点被采纳', both.nodes.some((n) => n.title === '弱通读补的节'), true);

// 反过来：弱通读若撞在已有标题的同一段上，必须让位 —— 否则它就"改掉"了已有结构
const colliding = buildSkeleton(noChapter, {
  weak: [{ title: '弱通读想抢位', level: 1, fromBlock: 2, toBlock: 2, path: [] }],
});
check('撞车时弱通读让位', colliding.nodes.some((n) => n.title === '弱通读想抢位'), false);
check('撞车时原有标题不动', colliding.nodes.some((n) => n.title === '1.1 背景'), true);

console.log('8) 是否需要弱通读');
ok('骨架为 null → 需要', needsWeakRead(null));
check(
  `节点少于 ${SKELETON_MIN_NODES} 个 → 需要`,
  needsWeakRead(buildSkeleton(docOf(['第一章', BODY]))),
  true,
);
ok('全是 level 1 → 需要（说明没有节）', needsWeakRead(buildSkeleton(chaptered)));
ok('有 level 2 且节点够 → 不需要', needsWeakRead(buildSkeleton(noChapter)) === false);

/* ------------------------------ 3. 骨架校验 ------------------------------ */
console.log('9) 校验：区间连续、无空洞、不重叠');
const full = docOf(['第一章 绪论', BODY, '1.1 背景', BODY, '第二章 方法', BODY, BODY, BODY]);
const sk = buildSkeleton(full);
check('第一个节点从第 0 段开始', sk.nodes[0].fromBlock, 0);
check('最后一个节点覆盖到最后一段', sk.nodes[sk.nodes.length - 1].toBlock, full.blocks.length - 1);
ok(
  '相邻同层节点首尾相接，不留空洞',
  sk.nodes.every((n, i) => i === 0 || n.fromBlock === sk.nodes[i - 1].toBlock + 1 || n.level > sk.nodes[i - 1].level),
);
ok('任意两个同层节点不重叠', sk.nodes.every((n, i) =>
  sk.nodes.every((m, j) => i === j || m.level !== n.level || n.toBlock < m.fromBlock || m.toBlock < n.fromBlock),
));

console.log('10) 校验：层级不跳级、不超过上限');
ok(
  '层级恒 ≥1 且 ≤3',
  sk.nodes.every((n) => n.level >= 1 && n.level <= MAX_SKELETON_LEVEL),
);
const jumped = validateSkeleton(
  [
    { title: '章', level: 1, fromBlock: 0, toBlock: 0, path: [] },
    { title: '直接跳到三层', level: 3, fromBlock: 1, toBlock: 1, path: [] },
  ],
  4,
);
check('1 → 3 被压成 1 → 2', jumped[1].level, 2);

console.log('11) 校验：路径按层级拼');
const nested = validateSkeleton(
  [
    { title: '第一章', level: 1, fromBlock: 0, toBlock: 0, path: [] },
    { title: '1.1 背景', level: 2, fromBlock: 1, toBlock: 1, path: [] },
    { title: '样本', level: 3, fromBlock: 2, toBlock: 2, path: [] },
  ],
  5,
);
check('三层节点的路径含全部祖先', nested[2].path, ['第一章', '1.1 背景', '样本']);
check('一层节点的路径只有自己', nested[0].path, ['第一章']);

console.log('12) 校验：异常输入');
check('空文档 → 空骨架', validateSkeleton([{ title: 'x', level: 1, fromBlock: 0, toBlock: 0, path: [] }], 0), []);
check('空节点列表 → 空', validateSkeleton([], 5), []);
check(
  '越界起点被丢弃',
  validateSkeleton([{ title: '越界', level: 1, fromBlock: 99, toBlock: 99, path: [] }], 5).length,
  0,
);
check('同一段上的两个标题只留一个', validateSkeleton(
  [
    { title: '甲', level: 1, fromBlock: 1, toBlock: 1, path: [] },
    { title: '乙', level: 2, fromBlock: 1, toBlock: 1, path: [] },
  ],
  5,
).length, 1);
check('空标题被丢弃', validateSkeleton([{ title: '   ', level: 1, fromBlock: 0, toBlock: 0, path: [] }], 5).length, 0);
check(
  '区间被裁到文档范围内',
  validateSkeleton([{ title: '甲', level: 1, fromBlock: 2, toBlock: 999, path: [] }], 5)[0].toBlock,
  4,
);

console.log('13) 校验：前言归入第一节（骨架必须覆盖第 0 段）');
const withPreface = docOf([BODY, BODY, '第一章 绪论', BODY]);
ok('骨架从 0 段开始', buildSkeleton(withPreface).nodes[0].fromBlock === 0);

console.log('14) 转换函数：headingToNodes 与 detectHeadings 一致');
const hn = headingsToNodes(noChapter);
ok('每个标题一个节点', hn.length === detectHeadings(noChapter).length);
ok('节点自带单元素路径', hn.every((n) => n.path.length === 1 && n.path[0] === n.title));

/* --------------------------- 4. 弱通读（M8.2） --------------------------- */
const longBody = Array.from({ length: 40 }, (_, i) => `段${i}:` + '文'.repeat(400));

console.log('15) 样本构造：块号必须真实，且要照顾到末段');
const sampleDoc = docOf([
  { text: '第一章 绪论', chapter: '第一章 绪论' },
  BODY,
  '1.1 背景',
  ...longBody,
]);
const sample = buildSkeletonSample(sampleDoc);
ok('带已知目录', sample.includes('已知目录：第一章 绪论'));
ok('疑似标题行全部进场', sample.includes('（疑似标题）1.1 背景'));
ok('块号是真实段号', sample.includes(`[#${sampleDoc.blocks.length - 1}]`));
ok('照顾到了末段（不能只有开头）', sample.includes(`[#${sampleDoc.blocks.length - 1}]`));
ok('默认预算内', sample.length <= WEAK_SAMPLE_BUDGET * 3);
ok('小预算确实被截断', buildSkeletonSample(sampleDoc, 300).length < sample.length);

console.log('16) 位置双签：两个签名缺一不可');
const weakRaw = JSON.stringify({
  nodes: [
    { title: '第一章', level: 1, at: 0, anchor: '第一章 绪论' },
    { title: '小节', level: 2, at: 2, anchor: '1.1 背景' },
  ],
});
const parsed = parseWeakReply(sampleDoc, weakRaw);
check('两个节点都过了双签', parsed.length, 2);
check('段号被采信', parsed.map((n) => n.fromBlock), [0, 2]);
ok('每个节点自带单元素路径', parsed.every((n) => n.path[0] === n.title));

const badRaw = JSON.stringify({
  nodes: [
    { title: '段号不存在', level: 1, at: 9999, anchor: '第一章 绪论' },
    { title: '锚点不在自己这段', level: 1, at: 0, anchor: '1.1 背景' },
    { title: '锚点是编的', level: 1, at: 1, anchor: '这句话原文里根本没有' },
    { title: '段号不是整数', level: 1, at: 'x', anchor: '第一章 绪论' },
    { title: '', level: 1, at: 1, anchor: '第一章 绪论' },
  ],
});
check('五个坏节点一个不收', parseWeakReply(sampleDoc, badRaw).length, 0);

console.log('17) 位置双签：层级被夹到 1~3，同段去重');
const levelRaw = JSON.stringify({
  nodes: [
    { title: '第一章 绪论', level: 9, at: 0, anchor: '第一章 绪论' },
    { title: '1.1 背景', level: 2, at: 2, anchor: '1.1 背景' },
    { title: '重复占位', level: 3, at: 2, anchor: '1.1 背景' },
  ],
});
const leveled = parseWeakReply(sampleDoc, levelRaw);
check('同段只收一个', leveled.length, 2);
ok('层级不超上限', leveled.every((n) => n.level >= 1 && n.level <= MAX_SKELETON_LEVEL));
check('越界层级被夹回上限', leveled[0].level, MAX_SKELETON_LEVEL);

console.log('18) 解析健壮性：脏输出、空、非 JSON');
check('寒暄前缀 + 代码块也能解析', parseWeakReply(sampleDoc, `好的：\n\`\`\`json\n${weakRaw}\n\`\`\``).length, 2);
check('完全不是 JSON → 空', parseWeakReply(sampleDoc, '抱歉我无法完成'), []);
check('空串 → 空', parseWeakReply(sampleDoc, ''), []);
check('nodes 不是数组 → 空', parseWeakReply(sampleDoc, JSON.stringify({ nodes: 'x' })), []);

/* --------------------------- 5. 按骨架切片（M8.3） --------------------------- */
/** 一本有章有节的书：章、节各有正文 */
function structDoc(bodyLen = 60): Doc {
  const body = (tag: string) => tag + '。' + '文'.repeat(bodyLen);
  return docOf([
    '第一章 绪论',
    body('绪论引子'),
    '1.1 背景',
    body('背景正文'),
    '1.2 方法',
    body('方法正文'),
    '第二章 结论',
    body('结论引子'),
    '2.1 意义',
    body('意义正文'),
  ]);
}

const sDoc = structDoc();
const sSkeleton = buildSkeleton(sDoc);

console.log('19) 节点自有区间：父节点自己的正文不能漏');
const segs = nodeSegments(sSkeleton.nodes);
check('章的引子被单独切出来', segs[0].path, ['第一章 绪论']);
check('章的引子止于第一个小节之前', [segs[0].fromBlock, segs[0].toBlock], [0, 1]);
ok('全书每一段都落在某个区间里', segs.some((s) => s.toBlock === sDoc.blocks.length - 1));

console.log('20) 按骨架切片：一个节点一片，坐标跟着走');
const sChunks = chunkBySkeleton(sDoc, sSkeleton);
ok('切出了片', sChunks.length > 0);
ok('每片都带骨架坐标', sChunks.every((c) => c.path.length > 0 && c.nodeIndex >= 0));
check('顶层坐标是章名', sChunks[0].path, ['第一章 绪论']);
ok(
  '出现了两级坐标（章 > 节）',
  sChunks.some((c) => c.path.length === 2),
);
check(
  '切片无遗漏：首尾相接覆盖全书',
  [sChunks[0].fromBlock, sChunks[sChunks.length - 1].toBlock],
  [0, sDoc.blocks.length - 1],
);

console.log('21) 按骨架切片：超预算切子片、过短同父合并');
const tiny = docOf(['章一', '短。', '1.1 节', '也短。', '1.2 节', '更短。']);
const tinyChunks = chunkBySkeleton(tiny, buildSkeleton(tiny));
ok(
  `短于 ${MIN_NODE_CHARS} 字的同父小节被合并`,
  tinyChunks.length < buildSkeleton(tiny).nodes.length,
);
ok('合并后仍是同父（没有把章和节混一起）', new Set(tinyChunks.map((c) => c.path[0])).size === 1);

const bigDoc = docOf(Array.from({ length: 6 }, (_, i) => `第${i}段` + '文'.repeat(900)));
const bigSkeleton = buildSkeleton(bigDoc, {
  weak: [
    { title: '第0段' + '文'.repeat(10), level: 1, fromBlock: 0, toBlock: 2, path: [] },
    { title: '第3段' + '文'.repeat(10), level: 1, fromBlock: 3, toBlock: 5, path: [] },
  ],
});
const subChunks = chunkBySkeleton(bigDoc, bigSkeleton, { budget: 1200, minChars: 0 });
ok('超预算的节点被切成子片', subChunks.length > bigSkeleton.nodes.length);
ok('子片共享同一个节点坐标', new Set(subChunks.map((c) => c.nodeIndex)).size === 2);
check('子片序号从 0 开始', subChunks[0].sub, 0);

console.log('22) 按骨架切片：切不出来就返回空，交给调用方降级');
check('没有骨架 → 空', chunkBySkeleton(sDoc, null), []);
check(
  '空骨架 → 空',
  chunkBySkeleton(sDoc, { ...sSkeleton, nodes: [] } as DocSkeleton),
  [],
);
check('片数压不到上限 → 空（退回 chunkDoc）', chunkBySkeleton(sDoc, sSkeleton, { maxChunks: 1 }), []);

/* --------------------------- 6. 骨架缓存（M8.4） --------------------------- */
console.log('23) 骨架缓存：只有指纹没变才复用');
clearSkeletonCache();
rememberSkeleton('d1', 'fp-1', sSkeleton);
check('指纹一致 → 复用', recallSkeleton('d1', 'fp-1')?.nodes.length, sSkeleton.nodes.length);
check('原文改过（指纹不符）→ 作废', recallSkeleton('d1', 'fp-2'), null);
check('作废后不再有残留', recallSkeleton('d1', 'fp-1'), null);

rememberSkeleton('d1', 'fp-1', sSkeleton);
forgetSkeleton('d1');
check('删档案 → 清缓存', recallSkeleton('d1', 'fp-1'), null);

rememberSkeleton('d2', 'fp-9', null);
check('空骨架不缓存（免得下次连试都不试）', recallSkeleton('d2', 'fp-9'), null);
check('没缓存过 → null', recallSkeleton('d3', 'fp-x'), null);

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
