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

/** 一级页面共同提供语义标题和内容区域，具体操作放在 Toolbar 或表格头部。 */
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
