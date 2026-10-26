import type { Bundle } from '../services/bundle';
import type { ConversationImport, ImportReport } from '../core/importReport';
import { useAnnStore } from './useAnnStore';
import { useChatStore } from './useChatStore';
import { useDocStore } from './useDocStore';

// 报告的类型与文案都在 core/importReport.ts（纯函数），这里只负责填充数据
export type { ImportReport };

/**
 * 阅读包回灌（导入）
 * ------------------------------------------------------------
 * 顺序不能乱：**先原文 → 再标注 → 最后会话**。
 * 标注的 anchor 指向文档的 blockId，原文没到位，标注就是悬空的。
 *
 * 冲突策略是「已存在就跳过」，不是覆盖：
 * 重复导入同一个包不该把用户后来的修改冲掉，也不该制造重复数据。
 */
/** 导入结果：字段定义与文案都在 core/importReport.ts */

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

  // 3) 会话：区分「包里没有 / 已导入 / 本地已存在」
  //    已存在时虽然不覆盖数据，但**一定要切过去** —— 否则用户看不到任何变化，
  //    就会以为"对话没导进来"（这次 bug 的放大器）
  let conversation: ConversationImport = 'none';
  const conv = bundle.conversation;
  if (conv) {
    const chat = useChatStore.getState();
    if (chat.conversations.some((c) => c.id === conv.id)) {
      conversation = 'exists';
      chat.switchConversation(conv.id);
    } else {
      chat.importConversation(conv);
      conversation = 'imported';
    }
  }

  return {
    docs: newDocs.length,
    annotations: newAnns.length,
    conversation,
    conversationTitle: conv?.title ?? '',
    bundleMessages: conv?.messages.length ?? 0,
    skippedDocs: bundle.docs.length - newDocs.length,
    skippedAnnotations,
    orphanAnnotations: orphan,
  };
}


