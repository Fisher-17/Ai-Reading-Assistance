# Git 操作日志

> 独立于《开发日志》的版本管理记录：只记「对仓库做了什么」，方便回看每一次提交与回滚。
> 仓库路径：`D:/VibeLab/AIReadingAssistant`　｜　主分支：`main`

---

## 2026-10-26 · 仓库初始化与首次提交

### 环境确认

```powershell
git --version                 # git version 2.56.0.windows.3
git config --get user.name    # 空
git config --get user.email   # 空 → 未配置身份，无法直接提交
```

### 执行过程

| # | 命令 | 输出 / 结果 |
| --- | --- | --- |
| 1 | `git init -b main` | `Initialized empty Git repository in D:/VibeLab/AIReadingAssistant/.git/` |
| 2 | `git add .` | 20 个文件进入暂存区（`.gitignore` 已生效，排除 `node_modules/`、`dist/`） |
| 3 | `git status --short` | 复核清单：20 行 `A`，无依赖目录、无构建产物 |
| 4 | `git -c user.name=... -c user.email=... commit -m ...` | `[main (root-commit) c9d7a54] feat(M0): 搭建项目骨架与环境` |
| 5 | `git status` | `On branch main / nothing to commit, working tree clean` |

### 首次提交信息

```
feat(M0): 搭建项目骨架与环境

- 初始化 Vite + React + TS + Tailwind + Zustand 工程
- 定义全局数据模型（Doc/Block/Anchor/Annotation/Message/Conversation）
- 实现顶栏、可拖拽两栏布局与三套主题切换（light/dark/sepia）
- 添加 .gitignore、开发方案与 M0 开发日志
```

- 提交号：**`c9d7a54`**
- 统计：`20 files changed, 4098 insertions(+)`
- 作者：`AI Reading Assistant <ara@local>`（**临时身份**）

### 关于临时身份

提交时未配置 `user.name/user.email`，改用 **命令级临时覆盖**：

```powershell
git -c user.name="AI Reading Assistant" -c user.email="ara@local" commit -m "..."
```

`git -c <key>=<value>` 只对当前这条命令生效，**不写入任何配置文件**（与 `git config` 有本质区别）。

改成你自己的名字（任选其一）：

```powershell
# 方案 A：永久生效，影响之后所有提交
git config --global user.name "你的名字"
git config --global user.email "你的邮箱"

# 方案 B：只改写这一次提交（尚未推送远程时才可用）
git -c user.name="你的名字" -c user.email="你的邮箱" commit --amend --no-edit
```

### 关键决策记录

1. **主分支命名 `main`**：`git init -b main`，避免沿用默认的 `master`。
2. **`.gitignore` 必须先于首次 `add`**：一旦把 `node_modules/` 提交进去，之后补忽略规则也删不掉历史文件，只能重写历史。
3. **提交前必做 `git status --short` 复核**：确认没有依赖目录、构建产物、密钥文件混入。

---

## 2026-10-26 · M1 提交（阅读器与导入）

```powershell
git add .
git status --short                      # 复核：14 个文件（A 新增 / M 修改）
git -c user.name="AI Reading Assistant" -c user.email="ara@local" commit -m "..."
```

```
feat(M1): 支持 TXT/Markdown 导入与分段渲染

- 新增分段算法（空行分段 + 超长段按句二次切分）
- 新增 TXT/MD 导入器，统一组装 Doc 与 Block
- 新增 useDocStore、标签卡、段落渲染（data-block-id）与拖拽导入
- 顶栏导入按钮接入真实文件选择；补充示例文本与 M1 开发日志
```

- 提交号：**`4caf1f9`**
- 统计：`14 files changed, 616 insertions(+), 17 deletions(-)`
- 作者：同上（临时身份，配置仍未设置）

---

## 2026-10-26 · M2 提交（用户标注与批注编辑）

```
feat(M2): 支持用户标注与批注编辑

- 新增锚点引擎（选区→段内偏移，跨段拆分，三层冗余定位）
- 新增分段引擎（区间切分，支持重叠显示）
- 新增 useAnnStore 与 localStorage 持久化
- 新增选区工具条、标注菜单、底部横条色板（含 AI 全局配色）
- 新增核心算法自测 8 例（全部通过）
```

- 提交号：**`089efd0`**
- 统计：`12 files changed, 1116 insertions(+), 36 deletions(-)`

---

## 2026-10-26 · M3 提交（对话与 AI 接入）

```
feat(M3): 接入 AI 流式对话与演示模式

- 新增 llm.ts（fetch + SSE 手写解析，OpenAI 兼容）与 mock.ts（离线演示）
- 新增 context.ts：以选中段为中心的滑窗上下文，避免超 token
- 新增 useChatStore、ChatPanel、MessageBubble、Composer、SettingsDialog
- 右栏选区自动同步为左栏引用 chip
- 新增流式与上下文自测 20 例，固化 npm test（累计 28 例全通过）
```

- 提交号：**`8989a8f`**
- 统计：`16 files changed, 1075 insertions(+), 16 deletions(-)`

---

## 2026-10-26 · M4 提交（AI 反向标注）

```
feat(M4): AI 回答依据自动回写原文标注

- 新增 aiProtocol：JSON 协议、脏输出解析、流式答案提取器
- 新增 locate.ts：五层降级定位，hint 优先消歧，找不到宁缺勿错
- 流结束后落地 AI 标注（author=ai）并挂载 refs
- 气泡引用链接可跳转，原文滚动定位并闪烁；隐藏时自动恢复
- 演示模式改为输出同格式 JSON，断网也能演示反向标注
- 新增定位与协议自测 30 例（累计 58 例全通过）
```

- 提交号：**`c66aabf`**
- 统计：`13 files changed, 793 insertions(+), 44 deletions(-)`

---

## 2026-10-26 · M5 提交（数据管理）

```
feat(M5): IndexedDB 持久化与会话管理

- 新增 Dexie 三张表（docs/annotations/conversations）与读写封装
- 三个 store 改为落库并防抖；新增启动装载（文档→标注→会话）
- 会话管理：新建/继续/删除/切换，消息自动保存
- 新增检索标注面板与检索对话面板
- 新增一键导出（对话 Markdown / 标注 JSON）与顶栏菜单
- 新增导出自测 8 例（累计 66 例全通过）
```

- 提交号：**`307fccb`**
- 统计：`19 files changed, 932 insertions(+), 43 deletions(-)`

---

## 提交历史

| 提交号 | 类型 | 说明 | 文件数 |
| --- | --- | --- | --- |
| `307fccb` | feat(M5) | IndexedDB 持久化与会话管理 | 19 |
| `c66aabf` | feat(M4) | AI 回答依据自动回写原文标注 | 13 |
| `8989a8f` | feat(M3) | 接入 AI 流式对话与演示模式 | 16 |
| `089efd0` | feat(M2) | 支持用户标注与批注编辑 | 12 |
| `4caf1f9` | feat(M1) | 支持 TXT/Markdown 导入与分段渲染 | 14 |
| `c9d7a54` | feat(M0) | 搭建项目骨架与环境 | 20 |

---

## 附：常用命令速查

| 场景 | 命令 |
| --- | --- |
| 看当前改动 | `git status` / `git diff` |
| 暂存指定文件 | `git add src/App.tsx` |
| 提交 | `git commit -m "feat(M2): 支持选中标注"` |
| 看历史（图形化） | `git log --oneline --graph --all` |
| 看某次提交改了什么 | `git show 4caf1f9 --stat` |
| 撤销未暂存的改动 | `git checkout -- 文件名` |
| 提交信息规范 | `feat` 新功能 / `fix` 修 bug / `refactor` 重构 / `docs` 文档 / `chore` 杂项 |

### 提交节奏（按开发方案，每个里程碑一次）

```
M1 导入与阅读 ✅ 4caf1f9
M2 用户标注   → feat(M2): 支持选中标注、右键编辑与色板
M3 对话与 AI  → feat(M3): 接入 AI 流式对话
M4 AI 标注    → feat(M4): AI 回答依据自动回写原文标注
M5 数据管理   → feat(M5): IndexedDB 持久化与会话管理
M6 打磨       → chore(M6): README、演示脚本与打包
```
