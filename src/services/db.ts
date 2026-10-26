import Dexie, { type Table } from 'dexie';
import type { Annotation, Conversation, Doc } from '../types';

/**
 * 本地数据库（M5）
 * ------------------------------------------------------------
 * 为什么从 localStorage 换成 IndexedDB？
 * 1. 容量：localStorage 只有 5MB，原文 + 标注 + 会话很容易撑爆；
 * 2. 结构：IndexedDB 是真正的数据库，有索引，能按 docId 查标注，不用每次全量解析 JSON；
 * 3. 性能：全量读写 JSON 在文档变多时会明显卡顿。
 *
 * Dexie 是 IndexedDB 的薄封装：把回调式 API 变成 Promise/async-await，
 * 学习成本几乎为零，但保留了 IndexedDB 的全部能力（离线、容量大、无需后端）。
 *
 * 三张表：
 *   docs         原文（导入后长期保存，刷新不丢）
 *   annotations  标注（author 区分用户/AI）
 *   conversations 会话（含消息数组）
 *
 * 注意：主题、AI 配置这类「小且简单」的设置仍然留在 localStorage（见 core/storage.ts），
 * 这是有意为之 —— 不是所有东西都该塞进数据库。
 */
export class AraDB extends Dexie {
  docs!: Table<Doc, string>;
  annotations!: Table<Annotation, string>;
  conversations!: Table<Conversation, string>;

  constructor() {
    super('ara-db');
    this.version(1).stores({
      docs: 'id, title, createdAt',
      // [docId+author] 是复合索引：可以按「某文档 + 某作者」快速取标注
      annotations: 'id, docId, author, [docId+author], createdAt',
      conversations: 'id, updatedAt, title',
    });
  }
}

export const db = new AraDB();

/** 启动时一次性载入（顺序：文档 → 标注 → 会话） */
export async function loadAll() {
  const [docs, annotations, conversations] = await Promise.all([
    db.docs.toArray(),
    db.annotations.toArray(),
    db.conversations.orderBy('updatedAt').reverse().toArray(),
  ]);
  return { docs, annotations, conversations };
}

/**
 * 保存文档（导入时调用）
 * 用 put 而不是 add：重复导入同一文件时覆盖，不会抛"主键冲突"
 */
export const saveDoc = (doc: Doc) => db.docs.put(doc);

/** 删除文档：连带删掉它的标注，避免留下孤儿数据 */
export async function deleteDoc(docId: string) {
  await db.transaction('rw', db.docs, db.annotations, async () => {
    await db.docs.delete(docId);
    await db.annotations.where('docId').equals(docId).delete();
  });
}

/**
 * 全量覆盖式保存标注
 * ------------------------------------------------------------
 * 采用「先清空再批量写入」而不是逐条 diff：
 * 标注数量在几千条以内时，这个方案最简单也最不容易出错（不会出现脏数据残留）。
 * 真实产品里可以改成按 id 增量 upsert + 删除差集。
 */
export async function saveAnnotations(list: Annotation[]) {
  await db.transaction('rw', db.annotations, async () => {
    await db.annotations.clear();
    if (list.length > 0) await db.annotations.bulkPut(list);
  });
}

export const saveConversation = (conv: Conversation) => db.conversations.put(conv);
export const deleteConversation = (id: string) => db.conversations.delete(id);
