import type { Conversation } from '../types';

/**
 * 浏览器端下载的标准做法（M5）
 * ------------------------------------------------------------
 * Blob → createObjectURL → 触发 <a download> 点击 → 释放 URL。
 * 最后一步 revokeObjectURL 千万别漏，否则文件对象会一直占着内存。
 */
export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * 构造会话的 Markdown 文本（纯函数，方便写测试）
 * ------------------------------------------------------------
 * 这份文本会作为阅读包里的 conversation.md —— 给人读的那一版；
 * 机器读的是 conversation.json（导入时用它回灌）。
 */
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
