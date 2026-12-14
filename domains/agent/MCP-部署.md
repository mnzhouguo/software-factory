# Agent MCP 连接器部署

安装 Node 依赖后，在项目根目录运行 `node domains/agent/scripts/setup-search-mcp.mjs`。
该命令在 `.data/mcp-search-venv` 创建独立 Python 虚拟环境，安装 `duckduckgo-mcp-server==0.7.0`，不修改已有 `.venv`。需要 Python 3.10 或以上，也可通过 `MCP_BOOTSTRAP_PYTHON` 指定创建环境的 Python。

服务运行时默认使用该虚拟环境。已有单独安装的环境可通过 `MCP_SEARCH_PYTHON` 指定其 Python 可执行文件。内置搜索 MCP 只在启用且调用时启动，使用本机回环端口。安装失败或启动失败会在连接器测试中显示；搜索是否可用取决于网络及上游服务。

普通 Streamable HTTP MCP 地址必须由服务管理员通过 `MCP_ALLOWED_HOSTS` 配置允许的主机和端口，多个值以逗号分隔，例如 `mcp.example.com:443,mcp.internal:8080`。仅配置明确可信的 MCP 服务。连接器请求头使用 `MCP_HEADER_` 开头的服务器环境变量名称引用，不在连接器配置中保存明文密钥。修改服务进程的环境变量后重启服务。

内置搜索优先查询 DuckDuckGo。若八秒内未取得结果，服务将同一查询词发给 Bing 的公开 RSS 搜索。备用来源在工具结果中标记为 Bing RSS。两个来源均未返回链接时，工具报告失败。联网搜索仅发送工具调用里的查询词和地区等检索参数。

Node 网关使用 MIT 许可的 `@modelcontextprotocol/sdk`。内置搜索使用 MIT 许可的 [duckduckgo-mcp-server](https://github.com/nickclyde/duckduckgo-mcp-server)，许可证见 `DUCKDUCKGO-MCP-LICENSE`，Python 安装包保留其许可证文件。
