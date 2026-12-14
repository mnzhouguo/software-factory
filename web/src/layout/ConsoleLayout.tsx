import {
  AppstoreOutlined,
  DashboardOutlined,
  FileTextOutlined,
  RobotOutlined,
  ThunderboltOutlined,
  ApiOutlined,
  CloudServerOutlined,
  CodeOutlined,
  SettingOutlined,
  SearchOutlined,
  MenuOutlined,
  QuestionCircleOutlined,
  ArrowRightOutlined,
  PlusOutlined,
  CheckOutlined,
  DownOutlined,
} from "@ant-design/icons";
import { Button, Drawer, Dropdown, Form, Input, Modal, Empty, message } from "antd";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useWorkspace } from "../workspace/WorkspaceContext";

const groups = [
  {
    title: "工作空间",
    items: [
      {
        path: "/home",
        title: "工作台",
        icon: <DashboardOutlined />,
        description: "需求进度与运行概况",
      },
      {
        path: "/work", title: "项目与任务", icon: <AppstoreOutlined />, description: "分派客户端任务、跟踪进度和验收成果",
      },
      {
        path: "/requirements",
        title: "目标中心",
        icon: <FileTextOutlined />,
        description: "按功能模块管理鸿蒙需求，企微/纪要生成文档",
      },
    ],
  },
  {
    title: "Agent 协作",
    items: [
      {
        path: "/agent/workers",
        title: "Agent 集群",
        icon: <RobotOutlined />,
        description: "管理 Worker 与执行策略",
      },
      {
        path: "/agent/runs",
        title: "任务调度",
        icon: <ThunderboltOutlined />,
        description: "下发任务与查看执行结果",
      },
      {
        path: "/agent/traffic",
        title: "通信监控",
        icon: <ApiOutlined />,
        description: "排查 Agent 通信流水",
      },
    ],
  },
  {
    title: "构建与运维",
    items: [
      {
        path: "/ops/monitor",
        title: "服务监控",
        icon: <CloudServerOutlined />,
        description: "查看服务器负载与资源",
      },
      {
        path: "/ops/command",
        title: "命令执行",
        icon: <CodeOutlined />,
        description: "远程执行命令与查看输出",
      },
      {
        path: "/ops/presets",
        title: "常用操作",
        icon: <AppstoreOutlined />,
        description: "执行预设运维操作",
      },
      {
        path: "/ops/config",
        title: "连接配置",
        icon: <SettingOutlined />,
        description: "管理 SSH 连接与验证",
      },
    ],
  },
];
const pages = groups.flatMap((g) => g.items);

export default function ConsoleLayout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { current, workspaces, switchWorkspace, createWorkspace } =
    useWorkspace();
  const [mobile, setMobile] = useState(false);
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState("");
  const [help, setHelp] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form] = Form.useForm();
  const main = useRef<HTMLElement>(null);
  const currentPage =
    pages.find((p) => p.path === pathname) ||
    (pathname.startsWith("/agent/workers/")
      ? { title: "Agent 档案" }
      : pathname.startsWith("/requirements/")
        ? { title: "需求详情" }
        : { title: "页面未找到" });

  const workspaceName = current?.name || "工作空间";

  useEffect(() => {
    document.title = `${currentPage.title} · ${workspaceName} · 产品工厂`;
    setMobile(false);
    main.current?.focus();
    window.scrollTo(0, 0);
  }, [pathname, currentPage.title, workspaceName]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch((v) => !v);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const onCreate = async () => {
    try {
      const values = await form.validateFields();
      setCreating(true);
      const item = await createWorkspace({
        name: values.name.trim(),
        description: values.description?.trim() || null,
      });
      message.success(`已创建软件工厂「${item.name}」`);
      setCreateOpen(false);
      form.resetFields();
      navigate("/home");
    } catch (err) {
      if (err && typeof err === "object" && "errorFields" in err) return;
      message.error(String(err));
    } finally {
      setCreating(false);
    }
  };

  const brandMenu = {
    items: [
      ...workspaces.map((w) => ({
        key: `ws-${w.id}`,
        label: (
          <span className="ws-menu-item">
            <span>
              <strong>{w.name}</strong>
              <small>{w.description || w.slug}</small>
            </span>
            {current?.id === w.id ? <CheckOutlined /> : null}
          </span>
        ),
        onClick: () => {
          if (current?.id === w.id) return;
          switchWorkspace(w.id);
          navigate("/home");
          message.success(`已切换到「${w.name}」`);
        },
      })),
      { type: "divider" as const },
      {
        key: "create",
        icon: <PlusOutlined />,
        label: "新建软件工厂",
        onClick: () => setCreateOpen(true),
      },
    ],
  };

  const brandBlock = (
    <Dropdown menu={brandMenu} trigger={["click"]} placement="bottomLeft">
      <button type="button" className="factory-brand factory-brand-switcher">
        <span className="brand-symbol">
          <AppstoreOutlined />
        </span>
        <span className="brand-copy">
          <span className="brand-title">
            产品工厂
            <DownOutlined className="brand-caret" />
          </span>
          <small>{workspaceName} 工作空间</small>
        </span>
      </button>
    </Dropdown>
  );

  const navigation = (
    <>
      {brandBlock}
      <nav aria-label="主导航">
        {groups.map((g) => (
          <div className="nav-group" key={g.title}>
            <div className="nav-caption">{g.title}</div>
            {g.items.map((p) => (
              <NavLink
                key={p.path}
                to={p.path}
                className={({ isActive }) =>
                  `nav-item${isActive ? " active" : ""}`
                }
              >
                {p.icon}
                <span>{p.title}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <span className="workspace-mark">
          {(workspaceName.slice(0, 2) || "WS").toUpperCase()}
        </span>
        <div>
          {workspaceName}
          <small>独立软件工厂 · 数据隔离</small>
        </div>
      </div>
    </>
  );

  return (
    <div className="factory-shell">
      <a className="skip-link" href="#main-content">
        跳转到主要内容
      </a>
      <aside className="factory-sidebar">{navigation}</aside>
      <Drawer
        title="工作空间导航"
        open={mobile}
        onClose={() => setMobile(false)}
        placement="left"
        width={280}
        className="mobile-navigation"
      >
        {navigation}
      </Drawer>
      <div className="factory-workspace">
        <header className="workspace-header">
          <div className="header-location">
            <Button
              className="mobile-menu"
              type="text"
              icon={<MenuOutlined />}
              aria-label="打开导航"
              onClick={() => setMobile(true)}
            />
            <span className="header-project">{workspaceName}</span>
            <span className="breadcrumb-slash">/</span>
            <span>{currentPage.title}</span>
          </div>
          <div className="header-tools">
            <button
              aria-label="搜索功能"
              className="search-trigger"
              onClick={() => setSearch(true)}
            >
              <SearchOutlined />
              <span>搜索功能</span>
              <kbd>Ctrl K</kbd>
            </button>
            <Button
              type="text"
              icon={<QuestionCircleOutlined />}
              aria-label="使用指南"
              onClick={() => setHelp(true)}
            />
            <span className="user-mark" aria-label="本地管理员">
              管
            </span>
          </div>
        </header>
        <main
          id="main-content"
          tabIndex={-1}
          ref={main}
          className="workspace-content"
          key={current?.id ?? "none"}
        >
          {children}
        </main>
        <footer className="workspace-footer">
          <span>
            产品工厂 · {workspaceName}
          </span>
          <span>从需求到构建，让协作有迹可循</span>
        </footer>
      </div>
      <Modal
        title="搜索功能"
        open={search}
        onCancel={() => setSearch(false)}
        footer={null}
        destroyOnClose
        afterOpenChange={(open) => {
          if (open) document.getElementById("function-search")?.focus();
        }}
      >
        <Input
          id="function-search"
          aria-label="搜索功能名称"
          prefix={<SearchOutlined />}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索需求、任务、监控或配置"
          allowClear
        />
        <div className="search-results">
          {pages
            .filter((p) =>
              `${p.title}${p.description}`
                .toLowerCase()
                .includes(query.toLowerCase()),
            )
            .map((p) => (
              <button
                key={p.path}
                onClick={() => {
                  navigate(p.path);
                  setSearch(false);
                  setQuery("");
                }}
              >
                {p.icon}
                <span>
                  <strong>{p.title}</strong>
                  <small>{p.description}</small>
                </span>
                <ArrowRightOutlined />
              </button>
            ))}
          {!pages.some((p) =>
            `${p.title}${p.description}`
              .toLowerCase()
              .includes(query.toLowerCase()),
          ) && <Empty description="没有匹配的功能，请尝试其他关键词" />}
        </div>
      </Modal>
      <Modal
        title="新建软件工厂"
        open={createOpen}
        onCancel={() => {
          setCreateOpen(false);
          form.resetFields();
        }}
        onOk={onCreate}
        confirmLoading={creating}
        okText="创建"
        cancelText="取消"
        destroyOnClose
      >
        <p className="ws-create-hint">
          每个软件工厂是独立实体，目标、Agent 员工与任务数据互不共享。
        </p>
        <Form form={form} layout="vertical" requiredMark={false}>
          <Form.Item
            name="name"
            label="工厂名称"
            rules={[
              { required: true, message: "请输入名称" },
              { max: 120, message: "不超过 120 字" },
            ]}
          >
            <Input placeholder="例如：智慧座舱产线" maxLength={120} />
          </Form.Item>
          <Form.Item name="description" label="说明（可选）">
            <Input.TextArea
              rows={3}
              placeholder="简要描述该软件工程的范围"
              maxLength={500}
            />
          </Form.Item>
        </Form>
      </Modal>
      <Modal
        title="开始使用产品工厂"
        open={help}
        onCancel={() => setHelp(false)}
        footer={<Button onClick={() => setHelp(false)}>知道了</Button>}
      >
        <div className="guide-step">
          <strong>选择或创建软件工厂</strong>
          <p>
            点击左上角「产品工厂」切换工作空间，或新建一个独立的软件工厂。切换后全部业务数据按工厂隔离。
          </p>
        </div>
        <div className="guide-step">
          <strong>整理需求</strong>
          <p>
            在目标中心选择功能模块后创建需求：同步企业微信群聊或粘贴会议纪要，由
            Agent 生成 Markdown，可按系统底座/体验能力/工程适配等目录筛选与编辑。
          </p>
        </div>
        <div className="guide-step">
          <strong>连接 Agent</strong>
          <p>
            在 Agent 集群中查看在线执行服务、调整执行策略，再到任务调度下发工作。
          </p>
        </div>
        <p>按 Ctrl / ⌘ + K 搜索功能；按 Esc 关闭弹窗。</p>
      </Modal>
    </div>
  );
}

