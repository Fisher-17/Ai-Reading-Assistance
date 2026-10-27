/**
 * EPUB 解析自测（M6.1）
 * ------------------------------------------------------------
 * 用「手写的 entries」模拟解压后的文件，逐条测目录链路：
 *   container.xml → OPF → manifest/spine → XHTML → 段落
 * 最后再用真实的 JSZip 打一个 .epub 走一遍完整链路。
 */
import JSZip from 'jszip';
import {
  decodeEntities,
  htmlToText,
  parseContainer,
  parseEpub,
  parseOpf,
  readEpubArchive,
  type EpubEntry,
} from '../src/core/importer/epub';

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

/** 断言「必定抛错」，并检查提示里有没有关键字 */
function checkThrows(name: string, fn: () => unknown, keyword: string) {
  try {
    fn();
    check(name, '没有抛错', `抛错且含「${keyword}」`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    check(name, msg.includes(keyword), true);
  }
}

const CONTAINER = `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;

const OPF = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>示例书名</dc:title>
  </metadata>
  <manifest>
    <item id="c2" href="text/ch2.xhtml" media-type="application/xhtml+xml"/>
    <item id="c1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="css" href="style.css" media-type="text/css"/>
  </manifest>
  <spine>
    <itemref idref="c1"/>
    <itemref idref="c2"/>
  </spine>
</package>`;

const CH1 = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <head><title>忽略我</title><style>p{color:red}</style></head>
  <body>
    <h1>第一章 起</h1>
    <p>第一段 &amp; 特殊字符</p>
    <p>第二段<br/>换行之后</p>
    <script>alert('不该出现')</script>
  </body>
</html>`;

const CH2 = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <body>
    <p>第二章没有标题 &#20013;&#x6587;</p>
  </body>
</html>`;

const ENTRIES: EpubEntry[] = [
  { path: 'META-INF/container.xml', text: CONTAINER },
  { path: 'OEBPS/content.opf', text: OPF },
  { path: 'OEBPS/text/ch1.xhtml', text: CH1 },
  { path: 'OEBPS/text/ch2.xhtml', text: CH2 },
];

console.log('1) 实体解码');
check('命名实体', decodeEntities('A &amp; B &lt;C&gt;'), 'A & B <C>');
check('十进制实体', decodeEntities('&#20013;'), '中');
check('十六进制实体', decodeEntities('&#x6587;'), '文');
check('nbsp 变普通空格', decodeEntities('a&nbsp;b'), 'a b');
check('坏实体原样保留（不能让整本书崩掉）', decodeEntities('&#xZZ;'), '&#xZZ;');

console.log('2) XHTML → 纯文本');
const html = htmlToText(CH1);
check('标题取一级标题', html.title, '第一章 起');
check('脚本被剔除', html.text.includes('alert'), false);
check('样式被剔除', html.text.includes('color:red'), false);
check('head 里的 title 不混进正文', html.text.includes('忽略我'), false);
check('实体被解码', html.text.includes('第一段 & 特殊字符'), true);

console.log('3) 目录链路');
check('container 里找到 OPF 路径', parseContainer(CONTAINER), 'OEBPS/content.opf');
check('container 没有 rootfile → null', parseContainer('<container/>'), null);
const opfInfo = parseOpf(OPF, 'OEBPS/content.opf');
check('书名', opfInfo.title, '示例书名');
check('按 spine 排序（不是 manifest 顺序）', opfInfo.hrefs, [
  'OEBPS/text/ch1.xhtml',
  'OEBPS/text/ch2.xhtml',
]);

console.log('4) 整本解析');
const content = parseEpub(ENTRIES);
check('书名', content.title, '示例书名');
check(
  '段落按阅读顺序',
  content.paragraphs.map((p) => p.text),
  ['第一章 起', '第一段 & 特殊字符', '第二段', '换行之后', '第二章没有标题 中文'],
);
check(
  '章节名写进段落（第一章取 h1，第二章没有标题就给编号）',
  content.paragraphs.map((p) => p.chapter),
  ['第一章 起', '第一章 起', '第一章 起', '第一章 起', '第 2 章'],
);

console.log('5) 容错：缺文件 / 空 spine / 相对路径 / 编码');
const noContainer = ENTRIES.filter((e) => !e.path.includes('container.xml'));
checkThrows('缺 container.xml', () => parseEpub(noContainer), 'container.xml');

const noRootfile: EpubEntry[] = [
  { path: 'META-INF/container.xml', text: '<container/>' },
];
checkThrows('container 里没有 rootfile', () => parseEpub(noRootfile), 'rootfile');

const missingOpf = ENTRIES.filter((e) => !e.path.endsWith('.opf'));
checkThrows('找不到 OPF', () => parseEpub(missingOpf), '找不到');

const emptySpine: EpubEntry[] = [
  { path: 'META-INF/container.xml', text: CONTAINER },
  { path: 'OEBPS/content.opf', text: OPF.replace(/<spine>[\s\S]*?<\/spine>/, '<spine/>') },
  { path: 'OEBPS/text/ch1.xhtml', text: CH1 },
];
check('spine 为空 → 退回按清单顺序', parseEpub(emptySpine).paragraphs.length > 0, true);

const onlyImages: EpubEntry[] = [
  { path: 'META-INF/container.xml', text: CONTAINER },
  { path: 'OEBPS/content.opf', text: OPF },
  { path: 'OEBPS/text/ch1.xhtml', text: '<html><body><img src="a.png"/></body></html>' },
  { path: 'OEBPS/text/ch2.xhtml', text: '<html><body><img src="b.png"/></body></html>' },
];
checkThrows('全书只有图片', () => parseEpub(onlyImages), '没有可读的文字');

const missingChapter = ENTRIES.filter((e) => !e.path.endsWith('ch2.xhtml'));
const partial = parseEpub(missingChapter);
check('清单里有、包里没有 → 跳过该章不影响其他', partial.paragraphs.length, 4);

const linearNo: EpubEntry[] = [
  { path: 'META-INF/container.xml', text: CONTAINER },
  {
    path: 'OEBPS/content.opf',
    text: OPF.replace('<itemref idref="c1"/>', '<itemref idref="c1" linear="no"/>'),
  },
  { path: 'OEBPS/text/ch1.xhtml', text: CH1 },
  { path: 'OEBPS/text/ch2.xhtml', text: CH2 },
];
check(
  'linear="no" 的辅助页被跳过',
  parseEpub(linearNo).paragraphs.every((p) => !p.text.includes('第一段')),
  true,
);

const weirdHrefs: EpubEntry[] = [
  { path: 'META-INF/container.xml', text: CONTAINER },
  {
    path: 'OEBPS/content.opf',
    text: OPF.replace('text/ch1.xhtml', 'text/ch%201.xhtml').replace(
      'text/ch2.xhtml',
      '../OEBPS/text/ch 2.xhtml',
    ),
  },
  { path: 'OEBPS/text/ch 1.xhtml', text: CH1 },
  { path: 'OEBPS/text/ch 2.xhtml', text: CH2 },
];
check('URL 编码与 ../ 相对路径都能定位', parseEpub(weirdHrefs).paragraphs.length, 5);

console.log('6) 真实 .epub：JSZip 打包 → 解压 → 解析');
async function realZip() {
  const zip = new JSZip();
  // mimetype 必须是第一个且不压缩，这里只关心解析，不纠结规范细节
  zip.file('mimetype', 'application/epub+zip');
  for (const e of ENTRIES) zip.file(e.path, e.text);
  const buf = await zip.generateAsync({ type: 'uint8array' });

  const entries = await readEpubArchive(buf as unknown as File);
  check('解压出了文本类文件', entries.length >= 4, true);
  check('没有把 mimetype 当正文读', entries.some((e) => e.path === 'mimetype'), false);

  const parsed = parseEpub(entries);
  check('真实 zip 也能解出书名', parsed.title, '示例书名');
  check('真实 zip 段落数', parsed.paragraphs.length, 5);
}

async function main() {
  await realZip();
  console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
  if (fail > 0) process.exit(1);
}

void main();
