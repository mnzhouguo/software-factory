# MVP：目标中心（需求生成）

> 完整产品说明与功能模块树：[`目标中心.md`](./目标中心.md)

## 目标

从企业微信群聊或会议纪要生成 Markdown 需求文档；按**鸿蒙硬件功能模块**树分类管理；生成链路走 **Agent TCP + 远端 Codex CLI Worker**（非平台进程内嵌模型）。

## 技术栈

- 前端：React + Ant Design + ProComponents + Markdown 编辑器
- 后端：TypeScript + Express（`domains/goal`）
- 数据库：MySQL / MariaDB
- Agent：`daemon-cpp` → 本机 `codex exec`

## 启动

```powershell
cd d:\code\oh_server_ma
powershell -File .\scripts\start-mariadb.ps1   # 如需
npm install
npm run dev:server
npm run dev:web
npm run dev:daemon:cpp
```

打开：http://127.0.0.1:5173/requirements

Agent TCP 端口以 `.env` 的 `AGENT_TCP_PORT` 为准（本机若 3790 被占用可改 3791）。

## 功能模块树（页内左侧）

```text
系统底座 → 性能优化 / 功耗与散热 / 系统稳定性
体验能力 → 应用优化 / 外设与输入 / 显示与多媒体 / 网络与连接
工程适配 → 兼容性与适配 / 安全与权限
项目交付 → 项目定制
其他     → 未分类
```

权威定义：`domains/goal/server/modules.ts`。

## 主流程

1. 目标中心 → 选功能模块 → 新建需求  
2. 企微同步（owc）或粘贴材料  
3. 平台经 Agent 域派发在线 Worker 生成 Markdown  
4. 详情页编辑保存；有待澄清则 `clarifying`  

## 配置

`.env`：`MYSQL_*`、`CODEX_BIN`、`AGENT_TCP_PORT`、`OWC_BIN`（企微）等。  
Worker CLI 策略可在平台「Agent 集群」页配置并同步远端。
