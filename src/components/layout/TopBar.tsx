import { useEffect, useRef, useState } from 'react';
import { useThemeStore } from '../../store/useThemeStore';
import { useImportDocs } from '../../hooks/useImportDocs';
import { useUiStore } from '../../store/useUiStore';
import { useChatStore } from '../../store/useChatStore';
import type { ThemeName } from '../../types';
import Dropdown, { MenuItem } from './Dropdown';

/** 顶栏：应用名 + 全部菜单。所有数据自动存档到 records/，因此这里没有"导出"入口 */
const THEME_LABEL: Record<ThemeName, string> = {
  light: '浅色',
  dark: '夜间',
  sepia: '护眼',
};

export default function TopBar() {
  const theme = useThemeStore((s) => s.theme);
  const cycleTheme = useThemeStore((s) => s.cycleTheme);
  const importDocs = useImportDocs();

  const annSearchOpen = useUiStore((s) => s.annSearchOpen);
  const chatSearchOpen = useUiStore((s) => s.chatSearchOpen);
  const toggleAnnSearch = useUiStore((s) => s.toggleAnnSearch);
  const toggleChatSearch = useUiStore((s) => s.toggleChatSearch);
  const openRecordPicker = useUiStore((s) => s.openRecordPicker);
  const archiveOffline = useUiStore((s) => s.archiveOffline);

  const conversations = useChatStore((s) => s.conversations);
  const activeConvId = useChatStore((s) => s.activeConvId);
  const newConversation = useChatStore((s) => s.newConversation);
  const switchConversation = useChatStore((s) => s.switchConversation);
  const closeConversation = useChatStore((s) => s.closeConversation);

  const activeConv = conversations.find((c) => c.id === activeConvId) ?? null;

  const fileInputRef = useRef<HTMLInputElement>(null);

  // 待确认删除的会话 id：第一次点 × 只是"举起刀"，第二次点才真的删。
  // 不用 window.confirm 是因为它在某些嵌入环境（预览 iframe）里会被静默拦截、
  // 直接返回 false —— 表现为"按钮点了毫无反应"，而且排查时完全看不出来。
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  useEffect(() => {
    if (!pendingDeleteId) return;
    const timer = window.setTimeout(() => setPendingDeleteId(null), 3000); // 3 秒没确认就自动放下
    return () => window.clearTimeout(timer);
  }, [pendingDeleteId]);

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-line bg-surface px-4">
      <div className="flex items-center gap-3">
        <span className="text-sm font-semibold tracking-wide">AI Reading Assistant</span>
        <span className="rounded bg-surface-2 px-2 py-0.5 text-xs text-muted">
          {activeConv ? activeConv.title : '未开始对话'}
        </span>
      </div>

      <div className="flex items-center gap-1">
        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.md,.markdown,.epub,.pdf,text/plain,text/markdown,application/epub+zip,application/pdf"
          multiple
          className="hidden"
          onChange={async (e) => {
            if (e.target.files && e.target.files.length > 0) {
              await importDocs(e.target.files);
            }
            e.target.value = ''; // 清空，避免连续选同一文件时不再触发 change
          }}
        />
        <Dropdown label="导入 / 打开" title="导入原文，或打开 records/ 里存过的记录">
          <MenuItem onClick={() => fileInputRef.current?.click()}>
            原文（TXT / Markdown / EPUB / PDF）
          </MenuItem>
          <div className="my-1 border-t border-line" />
          <MenuItem
            onClick={() => openRecordPicker('text')}
            title="勾选原文，连同它的批注一起打开"
          >
            文本记录…
          </MenuItem>
          <MenuItem
            onClick={() => openRecordPicker('talk')}
            title="勾选对话，连同它涉及的原文一起打开"
          >
            对话记录…
          </MenuItem>
        </Dropdown>

        <button
          onClick={toggleAnnSearch}
          className={`rounded px-3 py-1.5 text-sm hover:bg-surface-2 ${
            annSearchOpen ? 'bg-surface-2 text-fg' : 'text-muted'
          }`}
          title="检索当前文档的标注"
        >
          检索标注
        </button>

        <button
          onClick={toggleChatSearch}
          className={`rounded px-3 py-1.5 text-sm hover:bg-surface-2 ${
            chatSearchOpen ? 'bg-surface-2 text-fg' : 'text-muted'
          }`}
          title="检索全部对话记录"
        >
          检索对话
        </button>

        <Dropdown label="会话" title="新建 / 继续 / 关闭对话（关闭只是退出界面，记录仍存档）">
          <MenuItem onClick={() => newConversation()}>新建对话</MenuItem>
          <div className="my-1 border-t border-line" />
          {conversations.length === 0 ? (
            <p className="px-3 py-2 text-xs text-muted">还没有历史会话</p>
          ) : (
            conversations.map((c) => (
              <div key={c.id} className="flex items-center">
                <MenuItem onClick={() => switchConversation(c.id)}>
                  <span className={c.id === activeConvId ? 'font-medium' : ''}>
                    {c.id === activeConvId ? '✓ ' : ''}
                    {c.title}
                  </span>
                  <span className="block text-[11px] text-muted">
                    {new Date(c.updatedAt).toLocaleString('zh-CN')} · {c.messages?.length ?? 0} 条
                  </span>
                </MenuItem>
                <button
                  onClick={() => {
                    if (pendingDeleteId !== c.id) {
                      setPendingDeleteId(c.id);
                      return;
                    }
                    setPendingDeleteId(null);
                    closeConversation(c.id);
                  }}
                  className={`mr-2 shrink-0 rounded px-1.5 text-xs ${
                    pendingDeleteId === c.id ? 'bg-accent text-accent-fg' : 'text-muted hover:text-fg'
                  }`}
                  title={
                    pendingDeleteId === c.id
                      ? `再点一次关闭「${c.title}」（只是退出界面，记录仍在 records/；3 秒后自动取消）`
                      : '关闭这条会话（只是退出界面，记录仍存档）'
                  }
                >
                  {pendingDeleteId === c.id ? '确认关闭' : '×'}
                </button>
              </div>
            ))
          )}
        </Dropdown>

        {/* 存档目录：所有内容一直自动保存在这里，不需要"导出"这一步 */}
        {archiveOffline ? (
          <span
            className="rounded border border-red-500 px-2 py-0.5 text-[11px] text-red-500"
            title="没有连上存档服务：现在改的东西只存在于内存里，关掉页面就没了。请用 npm run dev（或先 npm run build 再 npm run server）打开本应用"
          >
            ⚠ 未连接存档服务（内容不会保存）
          </span>
        ) : (
          <span
            className="px-2 text-[11px] text-muted"
            title="界面里的原文、批注、对话会即时写进项目根目录下的 records/ 文件夹；关闭标签或会话只退出界面，记录仍在里面"
          >
            自动存档 → records/
          </span>
        )}

        <button
          onClick={cycleTheme}
          className="rounded px-3 py-1.5 text-sm text-muted hover:bg-surface-2"
          title="切换窗口颜色风格"
        >
          {THEME_LABEL[theme]}
        </button>
      </div>
    </header>
  );
}
