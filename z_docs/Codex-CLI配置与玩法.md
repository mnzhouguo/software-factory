---
doc: Codex CLI 配置与玩法
version: 1.0
status: active
last_updated: 2026-11-18
sources:
  - https://developers.openai.com/codex/cli/
  - https://developers.openai.com/codex/config-basic/
  - https://developers.openai.com/codex/noninteractive/
  - https://developers.openai.com/codex/config
  - https://learn.chatgpt.com/docs/agent-approvals-security
  - https://learn.chatgpt.com/docs/web-search
  - https://learn.chatgpt.com/docs/developer-commands
  - https://learn.chatgpt.com/docs/config-file/config-sample.md
local_cli: codex-cli 0.169.0-alpha.11.1 (WindowsApps OpenAI.Codex)
---

# Codex CLI：官方核对后的配置与玩法

本文对照 **OpenAI / ChatGPT Learn 官方文档** 与本机 `codex --help` / `codex exec --help` 整理。  
和 OH Agent Worker 的关系见 [`OH-Agent-Daemon-Cpp运行说明.md`](./OH-Agent-Daemon-Cpp运行说明.md)。

> 官方入口：[Codex CLI](https://developers.openai.com/codex/cli/) · [Config basics](https://developers.openai.com/codex/config-basic/) · [Non-interactive (`exec`)](https://developers.openai.com/codex/noninteractive/) · [Approvals & security](https://learn.chatgpt.com/docs/agent-approvals-security) · [Web search](https://learn.chatgpt.com/docs/web-search) · [Developer commands](https://learn.chatgpt.com/docs/developer-commands)

---

## 1. CLI 是什么、怎么装、怎么登录

### 1.1 两种用法（官网定位）

| 模式 | 命令 | 用途 |
|------|------|------|
| 交互 TUI | `codex`（无子命令） | 终端里多轮改代码、看 diff、`/permissions`、`/model` |
| 非交互 / 自动化 | `codex exec`（别名 `codex e`） | CI、脚本、**你们 Qt Worker 的主路径** |

官网明确：可用交互，也可用 `codex exec` 做可重复流水线（[CLI 首页](https://developers.openai.com/codex/cli/)）。

### 1.2 安装（官网）

- macOS/Linux：`curl -fsSL https://chatgpt.com/codex/install.sh | sh`  
- Windows：官方页提供 Windows / npm / Homebrew 安装路径；本仓库也可用 **Codex Desktop AppX** 内的 `codex.exe`（与 CLI 同源）。

本机核对：`codex-cli 0.169.0-alpha.11.1`。

### 1.3 登录

```powershell
codex login
# 或首次直接运行 codex，按提示 Sign in with ChatGPT / API Key
codex logout
```

自动化：

- 默认复用已保存登录（`~/.codex/auth.json`）  
- CI 可用 `CODEX_API_KEY=... codex exec ...`（官网建议密钥只暴露给 Codex 调用本身，勿整 job 环境铺开）  
- 详见 [Non-interactive · Authenticate](https://developers.openai.com/codex/noninteractive/)

健康检查：

```powershell
codex doctor
```

---

## 2. 配置文件与优先级（官网）

### 2.1 文件位置

| 层 | 路径 | 说明 |
|----|------|------|
| 用户配置 | `~/.codex/config.toml`（Windows：`%USERPROFILE%\.codex\config.toml`） | 个人默认 |
| 项目配置 | 仓库内 `.codex/config.toml` | **仅 trusted 项目**才加载 |
| Profile | `~/.codex/<name>.config.toml` + `-p <name>` | 场景叠加 |
| 系统 | Unix `/etc/codex/config.toml` | 可选 |
| 托管 | Cloud / MDM `requirements.toml` | 企业可强制禁止 `never` / `danger-full-access` 等 |

CLI 与 IDE 扩展 **共用同一套配置层**（[Config basics](https://developers.openai.com/codex/config-basic/)）。

### 2.2 优先级（高 → 低）

官网顺序：

1. **CLI 参数与 `-c` / `--config`**
2. 项目 `.codex/config.toml`（根 → cwd，近者优先；须信任）
3. `--profile` 指定的 profile 文件
4. 用户 `~/.codex/config.toml`
5. Cloud 托管默认
6. 系统 config
7. 内置默认

未信任项目：跳过项目级 `.codex/`（含 hooks/rules）；用户/系统配置仍加载。

一次性覆盖示例：

```powershell
codex -c model="gpt-6.1-sol" -c web_search="live"
codex exec -c 'sandbox_mode="workspace-write"' "…"
```

---

## 3. `config.toml` 常用项（对照 Sample / Config basics）

完整样例见官网 [Sample Configuration](https://learn.chatgpt.com/docs/config-file/config-sample.md)。下面是最常改的：

```toml
# 默认模型（以账号可用模型为准）
model = "gpt-6.1-sol"
model_provider = "openai"
model_reasoning_effort = "medium"   # 视模型支持

# 审批：on-request（默认）| never | granular{…}
approval_policy = "on-request"

# 沙箱：read-only | workspace-write | danger-full-access
sandbox_mode = "workspace-write"

# Web 搜索：cached（本地聊天默认）| indexed | live | disabled
web_search = "cached"

[features]
shell_tool = true
multi_agent = true
memories = false          # 默认关
# prefer_mxc = true       # Windows 可优先 MXC

[windows]
sandbox = "elevated"      # Windows 遗留实现；见 Windows sandbox 指南

# MCP（本地或远程工具）
# [mcp_servers.my_server]
# command = "…"
# 或 url = "http://127.0.0.1:xxxx/mcp"
```

### 3.1 Web 搜索（官网专页）

来源：[Web search](https://learn.chatgpt.com/docs/web-search) · [Config basics · Web search mode](https://developers.openai.com/codex/config-basic/)

| 值 | 含义 |
|----|------|
| `cached` | 默认；用 OpenAI 维护的索引缓存，降低任意网页注入面 |
| `indexed` | 经索引门控再访问外部 |
| `live` | 实时拉取（等价 CLI `--search`） |
| `disabled` | 关闭 web_search 工具 |

要点：

- **Web search 是托管工具**，与沙箱里「命令上网」不是同一条路径；命令网络关了，搜索仍可能可用。  
- 使用 **`--yolo` / full access 沙箱时，搜索默认变为 live**。  
- 交互里 transcript / `codex exec --json` 会出现 `web_search` item。  
- 单次强制 live：`codex --search "…"` 或 `codex exec --search "…"`（本机 help 在根命令有 `--search`；exec 侧也可用 `-c web_search="live"`）。

### 3.2 Feature flags

```powershell
codex --enable memories
codex --disable some_feature
# 等价 -c features.<name>=true/false
codex features   # 查看标志
```

常见：`apps`、`hooks`、`fast_mode`、`multi_agent`、`shell_tool`、`unified_exec` 等（见 Config basics 表）。旧的 `features.web_search*` 已 deprecated，改用顶层 `web_search`。

### 3.3 MCP / 插件 / Skills

```powershell
codex mcp          # 管理 MCP
codex plugin       # 插件市场/安装
```

官网玩法：Skills 打包可复用指令；Plugins 接团队工具（GitHub、浏览器类等）（[CLI 首页](https://developers.openai.com/codex/cli/)）。  
`exec`：若某 MCP `required = true` 且初始化失败，**进程直接失败**（[Non-interactive](https://developers.openai.com/codex/noninteractive/)）。

---

## 4. 沙箱与审批（官网安全模型）

来源：[Agent approvals & security](https://learn.chatgpt.com/docs/agent-approvals-security) · [Non-interactive · Permissions](https://developers.openai.com/codex/noninteractive/) · [Developer commands](https://learn.chatgpt.com/docs/developer-commands)

### 4.1 沙箱取值

| 值 | 含义（官方） |
|----|----------------|
| `read-only` | **`codex exec` 默认**；读代码、受限命令；写盘/外网命令易被拒 |
| `workspace-write` | 可读、可改工作区、跑常规本地命令；出界或网络常需审批 |
| `danger-full-access` | 宽权限；仅建议隔离 CI/容器 |

CLI：

```powershell
codex exec -s read-only "…"
codex exec -s workspace-write "…"
codex exec -s danger-full-access "…"
```

### 4.2 审批

```powershell
codex -a on-request   # 模型决定何时问人（默认思路）
codex -a never        # 从不问人；仍受沙箱边界约束
```

组合表（官网摘要）：

| 意图 | 典型参数 |
|------|----------|
| 日常自动改仓库 | `-s workspace-write -a on-request` |
| 只读逛代码 | `-s read-only -a on-request` |
| CI 只读不交互 | `-s read-only -a never` |
| 自动审批改仓库 | `--approve-for-me`（隐含 workspace-write；**不能与 `--sandbox` / `--yolo` 同用**） |
| 全开（高风险） | `--dangerously-bypass-approvals-and-sandbox`（别名 **`--yolo`**） |

注意：

- 官网写明 **`--full-auto` 已废弃**，改用 `workspace-write` 或 `--approve-for-me`。  
- `--yolo`：**无沙箱 + 无审批**；官方标 Elevated Risk，仅隔离环境。  
- 企业 `requirements.toml` 可能禁止 `approval_policy=never` 或 `danger-full-access`。

### 4.3 和「能不能搜索」的关系

- **关沙箱 / yolo**：官方说 web search **默认 live**。  
- **read-only**：PowerShell/浏览器辅助命令常 `Rejected`，模型可能改走托管 `web_search`，或误判「没工具」。  
- 要稳：`-s workspace-write` / `--approve-for-me` / `--yolo`（可信机）+ 需要时 `--search` 或 `web_search=live`。

---

## 5. 玩法手册（按场景）

### 5.1 交互终端（人肉）

```powershell
cd D:\code\my-app
codex
# 或带首句
codex "Explain this repo"
codex --search "对照最新官方文档改这段集成"
codex -i screenshot.png "修这个报错"
```

常用会话内命令（官网示例）：`/init`、`/status`、`/permissions`、`/model`、`/review`。

其它：

```powershell
codex resume              # 恢复会话
codex resume --last
codex review              # 评审变更
codex cloud               # 云端任务（实验/可选）
codex completion powershell | Out-File …
```

### 5.2 非交互 `exec`（脚本 / Worker）

官网默认：**只读沙箱**；进度在 stderr，最终答复在 stdout（未加 `--json` 时）。

```powershell
# 基础
codex exec "summarize the repository structure"

# 允许改工作区（自动化常用）
codex exec -s workspace-write "fix the failing unit test"

# JSONL 事件流（你们 Qt 用这个）
codex exec --json "…" | …解析每行 type…

# 只要最终一句话落盘
codex exec -o last.txt "用一句话回答 1+1"

# 不写长期 session 文件
codex exec --ephemeral "…"

# 非 Git 目录
codex exec --skip-git-repo-check "…"

# 信任项目（持久；可与 ephemeral 共存；不可与 --ignore-user-config 同用）
codex exec --trust -s workspace-write "…"

# 忽略用户 config（仍用 CODEX_HOME 登录）
codex exec --ignore-user-config "…"

# 结构化输出
codex exec --output-schema .\schema.json -o .\out.json "Extract metadata"

# 续跑
codex exec "find race conditions"
codex exec resume --last "fix them"
```

stdin 玩法（[官网](https://developers.openai.com/codex/noninteractive/)）：

```powershell
# 参数=指令，管道=附加上下文
npm test 2>&1 | codex exec "总结失败用例并给最小修复建议"

# 整段 prompt 来自 stdin
Get-Content prompt.txt | codex exec -
```

**注意**：stdin 若是管道且同时又有 prompt 参数，会把管道内容追加为 `<stdin>` 块——GUI/`QProcess` 默认管道空 stdin 时容易刷 “Reading additional input…”。自动化应避免无意义的 stdin 管道（你们 Worker 已处理）。

### 5.3 官方推荐的自动化权限阶梯

```text
只读分析     →  exec -s read-only [-a never]
要改代码     →  exec -s workspace-write
少打扰审批   →  exec --approve-for-me
隔离机全开   →  exec --yolo   # 等同 dangerously-bypass…
```

### 5.4 JSONL 事件（接自己的 UI）

官网示例类型：`thread.started`、`turn.started`、`turn.completed`、`turn.failed`、`item.*`、`error`。  
item 可含：agent 消息、reasoning、命令执行、文件变更、MCP、**web_search**、计划更新等。

这就是「基于 CLI 做自己交互页」的官方接口面。

---

## 6. 子命令一览（本机 `codex --help` 核对）

| 命令 | 作用 |
|------|------|
| `exec` / `e` | 非交互任务 |
| `review` | 非交互代码评审 |
| `login` / `logout` | 登录态 |
| `mcp` / `plugin` | MCP / 插件 |
| `resume` / `fork` / `queue` / `archive` / `delete` / `unarchive` | 会话生命周期 |
| `agents` | Agent 会话中心 |
| `app` / `app-server` / `remote-control` | 桌面 / 实验能力 |
| `cloud` | Cloud 任务（实验） |
| `doctor` / `update` / `sandbox` / `debug` / `features` | 诊断与工具 |
| `apply` | 应用 agent 产出的 diff |
| `completion` | Shell 补全 |

全局常用参数：`-m`、`-c`、`-p`、`-s`、`-a`、`-C`、`-i`、`--search`、`--enable`/`--disable`、`--approve-for-me`、`--yolo`、`--worktree`、`--add-dir`。

---

## 7. 和 OH Agent Worker 的对照

| 官方概念 | 本仓库默认（daemon-cpp） |
|----------|---------------------------|
| `codex exec --json` | `CodexRunner` 主路径 |
| exec 默认 `read-only` | 已改为 **`--yolo`（BYPASS_SANDBOX=1）**，可信本机 Worker |
| `web_search` 默认 cached；yolo 下默认 live | 关沙箱后接近 live；仍可用 `.env`/config 调 |
| 配置优先级：CLI `-c` > 用户 config | 注入 `openai_https`（关 WSS）、清空坏掉的 `excalimate` MCP |
| 代理 | 注入 `HTTPS_PROXY`（系统代理 / `.env`）——Windows WSS 问题见社区 issue，非官网正文 |
| 登录 | 复用 `%USERPROFILE%\.codex` |

若要 **更贴官网「自动化最小权限」** 而不用 yolo：

```env
AGENT_CODEX_BYPASS_SANDBOX=0
AGENT_CODEX_APPROVE_FOR_ME=1
# 或显式：
# AGENT_CODEX_SANDBOX=workspace-write
```

并在需要实时资讯时加 live 搜索（可在 Runner 增 `--search` 或 `-c web_search="live"`）。

---

## 8. 速查命令卡

```powershell
# 登录与体检
codex login
codex doctor

# 交互 + 实时搜索
codex --search

# 自动化改代码（官方推荐档）
codex exec -s workspace-write -a never "…"

# 自动审批档
codex exec --approve-for-me "…"

# 接自定义 UI
codex exec --json -o last.txt --skip-git-repo-check --ephemeral "…"

# 配置覆盖
codex exec -c web_search="live" -c model="gpt-6.1-sol" "…"
```

---

## 9. 文档索引（官方）

1. [Codex CLI 总览](https://developers.openai.com/codex/cli/)  
2. [Config basics（优先级 / 常见键 / features / web_search）](https://developers.openai.com/codex/config-basic/)  
3. [Non-interactive mode（`exec`、权限、JSON、stdin、CI）](https://developers.openai.com/codex/noninteractive/)  
4. [Approvals & security（沙箱组合、`--yolo`、web_search）](https://learn.chatgpt.com/docs/agent-approvals-security)  
5. [Web search](https://learn.chatgpt.com/docs/web-search)  
6. [Developer commands（全量 flag）](https://learn.chatgpt.com/docs/developer-commands)  
7. [Sample config.toml](https://learn.chatgpt.com/docs/config-file/config-sample.md)  
8. [Configuration Reference](https://learn.chatgpt.com/docs/config-file/config-reference)  

以上条目均按 2026-11 官网页面与本机 CLI help 交叉核对；产品若改版，以官网与 `codex --help` 为准。
