import { useMemo, useState } from 'react';
import { useChatStore } from '../../store/useChatStore';

/**
 * 检索对话面板（M5）
 * ------------------------------------------------------------
 * 需求 4.4「检索对话」：跨全部历史会话搜索消息正文，
 * 命中结果可直接跳到对应会话（switchConversation）。
 */
export default function ChatSearch() {
  const conversations = useChatStore((s) => s.conversations);
  const switchConversation = useChatStore((s) => s.switchConversation);
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return [];

    const out: { convId: string; convTitle: string; role: string; text: string }[] = [];
    for (const conv of conversations) {
      for (const m of conv.messages ?? []) {
        if (m.text.toLowerCase().includes(keyword)) {
          out.push({ convId: conv.id, convTitle: conv.title, role: m.role, text: m.text });
        }
      }
    }
    return out.slice(0, 30);
  }, [conversations, query]);

  return (
    <div className="max-h-52 shrink-0 overflow-auto border-b border-line bg-surface px-3 py-2">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="检索全部对话记录…"
        className="mb-2 w-full rounded border border-line bg-bg px-2 py-1 text-xs outline-none focus:border-accent"
      />

      {query.trim() && results.length === 0 && (
        <p className="py-2 text-center text-xs text-muted">没有找到相关对话</p>
      )}

      <ul className="space-y-1">
        {results.map((r, i) => (
          <li key={`${r.convId}-${i}`}>
            <button
              onClick={() => switchConversation(r.convId)}
              className="w-full rounded px-1 py-1 text-left hover:bg-surface-2"
              title="打开这条消息所在的会话"
            >
              <span className="block text-[11px] text-muted">
                {r.convTitle} · {r.role === 'user' ? '我' : 'AI'}
              </span>
              <span className="line-clamp-2 text-xs">{highlight(r.text, query)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 把命中关键词用 <mark> 标出来，方便一眼看到匹配位置 */
function highlight(text: string, keyword: string) {
  const at = text.toLowerCase().indexOf(keyword.trim().toLowerCase());
  if (at < 0 || !keyword.trim()) return text;
  const end = at + keyword.trim().length;
  return (
    <>
      {text.slice(Math.max(0, at - 10), at)}
      <mark className="hl hl-yellow">{text.slice(at, end)}</mark>
      {text.slice(end, end + 40)}
    </>
  );
}
