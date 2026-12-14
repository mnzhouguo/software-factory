# Agent 协作域（agent）

平台通过 **TCP 长连接** 管理多个远端 Codex Worker。

## 目录

- `server/` — 平台侧：TCP 服务、Worker/Run、编排、HTTP API
- `shared/protocol.ts` — TCP 帧协议（NDJSON），供平台与远端客户端共用
- `web/` — 平台侧监控页

远端客户端：仓库一级目录 [`daemon-cpp/`](../../daemon-cpp/)（C++/Qt + Codex CLI）。

## 本地验证

1. 启动平台：`npm run dev:server`
2. 编译并启动 C++ 客户端：`npm run build:daemon:cpp` 后 `npm run dev:daemon:cpp`
3. 冒烟：`npm run smoke:agent`

HTTP：

- `GET /api/agent/workers`
- `GET/PUT /api/agent/cli-config` — 全局默认 Codex CLI 配置（可推送全部在线 Worker）
- `GET/PUT /api/agent/workers/:id/cli-config` — 单 Worker CLI 配置并 TCP 同步
- `POST /api/agent/workers/:id/cli-config/sync` — 仅重新推送
- `GET /api/agent/runs`
- `POST /api/agent/runs` `{ "prompt": "..." }`
- `POST /api/agent/runs/:runId/cancel`

页面「守护进程」可改 sandbox / webSearch / model / 代理等；`read-only` = 只读分析、默认不改代码。

页面：

- `/agent/workers` — 守护进程列表
- `/agent/runs` — 任务下发与执行过程
- `/agent/traffic` — 平台 ↔ 守护进程 TCP 报文

TCP 默认端口：`3790`（`AGENT_TCP_PORT`）。
