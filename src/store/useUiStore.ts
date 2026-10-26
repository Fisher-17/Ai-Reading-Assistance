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
  toggleAnnSearch: () => void;
  toggleChatSearch: () => void;
  setSessionMenuOpen: (v: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  annSearchOpen: false,
  chatSearchOpen: false,
  sessionMenuOpen: false,
  toggleAnnSearch: () => set((s) => ({ annSearchOpen: !s.annSearchOpen })),
  toggleChatSearch: () => set((s) => ({ chatSearchOpen: !s.chatSearchOpen })),
  setSessionMenuOpen: (sessionMenuOpen) => set({ sessionMenuOpen }),
}));
