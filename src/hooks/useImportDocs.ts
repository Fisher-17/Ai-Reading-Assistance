import { useCallback } from 'react';
import { importFiles } from '../core/importer';
import { getDocState } from '../store/useDocStore';
import type { Doc } from '../types';

/**
 * 统一的「导入入口」 Hook
 * ------------------------------------------------------------
 * 顶栏按钮和右栏拖放都要用同一套导入逻辑，抽成 Hook 避免重复代码。
 * 这里直接调用 store 的 getState()，不依赖 React 渲染上下文。
 */
export function useImportDocs() {
  return useCallback(async (files: FileList | File[]): Promise<Doc[]> => {
    const docs = await importFiles(files);
    if (docs.length > 0) {
      getDocState().addDocs(docs);
    }
    return docs;
  }, []);
}
