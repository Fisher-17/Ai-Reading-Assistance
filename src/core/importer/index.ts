import type { Block, Doc, SourceType } from '../../types';
import { blockId, uid } from '../id';
import { markdownToBlocks } from './md';
import { txtToBlocks } from './txt';

export { splitIntoBlocks } from './split';

/** 从扩展名判断类型，扩展名缺失时按纯文本处理 */
function detectType(name: string): SourceType {
  const lower = name.toLowerCase();
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'md';
  if (lower.endsWith('.epub')) return 'epub';
  if (lower.endsWith('.pdf')) return 'pdf';
  return 'txt';
}

/** 把「文本数组」组装成一个 Doc（统一在这里生成 Block id，保证与 DOM 挂钩一致） */
export function buildDoc(title: string, sourceType: SourceType, texts: string[]): Doc {
  const id = uid('doc');
  const blocks: Block[] = texts.map((text, index) => ({
    id: blockId(id, index),
    index,
    text,
  }));
  return { id, title, sourceType, blocks, createdAt: Date.now() };
}

/** 单文件导入：File → Doc */
export async function importFile(file: File): Promise<Doc> {
  const type = detectType(file.name);

  // EPUB / PDF 在 M1 尚未支持（方案里列为 P2），先给出明确提示而不是静默失败
  if (type === 'epub' || type === 'pdf') {
    throw new Error(`${type.toUpperCase()} 导入将在后续版本支持（当前仅 TXT / Markdown）`);
  }

  // FileReader 用 Promise 包一层，避免回调地狱
  const raw = await file.text();
  const texts = type === 'md' ? markdownToBlocks(raw) : txtToBlocks(raw);
  return buildDoc(file.name.replace(/\.[^.]+$/, ''), type, texts);
}

/** 多文件导入：一个失败不影响其他文件 */
export async function importFiles(files: FileList | File[]): Promise<Doc[]> {
  const list = Array.from(files);
  const docs: Doc[] = [];
  const errors: string[] = [];

  for (const file of list) {
    try {
      docs.push(await importFile(file));
    } catch (e) {
      errors.push(`${file.name}：${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (errors.length > 0) {
    // M1 阶段先用 alert，后续换成统一的 Toast 组件
    window.alert(`部分文件导入失败：\n${errors.join('\n')}`);
  }
  return docs;
}
