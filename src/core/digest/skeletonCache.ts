import type { DocSkeleton } from '../../types';

/**
 * 骨架缓存（M8.4）
 * ------------------------------------------------------------
 * 骨架是"结构"，不是"内容"：原文不改，结构就不该变。
 * 所以只要**指纹没变**，上次抓到的骨架可以直接复用，
 * 弱通读那一次调用就能省下来（换模型重读、点"重新通读"时最明显）。
 *
 * 为什么只放内存、不落盘单独一份？
 *   骨架已经跟着 `DocDigest.skeleton` 一起存档了（`archive.saveDigest`），
 *   启动时由 `hydrateDigests()` 带回来；这份缓存只补"档案被删了但原文没变"这一格，
 *   再为它开一个存档文件不值当。
 *
 * 指纹是唯一的准绳：原文一改，缓存立刻失效 —— 位置区间会整体错位，
 * 而错位的骨架比没有骨架更糟（它会让每一片都归错节点）。
 */
interface CacheEntry {
  fingerprint: string;
  skeleton: DocSkeleton;
}

const cache = new Map<string, CacheEntry>();

/** 记一份骨架；骨架为空（降级成"没有骨架"）时不缓存，免得下次连试都不试 */
export function rememberSkeleton(docId: string, fingerprint: string, skeleton: DocSkeleton | null): void {
  if (!skeleton || skeleton.nodes.length === 0) return;
  cache.set(docId, { fingerprint, skeleton });
}

/** 取一份骨架；指纹不符（原文改过）一律当没有 */
export function recallSkeleton(docId: string, fingerprint: string): DocSkeleton | null {
  const hit = cache.get(docId);
  if (!hit) return null;
  if (hit.fingerprint !== fingerprint) {
    cache.delete(docId);
    return null;
  }
  return hit.skeleton;
}

export function forgetSkeleton(docId: string): void {
  cache.delete(docId);
}

/** 自测用：清空全部缓存 */
export function clearSkeletonCache(): void {
  cache.clear();
}
