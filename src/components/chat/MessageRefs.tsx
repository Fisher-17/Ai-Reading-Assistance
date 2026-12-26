import { useMemo, useState } from 'react';
import type { Ref } from '../../types';
import { useAnnStore } from '../../store/useAnnStore';

/**
 * 气泡底部的「标注列表菜单」
 * ------------------------------------------------------------
 * AI 气泡：列出这条回答的原文引用（M7.3 起即 citations 落地成的高亮，正文里 [n] 可点）；
 * 我（用户）气泡：列出这次输入**添加进来**的标注（拖进输入框的，或选区正好命中的已有标注）。
 *
 * 三个细节：
 * 1. 列表可折叠 —— 引用多了会把气泡撑得很长，默认展开但可一键收起；
 * 2. 每一行都去标注库里反查颜色与批注，所以看到的高亮色和右栏原文里的一致；
 * 3. 标注被删了（反查不到）就置灰并禁用，绝不跳到一个不存在的位置。
 */
interface MessageRefsProps {
  refs: Ref[];
  /** 用户气泡的底色是主题色，分隔线/悬停色要跟着换 */
  isUser: boolean;
  onJump?: (ref: Ref) => void;
}

export default function MessageRefs({ refs, isUser, onJump }: MessageRefsProps) {
  const annotations = useAnnStore((s) => s.annotations);
  const [open, setOpen] = useState(true);

  const items = useMemo(
    () =>
      refs.map((ref) => ({
        ref,
        ann: ref.annotationId ? annotations.find((a) => a.id === ref.annotationId) : undefined,
      })),
    [refs, annotations],
  );

  if (items.length === 0) return null;

  return (
    <div className={`mt-2 border-t pt-1.5 ${isUser ? 'border-accent-fg/30' : 'border-line'}`}>
      <button
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-1 text-[11px] opacity-80 hover:opacity-100 ${
          isUser ? 'text-accent-fg' : 'text-muted'
        }`}
        title={open ? '收起标注列表' : '展开标注列表'}
      >
        <span className="inline-block w-2.5">{open ? '▾' : '▸'}</span>
        {isUser ? '我添加的标注' : '原文引用'} · {items.length} 条
      </button>

      {open && (
        <ul className="mt-1 space-y-0.5">
          {items.map(({ ref, ann }, i) => (
            <li key={ref.annotationId ?? `${ref.blockId}-${i}`}>
              <button
                onClick={() => onJump?.(ref)}
                disabled={!ann}
                title={ann ? ann.note || '跳转到原文中的这处标注' : '这条标注已被删除'}
                className={`flex w-full items-start gap-1.5 rounded px-1 py-0.5 text-left text-[11px] leading-4 ${
                  isUser ? 'hover:bg-accent-fg/15' : 'hover:bg-surface'
                } ${ann ? '' : 'cursor-not-allowed opacity-50'}`}
              >
                <span
                  className={`mt-[3px] h-2.5 w-2.5 shrink-0 rounded-sm ${ann ? `hl hl-${ann.color}` : 'bg-muted'}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2">“{ref.snippet}”</span>
                  {ann?.note && <span className="block opacity-70">批注：{ann.note}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
