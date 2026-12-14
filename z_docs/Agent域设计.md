---
doc: 域设计
domain: Agent 协作域
version: 0.5
status: draft
last_updated: 2026-11-18
---

# Agent 协作域 — 设计

> 对齐：[鸿蒙硬件产品工厂战略架构.md](./鸿蒙硬件产品工厂战略架构.md)  
> 工程目录：`domains/agent/`

## 0. 产品目标（已确认）

**平台与多台远端机器通信，把任务下发给远端的 Codex；平台侧监控每台 Codex / 每个任务的状态。**

- 不是「平台本机跑 Codex」为唯一形态
- 公司有**多个远端 Codex**（多 worker）
- 平台负责：**选路 / 下发 / 跟踪状态 / 汇聚结果**
- 远端负责：**真正执行 Codex**

```mermaid
flowchart LR
  plat[平台 Agent域]
  c1[远端Codex A]
  c2[远端Codex B]
  c3[远端Codex C]

  plat -->|下发任务| c1
  plat -->|下发任务| c2
  plat -->|下发任务| c3
  c1 -->|状态/结果| plat
  c2 -->|状态/结果| plat
  c3 -->|状态/结果| plat
```

## 1. 域职责

**一句话**：管理远端 Codex 工人、向其下发任务、跟踪 Run 状态；并承接目标拆解与任务执行的协作编排。

| 做 | 不做 |
|----|------|
| 登记/发现多个远端 Codex（工人） | 在平台进程内替代远端执行（可保留本地调试适配器） |
| 任务下发、选路（派到哪台 Codex） | 定义目标成功标准（目标域） |
| Run 状态监控与结果汇聚 | 拥有任务网主数据（任务域） |
| Agent / 集群 / 编排（先简后繁） | 最终验收（闭环治理）；SSH 底座细节可复用运维域 |

## 2. 域内一级模型

| 概念 | 一句话 |
|------|--------|
| **Codex 工人（Worker）** | 一台可被平台调用的远端 Codex 运行环境（主机/能力/忙闲） |
| **Agent** | 逻辑数字员工（工位类型）；执行时绑定到某个 Worker |
| **Agent 集群** | 多 Agent 编组（二期） |
| **编排** | 选哪类 Agent、派哪台 Worker、串并行 |
| **Run** | 一次下发到某 Worker 的执行实例：状态、日志、产出 |
| **适配器** | 平台↔远端通信协议实现（下发/心跳/拉状态/回收结果） |

```mermaid
flowchart TB
  orch[编排]
  workerReg[Worker注册表]
  w1[Worker A]
  w2[Worker B]
  run[Run]
  adapter[通信适配器]

  orch --> workerReg
  workerReg --> w1
  workerReg --> w2
  orch -->|创建Run并选路| run
  run --> adapter
  adapter -->|下发| w1
  w1 -->|状态回传| adapter
  adapter --> run
```

## 3. 与邻域边界

| 邻域 | 关系 |
|------|------|
| 目标域 | 委托拆解/起草；只引用 runId，不拥有 Run |
| 任务域 | 派工执行；任务状态与 Run 状态可关联 |
| 知识域 | Agent 执行前/中调用知识 |
| 闭环治理 | Run 完成后提交验收 |
| 运维域 | 复用连通性/机器配置能力；**选路与任务语义在 Agent 域** |

## 4. 现状 → 目标

| 现状 | 目标 |
|------|------|
| 平台侧 `spawn` 本地 Codex CLI | 远端守护进程用 **Codex SDK** 操作 Codex |
| 无实时通道 | 平台 ↔ 远端 **TCP 长连接**，实时下发与状态回传 |
| 单一隐含执行点 | **多 Worker 注册表**（忙闲、标签、在线） |
| `agent_runs` 埋在目标域 | Run 归 Agent 域；可按 Worker / 状态实时监控 |

## 5. Run 状态（平台监控用）

建议枚举：`queued` → `dispatched` → `running` → `succeeded` | `failed` | `cancelled` | `timed_out`

平台最小监控视图：

- 按 Worker：在跑数、队列、最近失败
- 按 Run：当前状态、绑定 Worker、耗时、错误摘要

## 6. 通信与执行（已确认）

### 6.1 实时通信：TCP 长连接

- 远端守护进程与平台建立 **TCP** 连接（长连接），保证**实时**下发任务与回传状态  
- 连接上承载帧协议（长度前缀 / 换行 JSON 等，实现期定）；含鉴权（Worker token）  
- 断线重连、心跳保活；平台据此更新 Worker 在线/离线  

```mermaid
sequenceDiagram
  participant Plat as 平台 TCP服务
  participant D as 远端守护进程
  participant SDK as Codex SDK
  participant C as Codex

  D->>Plat: TCP 连接 + 注册/鉴权
  loop 保活
    D->>Plat: 心跳（忙闲）
  end
  Plat->>D: TCP 下发 Run（实时）
  D->>SDK: 调用 Codex SDK
  SDK->>C: 操作 Codex
  C-->>SDK: 流式/阶段输出
  SDK-->>D: 进度与结果
  D->>Plat: TCP 实时回传状态/日志/结果
```

### 6.2 远端执行：Codex SDK

- 远端程序**不**以「裸 spawn CLI」为正式路径  
- 通过 **Codex SDK** 操作 Codex（会话、执行、取消、流式输出等以 SDK 能力为准）  
- 守护进程把 SDK 事件映射为平台 Run 状态帧，经 TCP 推给平台  

### 6.3 职责划分

| 侧 | 职责 |
|----|------|
| **平台** | TCP 接入、Worker 注册表、选路、Run、实时状态汇聚、监控 UI |
| **远端客户端（C++/Qt）** | 带界面 TCP Worker：接单、拉起本机 Codex CLI、背压、实时上报 |
| **Codex（CLI）** | 模型侧真正执行（原生配置 / MCP / skills） |

### 6.4 链路上的实时能力（最小集）

| 方向 | 能力 |
|------|------|
| 远端 → 平台 | 注册、心跳、Run 状态、日志/进度流、最终结果 |
| 平台 → 远端 | 下发 Run、取消 Run、（可选）控制指令 |

因是 TCP 长连接，默认 **推模式**：平台在线推任务到已连接 Worker；Worker 也可在心跳中声明可接单容量。

### 6.5 工程目录（拟）

```
domains/agent/                 # 平台侧 Agent 域
  server/                      # TCP 服务、Worker/Run、编排、HTTP
  shared/protocol.ts           # 与 daemon 共用的 NDJSON 协议
  web/                         # Worker / Run 实时监控
  README.md

daemon-cpp/                    # 一级目录：C++/Qt 远端客户端
  src/
    app/                       # MainWindow + WorkerController
    net/                       # TCP NDJSON
    codex/                     # QProcess 调 codex exec --json
    config/
  README.md
```

## 7. 已拍板

1. 域内概念：Worker + Agent + 集群 + 编排 + Run + 适配器  
2. 首期：单 Agent 类型 + **多 Worker** + Run 实时监控；复杂集群二期  
3. Run / `agent_runs` 归 Agent 域  
4. 远端守护进程 ↔ 平台  
5. **传输：TCP 长连接，实时通信**  
6. **远端用本机 Codex CLI 操作 Codex**（C++/Qt 客户端）  

## 8. 实现进度

已落地（本地可测）：

- TCP NDJSON 帧：`register` / `heartbeat` / `dispatch` / `progress` / `result`
- 平台：`domains/agent/server` + `GET/POST /api/agent/*`
- 远端客户端：`daemon-cpp/`（Qt + Codex CLI）
- 脚本：`npm run build:daemon:cpp`、`npm run dev:daemon:cpp`、`npm run smoke:agent`

下一步（部分已落地）：

1. ~~Agent 监控页（Worker / Run / Traffic）~~  
2. ~~取消 Run（`POST /api/agent/runs/:id/cancel`）~~；~~多 Worker 选路（最久未派发优先）~~  
3. ~~目标域需求生成经 Agent TCP 下发（`dispatchPromptAndWait`）~~  
4. 取消 Run 的远端硬中断细化；复杂集群编排二期  

## 9. 当前主路径

- 远端：`daemon-cpp`（Qt + Codex CLI）
- 平台下发：`dispatchPrompt` / `dispatchPromptAndWait`
- 目标域：`generateRequirementWithCodex` → Agent TCP → Worker  
- 运行说明（Qt 原理 / CLI / 配置 / 沙箱）：[`OH-Agent-Daemon-Cpp运行说明.md`](./OH-Agent-Daemon-Cpp运行说明.md)

