import {
  ApiOutlined,
  ArrowLeftOutlined,
  BookOutlined,
  DatabaseOutlined,
  HistoryOutlined,
  CheckOutlined,
  CloudServerOutlined,
  FolderOpenOutlined,
  RobotOutlined,
  ArrowRightOutlined,
  UserOutlined,
  CheckCircleOutlined,
  LinkOutlined,
  SettingOutlined,
  ToolOutlined,
} from "@ant-design/icons";
import { Alert, Button, Form, Input, Select, Spin, Radio, message } from "antd";
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { DetailWorkspaceShell } from "@/components/DetailWorkspaceShell";
import { agentApi, type DigitalEmployee, type WorkerInfo } from "../api";
import { AgentKnowledge, AgentSkills } from "./AgentResources";
import { AgentMcp } from "./AgentMcp";
import { ecosystemPhases } from "../../shared/ecosystem";
import { useWorkspace } from "@/workspace/WorkspaceContext";
import "./profile.css";

type Values = Omit<DigitalEmployee, "id" | "nickname" | "workspaceId">;

const colors = {
  blue: "海蓝",
  teal: "青绿",
  amber: "琥珀",
  violet: "紫藤",
  rose: "玫瑰",
  slate: "岩青",
};
const sections = [
  { id: "configuration", title: "基本配置", icon: <SettingOutlined /> },
  { id: "short-memory", title: "短期记忆", icon: <HistoryOutlined /> },
  { id: "long-memory", title: "长期记忆", icon: <DatabaseOutlined /> },
  { id: "skills", title: "Skill", icon: <ToolOutlined /> },
  { id: "mcp", title: "MCP 插件", icon: <ApiOutlined /> },
  { id: "knowledge", title: "专有知识库", icon: <BookOutlined /> },
];

function MemoryPanel({ long }: { long: boolean }) {
  const title = long ? "长期记忆" : "短期记忆";
  return (
    <>
      <div className="profile-section-heading">
        <div>
          <h2>{title}</h2>
          <p>
            {long ? "跨任务保留的工作偏好与经验" : "当前任务的上下文与临时信息"}
          </p>
        </div>
        <span className="profile-status">
          <i />
          未接入
        </span>
      </div>
      <div className="memory-state">
        <div className="memory-symbol" aria-hidden>
          {long ? <DatabaseOutlined /> : <HistoryOutlined />}
        </div>
        <h3>暂时无法查看{title}</h3>
        <p>
          {long
            ? "长期记忆服务尚未接入。需要长期维护的规范和参考资料，可以在专有知识库中管理。"
            : "短期记忆服务尚未接入。要了解任务的执行情况，可以在任务调度中查看进度和记录。"}
        </p>
        {long ? (
          <a href="#knowledge">
            打开专有知识库 <ArrowRightOutlined />
          </a>
        ) : (
          <Link to="/agent/runs">
            查看任务调度 <ArrowRightOutlined />
          </Link>
        )}
      </div>
    </>
  );
}

export default function AgentProfilePage() {
  const { id } = useParams();
  const workspace = useWorkspace();
  const [form] = Form.useForm<Values>();
  const [employee, setEmployee] = useState<DigitalEmployee | null>(null);
  const [employees, setEmployees] = useState<DigitalEmployee[]>([]);
  const [workers, setWorkers] = useState<WorkerInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [resourceRevision, setResourceRevision] = useState(0);

  const [dirty, setDirty] = useState(false);
  const [skillDirty, setSkillDirty] = useState(false);
  const [knowledgeDirty, setKnowledgeDirty] = useState(false);
  const [mcpDirty, setMcpDirty] = useState(false);
  const changes: Record<string, boolean> = {
    configuration: dirty,
    skills: skillDirty,
    knowledge: knowledgeDirty,
    mcp: mcpDirty,
  };
  const hasChanges = Object.values(changes).some(Boolean);
  useEffect(() => {
    if (!hasChanges) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    function confirmExit(event: MouseEvent) {
      const link =
        event.target instanceof Element ? event.target.closest("a") : null;
      if (
        !link ||
        link.pathname === location.pathname ||
        event.ctrlKey ||
        event.metaKey ||
        link.target === "_blank"
      )
        return;
      if (!window.confirm("档案中有未保存的修改，确定离开并放弃修改吗？")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", confirmExit, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", confirmExit, true);
    };
  }, [hasChanges]);
  const [retry, setRetry] = useState(0);
  const { hash } = useLocation();
  const color = Form.useWatch("avatar", form);
  const serviceId = Form.useWatch("workerId", form);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [hash]);
  useEffect(() => {
    if (!workspace.current) return;
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([agentApi.employees(), agentApi.workers()])
      .then(([profiles, services]) => {
        if (!active) return;
        const item = profiles.items.find((e) => e.id === id) || null;
        setEmployees(profiles.items);
        setWorkers(services.items);
        setEmployee(item);
        if (item) form.setFieldsValue(item);
        setDirty(false);
      })
      .catch((err) => {
        if (active) setError(`档案加载失败：${String(err)}`);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, form, retry, workspace.current?.id]);

  async function save(values: Values) {
    if (!employee) return;
    setSaving(true);
    try {
      const saved = await agentApi.saveEmployee(employee.id, {
        ...values,
        nickname: values.role.trim().slice(0, 40),
        skills: values.skills.map((item) => item.trim()),
        workerId: values.workerId || null,
      });
      setEmployee(saved);
      setEmployees((prev) => prev.map((e) => (e.id === saved.id ? saved : e)));
      form.setFieldsValue(saved);
      setDirty(false);
      message.success("Agent 档案已保存");
    } catch (err) {
      message.error(`保存失败：${String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  if (!workspace.current && !workspace.loading)
    return (
      <Alert
        type="error"
        showIcon
        message={workspace.error || "没有可用的工作空间"}
        action={
          <Button onClick={() => void workspace.refresh()}>重新加载</Button>
        }
      />
    );
  if (loading) {
    return (
      <div className="profile-loading">
        <Spin /> 正在加载 Agent 档案
      </div>
    );
  }

  if (error || !employee) {
    return (
      <div className="profile-missing">
        <Link
          className="detail-workspace-back"
          to="/agent/workers"
          aria-label="返回 Agent 管理"
          title="返回 Agent 管理"
        >
          <ArrowLeftOutlined />
        </Link>
        <Alert
          type="error"
          showIcon
          message={error || "未找到该 Agent"}
          action={
            error ? (
              <Button onClick={() => setRetry((n) => n + 1)}>重试</Button>
            ) : undefined
          }
          description="也可以返回集群选择其他 Agent。"
        />
      </div>
    );
  }

  const worker = workers.find((w) => w.workerId === employee.workerId);
  const status = worker?.online
    ? worker.busy
      ? "正在执行"
      : "在线待命"
    : employee.workerId
      ? "服务离线"
      : "待接入";

  const phase = ecosystemPhases.find((p) =>
    p.roles.some((role) => role === employee.role),
  );
  const available = workers.filter(
    (w) =>
      !employees.some((e) => e.workerId === w.workerId && e.id !== employee.id),
  );
  const target = workers.find((w) => w.workerId === serviceId);
  return (
    <DetailWorkspaceShell
      className="agent-profile-page"
      backTo="/agent/workers"
      backLabel="返回 Agent 管理"
      title={`${employee.role} Agent`}
      leading={
        <div className={`profile-avatar avatar-${color ?? employee.avatar}`}>
          {employee.role.slice(0, 1)}
        </div>
      }
      titleExtra={phase && <span className="profile-phase">{phase.label}</span>}
      actions={
        <span className={`profile-status ${worker?.online ? "online" : ""}`}>
          <i />
          {status}
        </span>
      }
      navLabel="Agent 档案"
      navAriaLabel="档案板块"
      navItems={sections.map((item) => ({
        ...item,
        badge: changes[item.id] && (
          <span className="profile-dirty" aria-label="未保存" title="未保存" />
        ),
      }))}
      defaultSection="configuration"
    >
      {(activeSection) => (
        <>
          <section
            className="profile-section"
            id="configuration"
            hidden={activeSection !== "configuration"}
          >
            <Form<Values>
              form={form}
              layout="vertical"
              onFinish={save}
              disabled={saving}
              requiredMark={false}
              onValuesChange={(_, values) =>
                setDirty(
                  (Object.keys(values) as (keyof Values)[]).some(
                    (key) =>
                      JSON.stringify(values[key] ?? null) !==
                      JSON.stringify(employee[key] ?? null),
                  ),
                )
              }
            >
              <div className="profile-columns">
                <div className="profile-block">
                  <h2>
                    <UserOutlined />
                    岗位资料
                  </h2>
                  <Form.Item
                    name="role"
                    label="岗位名称"
                    rules={[
                      {
                        required: true,
                        whitespace: true,
                        message: "请输入岗位名称",
                      },
                      { max: 60 },
                    ]}
                  >
                    <Input maxLength={60} placeholder="填写 Agent 的岗位名称" />
                  </Form.Item>
                  <Form.Item
                    name="avatar"
                    label="标识颜色"
                    rules={[{ required: true }]}
                  >
                    <Radio.Group
                      className="profile-palette"
                      aria-label="标识颜色"
                    >
                      {Object.entries(colors).map(([value, label]) => (
                        <Radio
                          key={value}
                          value={value}
                          title={label}
                          aria-label={label}
                        >
                          <span className={"avatar-" + value}>
                            {color === value && <CheckOutlined />}
                          </span>
                        </Radio>
                      ))}
                    </Radio.Group>
                  </Form.Item>
                  <Form.Item
                    name="responsibility"
                    label="岗位职责"
                    rules={[
                      {
                        required: true,
                        whitespace: true,
                        message: "请填写岗位职责",
                      },
                      { max: 300 },
                    ]}
                  >
                    <Input.TextArea
                      rows={3}
                      maxLength={300}
                      showCount
                      placeholder="说明工作范围和交付要求"
                    />
                  </Form.Item>
                  <Form.Item
                    name="systemPrompt"
                    label="系统提示词（人设）"
                    extra="客户端选中本专家后，将作为 Codex developerInstructions 的人设部分。发布专家包时一并打入版本。"
                    rules={[{ max: 20000 }]}
                  >
                    <Input.TextArea
                      rows={8}
                      maxLength={20000}
                      showCount
                      placeholder="描述专家身份、能力边界与回答风格；勿写成通用办公助手"
                    />
                  </Form.Item>
                  <Form.Item
                    name="skills"
                    label="岗位能力"
                    extra="按回车添加，最多 8 项。可执行的技能在 Skill 页签管理。"
                    rules={[
                      {
                        validator: (_, skills: string[] = []) =>
                          skills.length &&
                          skills.length <= 8 &&
                          skills.every((s) => s.trim() && s.trim().length <= 40)
                            ? Promise.resolve()
                            : Promise.reject(
                                new Error(
                                  "请填写 1–8 项能力，每项不超过 40 字",
                                ),
                              ),
                      },
                    ]}
                  >
                    <Select
                      mode="tags"
                      tokenSeparators={["、", ",", "，"]}
                      open={false}
                      suffixIcon={null}
                      placeholder="输入能力后按回车"
                    />
                  </Form.Item>
                </div>
                <div className="profile-block">
                  <h2>
                    <CloudServerOutlined />
                    执行环境
                  </h2>
                  <div
                    className={
                      "service-map" + (target?.online ? " connected" : "")
                    }
                  >
                    <div className="service-diagram" aria-hidden>
                      <RobotOutlined />
                      <i />
                      <LinkOutlined />
                      <i />
                      <CloudServerOutlined />
                    </div>
                    <strong>
                      {target
                        ? target.name
                        : serviceId
                          ? "服务暂不可用"
                          : "尚未绑定远程服务"}
                    </strong>
                    <span>
                      {serviceId
                        ? serviceId !== employee.workerId
                          ? "保存后切换到此服务"
                          : status
                        : "绑定后可在远程环境中执行任务。"}
                    </span>
                  </div>
                  <Form.Item
                    name="workerId"
                    label="远程服务"
                    extra={
                      available.length
                        ? "每个服务只可绑定一个 Agent。"
                        : "暂无可选服务，请先接入空闲的执行服务。"
                    }
                  >
                    <Select
                      allowClear
                      placeholder="选择远程服务（可选）"
                      notFoundContent="暂无可绑定的服务"
                      options={available.map((w) => ({
                        value: w.workerId,
                        label: w.name + (w.online ? "（在线）" : "（离线）"),
                      }))}
                    />
                  </Form.Item>
                  <Form.Item
                    name="workDirectory"
                    label="工作目录"
                    extra="未绑定服务时仅保存路径，不会创建目录。"
                  >
                    <Input
                      prefix={<FolderOpenOutlined />}
                      maxLength={500}
                      placeholder="例如 workspaces/product"
                    />
                  </Form.Item>
                  {target && (
                    <code className="profile-worker-id">
                      服务 ID　{target.workerId}
                    </code>
                  )}
                </div>
              </div>
              <div className="profile-form-actions">
                <span role="status">
                  {dirty ? (
                    "有未保存的修改"
                  ) : (
                    <>
                      <CheckCircleOutlined /> 已保存
                    </>
                  )}
                </span>
                {dirty && (
                  <Button
                    onClick={() => {
                      form.resetFields();
                      form.setFieldsValue(employee);
                      setDirty(false);
                    }}
                  >
                    撤销更改
                  </Button>
                )}
                <Button
                  type="primary"
                  htmlType="submit"
                  disabled={!dirty}
                  loading={saving}
                >
                  保存配置
                </Button>
              </div>
            </Form>
          </section>
          {sections.slice(1).map(({ id }) => (
            <section
              id={id}
              className="profile-section"
              key={id}
              hidden={activeSection !== id}
            >
              {id === "skills" ? (
                <AgentSkills
                  key={employee.id}
                  agentId={employee.id}
                  revision={resourceRevision}
                  onDirtyChange={setSkillDirty}
                />
              ) : id === "mcp" ? (
                <AgentMcp
                  onDirtyChange={setMcpDirty}
                  key={employee.id}
                  agentId={employee.id}
                />
              ) : id === "knowledge" ? (
                <AgentKnowledge
                  key={employee.id}
                  agentId={employee.id}
                  onDirtyChange={setKnowledgeDirty}
                  isSolution={employee.role === "鸿蒙解决方案"}
                  onInitialized={() => setResourceRevision((n) => n + 1)}
                />
              ) : (
                <MemoryPanel long={id === "long-memory"} />
              )}
            </section>
          ))}
        </>
      )}
    </DetailWorkspaceShell>
  );
}
