/**
 * 存档客户端：前端与 records/ 文件夹之间唯一的通道
 * ------------------------------------------------------------
 * 为什么全部走 fetch 而不是继续用 IndexedDB？
 *   存档目录要**给人看、能进 git、能发给别人**，浏览器内部的数据库做不到这一点。
 *   代价是必须有一个本地服务（dev 由 vite 插件提供，dist 由 server/index.mjs 提供）。
 *
 * 这一层只做「HTTP → Promise」，不含任何业务逻辑：
 * 判断"要不要写、写什么"是 store 的事（见 store/ 下各自的自动保存）。
 */
import type { Annotation, Conversation, Doc, DocDigest } from '../types';

/** 列表里的文本摘要（不含正文，避免一次把整库正文拉到界面上） */
export interface TextRecordMeta {
  id: string;
  title: string;
  sourceType: string;
  createdAt: number;
  updatedAt: number;
  blockCount: number;
  annotationCount: number;
}

/** 列表里的对话摘要（带 docIds：勾一条对话要顺带打开它涉及的文本） */
export interface TalkRecordMeta {
  id: string;
  title: string;
  updatedAt: number;
  messageCount: number;
  docIds: string[];
}

export interface ArchiveIndex {
  texts: TextRecordMeta[];
  talks: TalkRecordMeta[];
}

export interface ArchiveState {
  docs: Doc[];
  annotations: Annotation[];
  conversations: Conversation[];
  /** M7：通读档案（老存档目录里没有 digests/，这里会是空数组） */
  digests: DocDigest[];
}

/** 一条完整的文本记录：原文 + 它的全部批注 */
export interface TextRecord {
  doc: Doc;
  annotations: Annotation[];
  updatedAt: number;
}

export interface TalkRecord {
  conversation: Conversation;
  updatedAt: number;
}

/** 一篇原文的通读档案（一篇最多一份，id 就是 docId） */
export interface DigestRecord {
  digest: DocDigest;
  updatedAt: number;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  if (!res.ok) throw new Error(`存档服务 ${res.status}：${await res.text()}`);
  return (await res.json()) as T;
}

const post = <T>(url: string, body: unknown) =>
  request<T>(url, { method: 'POST', body: JSON.stringify(body) });

const del = <T>(url: string) => request<T>(url, { method: 'DELETE' });

export const archive = {
  /** 全量快照（启动时装载用） */
  state: () => request<ArchiveState>('/api/state'),
  /** 两列记录列表（记录弹窗用） */
  list: () => request<ArchiveIndex>('/api/records'),

  text: async (id: string) =>
    (await request<{ record: TextRecord | null }>(`/api/text?id=${encodeURIComponent(id)}`)).record,
  talk: async (id: string) =>
    (await request<{ record: TalkRecord | null }>(`/api/talk?id=${encodeURIComponent(id)}`)).record,
  digest: async (docId: string) =>
    (await request<{ record: DigestRecord | null }>(`/api/digest?id=${encodeURIComponent(docId)}`))
      .record,

  /** 保存原文（不传批注 = 文件里已有的批注原样保留） */
  saveText: (doc: Doc) => post('/api/text', { doc }),
  /** 只覆盖某篇原文的批注 */
  saveDocAnnotations: (docId: string, annotations: Annotation[]) =>
    post('/api/text-annotations', { docId, annotations }),
  saveTalk: (conversation: Conversation) => post('/api/talk', { conversation }),
  /** 保存通读档案（重跑即覆盖同一份文件） */
  saveDigest: (digest: DocDigest) => post('/api/digest', { digest }),

  deleteText: (id: string) => del(`/api/text?id=${encodeURIComponent(id)}`),
  deleteTalk: (id: string) => del(`/api/talk?id=${encodeURIComponent(id)}`),
  deleteDigest: (docId: string) => del(`/api/digest?id=${encodeURIComponent(docId)}`),
};

/** 存档写失败不能影响使用（多半是服务没起），报告出来即可 */
export function warnArchive(e: unknown) {
  const message = e instanceof Error ? e.message : String(e);
  console.warn(`[records] 存档失败（本次改动可能没写进 records/）：${message}`);
}
