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
  listHtmlEntries,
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

/* ---------------- 编码与兜底（真实书会踩的坑） ---------------- */

/** 手写 UTF-16LE 字节：JS 没有 UTF-16 的 TextEncoder */
function utf16le(s: string): Uint8Array {
  const out = new Uint8Array(s.length * 2);
  for (let i = 0; i < s.length; i += 1) {
    out[i * 2] = s.charCodeAt(i) & 0xff;
    out[i * 2 + 1] = s.charCodeAt(i) >> 8;
  }
  return out;
}

/** 用到的几个汉字的 GBK 码（老中文电子书常见编码） */
const GBK: Record<string, number[]> = {
  中: [0xd6, 0xd0],
  文: [0xce, 0xc4],
  书: [0xca, 0xe9],
  第: [0xb5, 0xda],
  一: [0xd2, 0xbb],
  章: [0xd5, 0xc2],
  你: [0xc4, 0xe3],
  好: [0xba, 0xc3],
  世: [0xca, 0xc0],
  界: [0xbd, 0xe7],
};
function gbk(s: string): Uint8Array {
  const bytes: number[] = [];
  for (const ch of s) {
    const code = GBK[ch];
    if (code) bytes.push(...code);
    else bytes.push(ch.charCodeAt(0) & 0xff);
  }
  return new Uint8Array(bytes);
}

const CONTAINER_ENC = CONTAINER.replace('OEBPS/content.opf', 'OEBPS/my%20book.opf');

async function zipToEntries(zip: JSZip): Promise<EpubEntry[]> {
  const buf = await zip.generateAsync({ type: 'uint8array' });
  return readEpubArchive(buf as unknown as File);
}

async function encodingZip() {
  console.log('7) 编码容错：UTF-16 / GBK / BOM');
  // 1) UTF-16LE：JSZip 的 'string' 会把它解成一团乱码，OPF 直接"读不懂"
  const z1 = new JSZip();
  z1.file('mimetype', 'application/epub+zip');
  z1.file('META-INF/container.xml', CONTAINER);
  z1.file('OEBPS/content.opf', utf16le(OPF));
  z1.file('OEBPS/text/ch1.xhtml', utf16le(CH1));
  z1.file('OEBPS/text/ch2.xhtml', utf16le(CH2));
  const r1 = parseEpub(await zipToEntries(z1));
  check('UTF-16 编码的书也能解出书名', r1.title, '示例书名');
  check('UTF-16 编码的书段落数', r1.paragraphs.length, 5);

  // 2) GBK：中文老书最常见的编码
  const z2 = new JSZip();
  z2.file('mimetype', 'application/epub+zip');
  z2.file('META-INF/container.xml', CONTAINER);
  z2.file('OEBPS/content.opf', gbk(OPF.replace('示例书名', '中文书')));
  z2.file('OEBPS/text/ch1.xhtml', gbk('<html><body><h1>第一章</h1><p>你好世界</p></body></html>'));
  const r2 = parseEpub(await zipToEntries(z2));
  check('GBK 编码的书名', r2.title, '中文书');
  check('GBK 编码的正文', r2.paragraphs.map((p) => p.text), ['第一章', '你好世界']);

  // 3) UTF-8 BOM
  const z3 = new JSZip();
  z3.file('mimetype', 'application/epub+zip');
  z3.file('META-INF/container.xml', CONTAINER);
  z3.file('OEBPS/content.opf', '﻿' + OPF);
  z3.file('OEBPS/text/ch1.xhtml', CH1);
  check('带 BOM 的 OPF', parseEpub(await zipToEntries(z3)).title, '示例书名');
}

console.log('6) 目录兜底：URL 编码路径与坏掉的 OPF');
const encodedPath: EpubEntry[] = [
  { path: 'META-INF/container.xml', text: CONTAINER_ENC },
  { path: 'OEBPS/my book.opf', text: OPF },
  { path: 'OEBPS/text/ch1.xhtml', text: CH1 },
  { path: 'OEBPS/text/ch2.xhtml', text: CH2 },
];
check('container 里 full-path 带 %20', parseEpub(encodedPath).paragraphs.length, 5);

// 目录全坏时：直接扫包内的 xhtml
const broken: EpubEntry[] = [
  { path: 'META-INF/container.xml', text: CONTAINER },
  { path: 'OEBPS/content.opf', text: '<?xml version="1.0"?><package/>' },
  { path: 'OEBPS/nav.xhtml', text: '<html><body><nav><ol><li>目录页</li></ol></nav></body></html>' },
  { path: 'OEBPS/ch1.xhtml', text: CH1 },
  { path: 'OEBPS/ch2.xhtml', text: CH2 },
];
const rescued = parseEpub(broken);
check('OPF 是空壳 → 不再报「spine 为空」', rescued.paragraphs.length, 5);
check('兜底时目录页不当正文', rescued.paragraphs.every((p) => !p.text.includes('目录页')), true);
check(
  '兜底顺序按文件名自然排序（ch2 在 ch10 前）',
  listHtmlEntries([
    { path: 'OEBPS/ch10.xhtml', text: '' },
    { path: 'OEBPS/ch2.xhtml', text: '' },
    { path: 'OEBPS/ch1.xhtml', text: '' },
  ]),
  ['OEBPS/ch1.xhtml', 'OEBPS/ch2.xhtml', 'OEBPS/ch10.xhtml'],
);

async function realZip() {
  console.log('8) 真实 .epub：JSZip 打包 → 解压 → 解析');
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
  await encodingZip();
  await realZip();
  console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
  if (fail > 0) process.exit(1);
}

void main();
