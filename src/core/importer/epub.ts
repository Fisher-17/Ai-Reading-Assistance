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

/** 取标签里的某个属性：attrs('href="a" id="b"', 'href') → 'a' */
function attr(tag: string, name: string): string | undefined {
  const m = new RegExp(`${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(tag);
  return m ? m[1] : undefined;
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

/** container.xml → OPF 的相对路径 */
export function parseContainer(containerXml: string): string | null {
  const rootfile = /<rootfile\b[^>]*>/i.exec(containerXml);
  if (!rootfile) return null;
  return attr(rootfile[0], 'full-path') ?? null;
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

/** 解析 OPF：书名 + 按阅读顺序排好的正文列表 */
export function parseOpf(opf: string, opfPath: string): OpfInfo {
  const titleTag = /<dc:title\b[^>]*>([\s\S]*?)<\/dc:title>/i.exec(opf);
  const title = titleTag ? stripTags(titleTag[1]) : '';

  // manifest：id → href（只关心 html/xhtml）
  const byId = new Map<string, string>();
  const htmlHrefs: string[] = [];
  for (const m of opf.matchAll(/<item\b[^>]*>/gi)) {
    const id = attr(m[0], 'id');
    const href = attr(m[0], 'href');
    const type = (attr(m[0], 'media-type') ?? '').toLowerCase();
    if (!id || !href) continue;
    byId.set(id, href);
    if (type.includes('html') || /\.x?html?$/i.test(href)) htmlHrefs.push(resolveHref(opfPath, href));
  }

  // spine：阅读顺序；linear="no" 通常是封面/目录等辅助页，跳过
  const hrefs: string[] = [];
  for (const m of opf.matchAll(/<itemref\b[^>]*>/gi)) {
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

  const opfEntry = findEntry(entries, opfPath);
  if (!opfEntry) throw new Error(`EPUB 结构不完整：找不到 ${opfPath}`);

  const { title, hrefs } = parseOpf(opfEntry.text, opfPath);
  if (hrefs.length === 0) throw new Error('EPUB 里没有可读的章节（spine 为空）');

  const paragraphs: EpubParagraph[] = [];
  let chapterNo = 0;

  for (const href of hrefs) {
    const entry = findEntry(entries, href);
    if (!entry) continue; // 清单里有、包里没有 → 跳过这一章，不影响整本

    const { title: heading, text } = htmlToText(entry.text);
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
 */
export async function readEpubArchive(file: File): Promise<EpubEntry[]> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(file);

  const names = Object.keys(zip.files).filter(
    (name) => !zip.files[name].dir && /\.(xhtml|html?|opf|xml|ncx)$/i.test(name),
  );

  const entries: EpubEntry[] = [];
  for (const name of names) {
    entries.push({ path: name, text: await zip.files[name].async('string') });
  }
  return entries;
}
