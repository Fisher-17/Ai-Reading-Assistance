import { useRef } from 'react';
import { useThemeStore } from '../../store/useThemeStore';
import { useImportDocs } from '../../hooks/useImportDocs';
import { useUiStore } from '../../store/useUiStore';
import { useAnnStore } from '../../store/useAnnStore';
import { useChatStore } from '../../store/useChatStore';
import { useDocStore } from '../../store/useDocStore';
import { exportAnnotationsJson, exportConversationMarkdown } from '../../services/export';
import Dropdown, { MenuItem } from './Dropdown';
import type { ThemeName } from '../../types';

/** 顶栏：应用名 + 全部菜单（M5 补齐） */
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

  const conversations = useChatStore((s) => s.conversations);
  const activeConvId = useChatStore((s) => s.activeConvId);
  const newConversation = useChatStore((s) => s.newConversation);
  const switchConversation = useChatStore((s) => s.switchConversation);
  const deleteConversation = useChatStore((s) => s.deleteConversation);
  const messages = useChatStore((s) => s.messages);

  const docs = useDocStore((s) => s.docs);
  const activeDocId = useDocStore((s) => s.activeDocId);
  const annotations = useAnnStore((s) => s.annotations);

  const activeDoc = docs.find((d) => d.id === activeDocId) ?? null;
  const activeConv = conversations.find((c) => c.id === activeConvId) ?? null;

  const fileInputRef = useRef<HTMLInputElement>(null);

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
          accept=".txt,.md,.markdown,text/plain,text/markdown"
          multiple
          className="hidden"
          onChange={async (e) => {
            if (e.target.files && e.target.files.length > 0) {
              await importDocs(e.target.files);
            }
            e.target.value = ''; // 清空，避免连续选同一文件时不再触发 change
          }}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          className="rounded bg-accent px-3 py-1.5 text-sm text-accent-fg"
          title="导入 TXT / Markdown"
        >
          导入
        </button>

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

        <Dropdown label="会话" title="新建 / 继续 / 删除对话">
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
                    if (window.confirm(`删除会话「${c.title}」？`)) deleteConversation(c.id);
                  }}
                  className="mr-2 shrink-0 rounded px-1 text-xs text-muted hover:text-red-500"
                  title="删除这条会话"
                >
                  ×
                </button>
              </div>
            ))
          )}
        </Dropdown>

        <Dropdown label="导出" title="一键导出对话与标注">
          <MenuItem
            onClick={() => {
              // 导出时用「当前会话对象 + 最新消息」，保证刚发的消息也在里面
              const conv = activeConv ? { ...activeConv, messages } : null;
              if (!exportConversationMarkdown(conv)) {
                window.alert('当前会话还没有消息可导出');
              }
            }}
          >
            当前对话（Markdown）
          </MenuItem>
          <MenuItem
            onClick={() => {
              if (!exportAnnotationsJson(activeDoc, annotations.filter((a) => a.docId === activeDocId))) {
                window.alert('请先选中一个文档');
              }
            }}
          >
            当前文档标注（JSON）
          </MenuItem>
        </Dropdown>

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
