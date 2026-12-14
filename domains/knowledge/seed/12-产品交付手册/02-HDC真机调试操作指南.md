# 第 2 章 HDC 真机调试操作指南

> 产品：pd34（OpenHarmony 6.1-LTS 产品线）  
> 固件基线：见 [第 5 章](./05-SDK与API版本匹配说明.md)  
> 文档版本：v0.3  
> 修订日期：2026-12-02  
> 适用对象：学员、讲师、应用调试人员  
> 前置条件：已完成第 1 章调试开关；PC 已按第 5 章安装匹配工具链  
> 本章验收标准：USB 或网络至少一种方式 `hdc list targets` 成功；能安装并卸载示例 HAP；能导出一份 hilog。

***

## 目录

- [2.1 本章说明](#21-本章说明)
- [2.2 调试环境准备](#22-调试环境准备)
- [2.3 USB 连接与鉴权](#23-usb-连接与鉴权)
- [2.4 网络调试连接](#24-网络调试连接)
- [2.5 应用安装与卸载](#25-应用安装与卸载)
- [2.6 日志抓取与崩溃分析](#26-日志抓取与崩溃分析)
- [2.7 远程与端口转发](#27-远程与端口转发)
- [2.8 批量实训调试规范](#28-批量实训调试规范)
- [2.9 约束与边界](#29-约束与边界)
- [2.10 本章交付检查与命令速查](#210-本章交付检查与命令速查)

***

## 2.1 本章说明

HDC（OpenHarmony Device Connector）是真机调试主通道。本章覆盖：分平台环境准备、USB/网络连接、装包卸载、日志与崩溃、端口转发，以及教室批量实训时的课前/课后规范。

工具版本必须与第 5 章一致；设备侧「开发者模式 / USB 调试」见第 1 章。本章命令口径来自仓内 HDC 官方帮助与测试脚本，**不是**凭空编造的「经验口诀」。

### 命令怎么分层

仓内 `developtools/hdc/test/scripts/help.log` 与 `testModule/test_hdc_help.py` 把命令大致分成几层，课堂上这样记即可：

- **全局**：`hdc -h` / `-v` / `-t <connectkey>`  
- **会话**：`list targets [-v]`、`tconn <key> [-remove]`  
- **服务**：`wait`、`tmode port [port]`、`tmode port close`  
- **任务**：file、fport、install、uninstall、hilog、shell 等  

**connect key** 就是 `list targets` 首列设备标识；**hdcd** 是设备侧守护进程（`developtools/hdc/src/daemon/etc/hdcd.cfg` 中 `services.name=hdcd`）。

成功的最低标准：

1. `hdc -v` 有输出，且版本符合第 5 章；  
2. `list targets` 非空（推荐再看 `-v` 的 USB/TCP 状态）；  
3. 能 `install` 成功，课程要求时用 `bm` 查到包名；  
4. `hdc hilog` 有日志流，或已落盘可打开。

***

## 2.2 调试环境准备

三个桌面平台结构对等，教室可以混用。

**Windows**  
安装与第 5 章匹配的 hdc（通常随 DevEco / command-line tools）；必要时装 USB 驱动；放行防火墙对 hdc 的拦截；设备管理器中设备无感叹号。

**macOS**  
给 hdc 可执行权限并配好 PATH；允许终端访问；USB 首次连接按系统提示信任。

**Linux**  
按需配置 udev；当前用户加入 dialout / plugdev 等组；PATH 指向 hdc。

开课前先在本机跑通：

```bash
hdc -v
hdc list targets
```

数据线必须能传数。版本对不上时先别装包，回到第 5 章对齐工具链；`hdc checkserver` 可帮助发现 PC 上多套 hdc 冲突。

***

## 2.3 USB 连接与鉴权

```mermaid
flowchart TB
  a[设备已开 USB 调试]
  b[数据线连接 PC]
  c[授权弹窗点允许]
  d[hdc list targets]
  e{列表非空?}
  f[用 -t 指定设备继续操作]
  g[换线换口 / 重开调试 / 查驱动]

  a --> b --> c --> d --> e
  e -->|是| f
  e -->|否| g --> d
```

**图 2-1 USB 连接流程**

单机最小路径就是上图。多设备时务必用 `-t <connectkey>`，并把物理编号与 connect key 登记到座位表（见 2.8）。

### 基础命令

```bash
hdc list targets
hdc list targets -v
hdc -t <connectkey> shell id
```

`list targets -v` 在官方测试里会解析形如 `USB\tConnected\tlocalhost` 的行拿到 sn，再对每台设备执行 `shell id`（期望输出含 `uid=`）。相关脚本：

- `developtools/hdc/test/scripts/testModule/test_hdc_list_targets.py`  
- `developtools/hdc/test/scripts/testModule/test_hdc_usb.py`（多 USB、断连后 `hdc wait` 再 list）

### 排障（只记一遍）

| 症状 | 先做 | 再做 |
|------|------|------|
| list 为空 | 换数据线 / USB 口 | 重开 USB 调试，再 `list targets -v` |
| 多机搞混 | 一律加 `-t` | 对照座位登记表 |
| 通信偶发断 | 拔插 | `hdc wait` 后再 list（见 test_hdc_usb） |
| 仅能充电 | 换传数线；确认 USB 用途不是「仅充电」 | 查 Windows 驱动 |

***

## 2.4 网络调试连接

适合教室无线、不便拖线的场景。前提：设备与 PC **同网段**，且路由器没有开 AP 隔离。

```mermaid
flowchart TB
  a[设备与 PC 同网段]
  b[打开网络调试并记下 IP/端口]
  c[hdc tconn IP:端口]
  d[hdc list targets]
  e{成功?}
  f[按 connect key 后续操作]
  g[查隔离/防火墙/端口]

  a --> b --> c --> d --> e
  e -->|是| f
  e -->|否| g --> c
```

**图 2-2 网络调试连接流程**

课后建议关闭网络调试或执行 `tmode port close`，降低被误连风险。IP 变化后需要重新 tconn。不要对公网暴露调试端口。

### 课堂进阶：tmode / tconn / fport

下列序列来自官方 TCP 测试。**端口号是测试常量**，课堂不得照抄成「产品默认端口」：

```bash
hdc tmode port 12345
hdc wait
hdc fport tcp:22345 tcp:12345
hdc tconn 127.0.0.1:22345
hdc list targets
hdc -t 127.0.0.1:22345 shell id
```

证据与断言见：

- `developtools/hdc/test/scripts/testModule/test_hdc_tcp.py`：`tmode port` 后可用 `shell param get persist.hdc.port` 核对；`fport` 成功为 `Forwardport result:OK`；`tconn` 成功为 `Connect OK`；错误 IP/端口会报 `[Fail]IP:Port incorrect` 等；结束用 `tmode port close`。  
- `developtools/hdc/test/scripts/testModule/test_hdc_tmode.py` 与 `hdcd.cfg`：enable tcp 时 netstat 可见 hdcd LISTEN；tcp 与 usb 都 disable 时 cfg 会 `stop hdcd`。

课堂登记时记下：设备 IP、tconn 目标、`list targets` 首行、是否已 close。一张表够用，不要复制十几份空表。

***

## 2.5 应用安装与卸载

常用命令（与 help / 官方测试对齐）：

```bash
hdc install <path.hap>
hdc install -r <path.hap>
hdc install -s <path.hsp>
hdc -t <connectkey> install <path.hap>
hdc uninstall <bundleName>
hdc uninstall -k <bundleName>
hdc uninstall -s <bundleName>
```

| 操作 | 说明 | 失败常见原因 |
|------|------|--------------|
| `install` | 安装 HAP | 签名、API、已有更高版本 |
| `install -r` | 替换安装 | 忘了加 `-r` |
| `install -s` | 共享库 HSP | 缺 `-s` |
| `-t` | 指定设备 | connect key 错；多机未指定会提示确认设备 |
| `uninstall` / `-k` / `-s` | 卸载 / 保留数据 / 卸 HSP | 包名或选项格式错误 |

成功判据：命令返回成功；桌面出现图标，或课程指定的 `bm` 查询能看到包名。签名与 API 问题对照第 5、10 章。

官方测试使用的示例包名（供对照，不是 pd34 必装应用）见 `test_hdc_install.py`：例如 `AACommand07.hap` → `com.example.aacommand07`，HSP `libA_v10001.hsp` → `com.example.liba`。多选项时，选项与其参数须在同一对英文双引号内：

```bash
hdc install -r "path/AACommand07.hap"
hdc install -s "path/libA_v10001.hsp"
hdc install -r "-w 180" "-u 100" -p "path/AACommand07.hap"
hdc uninstall -k com.example.aacommand07
```

多设备同时连接且未加 `-t` 时，install 可能提示 `please confirm a device by help info`（见 `test_hdc_tcp.py`）。

***

## 2.6 日志抓取与崩溃分析

### hilog

```bash
hdc hilog
hdc shell hilog -h
hdc hilog > D:\logs\YYYYMMDD_设备编号_用例.log
```

help 说明：`hilog [-h|parse]` 显示设备日志；`parse` 解析本地 hilog 文件。落盘文件建议命名为 `日期_设备编号_用例`。过滤 tag 按课程要求来。

仓内相关证据：`help.log`、`test_hdc_shell.py`、`test_hdc_zenith.py`——例如 `hdc shell hilog` 可持续输出；无效参数 `hdc shell hilog -v xxx` 会报 `Invalid argument`。

### 崩溃

复现后导出 hilog，并尽可能导出 faultlogger 相关目录。仓内测试常探测 `data/log/faultlog/faultlogger/`（以当前系统实际路径为准）。最小分析字段：进程名、时间、崩溃类型、栈顶帧；再归类为应用问题、系统问题或第 9 章已知 FAQ。

```mermaid
flowchart TB
  c1[复现崩溃]
  c2[导出 hilog + faultlog]
  c3[记录包名与版本]
  c4[提取栈顶]
  c5[归类应用/系统/已知FAQ]

  c1 --> c2 --> c3 --> c4 --> c5
```

**图 2-3 日志与崩溃处理流程**

***

## 2.7 远程与端口转发

PC 与设备之间需要转发本地端口（调试 Web、工具代理等）时使用：

```bash
hdc fport tcp:<local> tcp:<remote>
hdc rport tcp:<remote> tcp:<local>
hdc fport ls
hdc fport rm tcp:<local> tcp:<remote>
```

证据见 `test_hdc_fport.py`：fport 成功输出 `Forwardport result:OK`；`fport ls` 可见任务；rport 列表含 `Reverse`；移除用 `fport rm`。

教室若开了 AP 隔离，改用 USB 或申请关隔离。禁止把调试端口映射到公网。

另外：当 `persist.hdc.control=false` 时，`hdcd.cfg` 会关闭 shell / file / fport 控制能力。课堂不得把「关掉 control」当成默认 workaround。

***

## 2.8 批量实训调试规范

课前建议逐项确认：设备编号贴纸完好、电量足够、开发者选项与 USB 调试已开、数据线可用、hdc 版本符合第 5 章、座位与 connect key 已登记。

课后还原：卸载本课测试 HAP、关闭网络调试或 `tmode port close`、清理桌面临时文件、日志按要求交卷或删除含隐私内容、设备归还充电位。

编号规则建议 `机房号-排-座`，与 connect key 对照表一式两份。Hub 并发先小规模验证；失败机隔离，不要占用共用口拖垮整排。

座位登记表（课堂自行复制增行即可）：

| 物理编号 | connect key | 课前 | 课后 |
|----------|-------------|------|------|
| | | | |

***

## 2.9 约束与边界

1. **适用范围**：仅本交付的 pd34 实训/项目机。  
2. **操作**：禁止把「关闭签名校验」写成课堂默认步骤；装包走正常 bm / hdc 链路。  
3. **环境**：工具链遵循第 5 章；自带线导致故障时先换线复核，避免误判设备坏。  
4. **安全**：禁止公网暴露网络调试；课后关闭不必要的 tmode / 网络调试。  

仓内与安全启动相关的事实：`hdcd.cfg` 在 `boot && const.runmode=normal && const.secure=1` 条件下会 `setparam const.hdc.secure 1`；hdcd 默认 `disabled : 1`、`start-mode : condition`，是否运行依赖产品与参数条件——学员不要手工改这些当「修复手段」。

***

## 2.10 本章交付检查与命令速查

**命令速查**

| 目的 | 命令 |
|------|------|
| 版本 | `hdc -v` |
| 帮助 | `hdc -h` / `hdc help` |
| 列表 | `hdc list targets` / `-v` |
| 等待设备 | `hdc wait` |
| 指定设备 | `hdc -t <connectkey> ...` |
| TCP 连接 | `hdc tconn <ip:port>` |
| 端口模式 | `hdc tmode port [port]` / `tmode port close` |
| 安装 | `hdc install [-r\|-s] xxx.hap` |
| 卸载 | `hdc uninstall [-k\|-s] bundleName` |
| 日志 | `hdc hilog` |
| 转发 | `hdc fport` / `hdc rport` |

**交付检查**

1. USB 或网络至少一种方式 list targets 成功；  
2. 能 install / uninstall 课程 HAP；  
3. 能导出一份 hilog；  
4. 已知课后关闭网络调试的要求；  
5. 证据路径可追溯到本仓库 cited 文件。

**推荐练习（约 30 分钟）**

1. `hdc list targets -v`  
2. `hdc -t <key> shell id`  
3. `hdc install -r <课程 HAP>`  
4. `hdc uninstall <bundleName>`  
5. `hdc hilog` 重定向约 60 秒  

***

*文档结束：第 2 章。正文参数以 cited 仓库文件为准；UI 菜单以真机为准。*
