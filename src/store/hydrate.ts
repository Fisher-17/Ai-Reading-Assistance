import { loadAll } from '../services/db';
import { useAnnStore } from './useAnnStore';
import { useChatStore } from './useChatStore';
import { useDocStore } from './useDocStore';

/**
 * 启动装载
 * ------------------------------------------------------------
 * 顺序很重要：先文档 → 再标注（标注的 anchor.blockId 指向文档）→ 再会话。
 * 用 started 标记防止 React 严格模式下 effect 执行两次导致重复装载。
 */
let started = false;

export async function bootstrap() {
  if (started) return;
  started = true;

  try {
    const { docs, annotations, conversations } = await loadAll();
    useDocStore.getState().hydrateDocs(docs);
    useAnnStore.getState().hydrateAnnotations(annotations);
    useChatStore.getState().hydrateConversations(conversations);
  } catch (e) {
    // 数据库不可用时（隐私模式等）不能让整个应用白屏，降级为"内存模式"
    console.warn('[bootstrap] 本地数据库载入失败，本次会话不会持久化', e);
  }
}
