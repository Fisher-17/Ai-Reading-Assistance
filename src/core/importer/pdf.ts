import { splitIntoBlocks } from './split';

/**
 * PDF 解析（M6.2：只做**文本层**，扫描件不做 OCR）
 * ------------------------------------------------------------
 * PDF 里没有"段落"，只有一堆**带坐标的文字碎片**（pdf.js 的 `getTextContent()`）：
 * 「这几个字画在 (x, y) 这个位置，宽这么多」。所以解析就是两件事：
 *
 *   1. 把碎片按 y 排成**行**（y 是 PDF 坐标，越往上越大）；
 *   2. 把行按"空行 / 缩进 / 上一行没排满"拼回**段落**。
 *
 * ⚠️ 和 EPUB 一样：**不还原排版**（加粗、分栏、图注都不管）。
 * 排版信息在标注定位面前是负担 —— 屏幕上看到的字符必须和 `Block.text` 1:1 对应。
 * 代价与收益：两栏论文会被按行读成一栏一栏交替，但对"阅读理解辅助"场景够用。
 *
 * 📌 三类 PDF 的真实情况：
 *   - 文字版（Word/LaTeX 导出）：坐标干净，效果最好；
 *   - 影印版：根本没有文字层 → 明确报错，请用户先 OCR；
 *   - 加密版：pdf.js 抛 PasswordException → 明确报错，不白屏。
 */

/** pdf.js 抽出来的一个文字碎片（坐标沿用 PDF 约定：y 越大越靠上） */
export interface PdfTextItem {
  str: string;
  /** 左边缘 */
  x: number;
  /** 基线纵坐标 */
  y: number;
  width: number;
  height: number;
  /** pdf.js 判断「这一行到此为止」 */
  hasEOL?: boolean;
}

/** 一页的文字（pageIndex 从 0 开始） */
export interface PdfPageText {
  pageIndex: number;
  items: PdfTextItem[];
}

/** 还原出来的一行 */
export interface PdfLine {
  text: string;
  x: number;
  right: number;
  y: number;
  height: number;
}

export interface PdfParagraph {
  text: string;
  chapter: string;
}

export interface PdfContent {
  /** 书名，取自 PDF 元数据的 Title；取不到时为空串 */
  title: string;
  paragraphs: PdfParagraph[];
}

export interface PdfOptions {
  title?: string;
  /** pageIndex（0 起）→ 章节名，来自 PDF 的书签（outline） */
  chapters?: Record<number, string>;
}

/* ------------------------------ 小工具 ------------------------------ */

/** 归一化：用于比较页眉页脚是否重复（多个空格当一个） */
const norm = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** 段末标点（后面允许跟引号、括号） */
const SENTENCE_END = /(?:[。！？；…]["'”’）】》」』]*|[.!?;]["'”’)\]}]*)$/;

/** 纯页码行 */
const PAGE_NUMBER = /^(?:第\s*)?\d{1,4}\s*(?:页)?$/;

/* --------------------------- 行还原（纯函数） --------------------------- */

/** 一页的几何基准（量出来的，不是拍脑袋定的） */
export interface PageMetrics {
  /** 参考字高：抗离谱值，字高不可信时用字距反推 */
  size: number;
  /** 多大的横向空隙才算「一个空格」 */
  spaceGap: number;
  /** pdf.js 把字距误判成了空格（碎片长成 "t h i s"），需要把假空格收回去 */
  letterSpaced: boolean;
}

/**
 * 碎片是不是被 pdf.js 塞了「假空格」（"t h i s"、"i s"）
 * ------------------------------------------------------------
 * pdf.js 有个隐藏行为：相邻字的横向空隙落在 **[0.102, 0.6] 倍字号** 之间时，
 * 它认为这里该有个空格，直接把空格**塞进碎片字符串里**（`addFakeSpaces`）。
 * 这对正常排版是对的（英文词距 ≈ 0.25 倍字号），但对**加了字距**的 PDF（OCR 件、
 * 某些转换工具导出）就翻车了 —— 每个字母后面都被塞一个空格 → "t h i s i s a t e s t"。
 *
 * 注意：`getTextContent({ disableNormalization: true })` 关不掉它
 * （4.0.379 里这个开关只管 Unicode 归一化），只能自己认出来再收回。
 */
function isLetterSpacedText(s: string): boolean {
  const tokens = s.trim().split(/\s+/).filter(Boolean);
  // 只认西文单字：中文密排的碎片是"一整块"，不会被误伤
  return tokens.length >= 2 && tokens.every((t) => /^[\x21-\x7e]$/.test(t));
}

/**
 * 量一页的字高与"空格宽度"
 * ------------------------------------------------------------
 * 早先的写法是「空隙 > 0.15 个字高就补空格」，这在两类 PDF 上必然翻车：
 *
 *   - **逐字排版**（每个字母一个碎片）且字距不小：字距本身就有 2 个单位，
 *     超过阈值 → "this is a test" 被读成 **"t h i s i s a t e s t"**；
 *   - **字高不可信**（有的转换工具写出的 height 接近 0）：阈值跟着塌到 0，
 *     于是**任何**空隙都补空格，整本书碎成一串单字。
 *
 * 所以改成量这一页**真实的空隙分布**再定阈值：
 * 先看空隙是不是明显分成两簇（"字内"一簇、"词间"一簇），是就取两簇之间的**谷底**；
 * 分不出来（单簇）就退回保守值「字号的 1/5」。
 * 字号本身也留了后手：逐字排版时若字高离谱，用字宽（字宽 ≈ 半个字号）反推。
 */
export function measurePage(items: PdfTextItem[]): PageMetrics {
  const usable = items.filter((it) => typeof it.str === 'string' && it.str.length > 0);
  const median = (xs: number[]): number => (xs.length ? xs[Math.floor(xs.length / 2)] : 0);
  const sortedAsc = (xs: number[]) => [...xs].sort((a, b) => a - b);

  // 字号：取中位数字高（抗个别离谱值）。逐字排版时字宽更可信 —— 有的转换工具
  // 写出的 height 接近 0，阈值会跟着塌成 0（任何空隙都补空格），所以让字宽兜个底。
  const height = median(sortedAsc(usable.map((it) => it.height).filter((h) => h > 0))) || 10;
  const charWidths = usable.filter((it) => it.str.trim().length === 1).map((it) => it.width);
  const charLevel = usable.length >= 10 && charWidths.length / usable.length > 0.8;
  const size = charLevel ? Math.max(height, median(sortedAsc(charWidths)) * 2) : height;

  // 同一行、相邻两个碎片的横向空隙
  const sorted = [...usable].sort((a, b) => b.y - a.y || a.x - b.x);
  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const it = sorted[i];
    const rowTolerance = Math.max(prev.height, it.height, 1) * 0.5;
    if (Math.abs(prev.y - it.y) <= rowTolerance) {
      gaps.push(Math.max(0, it.x - (prev.x + prev.width)));
    }
  }

  // 整页有七成以上的"多词碎片"都被逐字加了空格 → 判定为字距被 pdf.js 误判（见上）
  const multiWord = usable.filter((it) => it.str.trim().split(/\s+/).filter(Boolean).length >= 2);
  const spacedOut = multiWord.filter((it) => isLetterSpacedText(it.str)).length;
  const letterSpaced = spacedOut >= 3 && spacedOut / multiWord.length >= 0.7;

  // 空格阈值：先给个保守值（字号的 1/5），再看空隙是不是明显分成两簇
  // （"字内"一簇、"词间"一簇）—— 是的话取两簇之间的谷底，比拍脑袋准得多。
  let spaceGap = size * 0.2;
  const candidates = sortedAsc(gaps).filter((g) => g < size * 4); // 排除分栏中缝那种大空隙
  if (candidates.length >= 6) {
    let jump = 0;
    let at = -1;
    for (let i = 1; i < candidates.length; i += 1) {
      const d = candidates[i] - candidates[i - 1];
      if (d > jump) {
        jump = d;
        at = i;
      }
    }
    const low = candidates[at - 1];
    if (at > 0 && low > 0 && jump > Math.max(0.5, low * 0.6)) {
      spaceGap = (low + candidates[at]) / 2; // 谷底
    }
  }
  return { size, spaceGap: Math.max(spaceGap, size * 0.08), letterSpaced };
}

/**
 * 文字碎片 → 行
 * ------------------------------------------------------------
 * 三个关键判据（阈值都来自 `measurePage`，随这一页的实际情况走）：
 *   - 纵向差 > 半个字高 → 换行（同一行的字 y 也可能差一点点）；
 *   - 横向空隙 > `spaceGap`（按这一页的空隙分布量出来）→ 补一个空格；
 *   - 横向空隙 > 2 个字高 → 不是空格，是**分栏中缝**，另起一行（见 `groupByColumns`）。
 *
 * 两种"空格"都采信，我们的几何判断只用来查漏补缺：
 *   - PDF 里本来就有空格字符（Word/LibreOffice 导出的书很常见）；
 *   - pdf.js 按字距塞进来的空格（正常的词距 ≈ 0.25 倍字号，它判得很准）。
 *
 * 唯一要推翻的是 `letterSpaced`：那一页的字距被 pdf.js 误判成了字间空格，
 * 碎片内部的空格要收回去，词与词的界限交给**独立的空格碎片**和我们的几何判断。
 */
export function itemsToLines(items: PdfTextItem[]): PdfLine[] {
  const usable = items.filter((it) => typeof it.str === 'string' && it.str.length > 0);
  usable.sort((a, b) => b.y - a.y || a.x - b.x); // 从上到下、从左到右

  const { size: refSize, spaceGap, letterSpaced } = measurePage(items);
  const sizeOf = (it: PdfTextItem) => Math.max(it.height || 0, refSize * 0.5);
  // 假空格被收回后，词间空隙只剩"真空格碎片"，几何判断反而会把字距当成词距 → 停用
  const gapLimit = letterSpaced ? Number.POSITIVE_INFINITY : spaceGap;

  const lines: PdfLine[] = [];
  let forceNewLine = false;

  for (const it of usable) {
    const size = sizeOf(it);
    const last = lines[lines.length - 1];
    const gap = last ? it.x - last.right : Number.POSITIVE_INFINITY;
    const farBelow = last ? Math.abs(last.y - it.y) > Math.max(last.height, size) * 0.5 : true;
    const isSpace = it.str.trim() === '';
    const startsLine = !last || farBelow || forceNewLine || gap > size * 2;

    if (startsLine) {
      if (isSpace) continue; // 空格字符不单独起一行
      lines.push({ text: textOf(it, letterSpaced), x: it.x, right: it.x + it.width, y: it.y, height: size });
    } else if (isSpace) {
      if (!/\s$/.test(last.text)) last.text += ' ';
      last.right = Math.max(last.right, it.x + it.width); // 后面的字要接着空格量空隙
    } else {
      if (gap > gapLimit && !/\s$/.test(last.text)) last.text += ' ';
      last.text += textOf(it, letterSpaced);
      last.right = Math.max(last.right, it.x + it.width);
      last.x = Math.min(last.x, it.x);
      last.height = Math.max(last.height, size);
    }
    forceNewLine = !isSpace && it.hasEOL === true;
  }

  for (const line of lines) line.text = line.text.replace(/\s+/g, ' ').trimEnd();
  return lines.filter((l) => l.text !== '');
}

/** 取碎片的文字：字距被误判时收回 pdf.js 塞进来的假空格（"t h i s" → "this"） */
function textOf(item: PdfTextItem, letterSpaced: boolean): string {
  // 只动"看起来就是逐字加空格"的碎片：万一这一页同时有排好版的标题/页眉，不会被压扁
  return letterSpaced && isLetterSpacedText(item.str) ? item.str.replace(/\s+/g, '') : item.str;
}

/**
 * 找页面「中缝」：x 轴上没有任何文字的一段
 * ------------------------------------------------------------
 * 为什么要看**覆盖**而不是看行首？双栏排版里左右两栏常常挨得很近（中缝只有几个单位），
 * 光看行首会误判。只有"确实存在一段横向空白"时才敢说这是两栏。
 * 通栏的标题/摘要（横跨整页）会被排除在外 —— 不然整页都被它铺满，永远找不到中缝。
 */
export function findGutter(lines: PdfLine[]): number | null {
  if (lines.length < 6) return null;

  const height = lines[Math.floor(lines.length / 2)].height || 10;
  const minX = Math.min(...lines.map((l) => l.x));
  const maxX = Math.max(...lines.map((l) => l.right));
  const pageWidth = maxX - minX;
  if (pageWidth <= 0) return null;

  const spans = lines
    .filter((l) => l.right - l.x < pageWidth * 0.7) // 排除通栏行
    .map((l) => [l.x, l.right] as const)
    .sort((a, b) => a[0] - b[0]);
  if (spans.length < 6) return null;

  let covered = spans[0][1];
  let widest = 0;
  let gutter = -1;
  for (const [start, end] of spans.slice(1)) {
    if (start > covered && start - covered > widest) {
      widest = start - covered;
      gutter = (covered + start) / 2;
    }
    covered = Math.max(covered, end);
  }

  // 中缝至少两个字宽，而且不能紧贴页边（那是页边距，不是分栏）
  if (gutter < 0 || widest < height * 2) return null;
  if (gutter - minX < height * 4 || maxX - gutter < height * 4) return null;
  return gutter;
}

function findStartGap(lines: PdfLine[]): number | null {
  const starts = [...new Set(lines.map((l) => Math.round(l.x)))].sort((a, b) => a - b);
  if (starts.length < 2) return null;

  const minX = Math.min(...lines.map((l) => l.x));
  const maxX = Math.max(...lines.map((l) => l.right));
  let widest = 0;
  let boundary = -1;
  for (let i = 1; i < starts.length; i += 1) {
    const gap = starts[i] - starts[i - 1];
    if (gap > widest) {
      widest = gap;
      boundary = starts[i];
    }
  }
  // 空档要占到页宽的 15% 以上才敢认（正常缩进、图注之类远达不到）
  if (widest < (maxX - minX) * 0.15) return null;
  return boundary;
}

/**
 * 一页的碎片 → 按「通栏 / 左栏 / 右栏」分成若干组（组的顺序 = 阅读顺序）
 * ------------------------------------------------------------
 * 论文常见双栏：左右两栏的行 **y 是相同的**，不拆开就会读成「左一句右一句」来回跳。
 * 拆的时候有个坑：**通栏内容**（标题、摘要、跨栏的图）不能被切开，
 * 否则会读成「所有行的左半截 + 所有行的右半截」。
 * 所以判据是「跨过中缝并且明显伸进右栏」= 通栏行，整行保留。
 */
export function groupByColumns(items: PdfTextItem[]): PdfLine[][] {
  const rough = itemsToLines(items);
  const boundary = findGutter(rough) ?? findStartGap(rough);
  if (boundary === null) return [rough];

  // 两栏都得有足够内容，否则只是"某几行缩进得远"（公式、图注、页边注），不是分栏
  const share = items.filter((it) => it.x >= boundary).length / items.length;
  if (share < 0.25 || share > 0.75) return [rough];

  const minX = Math.min(...rough.map((l) => l.x));
  const maxX = Math.max(...rough.map((l) => l.right));
  const height = rough[Math.floor(rough.length / 2)].height || 10;
  const near = (a: number, b: number) => Math.abs(a - b) <= height * 0.6;

  // 通栏行：跨过中缝、并且明显伸进右栏（只是"探出一点"的是左右两行被并到了一起）
  const fullRows = rough
    .filter((l) => l.x < boundary && l.right > boundary + (maxX - minX) * 0.25)
    .map((l) => l.y);
  const isFullRow = (y: number) => fullRows.some((ry) => near(ry, y));

  // 从上到下把页面切成「通栏段 / 双栏段」交替，逐段产出 —— 这就是真正的阅读顺序：
  // 通栏段按行读，双栏段先读左栏再读右栏，段与段之间不会被岔开。
  const groups: PdfLine[][] = [];
  let kind: 'full' | 'two' | null = null;
  let rows: number[] = [];
  const flush = () => {
    if (rows.length === 0) return;
    const inSegment = (it: PdfTextItem) => rows.some((y) => near(y, it.y));
    const segment = items.filter(inSegment);
    const left = itemsToLines(segment.filter((it) => it.x < boundary));
    const right = itemsToLines(segment.filter((it) => it.x >= boundary));
    // 两栏都成立才拆，否则说明这段其实不是双栏，整段按行读
    if (kind === 'two' && left.length >= 3 && right.length >= 3) groups.push(left, right);
    else groups.push(itemsToLines(segment));
    rows = [];
  };

  for (const y of [...new Set(rough.map((l) => Math.round(l.y)))].sort((a, b) => b - a)) {
    const rowKind: 'full' | 'two' = isFullRow(y) ? 'full' : 'two';
    if (rowKind !== kind) {
      flush();
      kind = rowKind;
    }
    rows.push(y);
  }
  flush();

  const result = groups.filter((g) => g.length > 0);
  return result.length > 0 ? result : [rough];
}

/* --------------------------- 段落还原（纯函数） --------------------------- */

/**
 * 行 → 段落
 * ------------------------------------------------------------
 * PDF 没有"空行"这个概念，只能靠三个信号判断这里该分段：
 *   1. **行距变大**（段间通常留白）；
 *   2. **下一行缩进**（中文段落首行空两格）；
 *   3. **上一行以句号结尾且没排满**（最常见的段末形态）。
 * 行尾的 `-` 是英文断词（hyphenation），拼回原词而不是留个横杠。
 */
export function linesToParagraphs(lines: PdfLine[]): string[] {
  if (lines.length === 0) return [];

  const left = Math.min(...lines.map((l) => l.x));
  const right = Math.max(...lines.map((l) => l.right));
  // 参考行高（取中位数）：字高不可信的 PDF 里，单行 height 可能是 0，
  // 那会让"行距变大"恒成立 → 每一行都被当成一段。
  const heights = lines.map((l) => l.height).filter((h) => h > 0).sort((a, b) => a - b);
  const refHeight = heights.length ? heights[Math.floor(heights.length / 2)] : 10;
  const heightOf = (line: PdfLine) => Math.max(line.height || 0, refHeight * 0.5);

  const out: string[] = [];
  let current = '';
  const flush = () => {
    if (current.trim()) out.push(current.trim());
    current = '';
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const prev = lines[i - 1];

    if (prev) {
      const h = heightOf(prev);
      const gap = prev.y - line.y; // 正数：上一行在上方
      const indented = line.x - left > h * 0.8;
      const prevNotFull = right - prev.right > h * 2.5;
      const isNewParagraph =
        gap > h * 1.6 || (SENTENCE_END.test(prev.text.trim()) && (indented || prevNotFull));

      if (isNewParagraph) {
        flush();
      } else if (/-$/.test(current) && /^[a-z]/.test(line.text)) {
        current = current.slice(0, -1); // 断词：read-ing → reading
      } else if (/[A-Za-z0-9]$/.test(current) && /^[A-Za-z0-9]/.test(line.text)) {
        current += ' '; // 西文换行处原本没有空格，补一个免得两个词粘在一起
      }
    }
    current += line.text;
  }
  flush();
  return out;
}

/* --------------------------- 页眉页脚（纯函数） --------------------------- */

/** 在 ≥3 页的页首/页尾重复出现的行 → 页眉页脚，正文里要剔除 */
export function findBoilerplate(pages: PdfLine[][]): Set<string> {
  const MIN_REPEAT = 3;
  const firsts = new Map<string, number>();
  const lasts = new Map<string, number>();
  const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);

  for (const lines of pages) {
    const first = lines[0];
    const last = lines[lines.length - 1];
    if (first) bump(firsts, norm(first.text));
    if (last && last !== first) bump(lasts, norm(last.text));
  }

  const out = new Set<string>();
  for (const [text, count] of firsts) if (count >= MIN_REPEAT) out.add(text);
  for (const [text, count] of lasts) if (count >= MIN_REPEAT) out.add(text);
  return out;
}

/* --------------------------- 整本解析（纯函数） --------------------------- */

/**
 * 把「每页的文字碎片」还原成段落
 * @throws 一页文字都没有时抛 Error，调用方当作"导入失败"展示
 */
export function parsePdf(pages: PdfPageText[], options: PdfOptions = {}): PdfContent {
  const sorted = [...pages].sort((a, b) => a.pageIndex - b.pageIndex);
  // 页眉页脚只看「按 y 排的页面顺序」，不受分栏影响
  const boilerplate = findBoilerplate(sorted.map((page) => itemsToLines(page.items)));

  const paragraphs: PdfParagraph[] = [];
  let chapter = '';

  sorted.forEach((page) => {
    // 书签目录优先；没有书签时用页码当"章节"，后面切片/消歧还能用
    const outlineTitle = options.chapters?.[page.pageIndex]?.trim();
    if (outlineTitle) chapter = outlineTitle;
    const currentChapter = chapter || `第 ${page.pageIndex + 1} 页`;

    for (const column of groupByColumns(page.items)) {
      const lines = column.filter((line) => {
        const text = norm(line.text);
        if (!text) return false;
        if (PAGE_NUMBER.test(text)) return false; // 页码单独成行
        if (boilerplate.has(text)) return false; // 页眉页脚
        return true;
      });

      for (const text of linesToParagraphs(lines)) {
        for (const part of splitIntoBlocks(text)) {
          paragraphs.push({ text: part, chapter: currentChapter });
        }
      }
    }
  });

  if (paragraphs.length === 0) {
    throw new Error('PDF 里没有可读的文字（可能是扫描件/图片版，需要先 OCR）');
  }
  return { title: options.title?.trim() ?? '', paragraphs };
}
