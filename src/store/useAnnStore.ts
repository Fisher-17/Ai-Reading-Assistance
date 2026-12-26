import { create } from 'zustand';
import type { Annotation, ColorToken } from '../types';
import { loadColorPrefs, saveColorPrefs } from '../core/storage';
import { archive, warnArchive } from '../services/archive';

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
 * 自动存档
 * ------------------------------------------------------------
 * 批注写在"它所属原文的记录文件"里，所以这里不能像以前那样"全量覆盖一张表"，
 * 而是**只重写被改动过的那几篇**（改一条批注就重写整库，文件多了会明显卡）。
 *
 * 400ms 防抖：流式对话时 AI 批注可能连续落地好几条，一次写完即可。
 * 颜色偏好仍然放 localStorage（数据量极小，同步写更简单）。
 */
let saveTimer: number | undefined;
let touched = new Set<string>();
let previous = useAnnStore.getState().annotations;

/** 找出这一次改动涉及哪几篇原文（新增/删除/改动都算） */
function collectTouchedDocIds(next: Annotation[], before: Annotation[]): Set<string> {
  const ids = new Set<string>();
  const beforeById = new Map(before.map((a) => [a.id, a]));
  for (const a of next) {
    const old = beforeById.get(a.id);
    if (old !== a) ids.add(a.docId); // 引用变了 = 改过（或新增）
    if (old && old.docId !== a.docId) ids.add(old.docId); // 换了宿主
  }
  const nextIds = new Set(next.map((a) => a.id));
  for (const a of before) if (!nextIds.has(a.id)) ids.add(a.docId); // 删掉的
  return ids;
}

useAnnStore.subscribe((state) => {
  saveColorPrefs({
    userColor: state.userColor,
    aiColor: state.aiColor,
    showAnnotations: state.showAnnotations,
  });

  if (state.annotations === previous) return; // 只关心批注本身的变化
  touched = new Set([...touched, ...collectTouchedDocIds(state.annotations, previous)]);
  previous = state.annotations;

  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    const docIds = [...touched];
    touched.clear();
    for (const docId of docIds) {
      void archive
        .saveDocAnnotations(
          docId,
          useAnnStore.getState().annotations.filter((a) => a.docId === docId),
        )
        .catch(warnArchive);
    }
  }, 400);
});
