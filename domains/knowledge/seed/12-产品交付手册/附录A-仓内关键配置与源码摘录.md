# 附录 A 仓内关键配置与源码摘录

> 本附录全部摘录自本工作区真实文件，供交付手册正文引用。禁止脱离路径编造参数。
> 生成日期：2026-12-02

## A.0 摘录清单

| 序号 | 路径 | 说明 |
|------|------|------|
| A.1 | `vendor/openvalley/pd34/config.json` | 产品组装主配置（截取前120行） |
| A.2 | `vendor/openvalley/pd34/window_config/tablet/display_manager_config.xml` | 平板显示 DPI/旋转/挖孔 |
| A.3 | `vendor/openvalley/pd34/window_config/tablet/window_manager_config.xml` | 平板窗口模式（含 freeMultiWindow） |
| A.4 | `vendor/openvalley/pd34/etc/bluetooth/bt_device_config.xml` | 蓝牙主机配置 |
| A.5 | `vendor/openvalley/pd34/updater/README_zh.md` | OTA 包制作说明 |
| A.6 | `vendor/openvalley/pd34/updater/openvalley/build_updater_package.sh` | OTA 构建脚本头部 |
| A.7 | `foundation/ai/picoclaw/bundle.json` | zaiagent 部件声明 |
| A.8 | `foundation/ai/picoclaw/vendor/etc/init/zaiagent.cfg` | zaiagent 开机服务 |
| A.9 | `foundation/ai/neural_network_runtime/bundle.json` | NNRt SysCap |
| A.10 | `developtools/hdc/src/daemon/etc/hdcd.cfg` | 设备侧 hdcd 控制参数 |
| A.11 | `developtools/hdc/test/scripts/testModule/test_hdc_list_targets.py` | hdc list targets 官方测试 |
| A.12 | `developtools/hdc/test/scripts/testModule/test_hdc_install.py` | hdc install 官方测试 |
| A.13 | `developtools/hdc/test/scripts/testModule/test_hdc_tcp.py` | hdc tmode/fport/tconn 官方测试 |
| A.14 | `applications/standard/camera/product/tablet/src/main/module.json5` | 相机平板权限声明 |
| A.15 | `device/board/openvalley/pd34/camera/vdi_impl/v4l2/pipeline_core/src/node/codec_node.cpp` | 前摄 H264 镜像真实代码 |
| A.16 | `vendor/openvalley/pd34/security_config/high_privilege_process_list.json` | 高权限进程列表样例 |

***

## A.1 产品组装主配置（截取前120行）

**路径：** `vendor/openvalley/pd34/config.json`

**摘录范围：** 1-120

```json
{
  "product_name": "pd34",
  "device_company": "openvalley",
  "device_build_path": "device/board/openvalley/pd34",
  "target_cpu": "arm64",
  "type": "standard",
  "version": "3.0",
  "board": "pd34",
  "api_version": 8,
  "enable_ramdisk": true,
  "enable_absystem": true,
  "build_selinux": true,
  "build_seccomp": true,
  "device_stack_size": 8388608,
  "inherit": [ "productdefine/common/inherit/rich.json", "productdefine/common/inherit/chipset_common.json" ],
  "subsystems": [
    {
      "subsystem": "security",
      "components": [
        {
          "component": "selinux_adapter",
          "features": [
            "selinux_adapter_enforce = false",
            "selinux_adapter_build_path = base/security/selinux_adapter/sepolicy/ohos_product:device/soc/unisoc/p7885/sepolicy/base:device/soc/unisoc/p7885/sepolicy/ext_policy:device/soc/unisoc/p7885/sepolicy/ohos_policy"
          ]
        },
        {
          "component": "device_activation",
          "features": []
        },
        {
          "component": "device_security_manager",
          "features": [
            "device_security_manager_platform = unisoc"
          ]
        }
      ]
    },
    {
      "subsystem": "device_pd34",
      "components": [
        {
          "component": "device_pd34",
          "features": [
            "device_pd34_feature_preview_buffer_num = 8",
            "device_pd34_feature_photo_buffer_num = 3",
            "device_pd34_feature_return_timeout = 1500",
            "device_pd34_feature_buffer_partial_usage = true",
            "device_pd34_feature_stillcapture_discontinuous = true"
          ]
        }
      ]
    },
    {
      "subsystem": "soc_p7885",
      "components": [
        {
          "component": "soc_p7885",
          "features": []
        }
      ]
    },
    {
      "subsystem": "arkui",
      "components": [
        {
          "component": "ace_engine",
          "features": [
            "ace_engine_feature_enable_accessibility = true",
            "ace_engine_feature_enable_web = true",
            "ace_engine_feature_enable_upgrade_skia = true"
          ]
        },
        {
          "component": "ui_appearance",
          "features": []
        }
      ]
    },
    {
      "subsystem": "developtools",
      "components": [
        {
          "component": "smartperf_host",
          "features": [
            "smartperf_host_device = true"
          ]
        }
      ]
    },
    {
      "subsystem": "hdf",
      "components": [
        {
          "component": "drivers_interface_lpplayer",
          "features":[]
        },
        {
          "component": "drivers_interface_ril",
          "features": []
        },
        {
          "component": "drivers_peripheral_ril",
          "features":[]
        },
        {
          "component": "drivers_interface_bluetooth",
          "features": []
        },
        {
          "component": "drivers_interface_audio",
          "features": [
            "drivers_interface_audio_community = true",
            "drivers_interface_audio_feature_alsa_lib = true"
          ]
        },
        {
            "component": "drivers_interface_display",
            "features": [
              "drivers_interface_display_community = true",
```

***

## A.2 平板显示 DPI/旋转/挖孔

**路径：** `vendor/openvalley/pd34/window_config/tablet/display_manager_config.xml`

**摘录范围：** all

```xml
<?xml version='1.0' encoding="utf-8"?>
<!--
 * Copyright (c) 2022 Huawei Device Co., Ltd.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 -->
 <Configs>
    <rotationPolicy>15</rotationPolicy>
    <defaultRotationPolicy>15</defaultRotationPolicy>
    <!--Window display dpi, valid range is 80~640, use 0 if no configuration is requeired-->
    <dpi>240</dpi>
    <!-- Indicate the deviation between the default device display direction and the direction -->
    <!-- of the sensor. Use 0 in default, available values are {0, 90, 180, 270} -->
    <defaultDeviceRotationOffset>0</defaultDeviceRotationOffset>
    <!-- Svg path for cutout, use empty string if there is not cutout on the screen -->
    <!-- format: string -->
    <!-- default value: empty string -->
    <!-- sample: M 100,100 m -75,0 a 75,75 0 1,0 150,0 a 75,75 0 1,0 -150,0 z -->
    <defaultDisplayCutoutPath></defaultDisplayCutoutPath>
    <!-- Indicates the boundary of the curved screen, each value corresponds to the px from each edge -->
    <!-- format: number(left) number(top) number(right) number(bottom) -->
    <!-- default value: 0 0 0 0 -->
    <!-- sample: 150 150 0 0 -->
    <curvedScreenBoundary>0 0 0 0</curvedScreenBoundary>
    <!-- Indicates whether the built-in display is a waterfall display -->
    <!-- format: boolean -->
    <!-- default value: false -->
    <!-- sample: false -->
    <isWaterfallDisplay enable="false"></isWaterfallDisplay>

    <!-- Indicate whether to enable display area compression for waterfall display when displayed in landscape -->
    <!-- or landscape_inverted mode. -->
    <!-- This configuration item takes effect only when isWaterfallDisplay above is true -->
    <!-- format: boolean -->
    <!-- default value: false -->
    <isWaterfallAreaCompressionEnableWhenHorizontal enable="false"></isWaterfallAreaCompressionEnableWhenHorizontal>

    <!-- Indicate the size of both sides of the waterfall display which to be compressed when displayed in landscape -->
    <!-- or landscape_inverted mode. -->
    <!-- This configuration item takes effect only when isWaterfallDisplay above is true -->
    <!-- format: uint32_t, the unit is vp. -->
    <!-- default value: 0 -->
    <waterfallAreaCompressionSizeWhenHorzontal>0</waterfallAreaCompressionSizeWhenHorzontal>

    <!-- Indicates orientation of the built-in screen -->
    <!-- 0: Orientation::UNSPECIFIED -->
    <!-- 1: Orientation::VERTICAL         2: Orientation::HORIZONTAL-->
    <!-- 3: Orientation::REVERSE_VERTICAL 4: Orientation::REVERSE_HORIZONTAL -->
    <buildInDefaultOrientation>0</buildInDefaultOrientation>

    <supportRotateWithSensor enable="true"></supportRotateWithSensor>
 </Configs>
```

***

## A.3 平板窗口模式（含 freeMultiWindow）

**路径：** `vendor/openvalley/pd34/window_config/tablet/window_manager_config.xml`

**摘录范围：** 90-110

```xml
      </shadowDark>
    </appWindows>
  </windowEffect>
  <freeMultiWindow enable="true">
    <decor enable="true">
      <supportedMode>fullscreen floating pip split fb</supportedMode>
    </decor>
    <defaultWindowMode>102</defaultWindowMode>
    <maxMainFloatingWindowNumber>10</maxMainFloatingWindowNumber>
    <windowEffect>
      <appWindows>
        <cornerRadius>
          <fullScreen>off</fullScreen>
          <split>off</split>
          <float>defaultCornerRadiusL</float>
        </cornerRadius>
        <shadow>
          <focused>
            <elevation>0</elevation>
            <color>#050505</color>
            <offsetX>0</offsetX>
```

***

## A.4 蓝牙主机配置

**路径：** `vendor/openvalley/pd34/etc/bluetooth/bt_device_config.xml`

**摘录范围：** all

```xml
<?xml version="1.0"?>
<!--
 * Product-specific bluetooth host configuration for pd34.
 -->
<config>
    <T1 section="Host">
        <T1 property="Address">00:00:00:00:00:00</T1>
        <T1 property="DeviceName">BluetoothDevice</T1>
        <T1 property="ClassOfDevice">0x2A020C</T1>
        <T1 property="IOCapability">0x04</T1>
        <T1 property="LocalPasskey">0000</T1>
        <T1 property="SecurityMode">0x01</T1>
        <T1 property="Appearance">0x02</T1>
        <T1 property="BleRoles">0x0F</T1>
        <T1 property="BleModel1Level">0x01</T1>
        <T1 property="BleModel2Level">0x00</T1>
        <T1 property="BleSecurity">true</T1>
        <T1 property="BleScanMode">0x03</T1>
        <T1 property="LocalAddrType">0x01</T1>
        <T1 property="LocalIrk"></T1>
        <T1 property="BleAddrType">0x03</T1>
        <T1 property="LocalIdentityAddr"></T1>
    </T1>

    <T2 section="Classic Paired Device List">
    </T2>
    <T3 section="Ble Paired Device List">
    </T3>
    <T1 section = "Generic Attribute Service">
    </T1>
</config>
```

***

## A.5 OTA 包制作说明

**路径：** `vendor/openvalley/pd34/updater/README_zh.md`

**摘录范围：** all

```markdown
# ota升级包制作

1.将新版本镜像拷贝至vendor/openvalley/pd34/updater/openvalley/target_package/images下
2.将旧版本镜像拷贝至vendor/openvalley/pd34/updater/openvalley/sources_package/images下(不需要差分包则不需要此步)
3.在根目录执行./vendor/openvalley/pd34/updater/openvalley/build_updater_package.sh
4.在根目录ota-package目录下取升级包

备注：
1.build_updater_package.sh脚本会根据config.json中enable_absystem配置自动选择生成普通ota包还是流式升级包
2.全量包和差分包默认会同时制作，如果没有预制旧版本镜像则只会生成全量包
```

***

## A.6 OTA 构建脚本头部

**路径：** `vendor/openvalley/pd34/updater/openvalley/build_updater_package.sh`

**摘录范围：** 1-100

```bash
#!/bin/bash

echo ""
echo "+++++++++++++++++ build updater package start +++++++++++++++++++++++"
SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
SOURCE_ROOT_DIR=${SCRIPT_DIR%%/vendor/*}

if [ "${SOURCE_ROOT_DIR}" = "${SCRIPT_DIR}" ] ||
   [ ! -d "${SOURCE_ROOT_DIR}/base/update/packaging_tools" ]; then
    echo "Failed to determine source root from script path: ${SCRIPT_DIR}"
    exit 1
fi

UPDATER_ROOT=$(realpath "${SCRIPT_DIR}/..")
PACKAGING_TOOLS_DIR=${SOURCE_ROOT_DIR}/base/update/packaging_tools
export PATH=/usr/bin:$PATH
PIP_PATH=$(command -v pip)
PYTHON_PATH=$(command -v python)
UPDATER_CONFIG_SRC=${SCRIPT_DIR}/sources_package/updater_config
UPDATER_DIFF_CONFIG_SRC=${SCRIPT_DIR}/target_package/updater_config
UPDATER_BINARY_SRC=${SOURCE_ROOT_DIR}/out/pd34/packages/phone/updater/bin/updater_binary
BUILD_UPDATE_PY_SRC=${PACKAGING_TOOLS_DIR}/build_update.py
PEM_SRC=${SCRIPT_DIR}/rsa_private_key2048.pem
OUT_DIR=${SCRIPT_DIR}/target_package/images
OTA_PACKAGE_DIR=${SOURCE_ROOT_DIR}/ota-package
UPDATER_BASE_SRC=${SCRIPT_DIR}/sources_package/images
UPDATER_BASE_CONFIG_TMP=${UPDATER_BASE_SRC}/updater_config
UPDATER_BASE_PARTITION_XML=${SCRIPT_DIR}/target_package/updater_config/partition_file.xml
PRODUCT_CONFIGS=("${SOURCE_ROOT_DIR}"/vendor/openvalley/pd34/config.json)
BUILT_PACKAGES=()
SKIPPED_PACKAGES=()
MISSING_DIFF_IMAGES=()
MISSING_SOURCE_IMAGES=()

function stage_base_config_for_diff()
{
    if [ ! -d "${UPDATER_CONFIG_SRC}" ]; then
        echo "Base updater config does not exist: ${UPDATER_CONFIG_SRC}"
        return 1
    fi
    if [ -e "${UPDATER_BASE_CONFIG_TMP}" ]; then
        echo "Temporary base updater config path already exists: ${UPDATER_BASE_CONFIG_TMP}"
        return 1
    fi

    cp -r "${UPDATER_CONFIG_SRC}" "${UPDATER_BASE_CONFIG_TMP}"
}

function ensure_product_link()
{
    local link_path=$1
    local target_path=$2

    if [ ! -e "${target_path}" ]; then
        echo "Target path does not exist: ${target_path}"
        return 1
    fi

    if [ -L "${link_path}" ]; then
        local current_target
        current_target=$(readlink -f "${link_path}")
        if [ "${current_target}" != "${target_path}" ]; then
            echo "Symbolic link points to another path:"
            echo "  link: ${link_path}"
            echo "  current: ${current_target}"
            echo "  expected: ${target_path}"
            return 1
        fi
        return 0
    fi

    if [ -e "${link_path}" ]; then
        echo "Path exists and is not a symbolic link: ${link_path}"
        return 1
    fi

    ln -s "${target_path}" "${link_path}"
}

ensure_product_link \
    "${PACKAGING_TOOLS_DIR}/lib" \
    "${UPDATER_ROOT}/lib" || exit 1

ensure_product_link \
    "${PACKAGING_TOOLS_DIR}/sign_cert" \
    "${UPDATER_ROOT}/sign_cert" || exit 1

if [ "${#PRODUCT_CONFIGS[@]}" -ne 1 ] || [ ! -f "${PRODUCT_CONFIGS[0]}" ]; then
    echo "Expected exactly one product config: ${SOURCE_ROOT_DIR}/vendor/*/${PRODUCT_NAME}/config.json"
    exit 1
fi
PRODUCT_CONFIG=${PRODUCT_CONFIGS[0]}

ENABLE_ABSYSTEM=$("${PYTHON_PATH}" -c \
    'import json, sys; print("true" if json.load(open(sys.argv[1], encoding="utf-8")).get("enable_absystem", False) else "false")' \
    "${PRODUCT_CONFIG}")
echo "enable_absystem=${ENABLE_ABSYSTEM}"

function install_xmltodict() {
    ${PYTHON_PATH} -c "import xmltodict" >/dev/null 2>&1
```

***

## A.7 zaiagent 部件声明

**路径：** `foundation/ai/picoclaw/bundle.json`

**摘录范围：** all

```json
{
  "name": "@ohos/zaiagent",
  "description": "PicoClaw (zaiagent) prebuilt binary integration for OpenHarmony image.",
  "version": "1.0",
  "license": "Apache License 2.0",
  "pubiishAs": "zaiagent",
  "segment": {
    "destPath": "foundation/ai/picoclaw"
  },
  "component": {
    "name": "zaiagent",
    "subsystem": "ai",
    "adapted_system_type": [ "standard" ],
    "build": {
      "sub_component": [
        "//foundation/ai/picoclaw:zaiagent_install"
      ]
    },
    "test": []
  }
}
```

***

## A.8 zaiagent 开机服务

**路径：** `foundation/ai/picoclaw/vendor/etc/init/zaiagent.cfg`

**摘录范围：** all

```json
{
    "jobs" : [{
            "name" : "boot",
            "cmds" : [
                "sync",
                "syncexec /system/bin/mount -o rw,remount /",
                "chmod 0775 /system/bin/zaiagent/start_zaiagent.sh",
                "chmod 0775 /system/bin/zaiagent/switch-home.sh",
                "chmod 0775 /system/bin/zaiagent/zaiagent-linux-arm64",
                "chmod 0775 /system/bin/zaiagent/zaiagent-web-linux-arm64",
                "syncexec /system/bin/mount -o ro,remount /",
                "sync"
            ]
        }
    ],
    "services" : [{
            "name" : "zaiagent",
            "path" : ["/system/bin/sh", "/system/bin/zaiagent/start_zaiagent.sh"],
            "uid" : "root",
            "gid" : ["root", "shell"],
            "once" : 0,
            "importance" : 0,
            "start-mode" : "boot",
            "permission" : [
                "ohos.permission.START_ABILITIES_FROM_BACKGROUND",
                "ohos.permission.START_INVISIBLE_ABILITY",
                "ohos.permission.GET_BUNDLE_INFO_PRIVILEGED",
                "ohos.permission.DUMP",
                "ohos.permission.GET_RUNNING_INFO",
                "ohos.permission.CHANGE_ABILITY_ENABLED_STATE",
                "ohos.permission.START_SYSTEM_DIALOG",
                "ohos.permission.CONTROL_SVC_CMD"
            ],
            "permission_acls" : [
                "ohos.permission.START_ABILITIES_FROM_BACKGROUND",
                "ohos.permission.START_INVISIBLE_ABILITY",
                "ohos.permission.GET_BUNDLE_INFO_PRIVILEGED",
                "ohos.permission.DUMP",
                "ohos.permission.GET_RUNNING_INFO",
                "ohos.permission.CHANGE_ABILITY_ENABLED_STATE",
                "ohos.permission.START_SYSTEM_DIALOG",
                "ohos.permission.CONTROL_SVC_CMD"
            ]
        }
    ]
}
```

***

## A.9 NNRt SysCap

**路径：** `foundation/ai/neural_network_runtime/bundle.json`

**摘录范围：** 1-40

```json
{
    "name": "@ohos/neural_network_runtime",
    "description": "The Neural Network Runtime that bridges the inference framework and the device accelerator.",
    "version": "4.0",
    "license": "MIT",
    "publishAs": "code-segment",
    "segment": {
        "destPath": "foundation/ai/neural_network_runtime"
    },
    "dirs": {},
    "scripts": {},
    "licensePath": "COPYING",
    "readmePath": {
        "en": "README.rst"
    },
    "component": {
        "name": "neural_network_runtime",
        "subsystem": "ai",
        "syscap": [ "SystemCapability.AI.NeuralNetworkRuntime" ],
        "features": [],
        "adapted_system_type": ["standard"],
        "rom": "1024KB",
        "ram": "2048KB",
        "deps": {
            "components": [
                "c_utils",
                "drivers_interface_nnrt",
                "hdf_core",
                "hilog",
                "hitrace",
                "ipc",
                "mindspore",
                "init",
                "json",
                "jsoncpp",
                "eventhandler",
                "openssl"
            ],
            "third_party": []
        },
```

***

## A.10 设备侧 hdcd 控制参数

**路径：** `developtools/hdc/src/daemon/etc/hdcd.cfg`

**摘录范围：** 1-50

```json
{
    "jobs" : [{
            "name" : "post-fs-data",
            "cmds" : [
                "mkdir /data/service/el1/public/hdc 0775 root shell",
                "restorecon /data/service/el1/public/hdc"
            ]
        },{
            "name" : "param:persist.hdc.control=false",
            "condition" : "persist.hdc.control=false",
            "cmds" : [
                "setparam persist.hdc.control.shell false",
                "setparam persist.hdc.control.file false",
                "setparam persist.hdc.control.fport false"
            ]
        },{
            "name" : "param:persist.hdc.control=true",
            "condition" : "persist.hdc.control=true",
            "cmds" : [
                "setparam persist.hdc.control.shell true",
                "setparam persist.hdc.control.file true",
                "setparam persist.hdc.control.fport true"
            ]
        },{
            "name" : "param:persist.hdc.control_system=true",
            "condition" : "persist.hdc.control_system=true",
            "cmds" : [
                "setparam persist.hdc.control true"
            ]
        },{
            "name" : "param:persist.hdc.control_system=false",
            "condition" : "persist.hdc.control_system=false",
            "cmds" : [
                "setparam persist.hdc.control false"
            ]
        },{
            "name" : "param:persist.hdc.daemon.auth_cancel=true",
            "condition" : "persist.hdc.daemon.auth_cancel=true",
            "cmds" : [
                "reset hdcd"
            ]
        },{
            "name" : "boot && param:const.runmode=normal && const.secure=1",
            "condition" : "boot && const.runmode=normal && const.secure=1",
            "cmds" : [
                "setparam const.hdc.secure 1"
            ]
        },{
            "name" : "param:persist.hdc.mode.tcp=disable && param:persist.hdc.mode.usb=disable",
            "condition" : "persist.hdc.mode.tcp=disable && persist.hdc.mode.usb=disable",
```

***

## A.11 hdc list targets 官方测试

**路径：** `developtools/hdc/test/scripts/testModule/test_hdc_list_targets.py`

**摘录范围：** 19-48

```python
class TestListTargetsOfUsb:
    usbs = []

    @classmethod
    def setup_class(self):
        cmd = f"{GP.hdc_exe} list targets -v"
        result, _ = get_cmd_block_output_and_error(cmd)
        print(result)
        result = result.split(f"\n")
        for item in result:
            pattern = f"USB\tConnected\tlocalhost"
            if pattern in item:
                sn = item.split(f"\t")[0]
                self.usbs.append(sn)
        assert len(self.usbs) > 0

    @classmethod
    def teardown_class(self):
        pass

    @pytest.mark.L0
    def test_shell_id(self):
        count = 0
        for sn in self.usbs:
            cmd = f"{GP.hdc_exe} -t {sn} shell id"
            result, _ = get_cmd_block_output_and_error(cmd)
            print(result)
            assert result.find(f"uid=") >= 0
            count = count + 1
        assert count == len(self.usbs)
```

***

## A.12 hdc install 官方测试

**路径：** `developtools/hdc/test/scripts/testModule/test_hdc_install.py`

**摘录范围：** 22-63

```python
class TestInstallBase:
    hap_tables = {
        "AACommand07.hap" : "com.example.aacommand07",
        "AACommand08.hap" : "com.example.aacommand08"
    }
    hsp_tables = {
        "libA_v10001.hsp" : "com.example.liba",
        "libB_v10001.hsp" : "com.example.libb",
    }
    hsp_hap_tables = {
        "AACommandpackage.hap" : "com.example.actsaacommandtestatest",
        "libB_v10001.hsp" : "com.example.libb",
    }

    # 来自原hdc_normal_test.py的基础install 用例
    @pytest.mark.L0
    @pytest.mark.repeat(2)
    @pytest.mark.parametrize("package_hap, hap_name_default", hap_tables.items())
    def test_hap_install(self, package_hap, hap_name_default):
        assert check_hdc_cmd(f"install -r {get_local_path(f'{package_hap}')}",
                                bundle=f"{hap_name_default}")
        assert check_app_uninstall(f"{hap_name_default}")

    @pytest.mark.L1
    @pytest.mark.repeat(2)
    @pytest.mark.parametrize("package_hap, hap_name_default", hap_tables.items())
    def test_install_hap(self, package_hap, hap_name_default):

        # default
        assert check_app_install(package_hap, hap_name_default)
        assert check_app_uninstall(hap_name_default)

        # -r
        assert check_app_install(package_hap, hap_name_default, "-r")
        assert check_app_uninstall(hap_name_default)

        # -k
        assert check_app_install(package_hap, hap_name_default, "-r")
        assert check_app_uninstall(hap_name_default, "-k")

        # -s
        assert check_app_install(package_hap, hap_name_default, "-s")
```

***

## A.13 hdc tmode/fport/tconn 官方测试

**路径：** `developtools/hdc/test/scripts/testModule/test_hdc_tcp.py`

**摘录范围：** 24-48

```python
class TestTcpByFport:
    daemon_port = 58710
    address = "127.0.0.1"
    fport_args = f"tcp:{daemon_port} tcp:{daemon_port}"
    base_file_table = [
        ("empty", "it_empty"),
        ("small", "it_small"),
        ("medium", "it_medium"),
        ("word_100M.txt", "it_word_100M"),
        ("problem_dir", "it_problem_dir")
    ]

    @classmethod
    def setup_class(self):
        assert (check_hdc_cmd(f"tmode port {self.daemon_port}"))
        time.sleep(3) # sleep 3s to wait for the device to connect channel
        run_command_with_timeout(f"{GP.hdc_head} wait", 3) # wait 3s for the device to connect channel
        time.sleep(3) # sleep 3s to wait for the device to connect channel
        run_command_with_timeout(f"{GP.hdc_head} wait", 3) # wait 3s for the device to connect channel
        assert check_hdc_cmd(f"shell param get persist.hdc.port", f"{self.daemon_port}")
        assert check_hdc_cmd(f"fport {self.fport_args}", "Forwardport result:OK")
        assert check_hdc_cmd(f"fport ls ", self.fport_args)
        assert check_shell(f"tconn {self.address}:{self.daemon_port}", "Connect OK", head=GP.hdc_exe)
        time.sleep(3)
        assert check_shell("list targets", f"{self.address}:{self.daemon_port}", head=GP.hdc_exe)
```

***

## A.14 相机平板权限声明

**路径：** `applications/standard/camera/product/tablet/src/main/module.json5`

**摘录范围：** 50-173

```json5
    "requestPermissions": [
      {
        "name": "ohos.permission.PERMISSION_USED_STATS"
      },
      {
        "name": "ohos.permission.MODIFY_AUDIO_SETTINGS"
      },
      {
        "name": "ohos.permission.GET_BUNDLE_INFO"
      },
      {
        "name": "ohos.permission.CAMERA",
        "reason": "$string:camera_permission_desc",
        "usedScene": {
          "abilities": [
            "com.ohos.camera.MainAbility",
            "PickerAbility"
          ]
        }
      },
      {
        "name": "ohos.permission.MICROPHONE",
        "reason": "$string:microphone_permission_desc",
        "usedScene": {
          "abilities": [
            "com.ohos.camera.MainAbility",
            "PickerAbility"
          ]
        }
      },
      {
        "name": "ohos.permission.APPROXIMATELY_LOCATION",
        "reason": "$string:geo_location_desp",
        "usedScene": {
          "abilities": [
            "com.ohos.camera.MainAbility",
            "PickerAbility"
          ]
        }
      },
      {
        "name": "ohos.permission.LOCATION",
        "reason": "$string:geo_location_desp",
        "usedScene": {
          "abilities": [
            "com.ohos.camera.MainAbility"
          ]
        }
      },
      {
        "name": "ohos.permission.VIBRATE"
      },
      {
        "name": "ohos.permission.READ_IMAGEVIDEO",
        "reason": "$string:imagevideo_permission_desc",
        "usedScene": {
          "abilities": [
            "com.ohos.camera.MainAbility",
            "PickerAbility"
          ]
        }
      },
      {
        "name": "ohos.permission.WRITE_IMAGEVIDEO",
        "reason": "$string:imagevideo_permission_desc",
        "usedScene": {
          "abilities": [
            "com.ohos.camera.MainAbility",
            "PickerAbility"
          ]
        }
      },
      {
        'name': "ohos.permission.MEDIA_LOCATION",
        "reason": "$string:imagevideo_permission_desc",
        "usedScene": {
          "abilities": [
            "com.ohos.camera.MainAbility"
          ]
        }
      },
      {
        "name": "ohos.permission.PROXY_AUTHORIZATION_URI"
      },
      {
        "name": "ohos.permission.CLOUDFILE_SYNC"
      },
      {
        "name": "ohos.permission.WAKEUP_VISION"
      },
      {
        "name": "ohos.permission.ACTIVATE_THEME_PACKAGE"
      },
      {
        "name": "ohos.permission.ACCELEROMETER"
      },
      {
        "name": "ohos.permission.LAUNCH_DATA_PRIVACY_CENTER"
      },
      {
        "name": "ohos.permission.MANAGE_SETTINGS"
      },
      {
        "name": "ohos.permission.MANAGE_SECURE_SETTINGS"
      },
      {
        "name": "ohos.permission.READ_APP_LOCK"
      },
      {
        "name": "ohos.permission.GET_BUNDLE_INFO_PRIVILEGED"
      },
      {
        "name": "ohos.permission.POWER_MANAGER"
      },
      {
        "name": "ohos.permission.PRINT"
      },
      {
        "name": "ohos.permission.PRELOAD_UI_EXTENSION_ABILITY"
      },
      {
        "name": "ohos.permission.READ_CLOUD_SYNC_CONFIG"
      }
    ],
```

***

## A.15 前摄 H264 镜像真实代码

**路径：** `device/board/openvalley/pd34/camera/vdi_impl/v4l2/pipeline_core/src/node/codec_node.cpp`

**摘录范围：** 649-673

```cpp
int CodecNode::Yuv420ToH264WithUnisoc(std::shared_ptr<IBuffer>& buffer, const uint32_t& frameSize)
{
    unsigned int size = buffer->GetWidth() * buffer->GetHeight() * YUV420SIZEUP / YUV420SIZEDOWN;
    if (bufferRotate_ == nullptr) {
        bufferRotate_ = (u_char*)malloc(size);
        if (!bufferRotate_) {
            return -1;
        }
    }

    // Front camera H264: HMirror for landscape (0°/180°), VMirror for portrait (90°/270°).
    // jpegRotation_ comes from OHOS_JPEG_ORIENTATION (= sensorOrientation + app rotation) and no
    // longer carries the front sensor's former 270-degree mounting angle (HCS now reports 0),
    // hence the 0/180 test that keeps the previous mirror selection.
    if (ConvertCameraId(cameraId_) != CAMERA_FIRST) {
        if (jpegRotation_ == 0 || jpegRotation_ == 180) {
            Yuv420RotHMirror(bufferRotate_, (u_char*)buffer->GetVirAddress(), buffer->GetWidth(), buffer->GetHeight());
        } else {
            Yuv420RotVMirror(bufferRotate_, (u_char*)buffer->GetVirAddress(), buffer->GetWidth(), buffer->GetHeight());
        }
        if (memcpy_s((void*)buffer->GetVirAddress(), size, (void*)bufferRotate_, size) != 0) {
            return -1;
        }
        CAMERA_LOGI("CodecNode::H264 front jpegRotation_=%{public}d", jpegRotation_);
    }
```

***

## A.16 高权限进程列表样例

**路径：** `vendor/openvalley/pd34/security_config/high_privilege_process_list.json`

**摘录范围：** 1-50

```json
{
    "high_privilege_process_list": [
        {
            "name": "appspawn",
            "uid": "root",
            "gid": "root"
        },
        {
            "name": "cjappspawn",
            "uid": "root",
            "gid": "root"
        },
        {
            "name": "nativespawn",
            "uid": "root",
            "gid": "root"
        },
        {
            "name": "hybridspawn",
            "uid": "root",
            "gid": "root"
        },
        {
            "name": "console",
            "uid": "root"
        },
        {
            "name": "dhardware",
            "gid": "root"
        },
        {
            "name": "media_service",
            "gid": ["root", "system"]
        },
        {
            "name": "misc",
            "uid": "root",
            "gid": "root"
        },
        {
            "name": "netsysnative",
            "uid": "root",
            "gid": "root"
        },
        {
            "name": "render_service",
            "uid": "system",
            "gid": ["root", "system"]
        },
        {
```

***

## A.17 SysCap 规则库摘录（通信/多媒体/AI/安全相关）

**路径：** `interface/sdk_c/build-tools/capi_parser/src/coreImpl/check/rules/syscap_rule.json`

说明：下列条目来自 SDK 校验规则库中的真实字符串，用于对照命名；**设备是否启用**仍以产品 config.json 部件编入与真机 canIUse 为准。

```json
"SystemCapability.ArkUI.ArkUI.Full"
"SystemCapability.ArkUI.ArkUI.Lite"
"SystemCapability.ArkUI.ArkUI.Napi"
"SystemCapability.ArkUI.ArkUI.Libuv"
"SystemCapability.ArkUI.UiAppearance"
"SystemCapability.BundleManager.BundleFramework"
"SystemCapability.BundleManager.DistributedBundleFramework"
"SystemCapability.BundleManager.Zlib"
"SystemCapability.BundleManager.BundleFramework.Core"
"SystemCapability.BundleManager.BundleFramework.FreeInstall"
"SystemCapability.BundleManager.BundleFramework.Resource"
"SystemCapability.BundleManager.BundleFramework.DefaultApp"
"SystemCapability.BundleManager.BundleFramework.Launcher"
"SystemCapability.BundleManager.BundleFramework.SandboxApp"
"SystemCapability.BundleManager.BundleFramework.QuickFix"
"SystemCapability.BundleManager.BundleFramework.AppControl"
"SystemCapability.BundleManager.BundleFramework.Overlay"
"SystemCapability.Window.SessionManager"
"SystemCapability.Communication.IPC.Core"
"SystemCapability.Communication.NetManager.Core"
"SystemCapability.Communication.NetManager.Extension"
"SystemCapability.Communication.NetStack"
"SystemCapability.Communication.WiFi.Core"
"SystemCapability.Communication.WiFi.STA"
"SystemCapability.Communication.WiFi.AP.Core"
"SystemCapability.Communication.WiFi.AP.Extension"
"SystemCapability.Communication.WiFi.P2P"
"SystemCapability.Communication.Bluetooth.Core"
"SystemCapability.Communication.Bluetooth.Lite"
"SystemCapability.Communication.NFC.Core"
"SystemCapability.Communication.ConnectedTag"
"SystemCapability.Communication.NFC.Tag"
"SystemCapability.Communication.NFC.CardEmulation"
"SystemCapability.Communication.NetManager.Ethernet"
"SystemCapability.Communication.NetManager.NetSharing"
"SystemCapability.Communication.NetManager.MDNS"
"SystemCapability.Communication.NetManager.Vpn"
"SystemCapability.Communication.SecureElement"
"SystemCapability.Multimedia.Media.Core"
"SystemCapability.Multimedia.Media.AudioPlayer"
"SystemCapability.Multimedia.Media.AudioRecorder"
"SystemCapability.Multimedia.Media.VideoPlayer"
"SystemCapability.Multimedia.Media.VideoRecorder"
"SystemCapability.Multimedia.Media.CodecBase"
"SystemCapability.Multimedia.Media.AudioDecoder"
"SystemCapability.Multimedia.Media.AudioEncoder"
"SystemCapability.Multimedia.Media.VideoDecoder"
"SystemCapability.Multimedia.Media.VideoEncoder"
"SystemCapability.Multimedia.Media.Spliter"
"SystemCapability.Multimedia.Media.Muxer"
"SystemCapability.Multimedia.Media.AVScreenCapture"
"SystemCapability.Multimedia.Media.SoundPool"
"SystemCapability.Multimedia.AVSession.Core"
"SystemCapability.Multimedia.AVSession.Manager"
"SystemCapability.Multimedia.AVSession.AVCast"
"SystemCapability.Multimedia.Audio.Core"
"SystemCapability.Multimedia.Audio.Tone"
"SystemCapability.Multimedia.Audio.Interrupt"
"SystemCapability.Multimedia.Audio.Renderer"
"SystemCapability.Multimedia.Audio.Capturer"
"SystemCapability.Multimedia.Audio.Device"
"SystemCapability.Multimedia.Audio.Volume"
"SystemCapability.Multimedia.Audio.Communication"
"SystemCapability.Multimedia.Audio.PlaybackCapture"
"SystemCapability.Multimedia.Camera.Core"
"SystemCapability.Multimedia.Camera.DistributedCore"
"SystemCapability.Multimedia.Image.Core"
"SystemCapability.Multimedia.Image.ImageSource"
"SystemCapability.Multimedia.Image.ImagePacker"
"SystemCapability.Multimedia.Image.ImageReceiver"
"SystemCapability.Multimedia.MediaLibrary.Core"
"SystemCapability.Multimedia.MediaLibrary.SmartAlbum"
"SystemCapability.Multimedia.MediaLibrary.DistributedCore"
"SystemCapability.Multimedia.Media.AVPlayer"
"SystemCapability.Multimedia.Media.AVRecorder"
"SystemCapability.Multimedia.Image.ImageCreator"
"SystemCapability.Multimedia.SystemSound.Core"
"SystemCapability.Security.DeviceAuth"
"SystemCapability.Security.DataTransitManager"
"SystemCapability.Security.DeviceSecurityLevel"
"SystemCapability.Security.Huks.Core"
"SystemCapability.Security.Huks.Extension"
"SystemCapability.Security.Asset"
"SystemCapability.Security.AccessToken"
"SystemCapability.Security.Cipher"
"SystemCapability.Security.CertificateManager"
"SystemCapability.Security.CryptoFramework"
"SystemCapability.Security.CryptoFramework.Cert"
"SystemCapability.Security.DataLossPrevention"
"SystemCapability.Security.Cert"
"SystemCapability.AI.MindSporeLite"
"SystemCapability.AI.IntelligentVoice.Core"
```

