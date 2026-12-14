import { ArrowLeftOutlined } from "@ant-design/icons";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./DetailWorkspaceShell.css";

export type DetailWorkspaceNavItem = {
  id: string;
  title: string;
  icon?: ReactNode;
  badge?: ReactNode;
};

export type DetailWorkspaceShellProps = {
  /** 根节点 class，用于隐藏外壳标题栏等页面专属样式 */
  className?: string;
  backTo: string;
  backLabel: string;
  title: string;
  /** 标题左侧附加（如头像） */
  leading?: ReactNode;
  /** 标题右侧标签等 */
  titleExtra?: ReactNode;
  /** 顶栏右侧操作区 */
  actions?: ReactNode;
  navLabel?: string;
  navAriaLabel?: string;
  navItems: DetailWorkspaceNavItem[];
  defaultSection?: string;
  children: (activeSection: string) => ReactNode;
};

function resolveSection(
  hash: string,
  items: DetailWorkspaceNavItem[],
  fallback: string,
) {
  const id = hash.replace(/^#/, "");
  return items.some((item) => item.id === id) ? id : fallback;
}

/**
 * 详情工作台外壳：一行标题栏（返回图标 + 标题 + 操作）+ 左侧分区导航。
 * 用于需求详情、Agent 档案等同构页面。
 */
export function DetailWorkspaceShell({
  className,
  backTo,
  backLabel,
  title,
  leading,
  titleExtra,
  actions,
  navLabel = "详情内容",
  navAriaLabel = "详情板块",
  navItems,
  defaultSection,
  children,
}: DetailWorkspaceShellProps) {
  const navigate = useNavigate();
  const fallback = defaultSection || navItems[0]?.id || "";

  const navIds = useMemo(
    () => navItems.map((item) => item.id).join("|"),
    [navItems],
  );

  const [activeSection, setActiveSection] = useState(() =>
    resolveSection(window.location.hash, navItems, fallback),
  );

  useEffect(() => {
    const syncHash = () => {
      setActiveSection(
        resolveSection(window.location.hash, navItems, fallback),
      );
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
    // navIds stands in for navItems identity
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fallback, navIds]);

  const selectSection = useCallback(
    (section: string) => {
      setActiveSection(section);
      navigate({ hash: `#${section}` }, { preventScrollReset: true });
    },
    [navigate],
  );

  useEffect(() => {
    if (!navItems.some((item) => item.id === activeSection) && fallback) {
      selectSection(fallback);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSection, fallback, navIds, selectSection]);

  return (
    <div className={`detail-workspace${className ? ` ${className}` : ""}`}>
      <header className="detail-workspace-header">
        <div className="detail-workspace-heading">
          <div className="detail-workspace-title-group">
            <Link
              className="detail-workspace-back"
              to={backTo}
              aria-label={backLabel}
              title={backLabel}
            >
              <ArrowLeftOutlined />
            </Link>
            {leading}
            <h1 title={title}>{title}</h1>
            {titleExtra}
          </div>
          {actions ? (
            <div className="detail-workspace-actions">{actions}</div>
          ) : null}
        </div>
      </header>

      <div className="detail-workspace-layout">
        <nav className="detail-workspace-nav" aria-label={navAriaLabel}>
          <strong>{navLabel}</strong>
          {navItems.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className={activeSection === item.id ? "active" : undefined}
              aria-current={activeSection === item.id ? "page" : undefined}
              onClick={(event) => {
                event.preventDefault();
                selectSection(item.id);
              }}
            >
              {item.icon}
              <span className="detail-workspace-nav-text">
                {item.title}
                {item.badge != null ? item.badge : null}
              </span>
            </a>
          ))}
        </nav>
        <div className="detail-workspace-content">{children(activeSection)}</div>
      </div>
    </div>
  );
}
