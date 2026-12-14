# 编译服务器管理（oh_server_ma）

本机运维工具：Python CLI + Web 管理台（TypeScript 后端 + React 前端），经 SSH 管理 OpenHarmony 编译服务器。

## 连接信息（非敏感）

| 项 | 值 |
| --- | --- |
| Host | `192.168.19.160` |
| SSH 端口 | `2209` |
| 用户 | `zhouguo` |
| UID | `1009` |

密码写在本地 `.env`（已 gitignore），不要提交到仓库。

## Web 管理台（产品工厂控制台）

MVP 能力：

- **需求中心**：企微群聊 / 会议纪要 → 本地 Codex 生成 Markdown 需求文档
- **构建运维**：编译服务器监控、命令、常用操作、配置

```powershell
cd d:\code\oh_server_ma
npm install
# 确保 MySQL/MariaDB 可用，并配置 .env 中 MYSQL_* / CODEX_BIN
npm run dev:server   # API http://127.0.0.1:3780
npm run dev:web      # UI  http://127.0.0.1:5173
```

浏览器打开 http://127.0.0.1:5173/requirements 。

详见 [`z_docs/MVP-需求生成.md`](z_docs/MVP-需求生成.md)。

API 冒烟测试（需先启动后端）：

```powershell
npm run test:api
```

## Python CLI（可选）

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python scripts/ssh_login.py
python scripts/check_server.py
python scripts/run_remote.py "df -h"
```

## 配置

- [`config/server.yaml`](config/server.yaml)：IP / 端口 / 用户名等非敏感元数据
- [`.env`](.env)：`SSH_PASSWORD`、`SMB_PASSWORD`、`API_PORT`

## 目录

- `server/` — Express + TypeScript API（SSH 执行 / 监控 / 配置）
- `web/` — React 管理台
- `scripts/` — Python 运维脚本
