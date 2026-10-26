import { create } from 'zustand';
import type { Doc } from '../types';

/**
 * 文档 Store：管理「已导入的书/文章」和「当前激活的标签卡」
 * ------------------------------------------------------------
 * 注意：M1 阶段数据只存在内存里，刷新页面会丢。
 * M5 阶段会接入 IndexedDB（Dexie）做持久化——届时只改这一层，组件不用动，
 * 这就是「把数据访问集中在 store 里」的好处。
 */
interface DocState {
  docs: Doc[];
  activeDocId: string | null;
  /** 批量加入文档；若当前没有激活文档，自动激活第一个 */
  addDocs: (docs: Doc[]) => void;
  removeDoc: (id: string) => void;
  setActiveDoc: (id: string) => void;
}

export const useDocStore = create<DocState>((set) => ({
  docs: [],
  activeDocId: null,

  addDocs: (docs) =>
    set((state) => ({
      docs: [...state.docs, ...docs],
      activeDocId: state.activeDocId ?? docs[0]?.id ?? null,
    })),

  removeDoc: (id) =>
    set((state) => {
      const docs = state.docs.filter((d) => d.id !== id);
      // 关掉的是当前激活文档时，自动切到剩下第一个（没有就置空）
      const activeDocId =
        state.activeDocId === id ? (docs[0]?.id ?? null) : state.activeDocId;
      return { docs, activeDocId };
    }),

  setActiveDoc: (id) => set({ activeDocId: id }),
}));

/** 组件外也能读写 store（导入逻辑不需要 React 上下文） */
export const getDocState = () => useDocStore.getState();
