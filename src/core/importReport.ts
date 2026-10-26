/**
 * 导入结果报告（纯函数，不碰 store，方便自测）
 * ------------------------------------------------------------
 * 为什么会话要有三种状态，而不是 true/false？
 *
 * 之前只有「导入成功 / 没导入」，结果**两种完全不同的情况长得一样**：
 *   1. 包里压根没有对话记录（导出时当前是空会话）；
 *   2. 本地已存在同 id 会话，按"不覆盖"策略跳过了。
 * 报告都写成"本地已有，未覆盖"，用户根本无法判断到底是哪种 —— 这正是这次 bug 的放大器。
 */
export type ConversationImport = 'none' | 'imported' | 'exists';

export interface ImportReport {
  docs: number;
  annotations: number;
  conversation: ConversationImport;
  /** 包里这条会话的标题（没有会话时为空串） */
  conversationTitle: string;
  /** 包里这条会话的消息条数 —— 0 就说明包里没有对话内容 */
  bundleMessages: number;
  /** 已存在（同 id）被跳过 */
  skippedDocs: number;
  skippedAnnotations: number;
  /** 指向缺失原文的标注，只能丢弃 */
  orphanAnnotations: number;
}

const withTail = (head: string, tails: string[]): string =>
  head + (tails.length > 0 ? `（${tails.join('；')}）` : '');

/** 把导入结果说成人话 */
export function describeImport(report: ImportReport): string {
  const docTails = report.skippedDocs ? [`跳过 ${report.skippedDocs} 篇已存在`] : [];
  const annTails = [
    ...(report.skippedAnnotations ? [`跳过 ${report.skippedAnnotations} 条已存在`] : []),
    ...(report.orphanAnnotations ? [`丢弃 ${report.orphanAnnotations} 条原文缺失`] : []),
  ];

  let convLine: string;
  if (report.conversation === 'none') {
    convLine = '对话：这个阅读包里没有对话记录（导出时当前是空会话，或当时没有会话）';
  } else if (report.conversation === 'imported') {
    convLine = `对话：已恢复「${report.conversationTitle}」（${report.bundleMessages} 条消息）并切换过去`;
  } else {
    convLine = `对话：本地已有同一条会话，未覆盖（已切换过去）。想用包里的覆盖，请先删除这条会话再导入`;
  }

  return [
    '导入完成',
    '',
    withTail(`原文：新增 ${report.docs} 篇`, docTails),
    withTail(`标注：新增 ${report.annotations} 条`, annTails),
    convLine,
  ].join('\n');
}
