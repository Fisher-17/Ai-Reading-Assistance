import type { Annotation, Conversation, Doc } from '../types';

/**
 * 一键导出（M5）
 * ------------------------------------------------------------
 * 浏览器端生成文件下载的标准做法：Blob → createObjectURL → 触发 <a download> 点击 → 释放 URL。
 * 注意最后要 revokeObjectURL，否则文件对象会一直占着内存。
 */
function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** 构造会话的 Markdown 文本（纯函数，方便写测试） */
export function buildConversationMarkdown(conv: Conversation): string {
  const lines: string[] = [`# ${conv.title}`, '', `> 模型：${conv.model}`, ''];

  for (const m of conv.messages) {
    lines.push(`## ${m.role === 'user' ? '我' : 'AI'}`, '', m.text, '');
    if (m.refs.length > 0) {
      lines.push('**依据原文：**');
      for (const ref of m.refs) lines.push(`- “${ref.snippet}”`);
      lines.push('');
    }
  }

  return lines.join('\n');
}

/** 导出当前会话为 Markdown（含 AI 的引用清单） */
export function exportConversationMarkdown(conv: Conversation | null) {
  if (!conv || conv.messages.length === 0) return false;
  download(`对话-${conv.title}.md`, buildConversationMarkdown(conv), 'text/markdown;charset=utf-8');
  return true;
}

/** 导出标注为 JSON（可用于备份或交给老师检查数据结构） */
export function exportAnnotationsJson(doc: Doc | null, annotations: Annotation[]) {
  if (!doc) return false;

  const payload = {
    doc: { id: doc.id, title: doc.title, sourceType: doc.sourceType },
    exportedAt: new Date().toISOString(),
    annotations: annotations.map((a) => ({
      id: a.id,
      author: a.author,
      color: a.color,
      note: a.note,
      blockId: a.anchor.blockId,
      start: a.anchor.start,
      end: a.anchor.end,
      quote: a.anchor.quote,
    })),
  };

  download(`标注-${doc.title}.json`, JSON.stringify(payload, null, 2), 'application/json');
  return true;
}
