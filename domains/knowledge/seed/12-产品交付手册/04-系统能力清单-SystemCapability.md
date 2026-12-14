# 第 4 章 系统能力清单（SystemCapability）

> 产品：pd34（OpenHarmony 6.1-LTS 产品线）  
> 固件基线：见 [第 5 章](./05-SDK与API版本匹配说明.md)  
> 硬件边界：见 [第 3 章](./03-硬件规格说明书-应用适配版.md)  
> 文档版本：v0.3  
> 修订日期：2026-12-02  
> 适用对象：应用开发、适配验收、实训讲师  
> 说明：**编入**（config.json 的 95 个 component）≠ **运行时 SysCap 为 true**；最终能力以镜像内产出、应用 `canIUse` / 真机验证为准。  
> 本章验收标准：能解释三层证据；能列出 pd34 config 中四条显式 syscap 覆盖；知道命名校验与「本机全开」的区别。

***

## 目录

- [4.1 本章说明与验证方法](#41-本章说明与验证方法)
- [4.2 产品 config 显式 SysCap 覆盖](#42-产品-config-显式-syscap-覆盖)
- [4.3 部件 bundle 声明的 SysCap](#43-部件-bundle-声明的-syscap)
- [4.4 syscap_rule.json 与命名校验](#44-syscap_rulejson-与命名校验)
- [4.5 按子系统映射的能力域](#45-按子系统映射的能力域)
- [4.6 与第 3 章硬件规格的交叉](#46-与第-3-章硬件规格的交叉)
- [4.7 应用声明建议](#47-应用声明建议)
- [4.8 能力排查流程](#48-能力排查流程)
- [4.9 约束与边界](#49-约束与边界)
- [4.10 本章交付检查](#410-本章交付检查)

***

## 4.1 本章说明与验证方法

SystemCapability（系统能力）是 OpenHarmony 对外的能力命名空间。应用通过 ArkTS 的 `canIUse('SystemCapability.xxx')` 或 API 文档标注判断是否可调用。

本章三层证据：

1. **产品裁剪**：`vendor/openvalley/pd34/config.json` 中部件级 `syscap` 数组（显式 true/false）；
2. **部件 bundle**：如 `neural_network_runtime` 声明 `SystemCapability.AI.NeuralNetworkRuntime`；
3. **SDK 规则库**：`interface/sdk_c/build-tools/capi_parser/src/coreImpl/check/rules/syscap_rule.json` 中的合法名称全集（用于拼写校验，**不**等于设备全开）。

真机验证示例：

```bash
hdc shell param get const.product.software.version
# 应用内： canIUse('SystemCapability.Multimedia.Camera.Core')
```

```mermaid
flowchart TD
  CFG[config.json 95 components]
  BND[bundle.json syscap 字段]
  RULE[syscap_rule.json 名称库]
  IMG[产品镜像 syscap 产出]
  APP[应用 canIUse]
  CFG --> IMG
  BND --> IMG
  RULE -.校验命名.-> APP
  IMG --> APP
```

***

## 4.2 产品 config 显式 SysCap 覆盖

以下条目在 `vendor/openvalley/pd34/config.json` 中以**字面量**出现（仓内仅此四处部件级 syscap 字符串）：

| 子系统/组件 | SysCap 表达式 | 含义 |
|-------------|---------------|------|
| nfc | SystemCapability.Communication.NFC.CardEmulation = **false** | 未交付卡模拟能力 |
| netmanager_ext | SystemCapability.Communication.NetManager.NetFirewall = **false** | 未交付网络防火墙能力 |
| core_service (telephony) | SystemCapability.Telephony.CoreService.Esim = **false** | 未交付 eSIM |
| window_manager | SystemCapability.Window.SessionManager = **true** | 明确打开会话管理能力 |

window 子系统摘录：

```json
"syscap": [
  "SystemCapability.Window.SessionManager = true"
]
```

***

## 4.3 部件 bundle 声明的 SysCap

### 4.3.1 Neural Network Runtime

**路径：** `foundation/ai/neural_network_runtime/bundle.json`

```json
"syscap": [ "SystemCapability.AI.NeuralNetworkRuntime" ]
```

pd34 的 `config.json` **ai** 子系统编入 mindspore、core_speech、core_vision、zaiagent。NNRt 是否打进镜像取决于全量依赖解析，应用侧仍以 `canIUse` 为准。

### 4.3.2 zaiagent（PicoClaw）

**路径：** `foundation/ai/picoclaw/bundle.json`——**未**列出 syscap 字符串。

**路径：** `foundation/ai/picoclaw/vendor/etc/init/zaiagent.cfg`——服务 `zaiagent` 为 boot 启动，声明 8 项系统权限（含 `ohos.permission.START_ABILITIES_FROM_BACKGROUND` 等）。

第三方应用**不应**假设可随意拉起 zaiagent；不能通过 `canIUse` 判断其存在，应按系统服务权限隔离处理。

***

## 4.4 syscap_rule.json 与命名校验

**路径：** `interface/sdk_c/build-tools/capi_parser/src/coreImpl/check/rules/syscap_rule.json`

该 JSON 数组含 **240+** 条合法 `SystemCapability.*` 字符串，供 C API / 静态检查拼写，**不是**「pd34 全部开启列表」。完整枚举以仓内文件为准，本章**不**整表粘贴。

按域节选（均存在于规则库）：

**ArkUI / Window**

- SystemCapability.ArkUI.ArkUI.Full、SystemCapability.ArkUI.UiAppearance  
- SystemCapability.Window.SessionManager  
- SystemCapability.WindowManager.WindowManager.Core、MutiScreen  

**通信**

- SystemCapability.Communication.WiFi.Core、Bluetooth.Core、NFC.Core  
- SystemCapability.Communication.NFC.CardEmulation（产品在 config 标 false）  

**多媒体**

- SystemCapability.Multimedia.Camera.Core  
- SystemCapability.Multimedia.Media.AVPlayer、Audio.Renderer  
- SystemCapability.Multimedia.Image.Core  

**AI / 安全**

- SystemCapability.AI.MindSporeLite、SystemCapability.AI.NeuralNetworkRuntime  
- SystemCapability.Security.Huks.Core、SystemCapability.Security.AccessToken  

**常见误写：**

| 误写 | 规则库写法 |
|------|------------|
| WindowManager.Session | SystemCapability.Window.SessionManager |
| AI.NeuralNetwork | SystemCapability.AI.NeuralNetworkRuntime |

交付时可对镜像导出的 syscap 与附录 B 部件表做 diff 脚本，规则库仅作命名对照。

***

## 4.5 按子系统映射的能力域

统计来源：附录 B — subsystem 数 31，component 数 **95**。

| 子系统（节选） | 编入组件数 | 与应用相关的典型 SysCap 域 |
|----------------|------------|---------------------------|
| arkui | 2 | ArkUI.Full, UiAppearance |
| window | 1 | SessionManager（显式 true） |
| communication | 5 | WiFi/BT/NFC（CardEmulation 裁剪） |
| multimedia | 4 | Camera, Media, Image |
| graphic | 7 | Graphic2D, Vulkan |
| ai | 4 | MindSporeLite, NNRt（bundle） |
| hmms | 12 | map, pen, visionkit 等（编入≠全开） |

***

## 4.6 与第 3 章硬件规格的交叉

| 硬件证据 | 相关 SysCap | 注意 |
|----------|-------------|------|
| dpi=240 | ArkUI vp 换算 | 非 SysCap 字段 |
| freeMultiWindow | Window.SessionManager | 需 true + 真机 |
| camera HCS | Multimedia.Camera.Core | 应用不直读 HCS |
| bt_device_config | Communication.Bluetooth.Core | 与 syscap 裁剪无关 |

***

## 4.7 应用声明建议

在 `module.json5` 中：

1. `deviceTypes` 应包含与产品一致的平板形态；  
2. 对 config 裁剪为 false 的 SysCap，对应 API 入口应 feature 降级；  
3. 相机类 permissions 可参考 `applications/standard/camera/product/tablet/src/main/module.json5`（学员勿照抄全表，见第 6 章）；  
4. 勿在 metadata 中写死未验证的 SysCap 列表。

***

## 4.8 能力排查流程

```mermaid
sequenceDiagram
  participant AppDev as 应用开发者
  participant Doc as 本章清单
  participant CFG as config.json
  participant DUT as 真机
  AppDev->>Doc: API 需要某 SysCap
  AppDev->>CFG: 查部件 syscap 裁剪
  AppDev->>DUT: canIUse 验证
  alt false
    AppDev->>AppDev: 降级 UI
  end
```

步骤摘要：

1. 在文档或 Kit 说明中确认所需 SysCap 名称（与 syscap_rule.json 拼写一致）；  
2. 查 config.json 是否有 `= false` 字面量；  
3. 真机 `canIUse`；  
4. 仍失败时查权限（第 6 章）与第 9 章 FAQ，勿假设 SDK 文档即等于本镜像全开。

***

## 4.9 约束与边界

1. **禁止**把 syscap_rule.json 全表当作「本机全部支持」；  
2. **禁止**忽略 config.json 中的 `= false` 字面量；  
3. **zaiagent** 无 syscap 字段，不能通过 canIUse 判断；  
4. **NeuralNetworkRuntime** 有 bundle 声明，仍需推理驱动与模型部署验证；  
5. **hmms** 多组件编入仅表示产品包可构建，商店/地图等能力需单独验收；  
6. 版本升级后重新导出镜像 SysCap 与附录 B diff。

***

## 4.10 本章交付检查

| # | 项 | 方法 |
|---|-----|------|
| 1 | SessionManager | canIUse true |
| 2 | NFC CardEmulation | canIUse false 或 API 不可用 |
| 3 | NNRt | bundle + 真机推理冒烟（若课程涉及） |
| 4 | Camera.Core | 相机 Demo 可打开 |
| 5 | 95 components | 与附录 B 一致 |

部件编入与 syscap 细表见 [附录 B](./附录B-pd34部件编入清单.md)；规则库全量见仓内 `syscap_rule.json`。