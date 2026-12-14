# 腾讯云官网首页 CSS 关键样式采集

采集日期：2026-11-17（北京时间）。页面：[腾讯云官网首页](https://cloud.tencent.com/)。使用 ego-browser 实际打开页面，结合计算样式、样式表与截图整理。范围为首页及其加载的公共组件，不代表腾讯云所有产品页。

## 文件入口

- `key-styles.css`：保留原选择器和媒体查询的关键规则摘录，覆盖导航、首屏、模块、按钮、产品卡片与页签。
- `reference.css`：将已观察到的样式整理成独立命名的精简参考，可用于后续设计原型；不是官方发布的设计变量。
- `computed-styles.json`：1920 × 922 视口下 2,263 个有布局尺寸的元素，包含选择器、父级、文字片段、坐标与 29 项计算样式。含轮播非当前项、屏外内容及嵌套元素，不等于 2,263 个独立可见组件。
- `computed-mobile.json`：390 × 844 视口下的关键组件计算样式；属于视口模拟，未改变浏览器 UA，不等于真实手机全量验证。
- `homepage-desktop.png`、`homepage-mobile.png`：两个视口的首屏截图。
- `stylesheet-manifest.json`、`stylesheets/`：8 份样式表及来源映射。外链表保存响应文本，内联表由 CSSOM 序列化；没有下载 CSS 引用的图片、字体等资源。

## 关键样式速查

| 项目 | 采集结果 | 选择器 / 证据 |
|---|---|---|
| 强调蓝 | `#0052d9`，用于产品卡片标题悬停和按钮状态 | `.tpm-portal-product__card-btn:hover` |
| 主按钮渐变 | `linear-gradient(90deg, #0059eb, #2677ff)` | `.tpm-portal-hero__item-btn` |
| 首屏背景 | `#e0efff`，叠加媒体视觉 | `.tpm-portal-hero` |
| 首屏标题色 | `#181818` | `.tpm-portal-hero__item-title` |
| 首屏描述色 | `#253554` | `.tpm-portal-hero__item-desc` |
| 产品描述色 | `#4b5b76` | `.tpm-portal-product__card-desc` |
| AI 卡片描述色 | `#6f7988` | `.tpm-portal-introduce__card-desc` |
| 小标签色 | `#a7a7a7` | `.tpm-portal-section__tag` |
| 导航 | 高 `62px`，当前桌面状态固定顶部，层级 `1000` | `.pls-nav-mod`、`.pls-nav-top` |
| 首屏 | 桌面 `500px`，390px 视口 `250px` | `.tpm-portal-hero` |
| 内容最大宽度 | `1680px`，配合居中及外层边距 | `.tpm-portal-section__hd-content` |
| 1920px 页面左右留白 | `120px`；390px 下 `16px` | `.tpm-portal-section__hd`、`__bd` |
| 模块纵向间距 | 基础上下 `60px`；≤768px 为 `32px`；≤600px 为 `24px`；具体模块可覆盖 | `.tpm-portal-section__inner` |
| 首屏标题 | 桌面 `48px / 56px / 500`；390px 下 `28px / 36px / 500` | `.tpm-portal-hero__item-title` |
| 模块标题 | 桌面 `36px / 44px / 500`；390px 下 `24px / 32px / 500` | `.tpm-portal-section__title` |
| AI 卡片标题 | 桌面 `20px / 28px / 500`；390px 下 `18px / 26px / 500` | `.tpm-portal-introduce__card-title` |
| 产品卡片标题 | 桌面 `18px / 24px / 500`；移动规则 `16px / 24px` | `.tpm-portal-product__card-title` |
| 正文 | 常用 `14px / 22px / 400` | 首屏和卡片描述 |
| 主按钮 | 桌面实测宽 `340px`、高 `46px`、内边距 `12px 16px`、直角；内部文字 `14px / 22px / 500` | 外层声明为 `16px / 24px`，子文字覆盖；不能据外层行高推断实际高度 |
| 卡片 | 主要业务卡片为直角；桌面内边距 `23px`，移动产品卡片 `16px` | `.tpm-portal-product__card` |
| 悬停阴影 | 产品卡片 `0 8px 24px rgba(149,157,165,.2)` | `.tpm-portal-product__card-wrap:hover` |
| 生态卡片阴影 | 常态 `0 1px 3px rgba(0,0,0,.08)`，悬停 `0 8px 24px rgba(0,0,0,.1)` | `.tpm-portal-market__card` |

字体栈按当前计算值记录为：

```css
font-family: "pingfang SC", "Hiragina Sans GB", "Helvetica Neue", Helvetica,
  "microsoft yahei ui", "microsoft yahei", simsun, arial, sans-serif;
```

这里保留官网的 `Hiragina` 拼写；计算值描述声明栈，不证明每个字实际使用哪款字体。该字体栈仅作为腾讯云的采集记录，应用到本项目时仍需遵循项目品牌字体约束。

## 响应式与交互

首页样式表包含 `600 / 768 / 1400 / 1600 / 1920px` 等断点，另有针对 340、450、1808、2560px 及视口高度的局部规则。主要层级为：

| 视口区间 | 首屏标题 | 模块左右留白 |
|---|---|---|
| ≤600px | `28 / 36px` | `16px` |
| 601–768px | `32 / 48px` | `24px` |
| 769–1399px | `36 / 48px` | `48px` |
| 1400–1599px | `40 / 52px` | `64px` |
| 1600–1919px | `42 / 56px` | `64px` |
| ≥1920px | `48 / 56px` | `120px` |

上表来自原样式表的静态规则，实际检查的视口为 1920px 与 390px。移动端模块小标签隐藏、标题居中、AI 卡片改为纵向展示；当前移动 DOM 中不存在桌面首屏 CTA 节点，不能用单纯缩小桌面按钮来推断移动布局。

交互规则包括：主按钮箭头悬停向右移动 `4px`，过渡约 `0.3s ease-in-out`；按钮伪元素提供径向高光，过渡 `0.25s`；产品按钮悬停切换蓝底白字；卡片阴影增强。原表还含渐变边框动画与 `prefers-reduced-motion` 规则。这些交互来自 CSS 源码分析，本次未逐项触发验证。

## 来源与使用边界

主要来源是 [首页样式表](https://cloudcache.tencent-cloud.com/qcloud/ui/tpm-home/build/Main/Main-202608171547.css) 和 [公共导航组件样式表](https://cloudcache.tencent-cloud.com/qcloud/portal/kit/full.df73a28ab3829ca0322a.css)，完整 URL 见 manifest。

`key-styles.css` 是 CSSOM 规范化后的摘录，保留媒体查询顺序，但不包含全部组件依赖、动画定义及页面脚本，不能作为官网的完整替代样式表。其相对资源路径仍相对于原始 CDN 样式表，复制到其他位置前需处理资源地址。涉及透明导航、滚动状态和渐变伪元素时，以完整源表及当时的页面状态为准。

`reference.css` 仅复用尺寸、配色与布局特征；选择器和 CSS 变量为本次整理。原站轮播、视频背景、粒子、插图、字体文件和品牌素材不在此精简文件中。

## 两轮核对

1. 数据核对：8 份样式表均已保存；关键值对照计算样式，区分按钮外层与子文字字号，保留媒体查询上下文。
2. 视觉核对：查看桌面与 390px 截图，确认标题层级、浅蓝首屏、直角 CTA 及移动布局；补充移动 CTA 缺失与真实字体未测定的限制说明。
