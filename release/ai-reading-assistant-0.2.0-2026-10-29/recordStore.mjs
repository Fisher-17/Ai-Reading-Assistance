/**
 * 存档仓库：把「原文 + 批注 + 对话」写进项目目录下的 records/ 文件夹
 * ------------------------------------------------------------
 * 为什么不再用 IndexedDB（原来的 db.ts）？
 *   · 用户**看不见**：IndexedDB 藏在浏览器里，换浏览器/清缓存就丢，也没法和别人共享；
 *   · 用户**要的是一个能看到的文件夹**：文本、批注、对话都在项目根目录 records/ 里，
 *     可以进 git、可以直接用编辑器打开、可以直接删文件 "注销" 一条记录。
 *
 * 磁盘布局（一个 id 一个文件，**文本与它的批注必须在同一个文件里** ——
 * 需求 2.1 说"勾选文本时连批注一起回来"，分开存就得跨文件拼，容易拼漏）：
 *
 *   records/
 *     texts/<标题或id>-<hash8>.json   { kind:'text', version, updatedAt, doc, annotations[] }
 *     talks/<标题或id>-<hash8>.json   { kind:'talk', version, updatedAt, conversation }
 *     digests/<id>-<hash8>.json       { kind:'digest', version, updatedAt, digest }   ← M7 通读档案
 *
 * 文件名由 id 推导（净化后 + id 的短哈希），所以：
 *   · 同一个 id 永远落在同一个文件里（重复保存不会越存越多）；
 *   · 不同 id 不会因为非法字符撞车（末尾带哈希）。
 *
 * 这是一份纯 Node 代码：**不认识 HTTP**，所有函数都是"给一个根目录，读写文件"，
 * 因此可以直接在自测里对着临时目录跑（见 tests/archive.test.ts）。
 * HTTP 层在 server/devPlugin.mjs。
 */
import crypto from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export const ARCHIVE_DIR_NAME = 'records';
export const RECORD_VERSION = 1;

const KIND_DIR = { text: 'texts', talk: 'talks', digest: 'digests' };

/** 默认存档根目录：项目根下的 records/ */
export function defaultRoot(cwd = process.cwd()) {
  return path.join(cwd, ARCHIVE_DIR_NAME);
}

/** id → 文件名（同一个 id 永远同一个文件，不同 id 不会撞车） */
function fileName(kind, id) {
  const clean = String(id).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60) || 'record';
  const hash = crypto.createHash('sha1').update(`${kind}:${id}`).digest('hex').slice(0, 8);
  return `${clean}-${hash}.json`;
}

function fileOf(root, kind, id) {
  return path.join(root, KIND_DIR[kind], fileName(kind, id));
}

async function readRecord(root, kind, id) {
  try {
    const raw = JSON.parse(await fs.readFile(fileOf(root, kind, id), 'utf8'));
    return raw && typeof raw === 'object' ? raw : null;
  } catch {
    return null; // 没存过 / 文件坏了，都按"没有"处理
  }
}

/** 先写临时文件再改名：写到一半崩了也不会留下半个坏 json */
async function writeRecord(root, kind, id, record) {
  const dir = path.join(root, KIND_DIR[kind]);
  await fs.mkdir(dir, { recursive: true });
  const file = fileOf(root, kind, id);
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(record, null, 2)}\n`, 'utf8');
  await fs.rename(tmp, file);
}

async function removeRecord(root, kind, id) {
  try {
    await fs.unlink(fileOf(root, kind, id));
    return true;
  } catch {
    return false;
  }
}

async function listFiles(dir) {
  try {
    return (await fs.readdir(dir)).filter((n) => n.endsWith('.json'));
  } catch {
    return []; // 目录还不存在 = 一条记录也没有
  }
}

/**
 * 扫描全库（目录就是索引，不需要额外的 index.json —— 少一个需要维护一致性的东西）
 * 坏文件跳过并告警：手工编辑过的文件很可能语法坏掉，不能因为一条脏数据就让整个库打不开。
 */
async function scan(root, kind) {
  const out = [];
  for (const name of await listFiles(path.join(root, KIND_DIR[kind]))) {
    let raw = null;
    try {
      raw = JSON.parse(await fs.readFile(path.join(root, KIND_DIR[kind], name), 'utf8'));
    } catch (e) {
      console.warn(`[records] 跳过读坏的文件：${name}（${e.message}）`);
      continue;
    }

    if (kind === 'text') {
      const doc = raw?.doc;
      if (!doc || typeof doc.id !== 'string' || !Array.isArray(doc.blocks)) {
        console.warn(`[records] 跳过不像文本记录的文件：${name}`);
        continue;
      }
      out.push({
        id: doc.id,
        updatedAt: raw.updatedAt ?? 0,
        doc,
        annotations: Array.isArray(raw.annotations) ? raw.annotations : [],
      });
      continue;
    }

    if (kind === 'digest') {
      const digest = raw?.digest;
      if (!digest || typeof digest.docId !== 'string') {
        console.warn(`[records] 跳过不像通读档案的文件：${name}`);
        continue;
      }
      out.push({ id: digest.docId, updatedAt: raw.updatedAt ?? 0, digest });
      continue;
    }

    const conversation = raw?.conversation;
    if (!conversation || typeof conversation.id !== 'string' || !Array.isArray(conversation.messages)) {
      console.warn(`[records] 跳过不像对话记录的文件：${name}`);
      continue;
    }
    out.push({ id: conversation.id, updatedAt: raw.updatedAt ?? 0, conversation });
  }
  return out;
}

const byUpdatedDesc = (a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0);

/** 文本记录的摘要（给"文本记录列表"用，不返回正文，避免一次拉太多） */
function textMeta(rec) {
  return {
    id: rec.doc.id,
    title: rec.doc.title,
    sourceType: rec.doc.sourceType,
    createdAt: rec.doc.createdAt ?? 0,
    updatedAt: rec.updatedAt,
    blockCount: rec.doc.blocks.length,
    annotationCount: rec.annotations.length,
  };
}

/** 对话记录的摘要（带上它涉及的文本 id —— 需求 2.2 要顺带把那些文本打开） */
function talkMeta(rec) {
  return {
    id: rec.conversation.id,
    title: rec.conversation.title,
    updatedAt: rec.updatedAt,
    messageCount: rec.conversation.messages.length,
    docIds: Array.isArray(rec.conversation.docIds) ? rec.conversation.docIds : [],
  };
}

/** 启动时一次性全量读入（顺序无关：各自 hydrate） */
export async function readState(root) {
  const texts = await scan(root, 'text');
  const talks = await scan(root, 'talk');
  const digests = await scan(root, 'digest');
  return {
    docs: texts.map((t) => t.doc),
    annotations: texts.flatMap((t) => t.annotations),
    conversations: talks.sort(byUpdatedDesc).map((t) => t.conversation),
    // M7：通读档案。老存档目录里没有 digests/，这里自然是空数组
    digests: digests.map((d) => d.digest),
  };
}

/** 记录列表（两列：文本、对话） */
export async function listRecords(root) {
  const texts = await scan(root, 'text');
  const talks = await scan(root, 'talk');
  return {
    texts: texts.map(textMeta).sort(byUpdatedDesc),
    talks: talks.map(talkMeta).sort(byUpdatedDesc),
  };
}

export async function readText(root, id) {
  const raw = await readRecord(root, 'text', id);
  if (!raw?.doc || typeof raw.doc.id !== 'string') return null;
  return {
    doc: raw.doc,
    annotations: Array.isArray(raw.annotations) ? raw.annotations : [],
    updatedAt: raw.updatedAt ?? 0,
  };
}

export async function readTalk(root, id) {
  const raw = await readRecord(root, 'talk', id);
  if (!raw?.conversation || typeof raw.conversation.id !== 'string') return null;
  return { conversation: raw.conversation, updatedAt: raw.updatedAt ?? 0 };
}

/** 读一篇原文的通读档案（id 就是 docId，一篇原文最多一份档案） */
export async function readDigest(root, docId) {
  const raw = await readRecord(root, 'digest', docId);
  if (!raw?.digest || typeof raw.digest.docId !== 'string') return null;
  return { digest: raw.digest, updatedAt: raw.updatedAt ?? 0 };
}

/**
 * 写一条文本记录
 * @param annotations 给 null 表示"只更新原文，批注保留文件里现有的"
 *                    （import 原文时批注还没产生，但同一个文件里已有的批注不能被冲掉）
 */
/**
 * 写操作串行队列
 * ------------------------------------------------------------
 * 为什么必须串行：并发并不是"理论可能"。实际发生过的情形是 ——
 * 「打开记录」触发的保存还在写盘（mkdir → 写临时文件 → 改名，中间挂了好几个 await），
 * 用户紧接着点了「彻底删除」；结果删除先完成，那个还没落盘的保存**后一步把文件又写了回来**，
 * 记录当场"复活"。
 *
 * 把所有写/删除串到一条队列上，落盘顺序就永远等于调用顺序，不需要调用方去赌时序。
 */
let lastWrite = Promise.resolve();
function queued(task) {
  const run = lastWrite.then(task, task); // 前一次失败也要继续，不能卡死整条队列
  lastWrite = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export const writeText = (root, doc, annotations = null) =>
  queued(async () => {
    const existing = await readRecord(root, 'text', doc.id);
    await writeRecord(root, 'text', doc.id, {
      kind: 'text',
      version: RECORD_VERSION,
      updatedAt: Date.now(),
      doc,
      annotations: annotations ?? existing?.annotations ?? [],
    });
  });

export const writeDocAnnotations = (root, docId, annotations) =>
  queued(async () => {
    const existing = await readRecord(root, 'text', docId);
    if (!existing?.doc) return false; // 原文都没存过，批注无处依附
    await writeRecord(root, 'text', docId, {
      kind: 'text',
      version: RECORD_VERSION,
      updatedAt: Date.now(),
      doc: existing.doc,
      annotations,
    });
    return true;
  });

export const writeTalk = (root, conversation) =>
  queued(() =>
    writeRecord(root, 'talk', conversation.id, {
      kind: 'talk',
      version: RECORD_VERSION,
      updatedAt: Date.now(),
      conversation,
    }),
  );

/**
 * 写一篇原文的通读档案
 * 一条档案一个文件，文件名由 docId 推导 —— 重跑通读就是覆盖同一份，不会越存越多。
 */
export const writeDigest = (root, digest) =>
  queued(() =>
    writeRecord(root, 'digest', digest.docId, {
      kind: 'digest',
      version: RECORD_VERSION,
      updatedAt: Date.now(),
      digest,
    }),
  );

export const removeText = (root, id) =>
  queued(async () => {
    const removed = await removeRecord(root, 'text', id);
    // 原文没了，档案就是孤儿：一起删，别在 digests/ 里留垃圾
    await removeRecord(root, 'digest', id);
    return removed;
  });
export const removeTalk = (root, id) => queued(() => removeRecord(root, 'talk', id));
export const removeDigest = (root, id) => queued(() => removeRecord(root, 'digest', id));
