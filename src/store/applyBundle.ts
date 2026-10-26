import type { Bundle } from '../services/bundle';
import { useAnnStore } from './useAnnStore';
import { useChatStore } from './useChatStore';
import { useDocStore } from './useDocStore';

/**
 * 阅读包回灌（导入）
 * ------------------------------------------------------------
 * 顺序不能乱：**先原文 → 再标注 → 最后会话**。
 * 标注的 anchor 指向文档的 blockId，原文没到位，标注就是悬空的。
 *
 * 冲突策略是「已存在就跳过」，不是覆盖：
 * 重复导入同一个包不该把用户后来的修改冲掉，也不该制造重复数据。
 */
export interface ImportReport {
  docs: number;
  annotations: number;
  conversation: boolean;
  /** 已存在的（同 id）被跳过 */
  skippedDocs: number;
  skippedAnnotations: number;
  /** 标注指向的原文既不在包里、也不在本地 → 只能丢弃，否则会指向空处 */
  orphanAnnotations: number;
}

export function applyBundle(bundle: Bundle): ImportReport {
  const docStore = useDocStore.getState();
  const annStore = useAnnStore.getState();

  // 1) 原文
  const existedDocIds = new Set(docStore.docs.map((d) => d.id));
  const newDocs = bundle.docs.filter((d) => !existedDocIds.has(d.id));
  if (newDocs.length > 0) {
    docStore.addDocs(newDocs); // addDocs 内部会写库
    // 必须主动切过去：addDocs 只在"当前没有激活文档"时才设 activeDocId，
    // 否则右栏还停在原来那篇上，用户会以为"导入了但什么都没发生"
    docStore.setActiveDoc(newDocs[0].id);
  }

  // 导入完成后库里"实际上有"的文档 = 原有的 + 新导入的
  const knownDocIds = new Set([
    ...docStore.docs.map((d) => d.id),
    ...newDocs.map((d) => d.id),
  ]);

  // 2) 标注：丢掉悬空的、跳过重复的
  const existedAnnIds = new Set(annStore.annotations.map((a) => a.id));
  const orphan = bundle.annotations.filter((a) => !knownDocIds.has(a.docId)).length;
  const skippedAnnotations = bundle.annotations.filter((a) => existedAnnIds.has(a.id)).length;
  const newAnns = bundle.annotations.filter(
    (a) => knownDocIds.has(a.docId) && !existedAnnIds.has(a.id),
  );
  if (newAnns.length > 0) annStore.addAnnotations(newAnns); // store 的防抖订阅会自动落库

  // 3) 会话（已存在同 id 就不覆盖，避免冲掉正在看的记录）
  let conversation = false;
  const conv = bundle.conversation;
  if (conv) {
    const chat = useChatStore.getState();
    conversation = !chat.conversations.some((c) => c.id === conv.id);
    if (conversation) chat.importConversation(conv);
  }

  return {
    docs: newDocs.length,
    annotations: newAnns.length,
    conversation,
    skippedDocs: bundle.docs.length - newDocs.length,
    skippedAnnotations,
    orphanAnnotations: orphan,
  };
}

/** 把导入结果说成人话（纯函数） */
export function describeImport(report: ImportReport): string {
  const lines = [
    `原文：新增 ${report.docs} 篇` + (report.skippedDocs ? `，跳过 ${report.skippedDocs} 篇（已存在）` : ''),
    `标注：新增 ${report.annotations} 条` +
      (report.skippedAnnotations ? `，跳过 ${report.skippedAnnotations} 条（已存在）` : '') +
      (report.orphanAnnotations ? `，丢弃 ${report.orphanAnnotations} 条（原文缺失）` : ''),
    report.conversation ? '对话：已恢复并切换到该会话' : '对话：本地已有这条会话，未覆盖',
  ];
  return `导入完成\n\n${lines.join('\n')}`;
}
