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

## 提交历史

| 提交号 | 类型 | 说明 | 文件数 |
| --- | --- | --- | --- |
| `c9d7a54` | feat(M0) | 搭建项目骨架与环境 | 20 |
