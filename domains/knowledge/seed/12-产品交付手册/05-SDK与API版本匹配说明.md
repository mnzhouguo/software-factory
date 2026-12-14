# 第 5 章 SDK 与 API 版本匹配说明

> 产品：pd34（OpenHarmony 6.1-LTS 产品线）  
> 文档版本：v0.3  
> 修订日期：2026-12-02  
> 适用对象：应用开发、实训讲师、集成工程师  
> 前置条件：已读第 3、4 章硬件与能力边界  
> 本章验收标准：能口头区分产品 config `api_version=8` 与构建 SDK `api_version=23`；应用工程对齐 **compileSdkVersion 23**；知晓 `enable_absystem=true` 对 OTA 的影响。

***

## 目录

- [5.1 版本基线总览（双重 api_version）](#51-版本基线总览双重-api_version)
- [5.2 产品与 SDK 的契约关系](#52-产品与-sdk-的契约关系)
- [5.3 enable_absystem 与 OTA](#53-enable_absystem-与-ota)
- [5.4 API 域与部件对照（节选）](#54-api-域与部件对照节选)
- [5.5 C API / Native 与 syscap](#55-c-api--native-与-syscap)
- [5.6 开发工具链与 hdc](#56-开发工具链与-hdc)
- [5.7 与第 3、4 章交叉索引](#57-与第-34-章交叉索引)
- [5.8 应用工程最低字段](#58-应用工程最低字段)
- [5.9 约束与边界](#59-约束与边界)
- [5.10 本章交付检查](#510-本章交付检查)

***

## 5.1 版本基线总览（双重 api_version）

本仓**同时存在**产品配置字段与构建 SDK 字段，名称都叫 `api_version`，**数值不同，禁止混用**：

| 口径 | 仓内值 | 路径 | 用途 |
|------|--------|------|------|
| **产品 config** `api_version` | **8** | `vendor/openvalley/pd34/config.json` | 产品组装/部分脚本识别 |
| **构建 SDK** `api_version` | **"23"** | `build/version.gni` | 预置 SDK 目录、工具链版本 |
| **构建 SDK 版本串** `sdk_version` | **"6.1.0.32"** | `build/version.gni` | SDK 包版本标识 |
| 系统预置相机 compileSdk | **23** | `applications/standard/camera/build-profile.json5` | 系统应用编译 SDK |
| 同上 compatibleSdk / targetSdk | **20** / **20** | 同上 | 兼容与目标 SDK |
| product version | 3.0 | `config.json` | 产品配置版本 |
| target_cpu | arm64 | `config.json` | |
| type | standard | `config.json` | 标准系统 |
| enable_absystem | true | `config.json` | OTA A/B 流式包选择 |
| inherit | rich.json + chipset_common.json | `config.json` | 继承公共部件 |

**证据摘录（构建侧）：**

```gni
# build/version.gni
sdk_version = "6.1.0.32"
api_version = "23"
```

**证据摘录（系统相机工程）：**

```json5
// applications/standard/camera/build-profile.json5
"compileSdkVersion": 23,
"targetSdkVersion": 20,
"compatibleSdkVersion": 20,
"runtimeOS": "OpenHarmony",
```

**实训 / 三方 HAP 默认对齐：** 以 `build/version.gni` 与系统样板工程为准（compileSdk **23**、compatibleSdk **≤23 且满足课程发版单**），**不要**把产品 `config.json` 的 `api_version: 8` 当成 DevEco 下拉框的唯一数字。

```mermaid
flowchart LR
  CFG["config.json api_version=8<br/>产品组装字段"]
  GNI["build/version.gni api_version=23<br/>SDK/工具链"]
  APP["应用 compileSdkVersion=23"]
  IMG[pd34 系统镜像 OH 6.1-LTS]
  CFG -.->|禁止直接等同| APP
  GNI --> APP
  APP --> HAP[HAP]
  HAP --> IMG
```

**图 5-1 两套 api_version 与应用工程关系**

***

## 5.2 产品与 SDK 的契约关系

OpenHarmony 产品通过 `config.json` 声明编入子系统组件（**95** 个 component，见 [附录 B](./附录B-pd34部件编入清单.md)）。SDK 暴露的 Kit/API 集合是开源组件与 product 裁剪的交集。

**常见误解（不等于事实）：**

- 产品 `api_version=8` → DevEco 必须选 API 8；  
- 构建 `api_version=23` → Level 23 文档接口在真机一定全开；  
- 编入 hmms/map → 地图 SDK 无需密钥即可用。

**应遵守（等于交付契约）：**

- 编译期按发版单锁定 compileSdk/compatibleSdk（仓内样板 **23 / 20**）；  
- 运行时还需 SysCap + 权限 + 部件实现（第 4、6 章）；  
- 教室 DevEco / command-line tools 版本与发版单一致。

inherit 提供基线部件集合，**最终**以 config.json 内列出的 95 个 component 为准与 rich 基线 diff，不在此章重复 feature 全表（需查 config 源文件或附录 B）。

***

## 5.3 enable_absystem 与 OTA

**证据：**

1. `config.json` → `"enable_absystem": true`  
2. `vendor/openvalley/pd34/updater/README_zh.md`：`build_updater_package.sh` 根据 enable_absystem 选择普通 ota 或流式升级包  
3. 脚本读取 PRODUCT_CONFIG 并解析 enable_absystem  

应用交付影响：

1. 系统分区与 A/B 槽位由 absystem 决定，应用数据路径不变但整机升级策略不同；  
2. 实训 OTA 演练须使用与产品一致的包类型；  
3. 勿混用 enable_absystem 不一致的历史差分包。

***

## 5.4 API 域与部件对照（节选）

| API 域 | 相关 component（附录 B） | 版本注意 |
|--------|-------------------------|----------|
| ArkUI | ace_engine, ui_appearance | Web/Skia upgrade features 开 |
| Window | window_manager | SessionManager syscap true |
| Camera | drivers_peripheral_camera, device_pd34 | 板级 codec_node |
| Audio | audio_framework, drivers_peripheral_audio | ALSA period_size=5 |
| AI | mindspore, zaiagent, neural_network_runtime(bundle) | zaiagent 预置服务 |
| Graphic | graphic_2d, vulkan-loader | skia feature_product=phone 字面量 |

`device_pd34` 相机 feature（config）：preview_buffer_num=8、photo_buffer_num=3、return_timeout=1500。

产品 AI 扩展 **zaiagent** 由 `foundation/ai/picoclaw` 编入，boot 启动，**非**对学员开放的 Agent SDK；详见第 4 章与 `zaiagent.cfg`。

***

## 5.5 C API / Native 与 syscap

Native 模块链接时需保证所调 C API 的 SysCap 在目标机存在。名称合法性与 `interface/sdk_c/build-tools/capi_parser/src/coreImpl/check/rules/syscap_rule.json` 一致（第 4 章）。

多媒体 Native 常用：SystemCapability.Multimedia.Media.Core、Multimedia.Camera.Core。  
AI Native：SystemCapability.AI.MindSporeLite、AI.NeuralNetworkRuntime。

***

## 5.6 开发工具链与 hdc

产品编入 `smartperf_host`、`ace_ets2bundle`、`sdk` 等 developtools 组件。真机调试以 hdc 为准（第 2 章；设备侧 `developtools/hdc/src/daemon/etc/hdcd.cfg`）。

应用同学最低命令集：

```bash
hdc -v
hdc list targets
hdc install -r your.hap
hdc shell bm dump -a
```

版本冲突时用 `hdc checkserver`（第 2 章）。仓内回归脚本目录：`developtools/hdc/test/scripts/testModule/`（如 `test_hdc_usb.py`、`test_hdc_list_targets.py`）。

***

## 5.7 与第 3、4 章交叉索引

| 证据文件 | 第 3 章 | 第 4 章 | 第 5 章 |
|----------|---------|---------|---------|
| display dpi=240 | ✓ | — | UI 基准 |
| 产品 api_version=8 | — | — | ✓ 组装字段 |
| 构建 api_version=23 | — | — | ✓ 应用编译对齐 |
| 95 components | 驱动线索 | ✓ | ✓ 编入 |
| codec_node 659-672 | ✓ | — | 板级差异 |
| syscap 裁剪 false | 黑名单 | ✓ | SDK 声明 |
| camera build-profile compileSdk 23 | — | — | ✓ 样板 |

***

## 5.8 应用工程最低字段

1. `deviceTypes` 含 tablet 等与产品一致的类型；  
2. `compileSdkVersion` / `compatibleSdkVersion` 对齐发版单（仓内系统相机样板 **23 / 20**）；  
3. `requestPermissions` 与 SysCap 所需权限一致（第 6 章）；  
4. 对第 4 章裁剪项做 feature 开关。

```mermaid
sequenceDiagram
  participant Dev as 开发者
  participant SDK as compileSdk 23
  participant CFG as config.json
  participant IMG as pd34 镜像
  Dev->>SDK: 编译 HAP
  SDK->>CFG: 对照编入与 SysCap
  Dev->>IMG: hdc install
  IMG-->>Dev: 运行时能力边界
```

交付前可做静态检查（示意，**勿**把 assert 8 当作应用 API Level）：

```python
import json
p = 'vendor/openvalley/pd34/config.json'
j = json.load(open(p, encoding='utf-8'))
assert j['api_version'] == 8  # 仅产品 config 字段
assert j['enable_absystem'] is True
assert sum(len(s['components']) for s in j['subsystems']) == 95
# 应用 compileSdk 另读 build/version.gni → api_version "23"
```

***

## 5.9 约束与边界

1. **禁止**把产品 `config.json` 的 `api_version: 8` 直接当成应用 compileSdk；  
2. **禁止**使用高于发版单验证集合的独占 API 且不写降级；  
3. **禁止**假设 rich.json 继承带来未编入组件的 Kit；  
4. **enable_absystem=true** 时 OTA 脚本分支与 false 不同；  
5. **zaiagent** 为产品 AI 服务，不等同于公开 Agent SDK；  
6. **Telephony / eSIM** 裁剪为 false 时，勿引用蜂窝专有 API 作为必修实验；  
7. thirdparty skia `feature_product=phone` 为 config 字面量，图形问题需对照 graphic 子系统 features。

***

## 5.10 本章交付检查

| # | 检查项 | 期望 |
|---|--------|------|
| 1 | 应用 compileSdk | 与发版单一致（仓内样板 **23**） |
| 2 | 产品 config api_version | **8**（组装字段，已口头区分） |
| 3 | 构建 api_version | **23**（`build/version.gni`） |
| 4 | 组件数 | 95（附录 B） |
| 5 | OTA | 与 enable_absystem 一致 |
| 6 | DevEco / hdc | 与 6.1-LTS 发版单一致 |
| 7 | Native SysCap | 与第 4 章一致 |

compileSdk、config feature 与 95 行 component 细表见仓内 `config.json` 与 [附录 B](./附录B-pd34部件编入清单.md)，本章不重复粘贴全量索引。