# 附录 B pd34 产品部件编入清单（源自 config.json）

> 数据来源：`vendor/openvalley/pd34/config.json`。
> 本表只证明产品配置声明编入，不等于每一个 SystemCapability 运行时均为 true。

## B.1 产品头字段

| 字段 | 值 |
|------|-----|
| product_name | pd34 |
| device_company | openvalley |
| device_build_path | device/board/openvalley/pd34 |
| target_cpu | arm64 |
| type | standard |
| version | 3.0 |
| board | pd34 |
| api_version | 8 |
| enable_ramdisk | True |
| enable_absystem | True |
| build_selinux | True |
| build_seccomp | True |
| inherit | productdefine/common/inherit/rich.json; productdefine/common/inherit/chipset_common.json |

## B.2 按 subsystem 分组的 component

### security

| component |
|-----------|
| `selinux_adapter` |
| `device_activation` |
| `device_security_manager` |

### device_pd34

| component |
|-----------|
| `device_pd34` |

### soc_p7885

| component |
|-----------|
| `soc_p7885` |

### arkui

| component |
|-----------|
| `ace_engine` |
| `ui_appearance` |

### developtools

| component |
|-----------|
| `smartperf_host` |

### hdf

| component |
|-----------|
| `drivers_interface_lpplayer` |
| `drivers_interface_ril` |
| `drivers_peripheral_ril` |
| `drivers_interface_bluetooth` |
| `drivers_interface_audio` |
| `drivers_interface_display` |
| `drivers_peripheral_audio` |
| `drivers_peripheral_camera` |
| `drivers_peripheral_codec` |
| `drivers_peripheral_display` |
| `drivers_peripheral_wlan` |
| `hdf_core` |
| `drivers_tools` |
| `drivers_adapter` |

### startup

| component |
|-----------|
| `init` |

### product_pd34

| component |
|-----------|
| `product_pd34` |

### ai

| component |
|-----------|
| `mindspore` |
| `core_speech` |
| `core_vision` |
| `zaiagent` |

### msdp

| component |
|-----------|
| `device_status` |

### communication

| component |
|-----------|
| `nfc` |
| `netmanager_ext` |
| `bluetooth_service` |
| `wifi` |
| `remote_communication` |

### multimedia

| component |
|-----------|
| `audio_framework` |
| `video_processing_engine` |
| `image_framework` |
| `scan_framework` |

### filemanagement

| component |
|-----------|
| `hipreview` |
| `pdf_service` |

### collaboration

| component |
|-----------|
| `share_framework` |

### pc_service

| component |
|-----------|
| `statusbar_manager_service` |

### push

| component |
|-----------|
| `push_manager_service` |

### castplus

| component |
|-----------|
| `sharing_framework` |
| `cast_engine` |

### thirdparty

| component |
|-----------|
| `rust_libc` |
| `libuv` |
| `wpa_supplicant` |
| `pcre2` |
| `noto-cjk` |
| `notofonts` |
| `tex-hyphen` |
| `qrcodegen` |
| `alsa-lib` |
| `protobuf` |
| `abseil-cpp` |
| `libusb` |
| `skia` |
| `optimized_routines` |
| `typescript` |
| `opencv` |
| `zxing-cpp` |
| `sherpa-onnx` |
| `soundtouch` |
| `pdfium` |

### tee

| component |
|-----------|
| `tee_client` |

### usb

| component |
|-----------|
| `usb_manager` |

### powermgr

| component |
|-----------|
| `power_manager` |

### graphic

| component |
|-----------|
| `graphic_2d` |
| `graphics_effect` |
| `graphic_surface` |
| `graphic_3d` |
| `graphic_utils_lite` |
| `vulkan-loader` |
| `vulkan-headers` |

### hiviewdfx

| component |
|-----------|
| `hiview` |

### ability

| component |
|-----------|
| `idl_tool` |

### telephony

| component |
|-----------|
| `core_service` |

### sdk

| component |
|-----------|
| `sdk` |

### global

| component |
|-----------|
| `font_manager` |

### developtools

| component |
|-----------|
| `ace_ets2bundle` |

### resourceschedule

| component |
|-----------|
| `memmgr` |

### hmms

| component |
|-----------|
| `appstore` |
| `arengine` |
| `callservice` |
| `device_security` |
| `gameservice` |
| `hmid` |
| `iap` |
| `intents` |
| `map` |
| `networkboost` |
| `pen` |
| `visionkit` |

### window

| component |
|-----------|
| `window_manager` |

## B.3 统计

- subsystem 数：以本附录 B.2 实际分组为准
- component 数：95

## B.4 与构建 SDK api_version 的区分（必读）

| 来源 | 字段 | 值 | 路径 |
|------|------|-----|------|
| 产品配置 | api_version | 8 | `vendor/openvalley/pd34/config.json`（见 B.1） |
| 构建系统 | api_version | 23 | `build/version.gni` |
| 构建系统 | sdk_version | 6.1.0.32 | `build/version.gni` |
| 系统相机工程 | compileSdkVersion | 23 | `applications/standard/camera/build-profile.json5` |
| 系统相机工程 | compatibleSdkVersion | 20 | 同上 |

应用工程请对齐构建 SDK / 系统样板，**不要**把 B.1 的 `api_version=8` 直接当作 DevEco API Level。详见第 5 章。
