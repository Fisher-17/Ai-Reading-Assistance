/**
 * 全局数据类型定义
 * ------------------------------------------------------------
 * 设计原则（整个项目最重要的一份文件）：
 * 1. 原文只读：任何格式（txt/md/epub/pdf）都先被抽成 Block[]，之后逻辑统一。
 * 2. 标注与原文解耦：Annotation 只存「位置 + 样式 + 批注」，绝不改动 Block.text。
 * 3. 定位用三层冗余：Block 定位 + 段内字符偏移 + quote/prefix/suffix 字面兜底。
 */

/** 标注作者：用户自己 or AI */
export type Author = 'user' | 'ai';

/** 高亮颜色令牌（不是具体色值！具体色值由主题变量 --hl-* 决定，换主题自动变色） */
export type ColorToken = 'yellow' | 'green' | 'blue' | 'pink' | 'purple' | 'ai';

/** 主题名称 */
export type ThemeName = 'light' | 'dark' | 'sepia';

/** 支持的导入格式 */
export type SourceType = 'txt' | 'md' | 'epub' | 'pdf';

/** 文档：一切格式的最终形态都是 blocks */
export interface Doc {
  id: string;
  title: string;
  sourceType: SourceType;
  blocks: Block[];
  createdAt: number;
}

/** 文本块（通常是段落）：标注定位的基本单位 */
export interface Block {
  /** `${docId}#${index}`，DOM 上用 data-block-id 与之对应 */
  id: string;
  index: number;
  /** 纯文本，不含 HTML */
  text: string;
  /** 可选章节名，长文切片与定位消歧用 */
  chapter?: string;
}

/** 锚点：记录「某一段的第几个字符到第几个字符」 */
export interface Anchor {
  blockId: string;
  /** 相对 block.text 的起始字符偏移（含） */
  start: number;
  /** 结束字符偏移（不含） */
  end: number;
  /** 冗余保存被标注的原文，用于偏移失效时回退定位 */
  quote: string;
  /** 前 8 字，用于原文存在多处相同文本时消歧 */
  prefix?: string;
  /** 后 8 字 */
  suffix?: string;
}

/** 标注：界面行为，不写回原文件 */
export interface Annotation {
  id: string;
  docId: string;
  author: Author;
  anchor: Anchor;
  color: ColorToken;
  /** 批注 / 注释内容（可空，纯高亮） */
  note?: string;
  createdAt: number;
  updatedAt: number;
  /** 反向关联：这条标注诞生于哪条消息 */
  messageId?: string;
  /** 支持「标注可隐藏」 */
  hidden?: boolean;
}

/** 对话消息 */
export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  createdAt: number;
  /** 气泡里的「标注位置链接」，点击可跳转并闪烁原文 */
  refs: Ref[];
  status?: 'streaming' | 'done' | 'error';
}

/** 消息中的引用链接 */
export interface Ref {
  annotationId?: string;
  docId: string;
  blockId: string;
  /** 气泡上显示的原文预览 */
  snippet: string;
}

/** 一次会话：文档子集 + 消息流 */
export interface Conversation {
  id: string;
  title: string;
  docIds: string[];
  messages: Message[];
  createdAt: number;
  updatedAt: number;
  model: string;
}

/**
 * 渲染分段：segment.ts 的输出
 * 把一个 Block 按标注区间切成互不重叠的最小片段，交给 <mark> 渲染
 */
export interface Segment {
  text: string;
  /** 覆盖该片段的标注 id（可能多个 → 重叠高亮） */
  annotationIds: string[];
}

/** AI 返回的标注指令（AI 标注协议，M4 使用） */
export interface AiAnnotationPayload {
  /** 必须与原文逐字一致的连续片段 */
  quote: string;
  note?: string;
  color?: ColorToken;
  /** evidence = 回答依据；comment = 主动批注 */
  intent: 'evidence' | 'comment';
}

/** AI 的结构化回答（M4 使用） */
export interface AiAnswer {
  answer: string;
  annotations: AiAnnotationPayload[];
}

/** LLM 连接配置（存 localStorage，支持任意 OpenAI 兼容服务） */
export interface LlmConfig {
  baseURL: string;
  apiKey: string;
  model: string;
  temperature: number;
}

/**
 * 待发送的「原文引用」（一次提问可以带 0 条、1 条或多条）
 * ------------------------------------------------------------
 * 两种来源：
 * 1. 右栏选中文字（annotationId 为空）；
 * 2. 把标注拖进输入框（annotationId 有值，可反查标注的批注）。
 */
export interface DraftQuote {
  docId: string;
  blockId: string;
  text: string;
  /** 来自哪条标注（拖动标注进输入框时有值） */
  annotationId?: string;
  /** 该标注的批注，一并送给模型当线索 */
  note?: string;
}
