/**
 * 打开存档里的记录（对应需求 2.1 / 2.2）
 * ------------------------------------------------------------
 * 与旧的"导入阅读包"有两个根本区别：
 *
 * 1. **不再有"要不要覆盖本地"这个问题**：存档目录是唯一的家，
 *    界面只是它的一份工作副本。所以流程永远是"缺什么补什么"（同上一版合并策略），
 *    本地已有的那一字不动。
 * 2. **勾选的单位是"一条记录"，不是"一个包"**：
 *    · 勾选文本 → 回来的是这篇原文 + 它的批注（2.1）
 *    · 勾选对话 → 回来的是这条对话 + 它涉及的那些原文（含那些原文的批注）（2.2）
 *    要带上什么由 record 自己说清（`docIds`），不再靠人工打包。
 */
import { archive } from '../services/archive';
import { useAnnStore } from './useAnnStore';
import { useChatStore } from './useChatStore';
import { useDocStore } from './useDocStore';

/** 打开的结果（给弹窗底部一句话交代"到底拿回来了什么"） */
export interface OpenResult {
  texts: number;
  annotations: number;
  talks: number;
  /** 并入本地已有对话的消息条数（本地一条没删） */
  mergedMessages: number;
}

/**
 * 2.1 打开文本记录：勾选的每篇原文连同它的批注一起回到界面
 * @returns 真正"新回到界面"的数量（已经打开的那些不重复计数）
 */
export async function openTextRecords(docIds: string[]): Promise<OpenResult> {
  const openedDocIds: string[] = [];
  let texts = 0;
  let annotations = 0;

  for (const id of docIds) {
    const record = await archive.text(id);
    if (!record?.doc) continue;

    if (!useDocStore.getState().docs.some((d) => d.id === record.doc.id)) {
      useDocStore.getState().addDocs([record.doc]);
      texts += 1;
    }
    openedDocIds.push(record.doc.id);

    // 批注：同一条只留一份（id 相同就认为是同一条，不再复制）
    const known = new Set(useAnnStore.getState().annotations.map((a) => a.id));
    const fresh = record.annotations.filter((a) => a.id && !known.has(a.id));
    if (fresh.length > 0) {
      useAnnStore.getState().addAnnotations(fresh);
      annotations += fresh.length;
    }
  }

  // 至少要把第一篇推到阅读区：否则用户以为"没反应"
  if (openedDocIds.length > 0) useDocStore.getState().setActiveDoc(openedDocIds[0]);
  return { texts, annotations, talks: 0, mergedMessages: 0 };
}

/**
 * 2.2 打开对话记录：对话本体 + 它涉及的原文（这批原文按 2.1 的方式进来）
 * 多条对话时统一切到最新的一条：界面停在哪一条不该取决于勾选顺序。
 */
export async function openTalkRecords(convIds: string[]): Promise<OpenResult> {
  const involvedDocs = new Set<string>();
  let talks = 0;
  let mergedMessages = 0;
  let newest: { id: string; updatedAt: number } | null = null;

  for (const id of convIds) {
    const record = await archive.talk(id);
    if (!record?.conversation) continue;
    const conv = record.conversation;

    const chat = useChatStore.getState();
    const existed = chat.conversations.some((c) => c.id === conv.id);
    const added = chat.mergeConversation(conv); // 没有就新建；有了就只补缺的消息
    if (existed) mergedMessages += added;
    else talks += 1;

    for (const docId of conv.docIds ?? []) involvedDocs.add(docId);
    const updatedAt = conv.updatedAt ?? 0;
    if (!newest || updatedAt > newest.updatedAt) newest = { id: conv.id, updatedAt };
  }

  const docs = await openTextRecords([...involvedDocs]);

  if (newest) useChatStore.getState().switchConversation(newest.id);
  return {
    talks,
    mergedMessages,
    texts: docs.texts,
    annotations: docs.annotations,
  };
}
