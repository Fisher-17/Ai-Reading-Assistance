import { create } from 'zustand';
import type { Annotation, ColorToken } from '../types';
import {
  loadAnnotations,
  loadColorPrefs,
  saveAnnotations,
  saveColorPrefs,
} from '../core/storage';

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
}

const prefs = loadColorPrefs();
applyAiColorVar(prefs.aiColor);

export const useAnnStore = create<AnnState>((set) => ({
  annotations: loadAnnotations(),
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
}));

/**
 * 自动落盘：state 一变就写 localStorage
 * （Zustand 的 subscribe 会在每次 set 后触发；M5 换成 Dexie 时把这里改成防抖写入即可）
 */
useAnnStore.subscribe((state) => {
  saveAnnotations(state.annotations);
  saveColorPrefs({
    userColor: state.userColor,
    aiColor: state.aiColor,
    showAnnotations: state.showAnnotations,
  });
});
