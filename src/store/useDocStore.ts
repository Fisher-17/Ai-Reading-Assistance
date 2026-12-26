import { create } from 'zustand';
import type { Doc } from '../types';
import { archive, warnArchive } from '../services/archive';
import { useAnnStore } from './useAnnStore';

/**
 * 文档 Store：管理「界面上打开的原文」和「当前激活的标签卡」
 * ------------------------------------------------------------
 * 存档成了唯一的家之后，「界面」与「存档」必须当成两层来看：
 *   · addDocs      = 打开一篇原文（立刻写进 records/）
 *   · closeDoc     = 关掉标签，**存档不动**（这里是这一版踩过坑的地方：
 *                    以前「关闭」=「删掉」，关一篇就少一篇记录）
 *   · removeDoc    = 彻底删除记录（连文件一起删，只有记录列表里的「删除」会走到）
 *
 * 注意改动范围只在这一层：组件完全不知道数据存在哪儿。
 */
interface DocState {
  docs: Doc[];
  activeDocId: string | null;
  /**
   * 当前阅读位置：视口里第一个可见段落（M7.3）
   * ------------------------------------------------------------
   * 它是**最便宜的注意力信号**：用户没选文字时，正在看的那一段
   * 比第 1 段更可能是他要问的东西。用途有二：
   *   · 检索层的位置先验（buildContextBundle）
   *   · 定位消歧的兜底 hint（模型没给 blockHint 时用）
   */
  readPositionBlockId: string | null;
  addDocs: (docs: Doc[]) => void;
  /** 从界面关闭标签：**存档不动**，随时能在「文本记录」里勾回来 */
  closeDoc: (id: string) => void;
  /** 彻底删除：连 records/ 里的记录文件一起删（含它的批注，不可恢复） */
  removeDoc: (id: string) => void;
  setActiveDoc: (id: string) => void;
  /** 右栏滚动时由 ReaderPane 上报（只存段 id，不参与存档） */
  setReadPosition: (blockId: string | null) => void;
  /** 启动时从存档装载 */
  hydrateDocs: (docs: Doc[]) => void;
}

export const useDocStore = create<DocState>((set) => ({
  docs: [],
  activeDocId: null,
  readPositionBlockId: null,

  addDocs: (docs) =>
    set((state) => {
      // 自动存档：每篇原文落一个文件（它的批注在同一个文件里，导入时一起回来）
      for (const doc of docs) void archive.saveText(doc).catch(warnArchive);
      return {
        docs: [...state.docs, ...docs],
        activeDocId: state.activeDocId ?? docs[0]?.id ?? null,
      };
    }),

  closeDoc: (id) =>
    set((state) => {
      // 只把一个地方写出来：界面不再展示它。存档一行代码都不动。
      //
      // ⚠️ 这里**不能**顺手 clearByDoc() 清批注：批注的自动存档是"改过的那几篇重写",
      // 内存里一批注被清掉就会被当成"这篇没有批注了"，400ms 后把空数组写回文件 ——
      // 表面看是"关了个标签"，实际是把这篇的批注全抹了。留在内存里最安全，
      // 反正下次从记录里勾回来时会按 id 去重。
      const docs = state.docs.filter((d) => d.id !== id);
      const activeDocId =
        state.activeDocId === id ? (docs[0]?.id ?? null) : state.activeDocId;
      return { docs, activeDocId };
    }),

  removeDoc: (id) =>
    set((state) => {
      // 连带删掉它的批注：批注本来就存在"这篇原文的记录文件"里，删文件就等于一起删了
      void archive.deleteText(id).catch(warnArchive);
      useAnnStore.getState().clearByDoc(id);
      const docs = state.docs.filter((d) => d.id !== id);
      const activeDocId =
        state.activeDocId === id ? (docs[0]?.id ?? null) : state.activeDocId;
      return { docs, activeDocId };
    }),

  setActiveDoc: (id) => set({ activeDocId: id, readPositionBlockId: null }),

  // 滚动时高频调用：值不变就不写（否则每次滚动都触发一次全量订阅广播）
  setReadPosition: (blockId) =>
    set((state) => (state.readPositionBlockId === blockId ? {} : { readPositionBlockId: blockId })),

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
