# 附录 C 相机 HCS 关键字段摘录

> 来源：`vendor/openvalley/pd34/hdf_config/uhdf/camera/hdi_impl/camera_host_config.hcs`

## C.1 关键行

```
9:             logicCameraId = "lcam001";
10:             physicsCameraIds = [
11:                 "CAMERA_FIRST",
12:                 "CAMERA_SECOND",
13:                 "CAMERA_THIRD"
23:                 availableFpsRange = [15, 30];
40:                 lensFacing = "OHOS_LENS_FACING_FRONT";
122:             logicCameraId = "lcam001";
123:             physicsCameraIds = [
124:                 "CAMERA_FIRST"
131:                 availableFpsRange = [5, 10];
201:                 mirrorSupported = "OHOS_CAMERA_MIRROR_OFF";
204:                 sensorOrientationSupported = "0";
216:                 jpegOrientation= "270";
221:             logicCameraId = "lcam002";
222:             physicsCameraIds = [
223:                 "CAMERA_SECOND"
230:                 availableFpsRange = [5, 10];
300:                 mirrorSupported = "OHOS_CAMERA_MIRROR_ON";
303:                 sensorOrientationSupported = "0";
315:                 jpegOrientation= "270";
```

## C.2 基于字面量的结论

- 出现 CAMERA_FIRST/SECOND/THIRD，说明 HDI 绑定多路物理相机。
- availableFpsRange 含 15 与 30。
- sensorOrientationSupported 与 jpegOrientation 字段并存；镜像还受 board codec_node.cpp 影响（附录 A）。
- 应用必须经 Camera Kit，不应直读本 HCS。

