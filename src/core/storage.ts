import type { Annotation, ColorToken, LlmConfig } from '../types';

/**
 * 持久化层（M2 版本：localStorage）
 * ------------------------------------------------------------
 * 职责：只负责"存/取"，不含业务逻辑。
 * M5 会换成 IndexedDB（Dexie）：届时把这几个函数改写成异步版本，
 * 并在 store 里加一次启动时加载即可，组件完全不用动。
 */
const KEY_ANN = 'ara.annotations.v1';
const KEY_COLOR = 'ara.colors.v1';

export interface ColorPrefs {
  /** 用户画笔当前颜色 */
  userColor: ColorToken;
  /** AI 标注使用的颜色（改这个会全局改变所有 AI 标注） */
  aiColor: ColorToken;
  /** 是否显示标注（对应"标注可隐藏"） */
  showAnnotations: boolean;
}

const DEFAULT_COLORS: ColorPrefs = {
  userColor: 'yellow',
  aiColor: 'blue',
  showAnnotations: true,
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    // 解析失败（数据损坏 / 版本不兼容）时退回默认值，不要让整个应用打不开
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn('[storage] 写入失败', e);
  }
}

export const loadAnnotations = (): Annotation[] => read<Annotation[]>(KEY_ANN, []);
export const saveAnnotations = (list: Annotation[]): void => write(KEY_ANN, list);

export const loadColorPrefs = (): ColorPrefs => ({ ...DEFAULT_COLORS, ...read<Partial<ColorPrefs>>(KEY_COLOR, {}), });
export const saveColorPrefs = (prefs: ColorPrefs): void => write(KEY_COLOR, prefs);

/** AI 连接设置（M3） */
export interface Settings {
  config: LlmConfig;
  /** true = 演示模式，不联网 */
  useMock: boolean;
}

const KEY_SETTINGS = 'ara.settings.v1';

const DEFAULT_SETTINGS: Settings = {
  config: {
    // 默认给一个 OpenAI 兼容地址；换成 DeepSeek / 通义 / 本地 Ollama 都只需改这里
    baseURL: 'https://api.deepseek.com/v1',
    apiKey: '',
    model: 'deepseek-chat',
    temperature: 0.3,
  },
  // 首次打开默认演示模式：没有 Key 也不会报错，填好 Key 再关掉即可
  useMock: true,
};

export const loadSettings = (): Settings => ({
  ...DEFAULT_SETTINGS,
  ...read<Partial<Settings>>(KEY_SETTINGS, {}),
  config: { ...DEFAULT_SETTINGS.config, ...read<Partial<Settings>>(KEY_SETTINGS, {}).config },
});

export const saveSettings = (settings: Settings): void => write(KEY_SETTINGS, settings);
