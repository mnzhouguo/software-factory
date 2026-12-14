# OH Agent Daemon（C++ / Qt）

带界面的远端 Worker 产品客户端：左侧导航分「概览 / 任务监控 / 通信流水 / 设置」，TCP 连平台 Agent 域，用本机 **Codex CLI** 执行任务。

**完整运行原理 / CLI / 配置 / 沙箱说明**：[../z_docs/OH-Agent-Daemon-Cpp运行说明.md](../z_docs/OH-Agent-Daemon-Cpp运行说明.md)  
**Codex CLI 官方配置与玩法**：[../z_docs/Codex-CLI配置与玩法.md](../z_docs/Codex-CLI配置与玩法.md)

视觉与信息架构依据 [`design-system/oh-agent-daemon/MASTER.md`](design-system/oh-agent-daemon/MASTER.md)（ui-ux-pro-max）。

默认 **关闭 Codex 沙箱**（`AGENT_CODEX_BYPASS_SANDBOX=1`），以便 web_search / 浏览器 / shell 可用；仅在可信本机 Worker 使用。

## 依赖

- CMake ≥ 3.21
- Qt 6（Widgets + Network），本仓库验证：`D:\Qt\6.8.3\mingw_64`
- 匹配的 MinGW（如 `D:\Qt\Tools\mingw1310_64`）
- 本机已安装 / 可启动的 `codex.exe`（`CODEX_BIN` 或 Windows Codex App）

## 编译

```powershell
$env:PATH = "D:\Qt\Tools\mingw1310_64\bin;$env:PATH"
cmake -S daemon-cpp -B daemon-cpp/build -G "MinGW Makefiles" `
  -DCMAKE_PREFIX_PATH=D:/Qt/6.8.3/mingw_64 `
  -DCMAKE_C_COMPILER=D:/Qt/Tools/mingw1310_64/bin/gcc.exe `
  -DCMAKE_CXX_COMPILER=D:/Qt/Tools/mingw1310_64/bin/g++.exe
cmake --build daemon-cpp/build -j
D:\Qt\6.8.3\mingw_64\bin\windeployqt.exe daemon-cpp\build\oh-agent-daemon.exe
```

或根目录：`npm run build:daemon:cpp` / `npm run dev:daemon:cpp`。

## 运行

1. 平台：`npm run dev:server`
2. 客户端：`npm run dev:daemon:cpp`（或直接运行 `daemon-cpp/build/oh-agent-daemon.exe`）
3. 冒烟：`npm run smoke:agent`

配置优先读仓库根 `.env`，也可在窗口内修改 Host/Port/Token/Model/CODEX_BIN 后「保存并重连」。
