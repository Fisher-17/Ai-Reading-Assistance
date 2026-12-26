# AI Reading Assistant

让 AI 与用户在同一份原文上标注、批注、对话的轻量级阅读辅助程序。面向课程实践与日常阅读：原文只读，标注独立存储，AI 的回答依据可回写为原文高亮并双向跳转。

## 解决什么问题

常见 Chatbot 与原文割裂：提问要手动复制段落，回答里的依据难以核对。本程序把「左对话、右阅读」放在同一界面，通过**文本锚点**把对话、批注与原文片段绑定：

- 用户选中原文即可高亮、改色、写批注，拖入提问框作为上下文；
- AI 按结构化协议返回逐字引用，前端定位后自动生成高亮，点击气泡引用可跳转到原文并闪烁；
- 长文档先通读建档、再按需回取，支持层级大纲、靶向提问与 `[n]` 双向引用；
- 原文只读，所有标注/对话独立持久化，支持阅读包导出与导入、断网演示模式。

## 核心设计

| 模块 | 位置 | 说明 |
| --- | --- | --- |
| 数据模型 | `src/types/index.ts` | `Doc/Block/Anchor/Annotation/Message/Conversation` |
| 锚点与分段 | `src/core/anchor.ts`、`segment.ts`、`locate.ts` | 选区→段内偏移；重叠区间切分；引用定位与消歧 |
| 通读与骨架 | `src/core/digest/`、`src/services/readThrough.ts` | 规则/弱通读骨架 → 按骨架切片 → Map/Reduce 建档 → 检索 |
| AI 服务 | `src/services/llm.ts`、`aiProtocol.ts`、`chatJson.ts`、`mock.ts` | OpenAI 兼容 SSE 流式、结构化引用协议、三档通道降级、离线演示 |
| 存档 | `server/devPlugin.mjs`、`server/recordStore.mjs` | 本地 `/api/*` 自动存档到 `records/`（运行时数据不入版本库） |

## 快速开始

需要 Node.js 18+（推荐 20 LTS）。

```bash
npm install
npm run dev          # 打开终端显示的地址
npm test             # 18 个测试文件
npm run typecheck    # TypeScript 类型检查
npm run build        # 生产构建
```

不带 Node 的机器可使用 `release/` 中最新版的 `start-windows.bat` / `start-macos-linux.command`（内置零依赖静态服务器，浏览器访问 `http://127.0.0.1:5178`）。

**首次使用**：点击设置填入 OpenAI 兼容接口的 `baseURL`、`apiKey`、`model`；没有 Key 时打开「演示模式」即可断网完整体验。可先导入 `samples/示例文本.txt` 或 `samples/示例电子书.epub`。

## 格式支持

TXT / Markdown / EPUB / PDF 统一抽取为 `Block[]`，一套标注逻辑通吃所有格式；标注与对话可随阅读包导出/导入。

## 文档

- `docs/开发方案.md`：技术选型、架构、数据模型与里程碑
- `docs/开发日志.md`：M0–M8 每期「做了什么、为什么、踩了什么坑」
- `docs/M7方案.md`、`docs/M8方案.md`：通读建档与骨架优先设计
- `docs/Git操作日志.md`：版本管理记录
- `docs/对话记录/`：与大模型协作的完整对话录（含思考过程与各轮输出文件）
- `docs/预览打不开-排查手册.md`：运行环境排查

## 结题报告

本项目的课程结题报告与大模型对话记录见同目录及 `docs/对话记录/`。
