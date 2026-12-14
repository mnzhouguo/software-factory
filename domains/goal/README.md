# 目标域（goal）— 目标中心

定义「要达成什么」与成功标准，承载目标级大 Loop。

产品文档：[`z_docs/目标中心.md`](../../z_docs/目标中心.md)

## 本工程已落地

控制台 **目标中心**（`/requirements`）：

- 多源材料接入：企业微信（本机 owc）/ 粘贴纪要  
- Agent 生成 Markdown 需求（经 Agent TCP → Codex Worker）  
- 左侧**功能模块树**筛选（系统底座 / 体验能力 / 工程适配 / 项目交付 / 其他）  
- 列表、详情编辑、澄清态、重新生成  

模块目录权威源：`server/modules.ts`（与前端 `web/domain/requirementModules.ts` 对齐）。

```text
系统底座
  ├── 性能优化 (perf)
  ├── 功耗与散热 (power)
  └── 系统稳定性 (stability)
体验能力
  ├── 应用优化 (app)
  ├── 外设与输入 (input)
  ├── 显示与多媒体 (display)
  └── 网络与连接 (connectivity)
工程适配
  ├── 兼容性与适配 (compat)
  └── 安全与权限 (security)
项目交付
  └── 项目定制 (project_custom)
其他
  └── 未分类 (uncategorized)
```

## 目录

- `server/` — API、模块目录、企微适配、生成编排入口  
- `web/` — 目标中心页面与 API 客户端  
- `shared` 无独立包；协议依赖 Agent 域执行面  
