import {
  AppstoreOutlined,
  DashboardOutlined,
  RobotOutlined,
  ThunderboltOutlined,
  ApiOutlined,
  CloudServerOutlined,
  SearchOutlined,
  QuestionCircleOutlined,
  ArrowRightOutlined,
  MenuOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  HomeOutlined,
  PlusOutlined,
  CheckOutlined,
  DownOutlined,
  ToolOutlined,
  LinkOutlined,
  TeamOutlined,
  AuditOutlined,
  CheckSquareOutlined,
  BookOutlined,
  ClusterOutlined,
  SafetyOutlined,
} from "@ant-design/icons";
import { Button, Dropdown, Form, Input, Modal, Empty, App, Space, Result } from "antd";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Navigate, NavLink, useLocation, useNavigate } from "react-router-dom";
import { logout } from "../api/http";
import { useWorkspace } from "../workspace/WorkspaceContext";

function page(path: string, title: string, icon: ReactNode, description: string) {
  return { path, title, icon, description };
}

const business = [
  page("/home", "工作台", <DashboardOutlined />, "项目进度、待办和执行概况"),
  page("/work", "项目", <AppstoreOutlined />, "查看当前空间的项目"),
  page("/tasks", "任务跟踪", <CheckSquareOutlined />, "责任人、依赖和截止日期"),
  page("/reviews", "成果验收", <AuditOutlined />, "核对交付版本、验证结论和退回意见"),
];
const capabilities = [
  page("/agent/workers", "Agent 管理", <RobotOutlined />, "岗位、执行服务与专家档案"),
  page("/knowledge", "知识库", <BookOutlined />, "查看及维护 Agent 的专有知识"),
  page("/agent/skills", "技能目录", <ToolOutlined />, "维护项目技能"),
  page("/agent/connectors", "连接器", <LinkOutlined />, "管理外部系统接入地址"),
];
const operations = [
  page("/ops/monitor", "服务监控", null, "服务器资源和负载"),
  page("/ops/command", "命令执行", null, "远程终端"),
  page("/ops/presets", "常用操作", null, "预设命令"),
  page("/ops/config", "连接配置", null, "SSH 主机和连接验证"),
];
const execution = [
  page("/agent/nodes", "节点与模型", <ClusterOutlined />, "执行节点状态和模型配置"),
  page("/agent/runs", "运行调度", <ThunderboltOutlined />, "远程任务与执行结果"),
  page("/agent/traffic", "通信记录", <ApiOutlined />, "查看执行节点通信"),
  page("/ops/monitor", "服务器运维", <CloudServerOutlined />, "资源监控、命令与配置"),
];
const administration = [
  page("/staff", "员工与权限", <TeamOutlined />, "开通员工、创建授权及会话管理"),
  page("/audit", "账号审计", <SafetyOutlined />, "查询账号与权限变更"),
];

export default function ConsoleLayout({
  children,
  account,
  homeSpace,
}: {
  children: ReactNode;
  account: string;
  homeSpace: number;
}) {
  const { current, workspaces, switchWorkspace, createWorkspace, platform, admin } = useWorkspace();
  const { modal, message } = App.useApp();
  const role = platform ? "系统管理员" : admin ? "空间管理员" : "项目管理员";
  const projectPages = business.filter((item) => ["/work", "/tasks", "/reviews"].includes(item.path));
  const groups = !admin
    ? [{ title: "项目协作", items: projectPages }]
    : [
        { title: "业务协作", items: business },
        { title: "AI 能力", items: capabilities },
        ...(platform ? [{ title: "执行与监控", items: execution }] : []),
        { title: "系统管理", items: administration },
      ];
  const pages = [...(platform ? operations : []), ...groups.flatMap((g) => g.items)];
  const { pathname } = useLocation();
  const ops = pathname.startsWith("/ops/");
  const restricted = ops || execution.some((item) => item.path === pathname);
  const navigate = useNavigate();
  const [collapsed, collapse] = useState(false);
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState("");
  const [help, setHelp] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form] = Form.useForm();
  const main = useRef<HTMLElement>(null);
  const currentPage =
    pages.find((p) => p.path === pathname) ||
    (pathname.startsWith("/agent/workers/") ? { title: "Agent 档案" } : { title: "页面未找到" });

  const workspaceName = current?.name || "工作空间";

  useEffect(() => {
    document.title = `${currentPage.title} · ${workspaceName} · 鸿蒙AI大脑`;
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
      message.success(`已创建「${item.name}」（编号 ${item.id}），可从左上角切换进入`);
      setCreateOpen(false);
      form.resetFields();
    } catch (err) {
      if (err && typeof err === "object" && "errorFields" in err) return;
      message.error(String(err));
    } finally {
      setCreating(false);
    }
  };

  const brandMenu = {
    style: { maxHeight: "65vh", overflowY: "auto" as const },
    items: [
      ...workspaces.map((w) => ({
        key: `ws-${w.id}`,
        label: (
          <span className="ws-menu-item">
            <span>
              <strong>{w.name}</strong>
              <small>
                编号 {w.id} · {w.slug}
              </small>
            </span>
            {current?.id === w.id ? <CheckOutlined /> : null}
          </span>
        ),
        onClick: () => {
          if (current?.id === w.id) return;
          modal.confirm({
            title: `切换到「${w.name}」？`,
            content: "将打开目标空间的项目列表，未保存的修改会丢失。",
            okText: "切换空间",
            cancelText: "取消",
            onOk: () => switchWorkspace(w.id),
          });
        },
      })),
      ...(platform
        ? [
            { type: "divider" as const },
            {
              key: "create",
              icon: <PlusOutlined />,
              label: "新建工作空间",
              onClick: () => setCreateOpen(true),
            },
          ]
        : []),
    ],
  };

  const brandBlock = (
    <Dropdown menu={brandMenu} trigger={["click"]} placement="bottomLeft">
      <button type="button" className="factory-brand factory-brand-switcher">
        <span title={workspaceName}>{workspaceName}</span>
        <DownOutlined />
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
                title={p.title}
                aria-label={p.title}
                key={p.path}
                to={p.path}
                className={({ isActive }) =>
                  `nav-item${isActive || (ops && p.path === "/ops/monitor") ? " active" : ""}`
                }
              >
                {p.icon}
                <span>{p.title}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
    </>
  );

  return (
    <div className={collapsed ? "factory-shell is-collapsed" : "factory-shell"}>
      <a className="skip-link" href="#main-content">
        跳转到主要内容
      </a>
      <aside className="factory-sidebar">
        {navigation}
        <button
          className="sidebar-toggle"
          aria-label={collapsed ? "展开导航" : "收起导航"}
          onClick={() => collapse(!collapsed)}
        >
          {collapsed ? (
            <MenuUnfoldOutlined />
          ) : (
            <>
              <MenuFoldOutlined />
              收起
            </>
          )}
        </button>
      </aside>

      <div className="factory-workspace">
        <header className="workspace-header">
          <nav className="header-location" aria-label="控制台导航">
            <Button
              type="text"
              icon={<MenuOutlined />}
              aria-label="切换导航"
              aria-expanded={!collapsed}
              onClick={() => collapse(!collapsed)}
            />
            <NavLink className="console-logo" to={admin ? "/home" : "/work"}>
              <span className="brand-symbol">
                <AppstoreOutlined />
              </span>
              鸿蒙AI大脑
            </NavLink>
            <NavLink to={admin ? "/home" : "/work"}>
              <HomeOutlined />
              控制台
            </NavLink>
            <span>{groups.find((g) => g.items.some((i) => pathname.startsWith(i.path)))?.title || (ops ? "执行与监控" : currentPage.title)}</span>
          </nav>
          <button aria-label="搜索功能" className="search-trigger" onClick={() => setSearch(true)}>
            <SearchOutlined />
            <span>搜索功能与页面</span>
            <kbd>Ctrl K</kbd>
          </button>
          <div className="header-tools">
            <Button
              type="text"
              title="使用指南"
              icon={<QuestionCircleOutlined />}
              aria-label="使用指南"
              onClick={() => setHelp(true)}
            >
              使用指南
            </Button>
            <Dropdown
              trigger={["click"]}
              menu={{
                items: [
                  { key: "name", label: role + " · " + account, disabled: true },
                  { key: "logout", label: "退出登录", onClick: () => void logout(homeSpace) },
                ],
              }}
            >
              <button className="user-mark" aria-label={account + "，账号菜单"} title={account}>
                <b>{account.slice(0, 1).toUpperCase()}</b>
                <span className="user-identity">
                  <strong>{account}</strong>
                  <small>{role}</small>
                </span>
                <DownOutlined />
              </button>
            </Dropdown>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} ref={main} className="workspace-content" key={pathname}>
          {ops && platform && (
            <Space className="ops-navigation">
              {operations.map((o) => (
                <NavLink key={o.path} to={o.path}>
                  {o.title}
                </NavLink>
              ))}
            </Space>
          )}
          {!admin && ["/", "/home"].includes(pathname) ? (
            <Navigate replace to="/work" />
          ) : !admin && !projectPages.some((p) => p.path === pathname) ? (
            <Result
              status="403"
              title="仅可管理已授权的项目"
              extra={<Button onClick={() => navigate("/work")}>查看项目</Button>}
            />
          ) : restricted && !platform ? (
            <Result status="403" title="仅系统管理员可操作共享执行服务" />
          ) : (
            children
          )}
        </main>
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
          placeholder="搜索项目、任务、监控或配置"
          allowClear
        />
        <div className="search-results">
          {pages
            .filter((p) => `${p.title}${p.description}`.toLowerCase().includes(query.toLowerCase()))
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
          {!pages.some((p) => `${p.title}${p.description}`.toLowerCase().includes(query.toLowerCase())) && (
            <Empty description="没有匹配的功能，请尝试其他关键词" />
          )}
        </div>
      </Modal>
      <Modal
        title="新建工作空间"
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
          项目和员工按空间隔离。创建后可切换到新空间，在员工与权限中指定空间管理员。
        </p>
        <Form form={form} layout="vertical" requiredMark={false}>
          <Form.Item
            name="name"
            label="空间名称"
            rules={[
              { required: true, message: "请输入名称" },
              { max: 120, message: "不超过 120 字" },
            ]}
          >
            <Input placeholder="例如：智慧座舱产线" maxLength={120} />
          </Form.Item>
          <Form.Item name="description" label="说明（可选）">
            <Input.TextArea rows={3} placeholder="简要描述该软件工程的范围" maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>
      <Modal
        title="开始使用鸿蒙AI大脑"
        open={help}
        onCancel={() => setHelp(false)}
        footer={<Button onClick={() => setHelp(false)}>知道了</Button>}
      >
        <div className="guide-step">
          <strong>准备员工和目标</strong>
          <p>在员工与权限中开通账号，在当前空间新建项目，选择开发、测试人员和验收标准。</p>
        </div>
        <div className="guide-step">
          <strong>执行和验收</strong>
          <p>
            员工在客户端登录同一工作空间，执行开发、确认共享并提交测试记录。负责人在成果验收中核对当前版本。
          </p>
        </div>
        <div className="guide-step">
          <strong>区分两类项目</strong>
          <p>
            设备项目按设备成员编号协作。团队项目按员工账号分工，项目管理员可维护本项目资产并处理验收，空间管理员可管理空间内全部项目。
          </p>
        </div>
        <p>按 Ctrl / ⌘ + K 搜索功能；按 Esc 关闭弹窗。</p>
      </Modal>
    </div>
  );
}
