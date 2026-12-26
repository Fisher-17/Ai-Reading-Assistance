import { create } from 'zustand';

/**
 * 界面状态（M5）
 * ------------------------------------------------------------
 * 只放"与数据无关"的开关，避免为了一个布尔值去改业务 store。
 */
interface UiState {
  /** 右栏：检索标注面板 */
  annSearchOpen: boolean;
  /** 左栏：检索对话面板 */
  chatSearchOpen: boolean;
  /** 顶栏：会话菜单 */
  sessionMenuOpen: boolean;
  /** 存档记录列表弹窗：null 表示没开 */
  recordPicker: 'text' | 'talk' | null;
  /** 连不上存档服务（多半是没起 npm run dev / npm run server）：界面要明说，否则数据"悄悄就没了" */
  archiveOffline: boolean;
  setArchiveOffline: (v: boolean) => void;
  toggleAnnSearch: () => void;
  toggleChatSearch: () => void;
  setSessionMenuOpen: (v: boolean) => void;
  openRecordPicker: (v: 'text' | 'talk') => void;
  closeRecordPicker: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  annSearchOpen: false,
  chatSearchOpen: false,
  sessionMenuOpen: false,
  recordPicker: null,
  archiveOffline: false,
  toggleAnnSearch: () => set((s) => ({ annSearchOpen: !s.annSearchOpen })),
  toggleChatSearch: () => set((s) => ({ chatSearchOpen: !s.chatSearchOpen })),
  setSessionMenuOpen: (sessionMenuOpen) => set({ sessionMenuOpen }),
  openRecordPicker: (recordPicker) => set({ recordPicker }),
  closeRecordPicker: () => set({ recordPicker: null }),
  setArchiveOffline: (archiveOffline) => set({ archiveOffline }),
}));
