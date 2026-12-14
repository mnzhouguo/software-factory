# 在本工程中的用法

来源：`D:\code\padView\docs\references\tencent-cloud-20261117`（腾讯云官网首页样式采集包）。

## 接入方式

- `App.tsx` 引入：
  - `reference.css`：可复用的设计变量与类名（`--tc-blue`、`.tc-container`、`.tc-card`、`.tc-primary` 等）
  - `key-styles.css`：原选择器摘录，供对照与局部复用（如 `.pls-nav-top` 高度 62px）
- 根布局使用 `className="tc-reference"`，内容区使用 `.tc-container`
- `stylesheets/*.css` 为完整源表归档，**不要**直接全局引入（含大量官网页面耦合规则）

## 关键 token

| Token / 规则 | 值 |
|---|---|
| `--tc-blue` | `#0052d9` |
| `--tc-hero-bg` | `#e0efff` |
| `--tc-heading` | `#181818` |
| `--tc-desc` | `#253554` |
| `--tc-muted` | `#4b5b76` |
| 导航高度 | `62px` |
| 内容最大宽度 | `1680px` |
| 主按钮渐变 | `linear-gradient(90deg, #0059eb, #2677ff)` |
| 卡片圆角 | `0`（直角） |
