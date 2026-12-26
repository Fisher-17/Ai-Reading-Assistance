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
  /** M7.3：AI 引用标注的序号（与回答里的 [n] 对应，原文上显示为角标） */
  cite?: number;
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
  /** M7.3：这次回答里没能定位到原文的引用数（失败可见，不再静默丢弃） */
  locateFailed?: number;
}

/** 消息中的引用链接 */
export interface Ref {
  annotationId?: string;
  docId: string;
  blockId: string;
  /** 气泡上显示的原文预览 */
  snippet: string;
  /** M7.3：与回答正文里的 [n] 对应（协议 v2） */
  cite?: number;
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

/** AI 返回的引用指令（引用协议 v2，M7.3 起使用） */
export interface AiCitation {
  /** 与回答正文里的 [n] 对应；模型没给就由前端按顺序补 */
  id: number;
  /** 必须与原文逐字一致的连续片段 */
  quote: string;
  note?: string;
  /** evidence = 回答依据；comment = 主动批注 */
  intent: 'evidence' | 'comment';
  /** 模型回传的 [#n] 块号：前端优先在那一段里找（消歧），不可靠时由全文匹配兜底 */
  blockHint?: number;
}

/** AI 的结构化回答（引用协议 v2：正文带 [n] 序号 + citations 列表） */
export interface AiAnswer {
  answer: string;
  citations: AiCitation[];
}

/** LLM 连接配置（存 localStorage，支持任意 OpenAI 兼容服务） */
export interface LlmConfig {
  baseURL: string;
  apiKey: string;
  model: string;
  temperature: number;
  /**
   * M7.3：JSON 严格模式 —— 请求里带 response_format: json_object。
   * 默认**关**：不是所有「OpenAI 兼容」服务都支持这个字段（聊天主链路没有降级梯队，
   * 撞上 400 就直接失败），愿意开的用户在设置里打开。
   */
  jsonMode?: boolean;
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

/* ==================================================================
 * M7：AI 通读（Digest）
 * ----------------------------------------------------------------
 * 为什么要多出这一大块数据结构？
 *   原先「上下文」完全由鼠标选区决定，不选就一个字原文都没有（见 docs/M7方案.md）。
 *   通读要解决的是：先花一次代价把全文读完，落成一份可反复使用的档案，
 *   之后每次提问都站在这份档案上，而不是站在「用户刚好选中的那 5 段」上。
 *
 * 两条铁律（沿用 M4）：
 *   1. 模型只负责「内容」，**位置永远由前端按块号算** —— 所以 DigestSection 的
 *      fromBlock/toBlock 由分片时确定，不让模型输出坐标。
 *   2. 证据句必须逐字抄自原文，定位失败就丢弃，绝不猜位置。
 * ================================================================== */

/** 通读状态：reading / error 只存在于内存，落盘的只有 ready 与 stale */
export type DigestStatus = 'idle' | 'reading' | 'ready' | 'error' | 'stale';

/** fulltext = 文档够短，提问时整本塞进上下文；digest = 走通读管线建档 */
export type DigestMode = 'fulltext' | 'digest';

/** 一条已定位到原文的证据句（拿不到 blockId 的会被丢弃，不会留在这里） */
export interface DigestEvidence {
  quote: string;
  blockId: string;
}

/**
 * 前向任务标记（多层靶向 P0）：本片里作者许诺的行文安排（"下文将…""接下来讨论…"）。
 * claim 是一句话转述，blockId 指向本片里承载该许诺的原文段；
 * anchor 定位不到本片区间的条目在落档前就被丢弃 —— 与 evidence 同一条纪律。
 */
export interface DigestNextHint {
  claim: string;
  blockId: string;
}

/**
 * 靶向细纲的块级条目（P1）：一份精读结果挂在它所属的骨架节点下。
 * 不重复存 evidence/nextHints —— 它们仍从 outline 按坐标回查，避免双份数据源。
 */
export interface DigestOutlineEntry {
  title: string;
  summary: string;
  /** 覆盖的 block 下标区间（含端点） */
  fromBlock: number;
  toBlock: number;
  keyPoints: string[];
}

/** 前向标记的核销状态：promisesChecked = false 时 status 一律是 unknown（没核销过，不许装懂） */
export type PromiseStatus = 'open' | 'closed' | 'unknown';

/**
 * 靶向细纲节点（P1）：大纲第一次按「文本自己的结构」组织 ——
 * 骨架节点 → 精读片 → 前向标记三层，节点标题逐字来自骨架，层间用块号坐标锚定。
 */
export interface DigestOutlineNode {
  /** 对应 digest.skeleton.nodes 的下标 */
  nodeIndex: number;
  title: string;
  level: number;
  path: string[];
  /** 节点覆盖的 block 区间 = 下属各片区间的并集 */
  fromBlock: number;
  toBlock: number;
  /** Reduce 给的节点一句话（骨架节点没被点到就没有） */
  note?: string;
  /** 挂在该节点下的精读片（保持原文顺序） */
  entries: DigestOutlineEntry[];
  /** 该节点下的前向任务标记（已去重，附核销状态） */
  promises: { claim: string; blockId: string; status: PromiseStatus }[];
}

/** 分片级大纲：位置由分片时确定，模型只负责标题 / 摘要 / 要点 */
export interface DigestSection {
  title: string;
  summary: string;
  /** 覆盖的 block 下标区间（含端点） */
  fromBlock: number;
  toBlock: number;
  chapter?: string;
  /**
   * M8.3：所属骨架节点（下标 / 层级 / 路径）。
   * 三个都可缺省 —— M7 的旧档案缺它们时，UI 退化成扁平大纲，其余行为不变。
   */
  nodeIndex?: number;
  level?: number;
  path?: string[];
  keyPoints: string[];
  evidence: DigestEvidence[];
  /** P0：本片许诺、待后文响应的行文安排（可能为空 —— 没许诺就没有） */
  nextHints?: DigestNextHint[];
}

/** 术语表：把用户的问法映射回文档自己的用词（检索层加权用） */
export interface DigestTerm {
  term: string;
  gloss: string;
  blockIds: string[];
}

/** 全书主题：本来就跨章节，因此刻意不带位置 */
export interface DigestTheme {
  title: string;
  summary: string;
}

/* ==================================================================
 * M8：骨架（Skeleton）
 * ----------------------------------------------------------------
 * 为什么非要多出这一块？
 *   M7 的大纲是"切片的镜像"——一节 = 一片，边界由 2400 字预算算出来，
 *   于是大纲回答的是"我切了几刀"，而不是"这本书分几部分"。
 *   骨架把"结构"单独抽出来：它**先于切片存在**、由文本自身决定，
 *   之后切片要对齐它、精读要挂在它上面（见 docs/M8方案.md）。
 *
 * 两条铁律（沿用 M4 / M7）：
 *   1. 位置永远由前端算 —— 弱通读给的位置必须过「位置双签」才采信；
 *   2. 存**扁平数组 + level**，不存递归树。渲染时按 level 缩进即可，
 *      递归结构会让 DigestPanel / context.ts / 存档格式全部跟着改。
 * ================================================================== */

/** 骨架来源：决定可信度与 UI 上怎么向用户交代 */
export type SkeletonSource = 'toc' | 'heuristic' | 'weak' | 'hybrid';

/** 骨架节点：扁平存储，level 决定渲染时的缩进 */
export interface TocNode {
  title: string;
  /** 1 = 篇·章，2 = 节，3 = 小节。上限 3 层（再细没人看，模型也爱编） */
  level: number;
  /** 覆盖的 block 下标区间（含端点） */
  fromBlock: number;
  toBlock: number;
  /** 从根到自身的标题路径（含自身），注入 prompt 当坐标用 */
  path: string[];
  /** M8.3：汇总阶段给这个节点补的一句话（这一节在全书里承担什么） */
  note?: string;
}

/** 一次「抓结构」的产物：先于精读存在，可被多次通读复用 */
export interface DocSkeleton {
  docId: string;
  source: SkeletonSource;
  /** 协议版本：识别规则或合并策略一改就 +1 */
  version: number;
  nodes: TocNode[];
  /** 纯规则产出为 'rule'；弱通读产出记模型名 */
  model: string;
  /** 弱通读失败过 → 已按规则骨架降级，档案仍可用（UI 要提示） */
  weakFailed?: boolean;
  createdAt: number;
}

/**
 * 倒排索引（M7.2 检索层用）
 * 体积大且可由原文秒级重建 → 只放内存，落盘时置 null。
 */
export interface DigestIndex {
  docs: { blockId: string; len: number; blockIndex: number }[];
  postings: Record<string, number[]>;
  df: Record<string, number>;
}

/** 阅读档案：一次「通读」的产物 */
export interface DocDigest {
  docId: string;
  /** 协议版本：prompt 或结构一改就 +1，用于判定旧档案要不要重建 */
  version: number;
  model: string;
  status: DigestStatus;
  mode: DigestMode;
  /** 通读进度快照：`done / total` 片 */
  progress: { done: number; total: number };

  /** 全书主旨（1 段） */
  gist: string;
  outline: DigestSection[];
  /** M8：本次通读依据的骨架；null = 直通模式或尚未启用骨架 */
  skeleton?: DocSkeleton | null;
  themes: DigestTheme[];
  terms: DigestTerm[];
  index: DigestIndex | null;

  /** 片数超上限后放大预算重切 → 精度下降，UI 要提示 */
  coarse: boolean;
  /** 通读失败的片数（> 0 表示档案不完整） */
  failedChunks: number;

  /** P0：汇总阶段判定"还没被后文兑现"的前向任务标记（兑现了的已核销，不进清单） */
  openPromises?: { claim: string; note: string }[];
  /** 汇总阶段是否真的核销过许诺（fallback 兜底/旧档案 = false，此时许诺状态一律 unknown） */
  promisesChecked?: boolean;

  /** P1：靶向细纲（骨架节点 → 精读片 → 前向标记）；空 = 无骨架或旧档案 */
  targetedOutline?: DigestOutlineNode[];

  /** 原文指纹：块数 + 总字数 + 首末块首尾，用于判定档案是否过期 */
  fingerprint: string;
  error?: string;
  createdAt: number;
  updatedAt: number;
}
