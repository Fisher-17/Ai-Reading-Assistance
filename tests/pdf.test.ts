/**
 * PDF 解析自测（M6.2）
 * ------------------------------------------------------------
 * PDF 只有「带坐标的文字碎片」，所以自测就是三件事：
 *   碎片 → 行 → 段落，外加页眉页脚的剔除。
 * 全部是纯函数，不需要真的 PDF 文件（真文件靠 `pdfReader.ts` 的副作用层）。
 */
import {
  findBoilerplate,
  groupByColumns,
  itemsToLines,
  linesToParagraphs,
  parsePdf,
  type PdfLine,
  type PdfPageText,
  type PdfTextItem,
} from '../src/core/importer/pdf';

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

function checkThrows(name: string, fn: () => unknown, keyword: string) {
  try {
    fn();
    check(name, '没有抛错', `抛错且含「${keyword}」`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    check(name, msg.includes(keyword), true);
  }
}

/* ------------------------------ 造数据 ------------------------------ */

/** 一个文字碎片：默认一个字 10 宽、10 高 */
function item(str: string, x: number, y: number, width = str.length * 10): PdfTextItem {
  return { str, x, y, width, height: 10 };
}

function line(text: string, x: number, y: number, right = x + text.length * 10): PdfLine {
  return { text, x, right, y, height: 10 };
}

console.log('1) 碎片 → 行');
check(
  '同一行的碎片按 x 拼起来（空隙够大补空格）',
  itemsToLines([item('Hello', 50, 700, 25), item('World', 80, 700, 25)]).map((l) => l.text),
  ['Hello World'],
);
check(
  '中文密排：字间没有空隙就不插空格',
  itemsToLines([item('中文', 50, 700, 20), item('正文', 70, 700, 20)]).map((l) => l.text),
  ['中文正文'],
);
check(
  '纵向差超过半个字高 → 换行（PDF 的 y 越往下越小）',
  itemsToLines([item('上', 50, 700, 10), item('下', 50, 680, 10)]).map((l) => l.text),
  ['上', '下'],
);
check(
  '乱序的碎片先按 y 再按 x 排好',
  itemsToLines([item('右', 60, 700, 10), item('上', 50, 720, 10), item('左', 50, 700, 10)]).map(
    (l) => l.text,
  ),
  ['上', '左右'],
);
check('空碎片被丢掉', itemsToLines([item('', 50, 700), item('  ', 60, 700)]).length, 0);
check(
  '分栏中缝（空隙 > 2 字高）不并成一行',
  itemsToLines([item('左栏', 50, 700, 20), item('右栏', 300, 700, 20)]).map((l) => l.text),
  ['左栏', '右栏'],
);

console.log('1.5) 空格：别把词拆成「t h i s」');

/**
 * 造「逐字排版」的碎片：每个字母一个碎片，字距不小
 * （OCR 件、某些转换工具导出的书就是这样，最容易读成一串单字母）
 */
function letters(
  text: string,
  opts: { tracking?: number; spaceWidth?: number; size?: number; height?: number; realSpace?: boolean } = {},
): PdfTextItem[] {
  const { tracking = 2, spaceWidth = 4.5, size = 12, height = size, realSpace = false } = opts;
  const advance = size * 0.5;
  const items: PdfTextItem[] = [];
  let x = 50;
  for (const ch of text) {
    if (ch === ' ') {
      if (realSpace) {
        items.push({ str: ' ', x, y: 700, width: spaceWidth, height });
        x += spaceWidth + tracking;
      } else {
        x += spaceWidth + tracking; // 词间只体现在空隙上，没有空格字符
      }
      continue;
    }
    items.push({ str: ch, x, y: 700, width: advance, height });
    x += advance + tracking;
  }
  return items;
}

check(
  '逐字排版 + 字距不小 → 词还是词（不是 t h i s i s a t e s t）',
  itemsToLines(letters('this is a test')).map((l) => l.text),
  ['this is a test'],
);
check(
  '逐字排版 + 词间有真空格字符 → 不重复插空格',
  itemsToLines(letters('this is a test', { realSpace: true })).map((l) => l.text),
  ['this is a test'],
);
check(
  '字高不可信（height 接近 0）→ 阈值不会塌成 0，照样不拆词',
  itemsToLines(letters('this is a test', { height: 0.5 })).map((l) => l.text),
  ['this is a test'],
);
check(
  '字高不可信时也不会被误判成分栏（不会一个字一行）',
  itemsToLines(letters('this is a test', { height: 0.5 })).length,
  1,
);
check(
  '逐字排版的整段还原（端到端）',
  parsePdf([{ pageIndex: 0, items: letters('this is a test of spacing') }]).paragraphs.map(
    (p) => p.text,
  ),
  ['this is a test of spacing'],
);

/** pdf.js 把字距误判成空格时的产物：碎片内部自带假空格，词间另有独立的空格碎片 */
function fakeSpaced(words: string[]): PdfTextItem[] {
  const items: PdfTextItem[] = [];
  let x = 50;
  for (const word of words) {
    items.push({ str: [...word].join(' '), x, y: 700, width: word.length * 8, height: 12 });
    x += word.length * 8;
    items.push({ str: ' ', x, y: 700, width: 6.5, height: 12 }); // 真正的词间空格
    x += 6.5;
  }
  return items;
}

check(
  'pdf.js 把字距当成空格（"t h i s"）→ 收回假空格，词还在（★ 用户报的问题）',
  itemsToLines(fakeSpaced(['this', 'is', 'a', 'test'])).map((l) => l.text),
  ['this is a test'],
);
check(
  '正常的整句碎片不会被当成逐字排版（不能把正文的空格收走）',
  itemsToLines([
    item('Provided proper attribution is provided, Google', 50, 700, 300),
    item('hereby grants permission to reproduce the tables.', 360, 700, 300),
  ]).map((l) => l.text),
  ['Provided proper attribution is provided, Google hereby grants permission to reproduce the tables.'],
);

console.log('2) 分栏（论文的阅读顺序）');
/** 一整行（通栏、左栏、右栏都用它造） */
function row(text: string, x: number, y: number, right: number): PdfTextItem {
  return item(text, x, y, right - x);
}

const leftCol = [
  row('左栏第一行', 50, 700, 240),
  row('左栏第二行', 50, 688, 240),
  row('左栏第三行', 50, 676, 240),
];
const rightCol = [
  row('右栏第一行', 320, 700, 510),
  row('右栏第二行', 320, 688, 510),
  row('右栏第三行', 320, 676, 510),
];

check(
  '双栏页面：先左栏、后右栏（不是左右交错）',
  groupByColumns([...leftCol, ...rightCol]).map((g) => g.map((l) => l.text)),
  [['左栏第一行', '左栏第二行', '左栏第三行'], ['右栏第一行', '右栏第二行', '右栏第三行']],
);
check(
  '通栏标题/摘要：整行保留，且排在两栏之前',
  groupByColumns([
    row('横跨整页的大标题', 50, 740, 510),
    row('横跨整页的摘要第一行', 50, 720, 510),
    ...leftCol,
    ...rightCol,
  ]).map((g) => g.map((l) => l.text)),
  [
    ['横跨整页的大标题', '横跨整页的摘要第一行'],
    ['左栏第一行', '左栏第二行', '左栏第三行'],
    ['右栏第一行', '右栏第二行', '右栏第三行'],
  ],
);
check(
  '单栏页面原样返回',
  groupByColumns([
    row('一', 50, 700, 460),
    row('二', 50, 688, 460),
    row('三', 52, 676, 460),
    row('四', 50, 664, 460),
    row('五', 50, 652, 460),
    row('六', 50, 640, 460),
  ]).length,
  1,
);
check('行数太少不分栏', groupByColumns([...leftCol.slice(0, 2), ...rightCol.slice(0, 2)]).length, 1);
check(
  '两栏挨得近（x 轴没有真空档）→ 退而用行首空档分栏',
  groupByColumns([
    row('左一', 50, 700, 290),
    row('右一', 296, 700, 350),
    row('左二', 50, 688, 290),
    row('右二', 296, 688, 350),
    row('左三', 50, 676, 290),
    row('右三', 296, 676, 350),
    // 段末的短行：它让右栏出现独立的行首，行首空档才测得出来
    row('左四', 50, 664, 200),
    row('右四', 296, 664, 350),
  ]).map((g) => g.map((l) => l.text)),
  [
    ['左一', '左二', '左三', '左四'],
    ['右一', '右二', '右三', '右四'],
  ],
);
check(
  '只是缩进（行首空档不到页宽 15%）→ 不分栏',
  groupByColumns([
    row('正文一', 50, 700, 460),
    row('缩进一', 90, 688, 460),
    row('正文二', 50, 676, 460),
    row('缩进二', 90, 664, 460),
    row('正文三', 50, 652, 460),
    row('缩进三', 90, 640, 460),
  ]).length,
  1,
);

console.log('3) 行 → 段落');
check(
  '上一行以句号结尾 + 下一行缩进 → 分段',
  linesToParagraphs([line('这是第一段。', 50, 700, 200), line('这是第二段', 70, 688, 220)]),
  ['这是第一段。', '这是第二段'],
);
check(
  '行距明显变大 → 分段（哪怕没有句号）',
  linesToParagraphs([line('没有句号的标题', 50, 700, 200), line('正文开始', 50, 660, 200)]),
  ['没有句号的标题', '正文开始'],
);
check(
  '同一段的行直接续上（行距正常、无缩进）',
  linesToParagraphs([line('第一行没有句号', 50, 700, 400), line('第二行接着说', 50, 688, 400)]),
  ['第一行没有句号第二行接着说'],
);
check(
  '英文断词：行尾 - 拼回原词',
  linesToParagraphs([line('这是 read-', 50, 700, 200), line('ing 的用法', 50, 688, 200)]),
  ['这是 reading 的用法'],
);
check(
  '西文换行处补空格，免得两个词粘住',
  linesToParagraphs([line('Hello', 50, 700, 90), line('world', 50, 688, 90)]),
  ['Hello world'],
);

console.log('4) 页眉页脚');
const headerPages: PdfLine[][] = [
  [line('页眉标题', 50, 760, 200), line('第一页正文。', 50, 700, 200)],
  [line('页眉标题', 50, 760, 200), line('第二页正文。', 50, 700, 200)],
  [line('页眉标题', 50, 760, 200), line('第三页正文。', 50, 700, 200)],
];
check('在三页页首重复 → 判为页眉', [...findBoilerplate(headerPages)], ['页眉标题']);
check(
  '只出现两次不算页眉（有的是真的重复内容）',
  findBoilerplate(headerPages.slice(0, 2)).size,
  0,
);

console.log('5) 整本解析');
const pages: PdfPageText[] = [
  {
    pageIndex: 0,
    items: [
      item('页眉标题', 50, 760),
      item('第一章第一段。', 50, 700),
      item('1', 300, 40, 10),
    ],
  },
  {
    pageIndex: 1,
    items: [
      item('页眉标题', 50, 760),
      item('第二章开头。', 70, 700),
      item('2', 300, 40, 10),
    ],
  },
  {
    pageIndex: 2,
    items: [item('页眉标题', 50, 760), item('第三章', 50, 700), item('3', 300, 40, 10)],
  },
];
const parsed = parsePdf(pages, { title: '示例 PDF' });
check('书名来自元数据', parsed.title, '示例 PDF');
check('页眉和页码都被剔掉', parsed.paragraphs.map((p) => p.text), [
  '第一章第一段。',
  '第二章开头。',
  '第三章',
]);
check('没有书签时按页码标章节', parsed.paragraphs.map((p) => p.chapter), [
  '第 1 页',
  '第 2 页',
  '第 3 页',
]);

const withOutline = parsePdf(pages, { chapters: { 1: '第二章 起点' } });
check('书签目录优先于页码', withOutline.paragraphs.map((p) => p.chapter), [
  '第 1 页',
  '第二章 起点',
  '第二章 起点',
]);

const outOfOrder = parsePdf([
  { pageIndex: 1, items: [item('第二页。', 50, 700)] },
  { pageIndex: 0, items: [item('第一页。', 50, 700)] },
]);
check('页序乱了也能按 pageIndex 排回来', outOfOrder.paragraphs.map((p) => p.text), [
  '第一页。',
  '第二页。',
]);

console.log('6) 扫描件 / 加密件');
checkThrows('一页文字都没有 → 提示 OCR', () => parsePdf([{ pageIndex: 0, items: [] }]), '没有可读的文字');
checkThrows(
  '整本都是空页 → 提示 OCR',
  () =>
    parsePdf([
      { pageIndex: 0, items: [] },
      { pageIndex: 1, items: [] },
    ]),
  'OCR',
);

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
