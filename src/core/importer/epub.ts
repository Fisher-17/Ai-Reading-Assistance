import { splitIntoBlocks } from './split';

/**
 * EPUB 解析（M6.1）
 * ------------------------------------------------------------
 * EPUB 的本质：**一个 zip 包 + 一套 XML 目录**。所以解析分两步：
 *   1. 解压（`readEpubArchive`，副作用，用 JSZip）；
 *   2. 顺着目录找到正文（`parseEpub`，纯函数，可自测）。
 *
 * 目录链路（记住这条线，EPUB 就通了）：
 *
 *   META-INF/container.xml   ← 固定路径，只负责告诉你 OPF 在哪
 *        └─ (rootfile full-path)
 *   OEBPS/content.opf        ← 书的"身份证"：书名 + 文件清单 + 阅读顺序
 *        ├─ <metadata><dc:title>  书名
 *        ├─ <manifest><item href>  有哪些文件（id ↔ 路径）
 *        └─ <spine><itemref idref> **阅读顺序**（不是清单顺序！）
 *
 * ⚠️ 为什么不把 XHTML 渲染成 HTML 再取文本？
 * 和 Markdown 同样的理由：渲染后屏幕上看到的字符与原始字符串不再 1:1 对应，
 * 而标注定位依赖「段内字符偏移」。所以我们只做**标签剥离**，把结构降级成纯文本段落。
 * 代价：丢失排版（加粗、图片、脚注），对"阅读理解辅助"场景可接受。
 *
 * 🛟 真实世界的书不都守规矩，所以有**三层兜底**（少一层就会报"spine 为空"）：
 *   1. 编码：字节自己解，UTF-8 / UTF-16 / GBK 都能读（见 `decodeText`）；
 *   2. 目录：spine → manifest → 容忍命名空间前缀与 URL 编码路径；
 *   3. 扫描：目录彻底不可信时，把包里的 xhtml/html 按文件名自然排序当正文。
 */

/** EPUB 包里的一个文本文件（路径用 zip 内的相对路径） */
export interface EpubEntry {
  path: string;
  text: string;
}

/** 一个段落 + 它属于哪一章（写进 Block.chapter，供切片与消歧用） */
export interface EpubParagraph {
  text: string;
  chapter: string;
}

export interface EpubContent {
  /** 书名，取自 OPF 的 dc:title；取不到时为空串 */
  title: string;
  paragraphs: EpubParagraph[];
}

/* ------------------------------ 小工具 ------------------------------ */

const normalizePath = (p: string): string => p.replace(/\\/g, '/').replace(/^\.?\//, '');

/** 正文文件的扩展名（xhtml / html / htm / xht） */
const HTML_EXT = /\.(xhtml|xht|s?html?)$/i;
/** 值得读出来的文本文件（图片、字体、音视频一律不读） */
const TEXT_EXT = /\.(xhtml|xht|s?html?|opf|xml|ncx)$/i;

/** 目录页 / 封面 / 版权页：没有正文，兜底扫描时要排除 */
const NON_CONTENT = /(^|[\/_.-])(nav|toc|cover|titlepage|copyright|colophon)([\/._-]|$)/i;

/** 取标签里的某个属性：attrs('href="a" id="b"', 'href') → 'a' */
function attr(tag: string, name: string): string | undefined {
  const m = new RegExp(`${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(tag);
  return m ? m[1] : undefined;
}

/**
 * 字节 → 字符串：按 BOM / 字节特征猜编码
 * ------------------------------------------------------------
 * JSZip 的 `async('string')` 只会按 UTF-8 解，遇到 UTF-16 或 GBK 的书
 * 会解出一串 `\u0000` / `\uFFFD`，OPF 直接变成"看不懂的文件" → 报"spine 为空"。
 * 中文电子书里 GBK/GB18030 很常见（老转换器、Windows 工具链），所以这里自己解。
 */
const stripBom = (s: string): string => (s.charCodeAt(0) === 0xfeff ? s.slice(1) : s);

export function decodeText(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';

  const decode = (enc: string, fatal = false): string => tryDecode(bytes, enc, fatal) ?? '';

  // 1) BOM 说了算
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return decode('utf-16le');
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return decode('utf-16be');

  // 2) 没有 BOM 的 UTF-16：ASCII 字符会隔一个字节出现一个 0x00
  const probe = Math.min(bytes.length, 512);
  let oddZero = 0;
  let evenZero = 0;
  for (let i = 0; i + 1 < probe; i += 2) {
    if (bytes[i] === 0) evenZero += 1;
    if (bytes[i + 1] === 0) oddZero += 1;
  }
  if (oddZero > probe / 8 && oddZero > evenZero * 2) return decode('utf-16le');
  if (evenZero > probe / 8 && evenZero > oddZero * 2) return decode('utf-16be');

  // 3) 先按 UTF-8 严格解；解不动说明不是 UTF-8（GBK 的中文几乎必然解不动）
  const utf8 = tryDecode(bytes, 'utf-8', true);
  if (utf8 !== null) return utf8;

  // 4) 中文书的老编码，最后退回 latin1（至少结构还在，不会白屏）
  for (const enc of ['gb18030', 'gbk', 'big5', 'latin1']) {
    const text = tryDecode(bytes, enc);
    if (text !== null) return text;
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function tryDecode(bytes: Uint8Array, encoding: string, fatal = false): string | null {
  try {
    return new TextDecoder(encoding, { fatal }).decode(bytes).replace(/^﻿/, '');
  } catch {
    return null;
  }
}

/** 常见命名实体（只列书里真的会出现的那些，其余靠数字实体兜底） */
const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  times: '×',
  middot: '·',
  bull: '•',
  copy: '©',
};

/** 解 HTML 实体：&amp; &#20013; &#x4E2D; &nbsp; */
export function decodeEntities(input: string): string {
  return input.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);/g, (whole, body: string) => {
    if (body[0] === '#') {
      const hex = body[1] === 'x' || body[1] === 'X';
      const code = parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10);
      // 非法码点原样返回，绝不让一个坏实体毁掉整本书
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[body.toLowerCase()] ?? whole;
  });
}

/** 去掉所有标签，只留文字（用于取章节标题） */
function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * XHTML → 纯文本
 * ------------------------------------------------------------
 * 块级标签的**结束**位置换成空行，这样 splitIntoBlocks() 就能按段切开；
 * 行内标签直接删掉（不会凭空多出空格，避免把 "foo<span>bar</span>" 拆成两个词）。
 */
export function htmlToText(html: string): { title: string; text: string } {
  const body = html
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<head\b[\s\S]*?<\/head>/gi, '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');

  // 章节标题：优先一级标题，其次二级
  const heading = /<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/i.exec(body);
  const title = heading ? stripTags(heading[2]) : '';

  const text = body
    .replace(/<br\s*\/?>/gi, '\n\n')
    .replace(/<hr\b[^>]*\/?>/gi, '\n\n')
    .replace(
      /<\/(p|div|section|article|li|ul|ol|blockquote|h[1-6]|tr|dd|dt|figcaption|table|figure)\s*>/gi,
      '\n\n',
    )
    .replace(/<[^>]+>/g, '');

  return { title, text: decodeEntities(text) };
}

/* --------------------------- 目录解析（纯函数） --------------------------- */

/** 在一堆文件里按「路径后缀」找（容忍前面多一层目录、大小写差异） */
function findEntry(entries: EpubEntry[], wanted: string): EpubEntry | undefined {
  const target = normalizePath(wanted).toLowerCase();
  const exact = entries.find((e) => normalizePath(e.path).toLowerCase() === target);
  if (exact) return exact;
  const bySuffix = entries
    .filter((e) => normalizePath(e.path).toLowerCase().endsWith(target))
    .sort((a, b) => a.path.length - b.path.length)[0];
  return bySuffix;
}

/** container.xml → OPF 的相对路径（会解 URL 编码，如 %20 → 空格） */
export function parseContainer(containerXml: string): string | null {
  const rootfile = /<(?:[\w.-]+:)?rootfile\b[^>]*>/i.exec(containerXml);
  if (!rootfile) return null;
  const raw = attr(rootfile[0], 'full-path');
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw; // 坏了就原样用，后面还有后缀匹配兜底
  }
}

/** 把 OPF 里的相对 href 解析成 zip 内的路径（相对 OPF 所在目录） */
function resolveHref(opfPath: string, href: string): string {
  const clean = normalizePath(decodeURIComponent(href.split('#')[0]));
  const dir = normalizePath(opfPath).split('/').slice(0, -1).join('/');
  if (!dir) return clean;
  if (clean.startsWith(dir + '/')) return clean;
  // 处理 ../ 这类相对路径
  const segments = `${dir}/${clean}`.split('/');
  const out: string[] = [];
  for (const s of segments) {
    if (!s || s === '.') continue;
    if (s === '..') out.pop();
    else out.push(s);
  }
  return out.join('/');
}

export interface OpfInfo {
  title: string;
  /** 按 spine（阅读顺序）排好的正文文件路径 */
  hrefs: string[];
}

/**
 * 取 XML 里某一节的正文：<manifest>...</manifest>
 * 容忍命名空间前缀（<opf:manifest>），取不到就返回空串由调用方兜底。
 */
function section(xml: string, name: string): string {
  const re = new RegExp(`<(?:[\\w.-]+:)?${name}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${name}\\s*>`, 'i');
  const m = re.exec(xml);
  return m ? m[1] : '';
}

/** 包里所有像正文的文件（兜底扫描用）→ 按文件名自然排序（ch2 在 ch10 前面） */
export function listHtmlEntries(entries: EpubEntry[]): string[] {
  return entries
    .filter((e) => HTML_EXT.test(e.path) && !NON_CONTENT.test(e.path))
    .map((e) => normalizePath(e.path))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' }));
}

/** 解析 OPF：书名 + 按阅读顺序排好的正文列表 */
export function parseOpf(opf: string, opfPath: string): OpfInfo {
  const titleTag = /<(?:[\w.-]+:)?title\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?title\s*>/i.exec(opf);
  const title = titleTag ? stripTags(titleTag[1]) : '';

  const manifestXml = section(opf, 'manifest') || opf;
  const spineXml = section(opf, 'spine');

  // manifest：id → href（只关心 html/xhtml）
  const byId = new Map<string, string>();
  const htmlHrefs: string[] = [];
  for (const m of manifestXml.matchAll(/<(?:[\w.-]+:)?item\b[^>]*>/gi)) {
    const id = attr(m[0], 'id');
    const href = attr(m[0], 'href');
    const type = (attr(m[0], 'media-type') ?? '').toLowerCase();
    if (!id || !href) continue;
    byId.set(id, href);
    // properties="nav" 是目录页：只在兜底时才有价值，不该混进正文顺序
    const props = (attr(m[0], 'properties') ?? '').toLowerCase();
    const isNav = /\b(nav|toc)\b/.test(props);
    if (!isNav && (type.includes('html') || HTML_EXT.test(href))) {
      htmlHrefs.push(resolveHref(opfPath, href));
    }
  }

  // spine：阅读顺序；linear="no" 通常是封面/目录等辅助页，跳过
  const hrefs: string[] = [];
  for (const m of spineXml.matchAll(/<(?:[\w.-]+:)?itemref\b[^>]*>/gi)) {
    const idref = attr(m[0], 'idref');
    if (!idref) continue;
    if ((attr(m[0], 'linear') ?? '').toLowerCase() === 'no') continue;
    const href = byId.get(idref);
    if (href) hrefs.push(resolveHref(opfPath, href));
  }

  // 有些书的 spine 是空的（不合规但确实存在）→ 退回按清单顺序
  return { title, hrefs: hrefs.length > 0 ? hrefs : htmlHrefs };
}

/**
 * 解析整本 EPUB（纯函数：输入是「路径 + 文本」）
 * @throws 结构损坏时抛 Error，调用方把它当作"导入失败"展示
 */
export function parseEpub(entries: EpubEntry[]): EpubContent {
  const container = findEntry(entries, 'META-INF/container.xml');
  if (!container) throw new Error('EPUB 结构不完整：缺少 META-INF/container.xml');

  const opfPath = parseContainer(container.text);
  if (!opfPath) throw new Error('EPUB 结构不完整：container.xml 里没有 rootfile');

  const opfEntry =
    findEntry(entries, opfPath) ?? entries.find((e) => /\.opf$/i.test(e.path)) ?? undefined;
  if (!opfEntry) throw new Error(`EPUB 结构不完整：找不到 ${opfPath}`);

  const text = stripBom(opfEntry.text);
  const { title, hrefs: fromOpf } = parseOpf(text, opfEntry.path);

  // 目录不可信（编码不对、OPF 是残缺的、spine 和 manifest 都空）时，
  // 最后一招：直接把包里的 xhtml/html 当正文，按文件名自然排序读一遍。
  // 宁可顺序不完美，也不要一本书整体导入失败。
  const hrefs = fromOpf.length > 0 ? fromOpf : listHtmlEntries(entries);
  if (hrefs.length === 0) {
    throw new Error(
      `EPUB 里没有可读的章节（${opfEntry.path} 的 spine 与 manifest 都没有正文文件，包内也没有 xhtml/html）`,
    );
  }

  const paragraphs: EpubParagraph[] = [];
  let chapterNo = 0;

  for (const href of hrefs) {
    const entry = findEntry(entries, href);
    if (!entry) continue; // 清单里有、包里没有 → 跳过这一章，不影响整本

    const { title: heading, text } = htmlToText(stripBom(entry.text));
    const parts = splitIntoBlocks(text);
    if (parts.length === 0) continue; // 空白页（封面等）

    chapterNo += 1;
    const chapter = heading || `第 ${chapterNo} 章`;
    for (const part of parts) paragraphs.push({ text: part, chapter });
  }

  if (paragraphs.length === 0) throw new Error('EPUB 里没有可读的文字（可能全是图片）');

  return { title, paragraphs };
}

/* --------------------------- 解压（副作用） --------------------------- */

/**
 * 读出 EPUB 里所有文本类文件
 * ------------------------------------------------------------
 * 只读 xhtml / html / opf / xml / ncx —— 图片字体之类的一律不读，
 * 一本书几十张图，全读进内存纯属浪费。
 *
 * 读的是**字节**而不是 JSZip 的 `async('string')`：
 * 后者只会按 UTF-8 解，UTF-16 / GBK 的书会直接变成读不懂的乱码。
 */
export async function readEpubArchive(file: File): Promise<EpubEntry[]> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(file);

  const names = Object.keys(zip.files).filter(
    (name) => !zip.files[name].dir && TEXT_EXT.test(name),
  );

  const entries: EpubEntry[] = [];
  for (const name of names) {
    // 读字节再自己解：JSZip 的 'string' 只会按 UTF-8 解，GBK / UTF-16 的书会变乱码
    const bytes = await zip.files[name].async('uint8array');
    entries.push({ path: name, text: decodeText(bytes) });
  }
  return entries;
}
