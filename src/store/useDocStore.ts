import { create } from 'zustand';
import type { Doc } from '../types';
import { deleteDoc, saveDoc } from '../services/db';

/**
 * 文档 Store：管理「已导入的书/文章」和「当前激活的标签卡」
 * ------------------------------------------------------------
 * M5：改为 IndexedDB 持久化 —— 导入即写库、删除即删库，刷新页面不再丢文档。
 * 注意改动范围只在这一层：组件完全不知道数据存在哪儿。
 */
interface DocState {
  docs: Doc[];
  activeDocId: string | null;
  addDocs: (docs: Doc[]) => void;
  removeDoc: (id: string) => void;
  setActiveDoc: (id: string) => void;
  /** 启动时从数据库装载 */
  hydrateDocs: (docs: Doc[]) => void;
}

export const useDocStore = create<DocState>((set) => ({
  docs: [],
  activeDocId: null,

  addDocs: (docs) =>
    set((state) => {
      // 持久化：保存失败不能影响界面，所以不 await（错误在 db 层已记录）
      for (const doc of docs) void saveDoc(doc);
      return {
        docs: [...state.docs, ...docs],
        activeDocId: state.activeDocId ?? docs[0]?.id ?? null,
      };
    }),

  removeDoc: (id) =>
    set((state) => {
      void deleteDoc(id); // 连带删除该文档的标注
      const docs = state.docs.filter((d) => d.id !== id);
      const activeDocId =
        state.activeDocId === id ? (docs[0]?.id ?? null) : state.activeDocId;
      return { docs, activeDocId };
    }),

  setActiveDoc: (id) => set({ activeDocId: id }),

  // 装载时用"覆盖"而不是"追加"，避免重复；
  // 首次装载时自动激活第一篇文档
  hydrateDocs: (docs) =>
    set((state) => ({
      docs,
      activeDocId: state.activeDocId ?? docs[0]?.id ?? null,
    })),
}));

/** 组件外也能读写 store（导入逻辑不需要 React 上下文） */
export const getDocState = () => useDocStore.getState();
