# 鸿蒙 AI 大脑 · 云端管理台（oh_server_ma）

管理台与客户端共享工作空间、员工账号、团队项目和交付记录。云端管理项目、AI 能力授权和验收，客户端负责本地执行与文件确认。详见[云端管理与端云协作](docs/云端管理与端云协作.md)。

## 连接信息（非敏感）

| 项 | 值 |
| --- | --- |
| Host | `192.168.19.160` |
| SSH 端口 | `2209` |
| 用户 | `zhouguo` |
| UID | `1009` |

密码写在本地 `.env`（已 gitignore），不要提交到仓库。

## 构建与启动

```powershell
cd d:\code\oh_server_ma
npm install
# 确保 MySQL 可用，并配置 config/database.yaml 与 .env 中的 CODEX_BIN
npm run dev:server   # API http://127.0.0.1:3780
npm run dev:web      # UI  http://127.0.0.1:5173
```

运行 `npm run build` 后，API 服务也提供[云端管理台](http://127.0.0.1:3780/home)。开发服务器通过 5173 代理相同的 API。

### 管理员登录

未登录时先进入 `/login`，验证通过后返回原页面。使用所选工作空间的管理员账号，登录在当前标签页刷新后保留，最长 8 小时。右上角账号菜单可退出。系统管理员从左上角切换目标空间。空间管理员可管理本空间所有项目，项目管理员仅能管理自己负责或获授权的项目。普通员工使用客户端登录，填写所属团队空间编号。

系统管理员可直接进入新空间，在「员工与权限」开通员工并从「更多」设为空间管理员。首次部署默认空间时，在云端仓库根目录使用 PowerShell 执行以下命令，把示例空间编号和账号名换成实际值。已有账号不需要重复创建。

```powershell
$env:WORK_ADMIN_PASSWORD = Read-Host '设置管理员密码（10 至 128 位）' -MaskInput
try { .\node_modules\.bin\tsx.cmd scripts/work-admin.ts 1 admin }
finally { Remove-Item Env:WORK_ADMIN_PASSWORD }
```

管理接口必须携带 `X-Workspace-Id` 和管理员 Bearer 会话。工作空间范围的项目操作同样需要该会话。设备项目和团队客户端保留各自的身份校验。MySQL 的 `team_accounts` 保存随机盐和 scrypt 校验值，`team_sessions` 保存令牌摘要和有效期。


API 冒烟测试会连接配置的远程主机并执行命令。先启动后端，在当前进程环境提供 `OH_WORKSPACE_ID`（默认 1）和对应的 `OH_ADMIN_TOKEN`。专家包契约测试也使用这两个变量。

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

- [`config/server.yaml`](config/server.yaml)：编译服务器 IP / 端口 / 用户名等非敏感元数据
- [`config/database.yaml`](config/database.yaml)：MySQL 主机、端口、账号、密码和库名。可从 [`config/database.yaml.example`](config/database.yaml.example) 复制后填写。该文件已加入 gitignore，不要提交到仓库。
- [`.env`](.env)：`SSH_PASSWORD`、`SMB_PASSWORD`、`API_PORT`

## 目录

- `server/` — Express 服务入口与数据库连接
- `web/` — React 管理台、共享布局与组件
- `domains/` — 工作空间、项目、员工、Agent、知识与运维模块
- `scripts/` — 账号初始化、验收与运维脚本
