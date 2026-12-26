/**
 * PDF 读取（副作用：只有这里碰 pdf.js）
 * ------------------------------------------------------------
 * 和 EPUB 一样的分工：`pdf.ts` 里的排版还原是**纯函数**（能自测），
 * 这个文件只负责「File → 每页的文字碎片」，依赖 pdf.js、worker、FileReader 这些副作用。
 *
 * 三个真实的坑：
 *   1. **worker 必须显式指定**：pdf.js 默认会去同源下找 `pdf.worker.min.mjs`，
 *      不指定 `workerSrc` 在打包后经常 404（页面没报错，但解析卡住不动）；
 *   2. **加密 PDF**：抛 PasswordException，要说人话而不是"解析失败"；
 *   3. **扫描件**：文字层是空的，一页都抽不出字 → 提示先 OCR。
 */
import type { PdfPageText, PdfTextItem } from './pdf';

export interface PdfSource {
  /** PDF 元数据里的 Title（可能是空的，调用方会退回文件名） */
  title: string;
  pages: PdfPageText[];
  /** pageIndex（0 起）→ 章节名，来自 PDF 的书签（outline） */
  chapters: Record<number, string>;
}

/** 转换工具留下的假书名："Microsoft Word - 报告.doc" 之类，不如没有 */
const JUNK_TITLE = /^Microsoft Word - |\.(docx?|pptx?|xlsx?|pdf)$/i;

export async function readPdfFile(
  file: File,
  onProgress?: (done: number, total: number) => void,
): Promise<PdfSource> {
  const pdfjs = await import('pdfjs-dist');
  // ?url 是 Vite 的语法：把这个文件变成一个最终可访问的 URL
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await openDocument(pdfjs, data);

  try {
    const title = await readTitle(doc);
    const chapters = await readChapters(doc);
    const pages = await readPages(doc, onProgress);
    return { title, chapters, pages };
  } finally {
    await doc.destroy().catch(() => undefined);
  }
}

/* ------------------------------ 各步骤 ------------------------------ */

type PdfJs = typeof import('pdfjs-dist');
type PdfDoc = Awaited<ReturnType<PdfJs['getDocument']>['promise']>;

async function openDocument(pdfjs: PdfJs, data: Uint8Array): Promise<PdfDoc> {
  try {
    // isEvalSupported=false：不 eval 字体代码，安全一点（排版本来也不还原）
    return await pdfjs.getDocument({ data, isEvalSupported: false, disableFontFace: true }).promise;
  } catch (e) {
    if (isPasswordError(e)) throw new Error('这个 PDF 设了密码，读不了（请先在别处解密）');
    if (isInvalidPdf(e)) throw new Error('这不是有效的 PDF 文件（可能已损坏）');
    throw new Error(`PDF 解析失败：${e instanceof Error ? e.message : String(e)}`);
  }
}

function isPasswordError(e: unknown): boolean {
  const name = (e as { name?: string } | null)?.name ?? '';
  return name === 'PasswordException' || /password/i.test(e instanceof Error ? e.message : '');
}

function isInvalidPdf(e: unknown): boolean {
  const name = (e as { name?: string } | null)?.name ?? '';
  return name === 'InvalidPDFException' || name === 'MissingPDFException';
}

async function readTitle(doc: PdfDoc): Promise<string> {
  try {
    const meta = await doc.getMetadata();
    const info = (meta as { info?: { Title?: unknown } }).info;
    const title = typeof info?.Title === 'string' ? info.Title.trim() : '';
    return JUNK_TITLE.test(title) ? '' : title;
  } catch {
    return '';
  }
}

/** 书签目录 → 页码 → 章节名（解析不出就算了，不拖累正文） */
async function readChapters(doc: PdfDoc): Promise<Record<number, string>> {
  const chapters: Record<number, string> = {};
  try {
    const outline = await doc.getOutline();
    if (!outline) return chapters;

    const walk = async (items: unknown[]): Promise<void> => {
      for (const raw of items) {
        const item = raw as { title?: string; dest?: unknown; items?: unknown[] };
        const title = (item.title ?? '').trim();
        const pageIndex = await resolvePageIndex(doc, item.dest);
        if (title && pageIndex >= 0 && !chapters[pageIndex]) chapters[pageIndex] = title;
        if (item.items?.length) await walk(item.items);
      }
    };
    await walk(outline);
  } catch {
    // 目录是锦上添花，失败就当没有
  }
  return chapters;
}

async function resolvePageIndex(doc: PdfDoc, dest: unknown): Promise<number> {
  try {
    const target = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
    if (Array.isArray(target) && target[0]) return await doc.getPageIndex(target[0]);
  } catch {
    // 忽略
  }
  return -1;
}

/** 逐页抽文字层：坐标 + 宽高就是排版还原的全部依据 */
async function readPages(
  doc: PdfDoc,
  onProgress?: (done: number, total: number) => void,
): Promise<PdfPageText[]> {
  const pages: PdfPageText[] = [];
  for (let n = 1; n <= doc.numPages; n += 1) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();

    const items: PdfTextItem[] = [];
    for (const raw of content.items) {
      const item = raw as {
        str?: string;
        transform?: number[];
        width?: number;
        height?: number;
        hasEOL?: boolean;
      };
      if (!item.str) continue; // 非文字条目（MarkedContent 等）
      const t = item.transform ?? [1, 0, 0, 1, 0, 0];
      items.push({
        str: item.str,
        x: t[4] ?? 0,
        y: t[5] ?? 0,
        width: item.width ?? 0,
        height: item.height ?? 0,
        hasEOL: item.hasEOL === true,
      });
    }

    pages.push({ pageIndex: n - 1, items });
    page.cleanup();
    onProgress?.(n, doc.numPages);
  }
  return pages;
}
