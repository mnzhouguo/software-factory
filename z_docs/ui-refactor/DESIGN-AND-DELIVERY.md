# 平台设计与交付规范

本次采用 Anthropic 官方 frontend-design skill 的设计、实现和视觉复核流程，以 Ant Group 的 Ant Design 作为现有技术栈上的组件基础。没有客观适用于所有平台的“最好风格”；此处以 OpenHarmony 研发与构建平台的工作效率、一致性和真实状态为选择依据。

## 公开参考

- Anthropic 官方 skill：https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md
- Ant Group 企业设计规范：https://ant.design/docs/spec/introduce/
- 腾讯 TDesign 设计价值：https://tdesign.tencent.com/design/values
- IBM Carbon 空状态规范：https://www.carbondesignsystem.com/building-blocks/core/patterns/empty-states

社区 UI/UX Pro Max 仅用于辅助检索，不作为“大厂官方 skill”声称；其自动返回的营销落地页方向与本平台不匹配，未照搬。

## 设计决策

- 深蓝导航 #14243d、工作区 #f4f6fa、内容白 #ffffff、文字 #18263c、辅助文字 #59677c、操作蓝 #2458d3。
- 中文使用本机 PingFang SC / Microsoft YaHei，拉丁文字 Segoe UI；代码和目录使用 Cascadia Code / Consolas，避免远程字体请求。
- 桌面：分组导航 / 页头与功能搜索 / 页面主任务 / 工作内容。375px 起使用抽屉导航，表格横向滚动局限在内容区域。
- 工作台突出真实需求状态和执行资源；数字员工突出身份、专责、实时状态与目录来源；运维页突出资源与命令结果。
- 统一状态色、按钮层级、编辑反馈、加载、可恢复错误、空态、404、焦点和减少动态效果偏好。
- 删除从云官网抓取的样式依赖与无行为的消息、客服、反馈入口，保留真实可用的功能搜索和使用指南。

## 数字员工

预建知微（产品）、映禾（体验）、明鉴（质量）、云舟（构建）四位待连接成员。已连接的远程服务自动对应研发执行员工。档案可编辑或新增，存储在 .data/digital-employees.json，后端校验和原子替换，刷新或服务重启保留。

每位员工展示本地 SVG 头像、昵称、岗位、专责说明、能力、空闲/处理中/离线/待接入、工作目录、连接信息。状态只取自远程执行服务。档案不是已经启动的智能体，未连接的成员不会执行任务。

目录优先展示客户端注册上报的 workDirectory。旧客户端未上报时显示“待远程服务上报”；手动配置的目录注明未验证远端路径；待连接成员的目录注明规划目录。保存档案不创建远端目录，也不替代任务实际 cwd。C++ 注册协议已增加可选上报字段，兼容旧客户端；需要部署新版客户端后才会获得真实上报值。

## 交付与运行

保留原有需求生成、Markdown 编辑、数字员工执行配置、任务调度、通信记录、SSH 监控和命令功能。新增 Markdown 文件导出。

开发：按 README 配置 .env 和 MariaDB 后，分别运行 npm run dev:server 与 npm run dev:web。

生产：npm ci，然后 npm run build、npm start。API 服务同时托管 web/dist，默认 http://127.0.0.1:3780；支持页面深链接刷新。需要保留工作区的 config、.env、server/sql 与 .data。当前服务没有增加互联网部署所需的认证网关，请继续按本机运维工具使用。

构建输出修复了 ESM 模块识别、工作区根目录和 SQL 资源路径。页面按路由加载；编辑器与需求表格不进入首页入口包。API 未知路径返回 JSON 404，避免落入 HTML 页面。

## 验证入口

- npm run verify：前后端构建、数字员工持久化与校验测试。
- npm run test:api：需运行真实 API 与 SSH，验证现有运维链路。
- npm run test:ui：需 Ego Lite、前端 5173 和后端 3780；9 个页面 × 4 档宽度，axe WCAG A/AA 扫描与截图，任何违规或页面水平溢出均返回失败。浏览器工作完成后按 ego-browser skill 结束测试空间。
- node scripts/production-smoke.mjs：默认检查 http://127.0.0.1:13780，可通过 PRODUCTION_BASE 指定已构建服务地址。

测试证据存储于 evidence。评分与未覆盖范围见 ACCEPTANCE.md。


## 数字孪生工作空间（本次最终方向）

数字员工页采用独立的深色空间工作台：透视网格、共享协作中枢、成员数字分身与工作位、连接状态、成员检视器和可键盘选择的团队名册。原通讯录卡片布局已替换。

新增官方参考：
- Microsoft Teams Immersive：https://www.microsoft.com/en-us/microsoft-teams/immersive
- NVIDIA Omniverse：https://www.nvidia.com/en-us/omniverse/
- Siemens Digital Twin Composer：https://www.siemens.com/en-us/company/digital-transformation/industrial-metaverse/introducing-digital-twin-composer/

取用“成员在场感、共享空间、对象选择后显示上下文”的设计方法，未集成这些厂商的服务或 SDK。界面中的空间关系表示角色协作，不声称已建立真实的多 Agent 工作流。

信息优先级：团队成员与在线/处理中/待连接数量；空间中的成员身份与状态；选中成员的专责能力、当前任务摘要、工作目录来源、远程服务与最近心跳。任务摘要来自真实任务记录，仅为忙碌员工显示关联任务。处理中连线可以显示数据流动；尊重减少动态效果偏好。

场景每组最多显示 6 位成员，新增更多成员时可分页；团队名册支持快速定位。窄屏中空间在内部滚动，名册和成员详情正常排列，避免整个页面横向溢出。头像为本地 SVG，未引入大体积 3D 引擎或外部头像服务。
