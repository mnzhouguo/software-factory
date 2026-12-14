# 03 案例：NFC 磁吸扩展壳驱动适配

本文以本仓 **FM17550 + 共享 POGO 磁吸口** 为例，说明如何把「NFC 扩展壳」接到平板。  
**全文只围绕一级四层架构展开**：每层写清本质、实体、交接、工程落点与落地要点；不平行重复讲第二套结构。

前置：[01-业务与逻辑说明.md](./01-业务与逻辑说明.md)、[02-技术框架说明.md](./02-技术框架说明.md)。  
仓内说明：`device/soc/unisoc/p7885/hardware/nfc/fm17550/README.md`、`hardware/seri_kb/probe/README.md`。

---

## 目录

- [专业概念速查](#专业概念速查)
- [1. 一级框架总览](#1-一级框架总览)
- [2. ① 标签域](#2--标签域)
- [3. ② 接入域](#3--接入域)
- [4. ③ 系统域](#4--系统域)
  - [4.1.1 二级架构（系统域内部）](#411-二级架构系统域内部)
- [5. ④ 业务域](#5--业务域)
- [6. 四层串起来：一次读卡](#6-四层串起来一次读卡)
- [7. 按层从 0 落地检查表](#7-按层从-0-落地检查表)
- [8. 本仓路径索引（按层）](#8-本仓路径索引按层)

---

## 专业概念速查

阅读后文前，先统一下列术语。**UART** 是本案例主机与壳内芯片之间的数据通道，务必先读清。

| 概念 | 是什么 | 在本案例中的含义 / 备注 |
|------|--------|-------------------------|
| **UART** | **Universal Asynchronous Receiver/Transmitter**，通用异步收发器。一种按比特串行、双方约定波特率、无需共享时钟线的点对点通信接口。常见引脚：TX（发）、RX（收），另可有地与供电。软件侧通常映射成串口设备（如 Linux 的 `/dev/ttyS*`）。 | 平板 SoC 的某一路 UART 接到磁吸口数据脚，运行时节点为 **`/dev/ttyS2`**。主机经这条线向 FM17550 发「读/写寄存器」字节流，再收回应答。键盘与 NFC 壳**共用同一路 UART**，故必须由系统域仲裁谁可 open。**不是 USB、不是网线、不是应用业务协议**——只是底层比特管道；其上的寄存器帧格式由 `fm17550_core` 解释。 |
| **串口** | 对 UART 在操作系统里的习惯叫法；用户态通过 open/read/write 使用。 | 文中「开串口」≈ `open("/dev/ttyS2")`；权限见 `fm17550.cfg`。 |
| **POGO** | 弹簧顶针式磁吸连接器，靠磁吸定位、顶针接触供电与信号。 | 键盘与 NFC 壳共用的物理口；口上除电源外还有 UART 等信号。 |
| **设备节点** | 内核把设备暴露给用户态的特殊文件（多在 `/dev/`）。 | 本案例关键：`/dev/ttyS2`（UART 数据）、`/dev/sipo_device`（连接器控制）。 |
| **ioctl** | 对设备节点的「控制命令」调用（非普通读写），用于查状态、设参数等。 | 对 `/dev/sipo_device`：`POGO_GET_STATUS`（在位）、`POGO_SET_POWER`（上下电）。 |
| **寄存器** | 芯片内部可寻址的配置/状态存储单元；主机读写寄存器即指挥芯片。 | FM17550 经 UART 做寄存器事务；如读 `0x37` 得版本 `0xa1`。 |
| **射频 / 近场** | 标签与读写器之间靠电磁耦合传能量与数据，距离通常厘米级。 | ① 标签域：标签 ↔ 壳天线/FM17550；**不经过** UART。 |
| **NCI** | NFC Controller Interface，主机与 NFC 控制器之间的接口约定。 | 本方案走用户态 **vendor NCI native**（厂商 so），不走 NFC HDI / TMS 内核 NFC。 |
| **INciNativeInterface** | 系统 NFC 服务约定的厂商后端接口。 | 由 **`libnci_native_vendor.z.so`** 实现；`nfc_service` 加载后调用。 |
| **dlopen** | 运行时动态加载 `.so` 共享库。 | `nci_native_selector` → 加载厂商 `libnci_native_vendor.z.so`。 |
| **`.z.so`** | OpenHarmony 上常见的动态库后缀形态（共享对象）。 | **`libnci_native_vendor.z.so`** = 厂商提供的 NFC 后端交付物。 |
| **`sys.sipo.module`** | 系统参数，记录磁吸口当前归属模块。 | 值为 `nfc` 时厂商后端才可占用 UART；由连接器仲裁写入。 |

---

## 1. 一级框架总览

整条链路只做一件事：**让应用能稳定使用贴在天线前的 NFC 标签**，并处理好磁吸口上键盘与 NFC 壳的互斥。

```text
① 标签域：NFC 标签  ←射频→  NFC 扩展壳（FM17550 + 天线）
② 接入域：扩展壳    ←磁吸口→  平板（与键盘互斥共用 POGO）
③ 系统域：连接器仲裁 + 厂商 libnci_native_vendor.z.so + nfc_service
④ 业务域：应用经系统 NFC 能力使用标签
```

```mermaid
flowchart LR
  TAG[NFC 标签 / 卡片]
  SHELL[NFC 扩展壳]
  POGO[磁吸共享口]
  PHONE[平板系统<br/>仲裁 · 后端 · NFC服务]
  APP[应用业务]

  TAG <-->|① 近场读写| SHELL
  SHELL <-->|② 扣上扩展口| POGO
  POGO <-->|② 供电与通信| PHONE
  PHONE <-->|④ 系统 API| APP

  KB[键盘] -.->|同口互斥| POGO
```

**总原则：** 标签不直连应用；标签只和壳射频对话；壳经磁吸口进系统；系统把「读到的标签」变成业务能力。

| 层 | 一句话 | 适配是否主战场 |
|----|--------|----------------|
| ① 标签域 | 标签怎么被壳读到 | 芯片选型/天线；软件主要指挥壳 |
| ② 接入域 | 壳怎么挂上平板、与键盘共口 | **是**（节点、供电、在位、串口） |
| ③ 系统域 | 系统怎么管壳并提供 NFC | **是**（仲裁、厂商 `libnci_native_vendor.z.so`、nfc_service、产品开关） |
| ④ 业务域 | 应用怎么用标签 | 否（只调 API） |

---

## 2. ① 标签域

### 2.1 这一层是什么

**标签域**处理「外部标签/卡片」与「扩展壳上的读写器」之间的近场关系。  
本质是：**电磁能量 + 调制数据**，不是网线，也不是应用直接读写文件。

```mermaid
flowchart LR
  TAG[NFC 标签]
  RF[近场耦合]
  CHIP[FM17550 + 天线]

  TAG <-->|能量与数据| RF
  RF <--> CHIP
```

### 2.2 层内实体与职责

| 实体 | 做什么 | 不做什么 |
|------|--------|----------|
| **NFC 标签/卡片** | 被场激活，按 NFC 规范应答 | 不连接平板应用 |
| **天线** | 完成近场耦合 | 不跑业务逻辑 |
| **FM17550** | 射频前端 + 底层协议；结果进寄存器/缓冲 | 不管 UI、账号、哪个 App 读卡 |

芯片能处理的本质能力：开场/关场、寻卡、收发底层帧、把结果变成数字状态。  
主机要「读卡」，最终都是在消费这些结果的升维形态。

### 2.3 和上下层的交接

| 方向 | 交接什么 |
|------|----------|
| ← 来自 ②③ | 壳已上电；主机经串口指挥芯片（寄存器读写） |
| → 交给 ③ | 「场里有没有卡、卡回了什么」的原始/解析结果 |

### 2.4 本仓落点（指挥芯片的协议软件）

标签域的射频在芯片内完成；**主机侧把寄存器事务跑通**的代码在：

| 路径 | 作用 |
|------|------|
| `hardware/nfc/fm17550/fm17550_core.cpp` | 寄存器协议、初始化、寻卡/解析 Tag |
| `fm17550_core.h` | `Serial` / `Reader` / `Tag` 等抽象 |
| `fm17550_core_test.cpp` | 主机单测 |

版本特征（探测与初始化共用）：读寄存器 `0x37`，期望 `0xa1`。

```346:350:device/soc/unisoc/p7885/hardware/nfc/fm17550/fm17550_core.cpp
    if (!read("version_read", 0x37, version))
...
    if (version != 0xa1) {
```

**本层落地要点：** 先单独验证「能初始化芯片、能寻到真卡」，再接到系统接口。

---

## 3. ② 接入域

### 3.1 这一层是什么

**接入域**处理扩展壳如何成为平板上的外设：磁吸扣合、供电、在位、数据通道，以及与键盘共用同一物理口。

```mermaid
flowchart LR
  SHELL[NFC 扩展壳]
  KB[键盘]
  POGO[磁吸共享口]
  DEV[平板接入能力<br/>供电·在位·UART]

  SHELL -.-> POGO
  KB -.->|互斥| POGO
  POGO <--> DEV
```

### 3.2 层内两段通道（不要混）

| 通道 | 节点/手段 | 本质 |
|------|-----------|------|
| **连接器控制** | `/dev/sipo_device` + ioctl | 查是否吸合、给模块上下电复位 |
| **数据通信** | `/dev/ttyS2`（**UART**） | 主机与壳内芯片的寄存器字节流 |

**UART 备注（接入域关键）：**

1. **物理**：磁吸口上的串行数据线，接 SoC 的 UART 控制器与壳内 FM17550 的串口侧。  
2. **系统**：内核把该控制器暴露为 `/dev/ttyS2`；用户态 `open/read/write` 即收发字节。  
3. **语义**：线上跑的是芯片寄存器协议（见 `fm17550_core`），不是 NFC 标签内容本身；标签内容经射频进芯片后，再由主机通过 UART 读出。  
4. **共享**：键盘也走同一 `ttyS2` → ② 只提供通路，③ 仲裁决定谁能 open。  

术语总表见文首 [专业概念速查](#专业概念速查)。

接口像「读写设备文件」，语义分别是 **供电/在位控制** 与 **寄存器事务**，不是往磁盘写业务文件。

```7:8:device/soc/unisoc/p7885/hardware/nfc/fm17550/pogo_uart.h
constexpr unsigned long POGO_GET_STATUS = _IO('s', 0);
constexpr unsigned long POGO_SET_POWER = _IOW('s', 1, int);
```

权限示例（让 NFC 用户能进这两扇门）：

```6:9:device/soc/unisoc/p7885/hardware/nfc/fm17550/fm17550.cfg
                "chown root nfc /dev/ttyS2",
                "chmod 660 /dev/ttyS2",
                "chown root nfc /dev/sipo_device",
                "chmod 660 /dev/sipo_device"
```

### 3.3 和上下层的交接

| 方向 | 交接什么 |
|------|----------|
| ← 来自硬件 | 壳/键盘扣在 POGO 上 |
| → 交给 ③ | 可 open 的节点、可 ioctl 的在位/供电、可通信的串口；「口上有模块」的物理前提 |

**互斥的物理事实：** 键盘与 NFC 壳共用 `ttyS2`；谁准用，由 **③ 系统域** 的仲裁决定，接入域只提供共用通路。

### 3.4 本层落地要点

1. 平台/内核先提供稳定的 `ttyS2`、`sipo_device` 与 `POGO_*`。  
2. 用户态适配**使用**这些节点（见 `fm17550_vendor.cpp` 的 `OpenPort`：open sipo → 在位 → 断电/上电 → open ttyS2）。  
3. 配好 `fm17550.cfg` 权限，避免 EACCES。

---

## 4. ③ 系统域

### 4.1 这一层是什么

**系统域**把「口上的 NFC 壳」组织成**系统可共享的 NFC 能力**，并维护与键盘的互斥秩序。

### 4.1.1 二级架构（系统域内部）

系统域固定拆成三块；**中间一块的实体交付物就是厂商提供的动态库**：

| 子块 | 角色 | 关键实体 |
|------|------|----------|
| A 连接器仲裁 | 决定磁吸口归谁 | `sipo_connector_service` → `sys.sipo.module` |
| B NFC 厂商后端 | 实现本机芯片适配 | **厂商提供** `libnci_native_vendor.z.so` |
| C nfc_service | 加载后端、对外提供系统 NFC | `foundation/communication/nfc/` |

```mermaid
flowchart TB
  CONN[A 连接器仲裁<br/>sipo_connector_service]
  SO["B NFC 厂商后端<br/>libnci_native_vendor.z.so<br/>（厂商提供）"]
  SVC[C nfc_service<br/>dlopen 加载厂商 so]

  CONN -->|sys.sipo.module=nfc<br/>授权占用共享口| SO
  SVC -->|nci_native_selector<br/>dlopen| SO
  SO -->|实现 INciNativeInterface| SVC
```

**二级架构要点：** `nfc_service` 不内置 FM17550 细节；它通过约定去加载 **厂商提供的 `libnci_native_vendor.z.so`**。该 so 实现 `INciNativeInterface`，并在打开串口前服从仲裁（`NfcOwnsConnector()`）。没有这份 so，系统域就缺了芯片适配这一环。

### 4.2 子块 A：连接器仲裁

| 项 | 说明 |
|----|------|
| **做什么** | 读真实在位；协议探测是键盘还是 NFC；写 `sys.sipo.module`；启停对应服务 |
| **目录** | `hardware/connector/`、`hardware/seri_kb/probe/` |
| **关键进程** | `sipo_connector_service` |

```21:27:device/soc/unisoc/p7885/hardware/connector/connector_ownership.h
constexpr const char *MODULE_PARAMETER = "sys.sipo.module";
inline bool NfcOwnsConnector()
{
    char module[16] = {};
    return GetParameter(MODULE_PARAMETER, "none", module, sizeof(module)) > 0 &&
        std::strcmp(module, "nfc") == 0;
}
```

探测 NFC：连续读版本得 `0xa1`（`module_probe.c`）。  
**无 `nfc` 授权时，后端不得占用串口。**

### 4.3 子块 B：NFC 厂商后端（`libnci_native_vendor.z.so`）

本子块在二级架构中的**对外形态**就是厂商 so；源码与 so 是一体两面：

| 项 | 说明 |
|----|------|
| **厂商交付物** | **`libnci_native_vendor.z.so`**（由板级/芯片适配产出，供 `nfc_service` 加载） |
| **源码** | `hardware/nfc/fm17550/`：`fm17550_vendor.cpp` + `fm17550_core.cpp` |
| **做什么** | 实现 `INciNativeInterface`；经接入域指挥 FM17550；把结果变成 Tag/读写能力 |
| **构建目标** | `BUILD.gn` → `nci_native_vendor` |
| **路线** | 用户态 vendor NCI，**不走** NFC HDI / TMS 内核 NFC（见该目录 README） |

打开通路时必须先过仲裁（共享口宏开启时）：

```112:117:device/soc/unisoc/p7885/hardware/nfc/fm17550/fm17550_vendor.cpp
#ifdef SIPO_SHARED_CONNECTOR
        if (!SipoConnector::NfcOwnsConnector()) {
            LogOwnershipDenied("open_port");
            return false;
        }
#endif
```

本层完成升维：**寄存器/帧 → Tag 对象 → 系统原生 NFC 接口。**

### 4.4 子块 C：nfc_service 与产品使能

| 项 | 说明 |
|----|------|
| **做什么** | 管开关、权限、生命周期；向上提供系统 NFC |
| **与二级架构的衔接** | **`dlopen` 加载厂商提供的 `libnci_native_vendor.z.so`**，再经 `INciNativeInterface` 调用 |
| **目录** | `foundation/communication/nfc/` |
| **加载约定** | `nci_native_selector.cpp` → `libnci_native_vendor.z.so` |

产品打开本路径：

```240:244:vendor/openvalley/pd34/config.json
          "component": "nfc",
          "features": [
            "nfc_use_vendor_nci_native = true",
            "nfc_shared_connector_enabled = true"
          ],
```

构建挂接：`fm17550/BUILD.gn`（`nci_native_vendor`）、`device/soc/unisoc/p7885/bundle.json`（`:fm17550`）。

### 4.5 和上下层的交接

| 方向 | 交接什么 |
|------|----------|
| ← ② | 设备节点与物理通路 |
| ← ① | 经壳得到的标签读写结果 |
| → ④ | 系统 NFC API / 服务能力 |

### 4.6 本层落地要点（系统域内顺序）

```text
仲裁可用（connector + probe）
  → core 协议可测通
  → 产出厂商 libnci_native_vendor.z.so（实现 INciNativeInterface）
  → cfg 权限 + BUILD/bundle/产品 feature
  → nfc_service 能 dlopen 该 so
```

调试期可有 `BYPASS_POGO_DETECT`；量产以连接器真实在位 + `sys.sipo.module` 为准。

---

## 5. ④ 业务域

### 5.1 这一层是什么

**业务域**只消费系统 NFC 能力，完成产品功能（展示、门禁、跳转等）。

```mermaid
flowchart LR
  SVC[nfc_service]
  APP[应用]
  BIZ[业务场景]

  SVC <-->|系统 NFC API| APP
  APP --> BIZ
```

### 5.2 层内原则

| 做 | 不做 |
|----|------|
| 调系统 NFC API | 直接 open `/dev/ttyS2`、`/dev/sipo_device` |
| 解释标签含义、走产品逻辑 | 实现芯片寄存器协议 |
| 处理用户可见结果 | 实现键盘/NFC 共口仲裁 |

**为何禁止应用直连设备节点：** 换壳、换芯片、共口仲裁都会穿透到每个 App，破坏 ①～③ 的分层。

### 5.3 本层验收

- 设置可开 NFC；贴标签有业务结果  
- 拔壳后能力停用且不崩；再扣上可恢复  
- 插键盘时不应与 NFC 抢串口导致双挂  

---

## 6. 四层串起来：一次读卡

```mermaid
sequenceDiagram
  participant Tag as ① 标签
  participant Shell as ① 壳
  participant Port as ② 磁吸口
  participant Conn as ③A 仲裁
  participant So as ③B 厂商 so
  participant Svc as ③C nfc_service
  participant App as ④ 应用

  Note over Port,Conn: 壳已扣上，sys.sipo.module=nfc
  App->>Svc: 请求 NFC / 等待标签
  Svc->>So: dlopen 后经 INciNativeInterface 调用
  So->>Conn: 确认 NfcOwnsConnector
  So->>Port: 供电与 UART
  Port->>Shell: 指挥读写器
  Shell->>Tag: 近场交换
  Tag-->>Shell: 响应
  Shell-->>So: 结果升维
  So-->>Svc: Tag / 读写能力
  Svc-->>App: 标签事件/数据
  App->>App: 业务处理
```

| 顺序 | 层 | 发生什么 |
|------|----|----------|
| 1 | ②③A | 壳扣上，仲裁写 `sys.sipo.module=nfc` |
| 2 | ④→③C | 应用经 `nfc_service` 使用 NFC |
| 3 | ③C→③B | 服务加载并调用厂商 `libnci_native_vendor.z.so` |
| 4 | ③B→②→① | so 经口指挥壳，与标签近场交换 |
| 5 | ①→③B→③C→④ | 结果经 so / 服务回到应用 |
| 6 | ④ | 完成业务 |

---

## 7. 按层从 0 落地检查表

按 **①→②→③→④** 依赖推进（不要从应用倒着做硬件）。

| 顺序 | 层 | 工作 | 退出条件 |
|------|----|------|----------|
| 1 | ② | 平台节点：ttyS2、sipo_device、POGO ioctl | 可在位、可上下电、可开串口 |
| 2 | ①③ | `fm17550_core` 协议 | 读到 `0xa1`，能寻卡 |
| 3 | ③B | `fm17550_vendor` + INciNativeInterface | **产出厂商 `libnci_native_vendor.z.so`** |
| 4 | ②③ | `fm17550.cfg` 等权限 | open 无权限失败 |
| 5 | ③B/C | BUILD + SoC bundle + 产品 config feature | 镜像含该 so，native/共享口开关打开 |
| 6 | ③A | connector + probe 仲裁 | 键盘/NFC 互斥正确 |
| 7 | ③C→③B→④ | `nfc_service` dlopen 该 so + 应用读卡 | 贴卡业务成功；插拔可恢复 |

---

## 8. 本仓路径索引（按层）

| 层 | 路径 |
|----|------|
| ① 标签域（协议/解析） | `device/soc/unisoc/p7885/hardware/nfc/fm17550/fm17550_core.*` |
| ② 接入域（节点约定/权限） | `pogo_uart.h`；`fm17550.cfg`；运行时 `/dev/ttyS2`、`/dev/sipo_device` |
| ③A 仲裁 | `hardware/connector/`；`hardware/seri_kb/probe/` |
| ③B 厂商后端 | **`libnci_native_vendor.z.so`**（源码 `fm17550_vendor.cpp` + `fm17550_core.cpp`；`BUILD.gn` → `nci_native_vendor`） |
| ③C 服务 | `foundation/communication/nfc/`（`nci_native_selector.cpp` **dlopen** 上述 so） |
| ③ 产品开关 | `vendor/openvalley/pd34/config.json`；`p7885/bundle.json` |
| ④ 业务 | 应用工程（只调系统 NFC API） |

---

**收束：**  
① 解决标签怎么被读；② 解决壳怎么接到平板；③ 解决系统怎么管壳并提供 NFC；④ 解决业务怎么用标签。  
驱动适配主战场在 **② 的通路** 与 **③ 的二级三块（仲裁 / 厂商 `libnci_native_vendor.z.so` / nfc_service）**；全文结构与落地顺序均按此组织。
