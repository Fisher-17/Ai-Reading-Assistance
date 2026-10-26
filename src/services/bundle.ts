import type { Annotation, Conversation, Doc, Message, SourceType } from '../types';
import { blockId } from '../core/id';
import { markdownToBlocks } from '../core/importer/md';
import { txtToBlocks } from '../core/importer/txt';
import { buildConversationMarkdown, downloadBlob } from './export';

/**
 * 阅读包（Bundle）：把「对话 + 标注 + 原文」绑成一个文件夹
 * ------------------------------------------------------------
 * 为什么是一个 zip 而不是"直接导出文件夹"？
 * 浏览器里真正能写目录的只有 File System Access API（Chrome/Edge 独享，Safari/Firefox 没有）。
 * zip 解压后就是一个文件夹，跨平台、跨浏览器都稳，也方便发给老师/同学。
 *
 * 包内结构（manifest.json 是入口，导入时先读它）：
 *
 *   阅读包-xxx/
 *     manifest.json        版本、导出时间、包含的文档清单
 *     conversation.md      给人读的对话（含"依据原文"）
 *     conversation.json    给机器读的完整会话（导入时回灌）
 *     annotations.json     全部标注（导入时回灌）
 *     docs/*.txt|md        原文（0 篇或多篇都可以）
 *
 * 设计要点：**导入必须保留原来的 docId 与 blockId**。
 * 标注靠 `${docId}#${index}` 定位，一旦重新生成 id，所有标注都会错位 —— 这也是为什么
 * 导入原文时不用新建文档的 buildDoc()，而是 rebuildDoc()。
 */

export const BUNDLE_VERSION = 1;
export const BUNDLE_APP = 'ai-reading-assistant';

export const BUNDLE_PATHS = {
  manifest: 'manifest.json',
  conversationMd: 'conversation.md',
  conversationJson: 'conversation.json',
  annotations: 'annotations.json',
  docsDir: 'docs',
};

export interface ManifestDoc {
  id: string;
  title: string;
  /** 原文在包里的相对路径，如 docs/我的文章.txt */
  file: string;
  sourceType: SourceType;
}

export interface Manifest {
  app: string;
  version: number;
  exportedAt: string;
  conversation?: { id: string; title: string };
  docs: ManifestDoc[];
  counts: { docs: number; annotations: number; messages: number };
}

/** 包里的一个文件（纯数据，方便测试） */
export interface BundleFile {
  path: string;
  content: string;
}

/** 条目：从 zip 或文件夹里读出来的东西（text 是懒加载，避免一次性吃掉内存） */
export interface BundleEntry {
  path: string;
  text: () => Promise<string>;
}

export interface Bundle {
  manifest: Manifest;
  conversation: Conversation | null;
  annotations: Annotation[];
  docs: Doc[];
}

/** 解析结果：失败时给一句人话，绝不抛异常（导入外部文件，脏数据是常态） */
export type ParseResult = { ok: true; bundle: Bundle } | { ok: false; reason: string };

/** 文件名清洗：原文标题可能带 / : * ? 这类在 Windows 上不合法的字符 */
export function safeFileName(title: string, ext: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|\r\n\t]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return `${cleaned || '未命名'}.${ext}`;
}

/** 重名处理：docs/a.txt 已存在就用 docs/a-2.txt */
function uniquePath(used: Set<string>, path: string): string {
  if (!used.has(path)) {
    used.add(path);
    return path;
  }
  const dot = path.lastIndexOf('.');
  const base = dot > 0 ? path.slice(0, dot) : path;
  const ext = dot > 0 ? path.slice(dot) : '';
  let n = 2;
  while (used.has(`${base}-${n}${ext}`)) n += 1;
  const next = `${base}-${n}${ext}`;
  used.add(next);
  return next;
}

/** 把 Doc 还原成原始文本（blocks 之间空一行，与导入时的切分规则对应） */
export function docToText(doc: Doc): string {
  return doc.blocks.map((b) => b.text).join('\n\n');
}

/** 用**原来的 id** 把文本还原成 Doc（保住 blockId，标注才不会错位） */
export function rebuildDoc(
  meta: Pick<Doc, 'id' | 'title' | 'sourceType' | 'createdAt'>,
  raw: string,
): Doc {
  const texts = meta.sourceType === 'md' ? markdownToBlocks(raw) : txtToBlocks(raw);
  return {
    ...meta,
    blocks: texts.map((text, index) => ({ id: blockId(meta.id, index), index, text })),
  };
}

/**
 * 挑一条要导出的会话（纯函数）
 * ------------------------------------------------------------
 * 为什么不能直接用"当前会话"？
 * 用户常先点「新建对话」（空会话）再导出，或者压根没有激活会话 ——
 * 这两种情况下包里就没有对话记录，导入时看起来像"对话没导进去"，
 * 但其实**导出那一刻就已经丢了**。所以这里兜底：退回最近一条有消息的会话。
 *
 * @param active 当前激活的会话（可能为 null）
 * @param liveMessages 界面上正在显示的消息（可能比会话里存的新，比如刚发完还没落库）
 * @param conversations 全部历史会话
 */
export function pickExportConversation(
  active: Conversation | null,
  liveMessages: Message[],
  conversations: Conversation[],
): Conversation | null {
  // 当前会话优先，但要并上界面上的最新消息
  if (active) {
    const merged: Conversation = {
      ...active,
      messages: liveMessages.length > 0 ? liveMessages : active.messages,
    };
    if (merged.messages.length > 0) return merged;
  }

  // 兜底：最近更新过、且有消息的那条
  const latest = conversations
    .filter((c) => (c.messages?.length ?? 0) > 0)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
  return latest ?? null;
}

/** 打包名：阅读包-<会话标题>-<日期> */
export function bundleName(title: string, now = new Date()): string {
  const d = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate(),
  ).padStart(2, '0')}`;
  return safeFileName(`阅读包-${title || '未命名会话'}-${d}`, 'zip').replace(/\.zip$/, '');
}

/**
 * 构造阅读包的全部文件（纯函数 —— 不碰浏览器，可自测）
 * @param conversation 当前会话（可为空：只导标注与原文也允许）
 * @param annotations 本次要带的标注（通常只带与这些文档相关的）
 * @param docs 原文：0 篇、1 篇或多篇
 */
export function buildBundleFiles(input: {
  conversation: Conversation | null;
  annotations: Annotation[];
  docs: Doc[];
  exportedAt?: string;
}): BundleFile[] {
  const { conversation, annotations, docs } = input;
  const exportedAt = input.exportedAt ?? new Date().toISOString();

  const files: BundleFile[] = [];
  const used = new Set<string>();

  const docMetas: ManifestDoc[] = docs.map((doc) => {
    const ext = doc.sourceType === 'md' ? 'md' : 'txt';
    const file = uniquePath(used, `${BUNDLE_PATHS.docsDir}/${safeFileName(doc.title, ext)}`);
    files.push({ path: file, content: docToText(doc) });
    return { id: doc.id, title: doc.title, file, sourceType: doc.sourceType };
  });

  const manifest: Manifest = {
    app: BUNDLE_APP,
    version: BUNDLE_VERSION,
    exportedAt,
    conversation: conversation ? { id: conversation.id, title: conversation.title } : undefined,
    docs: docMetas,
    counts: {
      docs: docs.length,
      annotations: annotations.length,
      messages: conversation?.messages.length ?? 0,
    },
  };

  files.push({ path: BUNDLE_PATHS.manifest, content: JSON.stringify(manifest, null, 2) });
  files.push({ path: BUNDLE_PATHS.annotations, content: JSON.stringify(annotations, null, 2) });
  if (conversation) {
    files.push({
      path: BUNDLE_PATHS.conversationJson,
      content: JSON.stringify(conversation, null, 2),
    });
    files.push({
      path: BUNDLE_PATHS.conversationMd,
      content: buildConversationMarkdown(conversation),
    });
  }

  return files;
}

/** 路径归一：Windows 的 \ 和"用户选了外层文件夹"带来的前缀都要容忍 */
function normalizePath(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\.\//, '');
}

/** 在一堆文件里找到最"浅"的某个文件（包可能嵌在外层文件夹里一层） */
function findFile<T extends { path: string }>(files: T[], filename: string): T | undefined {
  return files
    .filter((f) => normalizePath(f.path).split('/').pop() === filename)
    .sort((a, b) => a.path.length - b.path.length)[0];
}

/** 尽量解析 JSON，坏数据退化成 null（外部文件，必须容忍脏数据） */
function tryParse<T>(text: string): T | null {
  try {
    const value = JSON.parse(text) as T;
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

/**
 * 解析阅读包（纯函数：输入是「路径 + 文本」，不关心它来自 zip 还是文件夹）
 * ------------------------------------------------------------
 * 失败一律返回 { ok:false, reason }，调用方直接把 reason 显示给用户 ——
 * 导入的是别人给的文件，脏数据是常态，绝不能抛异常把界面搞崩。
 */
export function parseBundleContents(files: { path: string; content: string }[]): ParseResult {
  const manifestFile = findFile(files, BUNDLE_PATHS.manifest);
  if (!manifestFile) {
    return { ok: false, reason: '里面没有 manifest.json，不是阅读包' };
  }

  const manifest = tryParse<Manifest>(manifestFile.content);
  if (!manifest) return { ok: false, reason: 'manifest.json 不是合法的 JSON' };
  if (manifest.app !== BUNDLE_APP) return { ok: false, reason: '这不是本应用导出的阅读包' };
  if (typeof manifest.version !== 'number' || manifest.version > BUNDLE_VERSION) {
    return { ok: false, reason: `阅读包版本（${manifest.version}）比当前应用新，请升级后再导入` };
  }

  const byPath = new Map(files.map((f) => [normalizePath(f.path), f]));

  // 原文：按清单里的 file 找回文本；清单列了但文件缺失 → 跳过（不让它变成空文档）
  const docs: Doc[] = [];
  for (const meta of Array.isArray(manifest.docs) ? manifest.docs : []) {
    if (!meta || typeof meta.id !== 'string') continue;
    const file = byPath.get(normalizePath(meta.file ?? ''));
    if (!file) continue;
    docs.push(
      rebuildDoc(
        {
          id: meta.id,
          title: meta.title ?? meta.id,
          sourceType: meta.sourceType === 'md' ? 'md' : 'txt',
          createdAt: Date.now(),
        },
        file.content,
      ),
    );
  }

  const annFile = findFile(files, BUNDLE_PATHS.annotations);
  const annRaw = annFile ? tryParse<unknown>(annFile.content) : null;
  const annotations = (Array.isArray(annRaw) ? annRaw : []).filter(
    (a): a is Annotation =>
      !!a && typeof a.id === 'string' && typeof a.docId === 'string' && !!a.anchor,
  );

  const convFile = findFile(files, BUNDLE_PATHS.conversationJson);
  const convRaw = convFile ? tryParse<Conversation>(convFile.content) : null;
  const conversation =
    convRaw && typeof convRaw.id === 'string' && Array.isArray(convRaw.messages) ? convRaw : null;

  return { ok: true, bundle: { manifest, conversation, annotations, docs } };
}

/**
 * 异步版：只读取真正需要的文件（manifest + 清单里的原文 + 标注 + 会话），
 * conversation.md 是给人读的，导入时不用读 —— 大文件包也不会白吃内存。
 */
export async function parseBundle(entries: BundleEntry[]): Promise<ParseResult> {
  const manifestEntry = findFile(entries, BUNDLE_PATHS.manifest);
  if (!manifestEntry) {
    return { ok: false, reason: '里面没有 manifest.json，不是阅读包' };
  }
  const manifestText = await manifestEntry.text();
  const manifest = tryParse<Manifest>(manifestText);
  if (!manifest) return { ok: false, reason: 'manifest.json 不是合法的 JSON' };

  const byPath = new Map(entries.map((e) => [normalizePath(e.path), e]));
  const wanted: string[] = [
    ...(Array.isArray(manifest.docs) ? manifest.docs.map((d) => d.file ?? '') : []),
    BUNDLE_PATHS.annotations,
    BUNDLE_PATHS.conversationJson,
  ];
  // manifest 自己也要带进去，parseBundleContents 会从里面重新读一遍（它是唯一入口）
  const contents: { path: string; content: string }[] = [
    { path: manifestEntry.path, content: manifestText },
  ];

  for (const w of wanted) {
    const entry = byPath.get(normalizePath(w));
    if (!entry || entry === manifestEntry) continue;
    try {
      contents.push({ path: entry.path, content: await entry.text() });
    } catch {
      // 单个文件读不出来就跳过，不影响其余内容
    }
  }

  return parseBundleContents(contents);
}

/* ---------------- 以下为与浏览器打交道的副作用 ---------------- */

/** 打成 zip 并下载（解压后就是那个文件夹） */
export async function exportBundleZip(folderName: string, files: BundleFile[]) {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  for (const f of files) zip.file(f.path, f.content);
  const blob = await zip.generateAsync({ type: 'blob' });
  downloadBlob(`${folderName}.zip`, blob);
}

/** 从 zip 读出全部条目 */
export async function readZipEntries(file: File): Promise<BundleEntry[]> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(file);
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
  return names.map((name) => ({
    path: name,
    text: () => zip.files[name].async('string'),
  }));
}

/** 从「选择文件夹」得到的文件列表读出条目（webkitRelativePath 才是包内相对路径） */
export function readDirectoryEntries(files: File[]): BundleEntry[] {
  return files.map((file) => ({
    path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
    text: () => file.text(),
  }));
}
