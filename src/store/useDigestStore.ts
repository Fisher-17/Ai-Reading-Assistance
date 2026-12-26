import { create } from 'zustand';
import type { Doc, DocDigest } from '../types';
import { fingerprintDoc } from '../core/digest/fingerprint';
import { forgetSkeleton, recallSkeleton, rememberSkeleton } from '../core/digest/skeletonCache';
import { readThrough, type ReadProgress } from '../services/readThrough';
import { readThroughMock } from '../services/mock';
import { archive, warnArchive } from '../services/archive';
import { isAbortError } from '../services/chatJson';
import { useChatStore } from './useChatStore';

/**
 * 通读档案 Store（M7.1）
 * ------------------------------------------------------------
 * 一份原文一份档案，键就是 docId。
 *
 * 三个状态分开存，别揉成一个：
 *   · digests   → 已完成的结果（会落盘）
 *   · reading   → 正在读（只在内存）
 *   · progress  → 进度快照（只在内存）
 *   · errors    → 失败原因（只在内存，重跑就清）
 *
 * 为什么错误不写进档案？
 *   失败没有可复用的内容，落盘只会让下次启动拿着一份"错误记录"当档案用。
 */
interface DigestState {
  digests: Record<string, DocDigest>;
  progress: Record<string, ReadProgress>;
  reading: Record<string, boolean>;
  errors: Record<string, string>;

  /** 启动时从存档装载 */
  hydrateDigests: (list: DocDigest[]) => void;
  /**
   * 开始通读
   * @param options.force true = 无视现有档案强制重跑
   */
  start: (doc: Doc, options?: { force?: boolean }) => Promise<void>;
  /** 中断：保留旧档案（如果有），不要因为手滑让用户白等一场 */
  stop: (docId: string) => void;
  /** 删除档案（连 records/digests 里的文件一起） */
  remove: (docId: string) => void;
}

/** 每篇原文一个 AbortController（模块级：不进 React 状态，避免无意义的 re-render） */
const controllers = new Map<string, AbortController>();

export const useDigestStore = create<DigestState>((set, get) => ({
  digests: {},
  progress: {},
  reading: {},
  errors: {},

  hydrateDigests: (list) =>
    set(() => {
      const digests: Record<string, DocDigest> = {};
      for (const d of list) digests[d.docId] = d;
      return { digests };
    }),

  start: async (doc, options) => {
    if (get().reading[doc.id]) return; // 已经在读：重复点不该开第二条流水线

    const fingerprint = fingerprintDoc(doc);
    const existing = get().digests[doc.id];
    // 档案没过期就不用重跑（重跑一次很贵，几十次模型调用）
    if (!options?.force && existing?.status === 'ready' && existing.fingerprint === fingerprint) {
      return;
    }

    const controller = new AbortController();
    controllers.set(doc.id, controller);

    set((state) => ({
      reading: { ...state.reading, [doc.id]: true },
      progress: { ...state.progress, [doc.id]: { phase: 'chunk', done: 0, total: 0 } },
      errors: { ...state.errors, [doc.id]: '' },
    }));

    const onProgress = (p: ReadProgress) =>
      set((state) => ({ progress: { ...state.progress, [doc.id]: p } }));

    try {
      const { config, useMock, weakRead } = useChatStore.getState();
      // 原文没变 → 复用上次骨架，弱通读这一遍就省了（档案里那份最可信，其次才是内存缓存）
      const cached = existing?.fingerprint === fingerprint
        ? (existing.skeleton ?? null)
        : recallSkeleton(doc.id, fingerprint);

      const digest = useMock
        ? await readThroughMock(doc, { signal: controller.signal, onProgress })
        : await readThrough(doc, config, {
            signal: controller.signal,
            onProgress,
            weakRead,
            skeleton: cached ?? undefined,
          });

      rememberSkeleton(doc.id, fingerprint, digest.skeleton ?? null);

      set((state) => ({
        digests: { ...state.digests, [doc.id]: digest },
        reading: { ...state.reading, [doc.id]: false },
      }));

      // 倒排索引只放内存：落盘置 null，下次启动由原文重建（M7.2）
      void archive.saveDigest({ ...digest, index: null }).catch(warnArchive);
    } catch (e) {
      if (isAbortError(e)) {
        set((state) => ({
          reading: { ...state.reading, [doc.id]: false },
          errors: { ...state.errors, [doc.id]: '' },
        }));
        return;
      }
      const message = e instanceof Error ? e.message : String(e);
      set((state) => ({
        reading: { ...state.reading, [doc.id]: false },
        errors: { ...state.errors, [doc.id]: message },
      }));
    } finally {
      controllers.delete(doc.id);
    }
  },

  stop: (docId) => {
    controllers.get(docId)?.abort();
    controllers.delete(docId);
    set((state) => ({ reading: { ...state.reading, [docId]: false } }));
  },

  remove: (docId) => {
    controllers.get(docId)?.abort();
    controllers.delete(docId);
    forgetSkeleton(docId);
    set((state) => {
      const digests = { ...state.digests };
      delete digests[docId];
      return { digests };
    });
    void archive.deleteDigest(docId).catch(warnArchive);
  },
}));

/** 组件外读取（上下文组装会用到） */
export function getDigest(docId: string | null): DocDigest | null {
  if (!docId) return null;
  return useDigestStore.getState().digests[docId] ?? null;
}

/**
 * 档案是否已过期
 * 只提示、不自动重建 —— 重建是几十次模型调用，必须由用户点头。
 */
export function isDigestStale(doc: Doc | null, digest: DocDigest | null): boolean {
  if (!doc || !digest) return false;
  return digest.fingerprint !== fingerprintDoc(doc);
}
