---
doc: 运行说明
domain: Agent 远端 Worker（daemon-cpp）
version: 1.0
status: active
last_updated: 2026-11-18
---

# OH Agent Daemon（C++/Qt）运行说明

> 工程目录：[`daemon-cpp/`](../daemon-cpp/)  
> 域设计：[`Agent域设计.md`](./Agent域设计.md)  
> Codex CLI 官方配置与玩法（已核对）：[`Codex-CLI配置与玩法.md`](./Codex-CLI配置与玩法.md)

本文说明：**Qt 程序如何跑起来**、**如何调用本机 Codex CLI**、**配置项含义**，以及 **为什么可以关掉沙箱**。

---

## 1. 它在整条链路里干什么

平台（`domains/agent`）不在本机直接跑 Codex。真正执行发生在远端 Worker：

```text
平台 Web / API
    │  POST /api/agent/runs { prompt }
    ▼
平台 Agent TCP（默认 3790）
    │  NDJSON：dispatch / progress / result / heartbeat
    ▼
oh-agent-daemon.exe（本 Qt 程序）
    │  QProcess 拉起
    ▼
本机 codex.exe  exec --json …
    │  模型推理 / 工具 / 搜索
    ▼
进度与结果经 TCP 回平台
```

Qt 客户端职责只有四件事：

1. 连平台 TCP，注册成 Worker  
2. 收 `dispatch`，调 Codex CLI  
3. 把 Codex 的 JSONL 事件整理成 `progress` 回传  
4. 结束后回传 `result`（成功输出或失败原因）

---

## 2. Qt 程序运行原理

### 2.1 进程与事件循环

`oh-agent-daemon.exe` 是标准 **Qt Widgets GUI 进程**（Windows 下 `WIN32_EXECUTABLE`，无控制台窗口）。

入口在 `daemon-cpp/src/main.cpp`：

```text
QApplication app(argc, argv);     // 创建应用对象，接管操作系统消息
WorkerController controller;      // 业务：TCP + Codex
MainWindow window(&controller);   // UI：导航 / 监控 / 设置
window.show();
controller.start();               // 开始连平台
return app.exec();                // 进入事件循环，直到退出
```

**`app.exec()` 是核心。** 进入后程序不会“线性跑完就结束”，而是反复：

1. 从操作系统取窗口消息、定时器、socket 可读等事件  
2. 分发给对应 `QObject`（信号槽）  
3. 空闲时绘制 UI  

因此：

- TCP 收到一行 JSON → `TcpClient` 发信号 → `WorkerController` 处理  
- Codex 子进程 stdout 有数据 → `QProcess` 发信号 → `CodexRunner` 解析  
- 心跳定时器每 5 秒触发 → 发送 `heartbeat`  

**UI 线程与业务默认在同一条主线程。** 网络与进程 I/O 都是异步回调，不会用阻塞式 `while (true)` 占死界面（`waitForStarted` 等短等待除外）。

### 2.2 模块怎么分层

```text
┌─────────────────────────────────────────────┐
│ MainWindow（界面）                           │
│  概览 / 任务监控 / 通信流水 / 设置            │
└──────────────────┬──────────────────────────┘
                   │ 信号槽
┌──────────────────▼──────────────────────────┐
│ WorkerController（编排）                     │
│  连接态、注册、心跳、派发、忙闲               │
└───────┬──────────────────────────┬──────────┘
        │                          │
┌───────▼──────────┐     ┌─────────▼──────────┐
│ TcpClient        │     │ CodexRunner        │
│ QTcpSocket       │     │ QProcess → codex   │
│ NDJSON 粘包拆帧  │     │ 解析 JSONL / 收尾   │
└──────────────────┘     └────────────────────┘
        │
┌───────▼──────────┐
│ Settings         │  读仓库 .env + 用户 Ini
└──────────────────┘
```

| 模块 | 作用 |
|------|------|
| `MainWindow` | 产品壳：侧栏、页面、进度/流水展示、设置表单 |
| `WorkerController` | 把「平台协议」接到「Codex 执行」 |
| `TcpClient` / `Protocol` | TCP 长连接与帧编解码 |
| `CodexRunner` | 拼 CLI 参数、设环境变量、跑子进程、过滤噪音日志 |
| `Settings` | 从仓库根 `.env` 与本机 Ini 加载/保存配置 |
| `TechSidebar` / `WindowChrome` | 视觉与 Windows 标题栏 |

### 2.3 一次任务在 Qt 里的生命周期

```text
平台 dispatch { runId, prompt, cwd? }
        │
        ▼
WorkerController::onMessage
  · 若 busy → 回 result 失败（单 Worker 容量 1）
  · 否则 busy=true，CodexRunner::run(...)
        │
        ▼
QProcess 启动 codex.exe
  · readyRead → 按行解析 JSONL → progress 信号
  · WorkerController 把 progress 发到平台 + UI
        │
        ▼
进程退出 / 读到最终文本
  · finished(ok, output, error)
  · TCP result；busy=false；心跳 capacity 恢复
```

取消：平台发 `cancel` → `QProcess::kill()`（尽力而为；硬中断策略仍可继续细化）。

### 2.4 构建时 Qt 做了什么

CMake 打开了：

- `CMAKE_AUTOMOC`：扫描 `Q_OBJECT`，生成元对象代码（信号槽运行时依赖它）  
- `CMAKE_AUTORCC`：把 `resources.qrc`（图标 SVG 等）打进二进制  
- 链接：`Qt6::Core/Gui/Widgets/Network/Svg`；Windows 另链 `dwmapi`（深色标题栏）

本机验证工具链示例：

- Qt：`D:\Qt\6.8.3\mingw_64`  
- 编译器：`D:\Qt\Tools\mingw1310_64`  

编译产物：`daemon-cpp/build/oh-agent-daemon.exe`。首次分发可用 `windeployqt` 拷齐 Qt DLL。

---

## 3. 如何使用 Codex CLI（本程序实际调用方式）

### 3.1 为什么用 CLI 而不是把模型嵌进 Qt

远端机器上通常已安装 **Codex Desktop / AppX**。CLI 与桌面共用同一套：

- 登录态（`$CODEX_HOME`，一般是 `%USERPROFILE%\.codex`）  
- 模型、插件、浏览器技能  
- 官方升级路径  

Qt 只做 **进程编排 + 协议适配**，不重新实现 Codex。

### 3.2 等价命令行（概念上）

Worker 收到任务后，大致等价于：

```powershell
$env:HTTPS_PROXY = "http://127.0.0.1:21691"
$env:HTTP_PROXY  = $env:HTTPS_PROXY

& $env:CODEX_BIN exec `
  --json `
  --skip-git-repo-check `
  --ephemeral `
  --color never `
  --dangerously-bypass-approvals-and-sandbox `
  -C <workspace> `
  -o <last-message.txt> `
  -c 'mcp_servers.excalimate={}' `
  -c 'model_provider="openai_https"' `
  -c 'model_providers.openai_https.supports_websockets=false' `
  # …其余 openai_https 字段…
  -m gpt-5.6-luna `
  "<用户 prompt>"
```

说明：

| 参数 | 作用 |
|------|------|
| `exec` | 非交互跑一轮 |
| `--json` | 事件以 JSONL 打到 stdout，便于 Qt 解析 |
| `--ephemeral` | 不落长期 session 文件 |
| `--dangerously-bypass-approvals-and-sandbox` | **关闭沙箱与审批**（见第 4 节） |
| `-C` | 工作目录 |
| `-o` | 最后一条 agent 消息落盘（stdout 丢了也能读） |
| `-m` | 模型；来自 `AGENT_CODEX_MODEL` / 设置页 |
| `-c model_provider=openai_https` … | 强制 HTTPS，避免 WSS 重连风暴 |
| `-c mcp_servers.excalimate={}` | 去掉本机未启动的 MCP，减少 404 噪音 |

### 3.3 Qt 如何喂输入、读输出

- **Prompt**：作为 `exec` 的参数传入，不走 stdin 拼管（stdin 用继承模式，避免 “Reading additional input from stdin…”）  
- **Stdout/Stderr**：合并读入，按行解析；非 JSON 的已知噪音（模型列表超时、WSS 重连等）会被丢掉，不刷到监控页  
- **结束条件**：进程退出后优先用解析到的 `agent_message`；否则读 `-o` 文件  

---

## 4. 为什么可以不用沙箱

### 4.1 沙箱本来在防什么

Codex 的 sandbox（`read-only` / `workspace-write` 等）限制模型发起的 **本机命令**（PowerShell、写盘、部分浏览器辅助进程）。对「不可信提示词 / 共享主机」有意义。

### 4.2 为什么 Worker 场景常关掉它

本程序定位是 **你自己机器上的可信远端工人**：

- 平台任务本身就要求能搜网、跑命令、用浏览器技能  
- `read-only` 下会出现 `CreateProcess … Rejected`（PowerShell 被拒）  
- 模型会误判「没有搜索工具」，只能拒答或瞎编  

因此默认：

```env
AGENT_CODEX_BYPASS_SANDBOX=1
```

对应 CLI：`--dangerously-bypass-approvals-and-sandbox`。

### 4.3 风险与回退

| 模式 | 环境变量 | 行为 |
|------|----------|------|
| **推荐（本机可信）** | `AGENT_CODEX_BYPASS_SANDBOX=1` | 无沙箱，工具能力接近桌面 Codex |
| 折中 | `=0` 且 `AGENT_CODEX_APPROVE_FOR_ME=1` | 自动批准 + workspace-write |
| 最严 | `=0` 且关掉 approve，设 `AGENT_CODEX_SANDBOX=read-only` | 易丢搜索/命令能力 |

**不要把「无沙箱 Worker」暴露到不可信网络或多人乱下发 prompt 的环境。** 平台侧仍应控制谁能 `POST /api/agent/runs`。

---

## 5. 配置说明

### 5.1 加载顺序

1. 进程已有环境变量  
2. 仓库根 `.env`（`Settings::load` → `applyDotEnv`；**已存在的环境变量不会被覆盖**）  
3. 用户 Ini：`%AppData%/oh-server-ma/agent-daemon-cpp.ini`（设置页「保存」写入）  
4. 启动 Codex 子进程时再注入代理等（`CodexRunner`）

`scripts/run.ps1` 也会预读 `.env` 里的代理/Codex 相关键，再 `Start-Process`。

### 5.2 仓库 `.env` 关键项

| 变量 | 含义 |
|------|------|
| `CODEX_BIN` | `codex.exe` 路径（优先带 code-mode-host 的 Desktop/AppX） |
| `AGENT_CODEX_MODEL` | 如 `gpt-5.6-luna` |
| `AGENT_CODEX_FORCE_HTTPS` | 默认 `1`：自定义 `openai_https`，关 WebSocket |
| `AGENT_CODEX_BASE_URL` | ChatGPT 登录态常用 `https://chatgpt.com/backend-api/codex` |
| `HTTPS_PROXY` / `HTTP_PROXY` | 显式代理；空则读 Windows「系统代理」 |
| `AGENT_CODEX_BYPASS_SANDBOX` | 默认 `1`：关闭沙箱 |
| `AGENT_CODEX_IGNORE_USER_CONFIG` | 默认 `0`：保留用户插件（浏览器等） |
| `AGENT_CODEX_APPROVE_FOR_ME` | 仅在未 bypass 时生效 |
| `AGENT_CODEX_SANDBOX` | 仅在未 bypass 且未 approve-for-me 时生效 |
| `AGENT_TCP_HOST` / `AGENT_TCP_PORT` | 连平台；默认 `127.0.0.1:3790` |
| `AGENT_WORKER_TOKEN` / `AGENT_WORKER_ID` | 注册身份 |

### 5.3 界面设置页

可改 Host / Port / Token / WorkerId / Model / `CODEX_BIN`，保存后写入 Ini 并重连。  
代理与沙箱目前以 **环境变量 / `.env`** 为主（改完需重启客户端）。

### 5.4 本机 Codex 用户配置

路径：`%USERPROFILE%\.codex\config.toml`  

在 `IGNORE_USER_CONFIG=0` 时会加载插件（browser 等）。程序会用 `-c` 清掉常挂的 `mcp_servers.excalimate`，避免 3001 端口 404 刷屏。

---

## 6. 编译与启动

### 6.1 编译

```powershell
npm run build:daemon:cpp
# 或
powershell -File daemon-cpp/scripts/build.ps1
```

### 6.2 启动 Worker

```powershell
npm run dev:daemon:cpp
# 或直接
daemon-cpp\build\oh-agent-daemon.exe
```

同时需要：

```powershell
npm run dev:server   # API 3780 + Agent TCP 3790
npm run dev:web      # 可选，UI 5173
```

### 6.3 平台侧验证

```powershell
npm run smoke:agent
# 或
POST http://127.0.0.1:3780/api/agent/runs
{ "prompt": "…" }
```

页面：`/agent/workers`、`/agent/runs`、`/agent/traffic`。

---

## 7. 网络与代理（和「慢 / Reconnecting」的关系）

Codex 默认先尝试 **Responses WebSocket**。在 Windows 上若：

- 系统代理已开（如 `127.0.0.1:21691`）  
- 但进程没有 `HTTPS_PROXY`  

则常见：`Reconnecting… 1/5 … 5/5` → 再回落 HTTPS。任务往往仍成功，但浪费时间。

本程序默认：

1. 注入 `HTTP(S)_PROXY`（`.env` 或系统代理）  
2. `supports_websockets=false` 的自定义 provider  

详见社区讨论：[WebSocket 超时与代理](https://github.com/openai/codex/issues/29958)、[重连后回落 HTTPS](https://github.com/openai/codex/issues/19821)。

---

## 8. 目录速查

```text
daemon-cpp/
  src/main.cpp              入口与事件循环
  src/app/MainWindow.*      UI
  src/app/WorkerController.*  业务编排
  src/net/*                 TCP + 协议
  src/codex/CodexRunner.*   CLI 封装
  src/config/Settings.*     .env / Ini
  scripts/build.ps1         编译
  scripts/run.ps1           带环境启动
  README.md                 短说明
```

---

## 9. 当前推荐默认值（摘要）

```env
AGENT_CODEX_BYPASS_SANDBOX=1
AGENT_CODEX_IGNORE_USER_CONFIG=0
AGENT_CODEX_FORCE_HTTPS=1
HTTPS_PROXY=http://127.0.0.1:<你的本地代理端口>
HTTP_PROXY=http://127.0.0.1:<同上>
```

一句话：**Qt 负责事件驱动的 Worker 壳；Codex CLI 负责智能与工具；可信本机默认不沙箱，才能稳定用搜索和命令。**
