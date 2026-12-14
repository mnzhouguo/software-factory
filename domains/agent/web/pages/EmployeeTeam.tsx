import { ecosystemPhase, ecosystemPhases } from "../../shared/ecosystem";
import {
  FolderOpenOutlined,
  LinkOutlined,
  SettingOutlined,
  ArrowRightOutlined,
  PlusOutlined,
  ReloadOutlined,
  LeftOutlined,
  RightOutlined,
  DeploymentUnitOutlined,
  RocketOutlined,
  CodeOutlined,
  CompassOutlined,
  SafetyCertificateOutlined,
  GlobalOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Button,
  Drawer,
  Form,
  Grid,
  Input,
  Modal,
  Select,
  Switch,
  Spin,
} from "antd";
import { AgentPortrait } from "./AgentPortrait";
import { ClusterCore } from "./ClusterCore";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  agentApi,
  type DigitalEmployee,
  type WorkerInfo,
  type AgentRun,
} from "../api";

const zoneDeliverables: Record<string, string> = {
  planning: "场景与方案",
  development: "适配代码与应用包",
  validation: "测试报告与送测资料",
  delivery: "版本包与交付反馈",
  growth: "伙伴贡献与市场反馈",
};

const phaseVisuals: Record<string, { icon: React.ReactNode; line?: string }> = {
  planning: { icon: <CompassOutlined />, line: "M500 465V319" },
  development: {
    icon: <CodeOutlined />,
    line: "M500 465Q580 465 620 404T677 382",
  },
  validation: {
    icon: <SafetyCertificateOutlined />,
    line: "M500 465Q580 465 628 580T680 660",
  },
  delivery: {
    icon: <RocketOutlined />,
    line: "M500 465Q420 465 372 580T320 660",
  },
  growth: {
    icon: <GlobalOutlined />,
    line: "M500 465Q420 465 380 404T261 382",
  },
  other: { icon: <TeamOutlined /> },
};
const statusLabels = {
  busy: "执行中",
  ready: "在线待命",
  offline: "服务离线",
  pending: "待接入",
};
const groups = [...ecosystemPhases, { id: "other", label: "其他 Agent" }];
type ProfileForm = Omit<DigitalEmployee, "id" | "skills"> & { skills: string };
export default function EmployeeTeam({
  workers,
  loading,
  onConfigure,
  autoRefresh,
  onAutoRefreshChange,
  onRefresh,
}: {
  workers: WorkerInfo[];
  loading: boolean;
  onConfigure: (id: string) => void;
  autoRefresh?: boolean;
  onAutoRefreshChange?: (value: boolean) => void;
  onRefresh?: () => void;
}) {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState<DigitalEmployee[]>([]);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const { xl } = Grid.useBreakpoint();
  const [saving, setSaving] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [runs, setRuns] = useState<AgentRun[] | null>(null);
  const [form] = Form.useForm<ProfileForm>();
  const load = useCallback(async () => {
    try {
      const [profiles, tasks] = await Promise.all([
        agentApi.employees(),
        agentApi.runs().catch(() => null),
      ]);
      setEmployees(profiles.items);
      setRuns(tasks?.items || null);
      setError("");
    } catch (err) {
      setError(`团队资料读取失败：${String(err)}`);
    } finally {
      setLoaded(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load, workers]);
  const runtime = (employee: DigitalEmployee) =>
    workers.find((w) => w.workerId === employee.workerId);
  const connected = employees.filter((e) => runtime(e)?.online);
  const busy = connected.filter((e) => runtime(e)?.busy).length;
  const teams = groups
    .map((group) => ({
      ...group,
      members: employees.filter((e) => ecosystemPhase(e.role) === group.id),
    }))
    .filter((team) => team.members.length > 0);
  const ordered = teams.flatMap((team) => team.members);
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
      setSelectedEmployeeId(saved.id);
      await load();
    } catch (err) {
      if (!(err && typeof err === "object" && "errorFields" in err))
        setError(`保存失败：${String(err)}`);
    } finally {
      setSaving(false);
    }
  }
  const selectedEmployee =
    ordered.find((e) => e.id === selectedEmployeeId) || ordered[0];
  const selectedWorker = selectedEmployee
    ? runtime(selectedEmployee)
    : undefined;
  const activeRun =
    selectedWorker &&
    runs?.find(
      (r) =>
        r.workerId === selectedWorker.workerId &&
        ["running", "queued", "dispatched"].includes(r.status),
    );

  const stateOf = (employee: DigitalEmployee) => {
    const worker = runtime(employee);
    return worker?.online
      ? worker.busy
        ? "busy"
        : "ready"
      : employee.workerId
        ? "offline"
        : "pending";
  };
  const phase = selectedEmployee && ecosystemPhase(selectedEmployee.role);
  const selectedGroup = teams.find((group) => group.id === phase);
  const openProfile = (e: DigitalEmployee) =>
    navigate("/agent/workers/" + encodeURIComponent(e.id));
  const cycle = (step: number) => {
    const i = ordered.indexOf(selectedEmployee);
    setSelectedEmployeeId(
      ordered[(i + step + ordered.length) % ordered.length].id,
    );
  };
  const detail = selectedEmployee && (
    <aside className="agent-inspector" aria-label="成员详情">
      <div className="agent-showcase">
        <div className="inspector-heading">
          <span>{selectedGroup?.label}</span>
          <div>
            <button
              type="button"
              disabled={ordered.length < 2}
              aria-label="上一位 Agent"
              onClick={() => cycle(-1)}
            >
              <LeftOutlined />
            </button>
            <button
              type="button"
              disabled={ordered.length < 2}
              aria-label="下一位 Agent"
              onClick={() => cycle(1)}
            >
              <RightOutlined />
            </button>
          </div>
        </div>
        <div className="inspector-portrait" key={selectedEmployee.id}>
          <AgentPortrait employee={selectedEmployee} />
        </div>
        <h2>{selectedEmployee.role} Agent</h2>
        <span className="agent-status" data-state={stateOf(selectedEmployee)}>
          <i />
          {statusLabels[stateOf(selectedEmployee)]}
        </span>
      </div>
      <div className="agent-info">
        <section>
          <h3>职责与能力</h3>
          <p>{selectedEmployee.responsibility}</p>
          <div className="agent-skills">
            {selectedEmployee.skills.map((skill, i) => (
              <span key={i}>{skill}</span>
            ))}
          </div>
        </section>
        <section>
          <h3>
            当前任务{" "}
            {selectedWorker?.online && (
              <button type="button" onClick={() => navigate("/agent/runs")}>
                任务调度 <ArrowRightOutlined />
              </button>
            )}
          </h3>
          <p>
            {activeRun?.prompt ||
              (selectedWorker?.busy
                ? runs === null
                  ? "暂时无法读取任务信息"
                  : "正在执行，暂无对应任务记录"
                : selectedWorker?.online
                  ? "在线待命，暂无执行中的任务。"
                  : selectedEmployee.workerId
                    ? "服务离线，等待重新连接。"
                    : "尚未绑定执行服务，可在档案中选择远程服务。")}
          </p>
        </section>
        <section className="agent-environment">
          <h3>
            <FolderOpenOutlined /> 工作目录
          </h3>
          <code>
            {selectedWorker?.workDirectory ||
              selectedEmployee.workDirectory ||
              "未设置"}
          </code>
          {selectedEmployee.workDirectory && !selectedWorker?.workDirectory && (
            <small>档案路径，尚未在远端确认</small>
          )}
          <h3>
            <LinkOutlined /> 远程服务
          </h3>
          <p>{selectedWorker?.name || selectedEmployee.workerId || "未绑定"}</p>
          {selectedWorker && (
            <small>
              {selectedWorker.workerId}
              {selectedWorker.lastSeenAt &&
                "　最近心跳 " +
                  new Date(selectedWorker.lastSeenAt).toLocaleTimeString(
                    "zh-CN",
                  )}
            </small>
          )}
        </section>
      </div>
      <div className="agent-detail-actions">
        <Button type="primary" onClick={() => openProfile(selectedEmployee)}>
          Agent 档案 <ArrowRightOutlined />
        </Button>
        <Button
          icon={<SettingOutlined />}
          disabled={!selectedWorker}
          onClick={() => {
            if (selectedWorker) {
              setShowDetail(false);
              onConfigure(selectedWorker.workerId);
            }
          }}
        >
          执行配置
        </Button>
      </div>
    </aside>
  );
  const mapTeams = teams.filter((t) => t.id !== "other");
  const extra = teams.find((t) => t.id === "other");
  function renderGroup(team: (typeof teams)[number]) {
    const { id, label, members } = team;
    return (
      <section
        key={id}
        className={"cluster-group phase-" + id}
        aria-label={label}
      >
        <h3>
          {phaseVisuals[id].icon}
          {label}
        </h3>
        <div className="cluster-members">
          {members.map((employee) => {
            const state = stateOf(employee);
            return (
              <button
                type="button"
                className="cluster-member"
                key={employee.id}
                data-state={state}
                aria-pressed={selectedEmployee?.id === employee.id}
                aria-label={employee.role + " Agent，" + statusLabels[state]}
                title={
                  employee.role + " · " + statusLabels[state] + "，双击打开档案"
                }
                onClick={() => {
                  setSelectedEmployeeId(employee.id);
                  if (!xl) setShowDetail(true);
                }}
                onDoubleClick={() => openProfile(employee)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    openProfile(employee);
                  }
                }}
              >
                <span className="agent-orb">
                  <AgentPortrait employee={employee} />
                  <i />
                </span>
                <span className="cluster-role">{employee.role}</span>
              </button>
            );
          })}
        </div>
        {zoneDeliverables[id] && <p>{zoneDeliverables[id]}</p>}
      </section>
    );
  }
  return (
    <>
      {error && (
        <Alert
          type="error"
          message={error}
          showIcon
          action={<Button onClick={() => void load()}>重试</Button>}
        />
      )}
      <div className="cluster-workspace">
        <section className="cluster-board" aria-label="Agent 集群">
          <header className="cluster-toolbar">
            <h2>
              <DeploymentUnitOutlined />
              鸿蒙生态集群
            </h2>
            <div className="cluster-controls">
              {onAutoRefreshChange && (
                <label>
                  <Switch
                    size="small"
                    checked={autoRefresh}
                    aria-label="实时更新"
                    onChange={onAutoRefreshChange}
                  />
                  实时更新
                </label>
              )}
              <button
                className="cluster-refresh"
                type="button"
                disabled={loading}
                onClick={onRefresh}
                aria-label="立即刷新"
                title="立即刷新"
              >
                <ReloadOutlined />
              </button>
              <Button icon={<PlusOutlined />} onClick={() => setAdding(true)}>
                添加 Agent
              </Button>
            </div>
          </header>
          {!loaded ? (
            <div className="cluster-empty">
              <Spin />
            </div>
          ) : !employees.length ? (
            <div className="cluster-empty">暂无成员，请添加 Agent。</div>
          ) : (
            <>
              {mapTeams.length > 0 && (
                <div
                  className={
                    "cluster-map" +
                    (mapTeams.length < 4 ||
                    mapTeams.some((t) => t.members.length > 3)
                      ? " compact-map"
                      : "")
                  }
                >
                  <div className="cluster-orbits" aria-hidden="true" />
                  <svg
                    className="cluster-links"
                    viewBox="0 0 1000 1000"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      className="cluster-floor"
                      d="M0 224H1000 M0 265H1000 M0 313H1000 M0 370H1000 M0 438H1000 M0 520H1000 M0 621H1000 M0 747H1000 M0 906H1000"
                      vectorEffect="non-scaling-stroke"
                    />
                    {mapTeams.map((t) => (
                      <path
                        key={t.id}
                        d={phaseVisuals[t.id].line}
                        vectorEffect="non-scaling-stroke"
                        className={phase === t.id ? "active" : ""}
                      />
                    ))}
                  </svg>
                  <div className="cluster-hub">
                    <ClusterCore />
                    <strong>{employees.length} 位 Agent</strong>
                    <span>
                      {connected.length} 在线　{busy} 执行中
                    </span>
                  </div>
                  {mapTeams.map(renderGroup)}
                </div>
              )}
              {extra && renderGroup(extra)}
              <footer className="cluster-legend">
                {Object.entries(statusLabels).map(([state, label]) => (
                  <span className="agent-status" key={state} data-state={state}>
                    <i />
                    {label}{" "}
                    <b>
                      {employees.filter((e) => stateOf(e) === state).length}
                    </b>
                  </span>
                ))}
              </footer>
            </>
          )}
        </section>
        {xl ? (
          detail
        ) : (
          <Drawer
            title="成员详情"
            placement="right"
            width={370}
            className="agent-detail-drawer"
            open={showDetail}
            onClose={() => setShowDetail(false)}
          >
            {detail}
          </Drawer>
        )}
      </div>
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
        <Form
          form={form}
          clearOnDestroy
          layout="vertical"
          initialValues={{ avatar: "blue", workDirectory: "", workerId: null }}
        >
          <Form.Item
            name="role"
            label="岗位名称"
            rules={[
              { required: true, whitespace: true, message: "请输入岗位名称" },
              { max: 60 },
            ]}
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
            rules={[
              { required: true, whitespace: true, message: "请说明专责范围" },
              { max: 300 },
            ]}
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
                  return skills.length > 0 &&
                    skills.length <= 8 &&
                    skills.every((s) => s.length <= 40)
                    ? Promise.resolve()
                    : Promise.reject(
                        new Error("请填写 1–8 项能力，每项不超过 40 字"),
                      );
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
          <Form.Item
            name="workerId"
            label="绑定远程服务"
            extra="可暂不连接。每个远程服务只属于一位Agent。"
          >
            <Select
              allowClear
              placeholder="暂不连接"
              options={workers
                .filter(
                  (w) => !employees.some((e) => e.workerId === w.workerId),
                )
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
