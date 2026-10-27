import { useEffect, useRef } from 'react';
import { useThemeStore } from '../../store/useThemeStore';
import { useImportDocs } from '../../hooks/useImportDocs';
import { useUiStore } from '../../store/useUiStore';
import { useAnnStore } from '../../store/useAnnStore';
import { useChatStore } from '../../store/useChatStore';
import { useDocStore } from '../../store/useDocStore';
import {
  buildBundleFiles,
  bundleName,
  exportBundleZip,
  parseBundle,
  pickExportConversation,
  readDirectoryEntries,
  readZipEntries,
} from '../../services/bundle';
import { applyBundle } from '../../store/applyBundle';
import { describeImport } from '../../core/importReport';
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
  const zipInputRef = useRef<HTMLInputElement>(null);
  const dirInputRef = useRef<HTMLInputElement>(null);

  // 「选择文件夹」用的 webkitdirectory 不在 React 的 HTML 属性表里，
  // 只能拿到 DOM 后手动 setAttribute（TS 才不会报错）
  useEffect(() => {
    const el = dirInputRef.current;
    if (!el) return;
    el.setAttribute('webkitdirectory', '');
    el.setAttribute('directory', '');
  }, []);

  /**
   * 导入阅读包：zip 与「解压后的文件夹」共用一套处理，
   * 都先归约成 BundleEntry[]，再交给 parseBundle()。
   *
   * 只收 File[]（不收 FileList）：FileList 是活的，调用方若顺手清空了 input.value，
   * 传进来的列表会变成空的 —— 这个坑踩过一次，所以把类型收窄来防呆。
   */
  const importBundleFiles = async (files: File[]) => {
    if (files.length === 0) return;

    try {
      const entries =
        files.length === 1 && /\.zip$/i.test(files[0].name)
          ? await readZipEntries(files[0])
          : readDirectoryEntries(files);

      const result = await parseBundle(entries);
      if (!result.ok) {
        window.alert(`导入失败：${result.reason}`);
        return;
      }
      window.alert(describeImport(applyBundle(result.bundle)));
    } catch (e) {
      window.alert(`导入失败：${e instanceof Error ? e.message : String(e)}`);
    }
  };

  /** 导出阅读包：对话 + 相关标注 + 相关原文（原文 0 篇也允许） */
  const exportBundle = () => {
    // 不能只认"当前会话"：如果当前是刚新建的空会话，包里就没有对话记录了。
    // pickExportConversation 会兜底取最近一条有消息的会话。
    const conv = pickExportConversation(activeConv, messages, conversations);

    // 原文取「本次会话引用过的文档」；会话没记录时用当前打开的那一篇
    const wantedIds = conv?.docIds?.length ? conv.docIds : activeDoc ? [activeDoc.id] : [];
    const bundleDocs = wantedIds.length > 0 ? docs.filter((d) => wantedIds.includes(d.id)) : [];
    const bundleAnnotations = annotations.filter((a) => bundleDocs.some((d) => d.id === a.docId));

    const files = buildBundleFiles({
      conversation: conv,
      annotations: bundleAnnotations,
      docs: bundleDocs,
    });
    void exportBundleZip(bundleName(conv?.title ?? bundleDocs[0]?.title ?? '标注'), files);
  };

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
          accept=".txt,.md,.markdown,.epub,text/plain,text/markdown,application/epub+zip"
          multiple
          className="hidden"
          onChange={async (e) => {
            if (e.target.files && e.target.files.length > 0) {
              await importDocs(e.target.files);
            }
            e.target.value = ''; // 清空，避免连续选同一文件时不再触发 change
          }}
        />
        {/* 阅读包：zip 单文件，或解压后的整个文件夹 */}
        <input
          ref={zipInputRef}
          type="file"
          accept=".zip,application/zip"
          className="hidden"
          onChange={(e) => {
            // ⚠️ e.target.files 是"活"的 FileList：一旦把 value 清空，它也会跟着变空。
            // 必须先快照成数组，再清空 value（否则下一次选同一个文件不会再触发 change）。
            const files = Array.from(e.target.files ?? []);
            e.target.value = '';
            if (files.length > 0) void importBundleFiles(files);
          }}
        />
        <input
          ref={dirInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = '';
            if (files.length > 0) void importBundleFiles(files);
          }}
        />

        <Dropdown label="导入" title="导入原文，或导入一个阅读包">
          <MenuItem onClick={() => fileInputRef.current?.click()}>
            原文（TXT / Markdown / EPUB）
          </MenuItem>
          <MenuItem onClick={() => zipInputRef.current?.click()}>阅读包（.zip）</MenuItem>
          <MenuItem onClick={() => dirInputRef.current?.click()}>
            阅读包（已解压的文件夹）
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

        <button
          onClick={exportBundle}
          className="rounded px-3 py-1.5 text-sm hover:bg-surface-2"
          title="把「对话 + 标注 + 原文」打成一个文件夹（zip）导出"
        >
          导出阅读包
        </button>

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
