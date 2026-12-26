# 自研插件说明：ara-archive-plugin（本地自动存档插件）

> 类别：项目执行过程中开发的插件（对应结题报告要求第 3 项）
> 源码位置：`server/devPlugin.mjs`、`server/recordStore.mjs`、`server/index.mjs`
> 所属项目：AI Reading Assistant　｜　开源地址：<https://github.com/Fisher-17/Ai-Reading-Assistance>

## 1. 为什么开发这个插件

阅读助手需要同时保存「原文、标注、对话、通读档案」。浏览器内的本地数据库对用户不可见，清缓存或换浏览器就容易丢失，也不便于查看、备份和分享。因此项目希望把存档落到**用户能直接看到的本地文件夹** `records/` 中：一条记录一个文件，可以用编辑器打开、可以随项目整理，也可以直接删除某个文件来注销记录。

为了让「开发时」与「打包交付后」共用同一套存档逻辑，插件被写成一个 connect 风格的中间件，并额外提供 Vite 插件入口：开发时挂在 Vite 的同一个端口，打包后由发布包的静态服务器复用，一份代码两处运行，不额外增加用户要启动的服务。

## 2. 文件组成与职责

| 文件 | 职责 |
| --- | --- |
| `server/devPlugin.mjs` | 导出 `createArchiveMiddleware(root)` 与 `archivePlugin(root)`；负责 `/api/*` 路由转接与 Vite 插件挂载 |
| `server/recordStore.mjs` | 纯 Node 文件读写层，不认识 HTTP；按 `texts/`、`talks/`、`digests/` 三个子目录管理 `records/` |
| `server/index.mjs` | 发布包中的零依赖静态服务器入口，先吃掉 `/api/*` 再提供静态文件 |
| `tests/archive.test.ts` | 对临时目录读写存档的回归测试 |

## 3. 提供的接口

| 方法与路径 | 作用 |
| --- | --- |
| `GET /api/state` | 启动时装载全量快照 |
| `GET /api/records` | 返回文本记录与对话记录的两列摘要 |
| `GET /api/text?id=…`、`GET /api/talk?id=…`、`GET /api/digest?id=…` | 读取单条原文（含批注）、对话或通读档案 |
| `POST /api/text`、`POST /api/text-annotations` | 保存原文，或只覆盖某篇原文的批注 |
| `POST /api/talk`、`POST /api/digest` | 保存对话记录或通读档案 |
| `DELETE /api/text?id=…`、`DELETE /api/talk?id=…`、`DELETE /api/digest?id=…` | 删除对应记录 |

非 `/api/` 的请求一律交给后续中间件（开发时即 Vite 自身），不影响正常页面访问。

## 4. 设计要点

1. **挂载顺序**：Vite 插件使用 `configureServer` 在静态资源处理之前注册中间件，确保 `/api/*` 先被存档层接管。
2. **错误兜底**：存档由前端防抖后台触发，若异常直接抛出，界面不会有任何提示；中间件统一捕获错误并返回可读的 JSON 错误。
3. **一个 id 一个文件**：文件名由 id 净化后加短哈希生成，同一 id 重复保存始终落到同一文件，避免越存越多；非法字符也不会导致文件冲突。
4. **原文与批注同文件**：文本及其批注保存在同一个文件中，勾选文本时可以同时取回批注，避免跨文件拼接遗漏。
5. **发布包复用**：`scripts/build-release.mjs` 将 `archive-api.mjs` 与 `recordStore.mjs` 一并打入压缩包，解压后在解压目录可见的 `records/` 中自动存档，解决了「打完包就没法存档」的问题。

## 5. 使用与验证

- 开发：`npm run dev` 时插件自动挂载，终端会打印自动存档目录；`npm run server` 可单独启动静态服务。
- 冒烟验证：`GET /api/state` 返回 200 空库；`POST /api/talk` 返回 `{"ok":true}` 且 `records/talks/` 真实落盘；`DELETE` 后文件消失。
- 回归测试：`npm test` 中的 `tests/archive.test.ts` 与 `tests/openRecords.test.ts` 覆盖存档读写与阅读包恢复。

## 6. 与结题报告的关系

插件服务于「让阅读体验可携带、可恢复、可自主」这一交互目标：读者不必依赖某个浏览器，也能看见并带走自己的阅读痕迹。它不改变原文，只在项目目录里保存独立记录，与报告中心思想「在阅读中实现更紧密的交互」保持一致。
