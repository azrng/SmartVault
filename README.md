# 智匣（SmartVault）

> **智匣 —— 把念头收好，让事情发生。**

面向 PC 桌面端的个人任务工具：随手记录想法、一键转为待办、按「重要 / 紧急」四象限排程、用标签和分类把跨象限的同一主题事项串起来，并在到点时通过 Windows 通知提醒。

> 技术栈：Electron（渲染层 React + TypeScript + Vite + Tailwind + Radix）+ .NET 8 自包含 sidecar + SQLite，进程间走 stdin/stdout JSON-RPC。

---

## 核心特性

- **统一事项模型**：记录（note）与待办（todo）是同一实体的两种状态，可随时互转。
- **四象限看板**：拖拽即可在「重要紧急 / 重要不紧急 / 紧急不重要 / 不重要不紧急」之间切换；拖普通记录进象限会自动转为待办。
- **待办进度**：以 0%、25%、50%、75%、100% 快捷设置并在列表中直观回显；取消完成会恢复原进度。
- **活动时间轴**：记录创建、进度变化、完成与恢复，跨天保留发生时的内容和进度快照。
- **今日视图**：聚合今天到期与已逾期的待办。
- **标签 + 分类（事件）**：给事项打标签、纳入分类；点击分类即聚合该主题下全部记录与待办，并可按标签二次筛选。
- **快速记录**：系统级全局快捷键 `Ctrl+K` 任意应用前置时唤起记录框。
- **精确提醒**：按任务设置「是否提醒 + 提前量」，到点发 Windows 原生通知。
- **Windows 通知**：今日 / 逾期待办汇总提醒（可在设置中开关）。
- **日历**：按截止日月历视图；可导出 `.ics` 导入系统日历 / Outlook。
- **统计仪表盘**：总量、四象限、近 7 天、热门标签 / 分类。
- **ZIP 备份包**：设置中导出 / 导入（全量覆盖）。
- **置顶 / 批量操作 / 象限内排序 / 重复待办**（完成后续生）。
- **时间轴**、**周报导出**、**首次引导**、**可配置全局快捷键与数据目录**。
- **通知点击定位事项**、标签入口跳转收件箱筛选。
- **亮 / 暗主题**、**归档（可撤销）**、全局筛选。
- **数据持久化**于本地 SQLite，关闭重开不丢。

---

## 架构

```text
┌─────────────────────────────┐   window.ipc    ┌──────────────────────┐  stdio   ┌──────────────────┐
│ 渲染进程（React + Vite）     │ ──────────────▶ │ Electron 主进程       │ JSON-RPC │ .NET sidecar     │
│ 页面 / 交互 / 表单 / 拖拽    │  (preload 桥)   │ 拉起子进程 / 通知     │ ◀──────▶ │ Handlers→Service │
└─────────────────────────────┘                 │ 全局快捷键 / 提醒调度 │          │ →Repository→SQLite│
                                                └──────────────────────┘          └──────────────────┘
```

- 渲染层不直接访问数据库，所有数据经 .NET sidecar 提供。
- stdout 仅承载 JSON-RPC 协议，诊断日志走 stderr，stdin/stdout 强制 UTF-8。
- 分层：`IPC Handler → Service → Repository → SQLite`（详见 `backend-AGENTS.md`）。

---

## 前置要求

- [Node.js](https://nodejs.org/) 18+（开发使用 24）
- [.NET 8 SDK](https://dotnet.microsoft.com/download)（构建 sidecar）

---

## 快速开始

```bash
# 1. 安装前端依赖
npm install

# 2. 构建后端 sidecar（dev 会运行其 Debug 产物，首次必做）
dotnet build src-dotnet

# 3. 启动开发（Electron + Vite HMR + 自动拉起 sidecar）
npm run dev
```

应用窗口弹出后，数据落在 `%LOCALAPPDATA%\SmartVault\smartvault.db`（首次启动自动建表并写入示例数据）。

---

## 常用脚本

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 启动开发模式（Electron + HMR + sidecar） |
| `npm run gen:ipc` | 从 .NET sidecar 路由表生成前端 IPC 契约类型与 method 常量 |
| `npm run typecheck` | TypeScript 类型检查（web + node） |
| `npm run test` | 运行单元测试（Vitest） |
| `npm run build` | 先刷新 IPC 契约，再构建渲染层与主/preload（electron-vite，输出 `out/`） |
| `npm run build:sidecar` | 发布自包含 sidecar（`dotnet publish -r win-x64 --self-contained`） |
| `npm run gen:icon` | 由 `build/icon.svg` 生成 1024 图标 PNG（需 sharp） |
| `npm run dist` | 一键打包 Windows 安装包（不上传，不需要 Token） |
| `npm run dist:publish` | 本地打包并由 electron-builder 上传 Release（可选，需个人 `GH_TOKEN`） |

---

## 打包安装包

```bash
npm run dist
```

产出：`release/dist/SmartVault-<version>-x64-setup.exe`（NSIS 安装包，未签名），同目录含 `latest.yml`（供自动更新）。

**国内网络**：`scripts/dist.mjs` 已默认将 electron 与 electron-builder 二进制下载指向 npmmirror 镜像，规避 GitHub releases 超时；如非国内或已设置同名环境变量则不覆盖。

**Windows 首次打包的符号链接坑**：electron-builder 解压 `winCodeSign` 时含 macOS 符号链接，非管理员 / 未开启「开发者模式」的 Windows 会因无符号链接权限失败。任选其一：
- 以**管理员身份**运行 `npm run dist`；
- 或在 Windows 设置中开启**开发者模式**；
- 或一次性把已解压内容放入缓存 `%LOCALAPPDATA%\electron-builder\Cache\winCodeSign\winCodeSign-2.6.0\`（之后构建自动跳过）。

---

## 自动更新与 CI 发版

对齐 ApixPress 的发布思路：以 **GitHub Releases** 为更新源，**不需要人工本地发版**。推送到 `master` / `main`（或手动 `workflow_dispatch`）后，CI 自动打包并发布；安装包启动后自动检查更新，也可在「设置 → 关于」手动检查。

| 项 | 说明 |
| --- | --- |
| 客户端 | `electron-updater`（主进程 `main/updater.ts`） |
| 更新通道 | `https://github.com/azrng/SmartVault/releases/latest` |
| 元数据 | Release 资产中的 `latest.yml` + 安装包 / blockmap |
| CI 发版 | `.github/workflows/release.yml`：先 `npm run dist`（`--publish never`），再用 Actions 自带 `GITHUB_TOKEN` + softprops 上传 Release（`make_latest`） |
| `GH_TOKEN` | **不需要用于 CI**。仅当你本地想跑 `npm run dist:publish`（让 electron-builder 自己上传）时才可选配置 |
| 开发模式 | 不检查远程更新；需安装正式包验证完整链路 |
| 签名 | 当前未代码签名；正式分发建议补证书 |

### 版本号如何定义

采用 **CI 自动递增** 的 semver，日常发版无需手改版本号。

```text
正式版本 = package.json 的 major.minor  +  github.run_number（作为 patch）
```

| 部分 | 来源 | 示例（仓库基准 `0.1.0`） |
| --- | --- | --- |
| major | 仓库 `package.json` → `version` 第一段 | `0` |
| minor | 同上第二段 | `1` |
| patch | 本次 workflow 的 `github.run_number` | 第 12 次运行 → `12` → 版本 `0.1.12` |

- **CI 行为**：构建前把当次 `package.json` 的 `version` 临时改成 `major.minor.run_number`，再打包；该改写只影响当次构建产物，不会回写你本地仓库。
- **Git Tag / Release 名**：`v{version}`，例如 `v0.1.12`；Release 标题形如 `智匣 SmartVault 0.1.12 (yyyyMMdd-HHmmss)`。
- **大版本 / 小版本**：需要升到 `0.2.x` 或 `1.0.x` 时，只需改仓库里 `package.json` 的 major/minor；之后 patch 仍由 `run_number` 自动填。
- **跳号正常**：`run_number` 是仓库级 Actions 运行序号（含失败 run），不是「仅成功发版次数」，因此 patch 可能不连续。
- **开发模式**：`npm run dev` 显示的仍是本地 `package.json` 版本（如 `0.1.0`），与用户安装的 CI 正式版不是同一套号码。
- **自动更新比较**：客户端用 semver 比较当前安装版本与 latest Release 的 `latest.yml`；只要 CI 持续发布且 `make_latest`，用户即可收到更新。

### CI 发版流程（摘要）

1. push 到 `master` / `main`，或在 Actions 里手动 `workflow_dispatch`
2. 计算版本 `major.minor.run_number`，写入当次 `package.json`
3. `npm run dist`（`--publish never`，只产出安装包与 `latest.yml`，不要求 `GH_TOKEN`）
4. `softprops/action-gh-release` 用 `GITHUB_TOKEN` 上传 `*.exe` / `*.blockmap` / `latest.yml`，并设为 Latest
5. 已安装客户端通过 `electron-updater` 检查 latest Release 并下载安装

---

## 快捷键

| 快捷键 | 作用 |
| --- | --- |
| `Ctrl + K` | 系统级全局唤起快速记录框（任意应用前置时可用） |
| `Esc` | 关闭弹窗 |

> `Ctrl+K` 为系统级拦截，如与其他软件冲突，可在 `main/index.ts` 修改 `accelerator`。

---

## 项目结构

```text
MyTask/
├─ src/                # 渲染层（React + TS）
│  ├─ features/        #   inbox / matrix / today / categories / settings 页面
│  ├─ components/      #   ui（基础组件）/ layout / business
│  ├─ lib/             #   ipc（调用层）/ query（TanStack）/ utils
│  ├─ stores/          #   Zustand（UI / 主题 / 设置 / toast）
│  ├─ schemas/         #   Zod 契约
│  └─ types/           #   类型
├─ main/               # Electron 主进程（窗口 / sidecar 拉起 / 通知 / 快捷键 / 提醒调度）
├─ preload/            # contextBridge 暴露 window.ipc
├─ src-dotnet/         # .NET sidecar
│  ├─ Handlers/ Services/ Repositories/ Db/ Models/ JsonRpc/ Errors/
│  └─ Program.cs       # stdin/stdout JSON-RPC 主循环
├─ build/              # 图标源与 PNG
├─ scripts/            # dist.mjs（镜像）/ gen-icon.mjs
├─ doc/                # requirement.md（需求）/ design/设计文档.md（设计基准）
├─ design-system.yaml  # 设计 token 与 UI 规范（唯一事实来源）
└─ AGENTS.md           # 协作规范（含 frontend/backend/doc/infra 子规则）
```

---

## 开发流程

项目采用四阶段门控（详见 `AGENTS.md`）：

```text
阶段 0 设计文档  →  阶段 1 前端实现  →  阶段 2 Electron/.NET 实现  →  阶段 3 联调与交付
```

- `doc/requirement.md`：业务需求基准。
- `doc/design/设计文档.md`：架构 / 功能 / 界面原型 / 交互 / 各阶段实现记录。
- `TASK.md`：活动任务与最近完成记录。

### IPC 契约修改流程

渲染层到 .NET sidecar 仍走 `window.ipc.invoke → sidecar:invoke → stdin/stdout JSON-RPC`。JSON-RPC method 的事实源在 .NET Handler 路由表中，前端契约由脚本生成。

新增或修改 sidecar 方法时：

1. 在 `src-dotnet/Models/` 新增或调整请求 / 响应 DTO。
2. 在对应 `src-dotnet/Handlers/*Handler.cs` 的 `Routes` 中登记 `RpcRoute`，写清 method、参数类型、返回类型和服务调用。
3. 如有业务变化，同步调整 `Services/`、`Repositories/` 和相关测试。
4. 执行 `npm run gen:ipc`，刷新 `src/lib/ipc/generated-contract.ts`。
5. 在 `src/lib/ipc/index.ts` 里引用生成的 `IPC_METHODS` 常量封装业务调用，避免手写 method 字符串。
6. 执行 `dotnet build src-dotnet/SmartVault.Sidecar.csproj`、`npm run typecheck`；涉及行为变化时再执行 `npm test` 或对应 smoke test。

不要手工修改 `src/lib/ipc/generated-contract.ts`。`npm run build` 会自动先执行 `npm run gen:ipc`，打包前会刷新契约文件。

### AI 流式超时调整流程

AI 对话区分三种时间语义：`src-dotnet/Handlers/AiHandler.cs` 的 `StreamTimeoutMs` 是 240 秒整轮业务上限；`main/ai.ts` 的 `AI_IDLE_TIMEOUT_MS` 是 60 秒流式空闲上限，每次收到同一 `requestId` 的 `ai.agent.event` 都会续时；`AI_TIMEOUT_MS` 是 255 秒主进程失联兜底。写工具等待用户审批时，空闲计时暂停，用户提交裁决后恢复；用户主动停止保留已生成文本，空闲超时会以 `ai_idle_timeout` 明确失败并提示重试，三种终态都会清理计时器。

调整 AI 流式超时时，分别评估总时长、无进度时长和审批等待：总时长由 sidecar 管理，主进程失联兜底须比它多至少 15 秒；不要把普通 `sidecar.invoke` 的默认 15 秒改大，它只适用于非流式 RPC。

---

## 数据与隐私

- 所有数据本地存储于 `%LOCALAPPDATA%\SmartVault\smartvault.db`，不联网上传。
- 清除数据：删除该文件即可（下次启动自动重建并写入示例）。

---

## 已知事项 / 后续

- 安装包未签名（个人使用可接受；正式分发需配置代码签名）。
- 精确提醒在**应用运行时**触发；关闭应用不会响（未接入 OS 任务计划）。
- `Ctrl+K` 为系统级全局快捷键，可按需改为自定义键。
