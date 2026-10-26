import { create } from 'zustand';
import type { Annotation, ColorToken } from '../types';
import { loadColorPrefs, saveColorPrefs } from '../core/storage';
import { saveAnnotations } from '../services/db';

/**
 * 标注 Store
 * ------------------------------------------------------------
 * 存什么：Annotation 数组（只存位置 + 颜色 + 批注，绝不改原文）
 * 不存什么：原文一个字都不存 —— 这是"标注不写回原文件"的结构性保证。
 */
export const USER_COLORS: ColorToken[] = ['yellow', 'green', 'blue', 'pink', 'purple'];

/** AI 标注统一用 'ai' 这个颜色令牌，具体色值由 CSS 变量 --hl-ai 决定 */
function applyAiColorVar(color: ColorToken) {
  // 把 --hl-ai 指向某个具体色 → 所有 AI 标注瞬间变色，无需遍历修改任何数据
  document.documentElement.style.setProperty('--hl-ai', `var(--hl-${color})`);
}

interface AnnState {
  annotations: Annotation[];
  userColor: ColorToken;
  aiColor: ColorToken;
  showAnnotations: boolean;

  addAnnotations: (list: Annotation[]) => void;
  updateAnnotation: (id: string, patch: Partial<Annotation>) => void;
  removeAnnotation: (id: string) => void;
  setUserColor: (c: ColorToken) => void;
  setAiColor: (c: ColorToken) => void;
  toggleShowAnnotations: () => void;
  clearByDoc: (docId: string) => void;
  /** 恢复某文档内所有被单独隐藏的标注 */
  unhideByDoc: (docId: string) => void;
  /** 需要跳转并闪烁的标注（点气泡里的引用链接时设置，M4） */
  focusedAnnId: string | null;
  /** 每次聚焦自增：保证连续点同一个链接也能重新触发闪烁 */
  focusSeq: number;
  focusAnnotation: (id: string) => void;
  /** 启动时从数据库装载 */
  hydrateAnnotations: (list: Annotation[]) => void;
}

const prefs = loadColorPrefs();
applyAiColorVar(prefs.aiColor);

export const useAnnStore = create<AnnState>((set) => ({
  // M5：标注不再从 localStorage 读，改为启动时由 hydrateAnnotations() 从 IndexedDB 装载
  annotations: [],
  userColor: prefs.userColor,
  aiColor: prefs.aiColor,
  showAnnotations: prefs.showAnnotations,

  addAnnotations: (list) =>
    set((state) => ({ annotations: [...state.annotations, ...list] })),

  updateAnnotation: (id, patch) =>
    set((state) => ({
      annotations: state.annotations.map((a) =>
        a.id === id ? { ...a, ...patch, updatedAt: Date.now() } : a,
      ),
    })),

  removeAnnotation: (id) =>
    set((state) => ({ annotations: state.annotations.filter((a) => a.id !== id) })),

  setUserColor: (c) => set({ userColor: c }),

  setAiColor: (c) => {
    applyAiColorVar(c);
    set({ aiColor: c });
  },

  toggleShowAnnotations: () =>
    set((state) => ({ showAnnotations: !state.showAnnotations })),

  clearByDoc: (docId) =>
    set((state) => ({
      annotations: state.annotations.filter((a) => a.docId !== docId),
    })),

  unhideByDoc: (docId) =>
    set((state) => ({
      annotations: state.annotations.map((a) =>
        a.docId === docId && a.hidden ? { ...a, hidden: false } : a,
      ),
    })),

  focusedAnnId: null,
  focusSeq: 0,
  focusAnnotation: (id) =>
    set((state) => ({
      focusedAnnId: id,
      focusSeq: state.focusSeq + 1,
      // 目标若被隐藏就先显示出来，否则跳过去什么都看不到
      annotations: state.annotations.map((a) =>
        a.id === id && a.hidden ? { ...a, hidden: false } : a,
      ),
    })),

  hydrateAnnotations: (list) => set({ annotations: list }),
}));

/**
 * 自动落盘
 * ------------------------------------------------------------
 * 标注：写 IndexedDB，并做 400ms 防抖。
 *   为什么防抖？流式对话时 AI 标注可能连续落地多条，
 *   每次都全量写库会明显卡顿；"最后一次生效"完全够用。
 * 颜色偏好：仍然写 localStorage（数据量极小，同步写入更简单）。
 */
let saveTimer: number | undefined;
useAnnStore.subscribe((state) => {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    void saveAnnotations(state.annotations);
  }, 400);

  saveColorPrefs({
    userColor: state.userColor,
    aiColor: state.aiColor,
    showAnnotations: state.showAnnotations,
  });
});
