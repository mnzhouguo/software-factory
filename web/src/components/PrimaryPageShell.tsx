import type { ReactNode } from "react";
import "./PrimaryPageShell.css";

export type PrimaryPageShellProps = {
  /** 页面名称：仅用于无障碍语义，不渲染可见大标题 */
  title: string;
  /** 额外 class（页面专属布局） */
  className?: string;
  /** 占满可视高度 */
  fill?: boolean;
  children: ReactNode;
};

/**
 * 一级页统一外壳（架构约束）：
 * - 顶栏面包屑之后直接进入正文，中间禁止再插状态条 / 说明条 / 工具条
 * - 禁止可见「大标题 + 说明」页头
 * - 筛选、刷新等操作必须放在正文内部（卡片头、表格工具栏等）
 *
 * 详情页请使用 DetailWorkspaceShell。
 */
export function PrimaryPageShell({
  title,
  className,
  fill = false,
  children,
}: PrimaryPageShellProps) {
  const rootClass = [
    "primary-page",
    fill ? "primary-page-fill" : "",
    className || "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section className={rootClass}>
      <h1 className="sr-only">{title}</h1>
      <div className="primary-page-body">{children}</div>
    </section>
  );
}
