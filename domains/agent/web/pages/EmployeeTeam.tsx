import { PlusOutlined } from "@ant-design/icons";
import { Alert, Button, Form, Input, Modal, Select, Space, Switch } from "antd";
import { Filter, Panel, Status, Toolbar } from "@/components/ConsoleUI";
import { FactoryTable } from "@/components/FactoryTable";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { agentApi, type DigitalEmployee, type WorkerInfo, type AgentRun } from "../api";

type ProfileForm = Omit<DigitalEmployee, "id" | "skills"> & { skills: string };
export default function EmployeeTeam({
  workers,
  loading,
  onConfigure,
  nodes,
  autoRefresh,
  onAutoRefreshChange,
  onRefresh,
}: {
  workers: WorkerInfo[];
  loading: boolean;
  onConfigure?: (id: string) => void;
  nodes: boolean;
  autoRefresh?: boolean;
  onAutoRefreshChange?: (value: boolean) => void;
  onRefresh?: () => void;
}) {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState<DigitalEmployee[]>([]);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [query, search] = useState("");
  const [filter, setFilter] = useState("all");
  const [saving, setSaving] = useState(false);
  const [runs, setRuns] = useState<AgentRun[] | null>(null);
  const [form] = Form.useForm<ProfileForm>();
  const showRuns = !!onConfigure && !nodes;
  const load = useCallback(async () => {
    try {
      const [profiles, tasks] = await Promise.all([
        agentApi.employees(),
        showRuns ? agentApi.runs().catch(() => null) : null,
      ]);
      setEmployees(profiles.items);
      setRuns(tasks?.items || null);
      setError("");
    } catch (err) {
      setError(`团队资料读取失败：${String(err)}`);
    } finally {
      setLoaded(true);
    }
  }, [showRuns]);
  useEffect(() => {
    void load();
  }, [load, workers]);
  const runtime = (employee: DigitalEmployee) => workers.find((w) => w.workerId === employee.workerId);
  async function save() {
    try {
      const value = await form.validateFields();
      setSaving(true);
      const saved = await agentApi.saveEmployee(null, {
        ...value,
        nickname: value.role.trim().slice(0, 40),
        skills: value.skills
          .split(/[、,，\n]/)
          .map((s) => s.trim())
          .filter(Boolean),
        workerId: value.workerId || null,
      });
      setAdding(false);
      navigate("/agent/workers/" + encodeURIComponent(saved.id));
    } catch (err) {
      if (!(err && typeof err === "object" && "errorFields" in err)) setError(`保存失败：${String(err)}`);
    } finally {
      setSaving(false);
    }
  }
  const stateOf = (e: DigitalEmployee) => {
    const worker = runtime(e);
    if (!worker?.online) return e.workerId ? "offline" : "unbound";
    return worker.busy ? "running" : "online";
  };
  const match = (s: string) => s.toLowerCase().includes(query.trim().toLowerCase());
  const configured = employees.filter((e) => runtime(e)?.online).length;
  const filtered = employees.filter(
    (e) =>
      (filter === "all" || stateOf(e) === filter) &&
      match([e.role, e.skills.join(" "), e.workerId].join(" ")),
  );
  return (
    <>
      <Toolbar
        title={nodes ? "节点与模型" : "Agent 管理"}
        source={{ loading, error, refresh: () => onRefresh?.() }}
      >
        <Switch
          checked={autoRefresh}
          onChange={onAutoRefreshChange}
          checkedChildren="自动更新"
          unCheckedChildren="暂停更新"
        />
        <Filter hint={nodes ? "搜索执行节点" : "搜索岗位、技能或节点"} value={query} change={search} />
        {!nodes && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setAdding(true)}>
            添加 Agent
          </Button>
        )}
      </Toolbar>
      {nodes ? (
        <Panel title={"执行节点 · " + workers.length} action={<Link to="/agent/runs">运行调度</Link>}>
          <FactoryTable
            rowKey="workerId"
            dataSource={workers.filter((w) => match(w.name + " " + w.workerId))}
            locale={{ emptyText: "暂无接入的远程执行节点" }}
            columns={[
              {
                title: "节点",
                render: (_, w) => (
                  <>
                    <strong>{w.name}</strong>
                    <span className="console-sub">{w.workerId}</span>
                  </>
                ),
              },
              {
                title: "关联 Agent",
                render: (_, w) => employees.find((a) => a.workerId === w.workerId)?.role || "未绑定",
              },
              {
                title: "状态",
                width: 106,
                render: (_, w) => <Status value={w.online ? (w.busy ? "running" : "online") : "offline"} />,
              },
              { title: "生效模型", render: (_, w) => w.cliConfigApplied?.model || "未上报" },
              {
                title: "最后心跳",
                width: 176,
                render: (_, w) => (w.lastSeenAt ? new Date(w.lastSeenAt).toLocaleString("zh-CN") : "—"),
              },
              {
                title: "操作",
                width: 104,
                render: (_, w) => (
                  <Button type="link" onClick={() => onConfigure?.(w.workerId)}>
                    执行配置
                  </Button>
                ),
              },
            ]}
          />
        </Panel>
      ) : (
        <Panel
          title={"岗位档案 · " + employees.length}
          action={
            <Space size={18}>
              <span className="console-note">
                {configured} 个在线 · {employees.filter((e) => !e.workerId).length} 个未绑定
              </span>
              <Select
                aria-label="服务状态"
                value={filter}
                onChange={setFilter}
                style={{ width: 128 }}
                options={[
                  { label: "全部状态", value: "all" },
                  { label: "在线", value: "online" },
                  { label: "执行中", value: "running" },
                  { label: "离线", value: "offline" },
                  { label: "未绑定", value: "unbound" },
                ]}
              />
            </Space>
          }
        >
          <FactoryTable
            rowKey="id"
            loading={!loaded}
            dataSource={filtered}
            columns={[
              {
                title: "Agent 岗位",
                width: 162,
                render: (_, e) => (
                  <Link className="console-title" to={"/agent/workers/" + encodeURIComponent(e.id)}>
                    {e.role}
                  </Link>
                ),
              },
              { title: "能力", render: (_, e) => e.skills.join("、") },
              { title: "执行节点", render: (_, e) => runtime(e)?.name || e.workerId || "—" },
              { title: "状态", width: 90, render: (_, e) => <Status value={stateOf(e)} /> },
              {
                title: "当前任务",
                width: 135,
                render: (_, e) =>
                  e.workerId
                    ? runs?.find(
                        (r) =>
                          r.workerId === e.workerId && ["running", "queued", "dispatched"].includes(r.status),
                      )?.prompt || "—"
                    : "—",
              },
              {
                title: "操作",
                width: 164,
                render: (_, e) => (
                  <Space>
                    <Link to={"/agent/workers/" + encodeURIComponent(e.id)}>管理档案</Link>
                    {onConfigure && runtime(e) && (
                      <Button type="link" onClick={() => onConfigure(e.workerId!)}>
                        执行配置
                      </Button>
                    )}
                  </Space>
                ),
              },
            ]}
          />
        </Panel>
      )}
      <Modal
        title="添加 Agent"
        open={adding}
        onCancel={() => setAdding(false)}
        confirmLoading={saving}
        onOk={() => void save()}
        okText="保存档案"
        cancelText="取消"
        destroyOnHidden
      >
        {error && <Alert message={error} type="error" />}
        <Form
          form={form}
          clearOnDestroy
          layout="vertical"
          initialValues={{ avatar: "blue", workDirectory: "", workerId: null }}
        >
          <Form.Item
            name="role"
            label="岗位名称"
            rules={[{ required: true, whitespace: true, message: "请输入岗位名称" }, { max: 60 }]}
          >
            <Input maxLength={60} />
          </Form.Item>
          <Form.Item name="avatar" label="身份标识颜色">
            <Select
              options={Object.entries({
                blue: "海蓝",
                teal: "青绿",
                amber: "琥珀",
                violet: "紫藤",
                rose: "玫瑰",
                slate: "岩青",
              }).map(([value, label]) => ({ value, label }))}
            />
          </Form.Item>
          <Form.Item
            name="responsibility"
            label="岗位职责"
            rules={[{ required: true, whitespace: true, message: "请说明专责范围" }, { max: 300 }]}
          >
            <Input.TextArea rows={3} maxLength={300} />
          </Form.Item>
          <Form.Item
            name="skills"
            label="岗位能力"
            extra="使用顿号或逗号分隔，最多 8 项"
            rules={[
              {
                required: true,
                whitespace: true,
                message: "请填写至少一项能力",
              },
              {
                validator: (_, value) => {
                  const skills = String(value || "")
                    .split(/[、,，\n]/)
                    .map((s) => s.trim())
                    .filter(Boolean);
                  return skills.length > 0 && skills.length <= 8 && skills.every((s) => s.length <= 40)
                    ? Promise.resolve()
                    : Promise.reject(new Error("请填写 1–8 项能力，每项不超过 40 字"));
                },
              },
            ]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="workDirectory"
            label="工作目录"
            extra="填写远程服务使用的目录；未连接时仅保存规划，不创建目录。"
          >
            <Input maxLength={500} placeholder="例如 /workspace/product" />
          </Form.Item>
          <Form.Item name="workerId" label="绑定远程服务" extra="可暂不连接。每个远程服务只属于一位Agent。">
            <Select
              allowClear
              placeholder="暂不连接"
              options={workers
                .filter((w) => !employees.some((e) => e.workerId === w.workerId))
                .map((w) => ({
                  value: w.workerId,
                  label: `${w.name}（${w.online ? "在线" : "离线"}）`,
                }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
