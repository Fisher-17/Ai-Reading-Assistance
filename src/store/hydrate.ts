import { archive } from '../services/archive';
import { useUiStore } from './useUiStore';
import { useAnnStore } from './useAnnStore';
import { useChatStore } from './useChatStore';
import { useDigestStore } from './useDigestStore';
import { useDocStore } from './useDocStore';

/**
 * 启动装载
 * ------------------------------------------------------------
 * 顺序很重要：先文档 → 再标注（标注的 anchor.blockId 指向文档）→ 再会话。
 * 用 started 标记防止 React 严格模式下 effect 执行两次导致重复装载。
 *
 * 数据源是 records/ 文件夹（界面会自动写回去，所以没有"导出"这一步）。
 * 读不出来只有一种可能：存档服务没起（忘了 npm run dev / npm run server）。
 * 这时必须**在界面上挑明** —— 否则用户会以为一切照常，直到第二天发现记录是空的。
 */
let started = false;

export async function bootstrap() {
  if (started) return;
  started = true;

  try {
    const { docs, annotations, conversations, digests } = await archive.state();
    useDocStore.getState().hydrateDocs(docs);
    useAnnStore.getState().hydrateAnnotations(annotations);
    useChatStore.getState().hydrateConversations(conversations);
    // M7：通读档案跟着原文一起装回来（老存档里没有 digests 字段时按空处理）
    useDigestStore.getState().hydrateDigests(digests ?? []);
    useUiStore.getState().setArchiveOffline(false);
  } catch (e) {
    useUiStore.getState().setArchiveOffline(true);
    console.warn('[bootstrap] 读不到存档服务，本次改动不会落盘', e);
  }
}
