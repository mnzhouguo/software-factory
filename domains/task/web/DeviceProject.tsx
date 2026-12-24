import { useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Drawer,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
} from "antd";
import type { ProColumns } from "@ant-design/pro-components";
import { device, type Asset } from "./work";
import Assets from "./Assets";
import { FactoryProTable } from "@/components/FactoryProTable";

type Entry = { at: number; action: string; text: string };
type Task = {
  id: string;
  title: string;
  criteria: string;
  agent: string;
  assignee: string;
  due: string;
  status: string;
  mode: string;
  rev: number;
  versions: Entry[];
  events: Entry[];
  depends: string[];
};
type Expert = { id: string; agentId: string; action: string; name: string };
type PlanItem = {
  taskId?: string;
  id: string;
  title: string;
  description: string;
  status: "todo" | "doing" | "paused" | "done";
  priority: string;
  tags: string[];
  startAt: string;
  dueAt: string;
  assignee: string;
};
type Feed = { id: string; at: number; actor: string; name: string; text: string };
type Schedule = {
  id: string;
  title: string;
  description: string;
  cron: string;
  enabled: boolean;
};
type Project = {
  id: string;
  title: string;
  owner: string;
  managers?: string[];
  goal: string;
  members: string[];
  knowledge: string;
  experts: Expert[];
  skills: string[];
  connectors: string[];
  tasks: Task[];
  planItems: PlanItem[];
  assets: Asset[];
  feed: Feed[];
  schedules: Schedule[];
  nodes: Record<string, number>;
};
type CatalogItem = { id: string; name: string; description?: string; kind?: string; category?: string };
export type DeviceData = {
  me: string;
  projects: Project[];
  agents: { id: string; role: string; actions?: { action: string; name: string }[] }[];
  catalog?: {
    connectors: Record<string, CatalogItem>;
    skills: Record<string, CatalogItem>;
  };
};

const labels: Record<string, string> = {
  queued: "待领取",
  pending: "待处理",
  running: "执行中",
  help: "等待协助",
  failed: "执行失败",
  paused: "已暂停",
  review: "待验收",
  done: "已完成",
};
const planLabels: Record<string, string> = {
  todo: "待开始",
  doing: "进行中",
  paused: "已暂停",
  done: "已完成",
};

function shortId(id: string, me: string) {
  return id === me ? "我" : id.slice(0, 12);
}

export default function DeviceProject({
  data,
  pid,
  task,
  refresh,
}: {
  data: DeviceData;
  pid: string;
  task: string;
  refresh: () => void;
}) {
  const [tid, open] = useState(task);
  const [planId, selectPlan] = useState("");
  const [tab, setTab] = useState(task ? "tasks" : "overview");
  const [operation, edit] = useState("");
  const [form] = Form.useForm();
  const [error, fail] = useState("");
  const [saving, save] = useState(false);
  const p = data.projects.find((x) => x.id === pid)!;
  const t = p.tasks.find((x) => x.id === tid);
  const late = (a: Task) => a.status !== "done" && Date.parse(a.due) < Date.now();
  const options = (p?.members ?? []).map((value) => ({
    value,
    label: shortId(value, data.me),
  }));
  const names: Record<string, string> = {
    invite: "邀请成员",
    add: "派发任务",
    message: "补充要求",
    submit: "提交成果",
    return: "退回修改",
    accept: "确认验收",
    pause: "暂停任务",
    start: "进入队列",
    assign: "重新指派",
    add_plan: "新建待办",
    add_asset: "登记资产",
    add_feed: "发布留言",
    add_schedule: "登记周期",
  };

  async function submit(v: Record<string, string>) {
    save(true);
    fail("");
    try {
      await device(operation, {
        planId: operation === "add" ? planId : undefined,
        project: p?.id,
        id: t?.id,
        rev: t?.rev,
        ...v,
        ...(v.due ? { due: new Date(v.due).toISOString() } : {}),
      });
      edit("");
      if (operation === "add") setTab("tasks");
      await refresh();
    } catch (e) {
      fail(String(e));
    } finally {
      save(false);
    }
  }

  const action = (op: string) => (
    <Button
      key={op}
      type={["add", "create", "accept", "add_plan"].includes(op) ? "primary" : "default"}
      onClick={() => {
        fail("");
        selectPlan("");
        edit(op);
      }}
    >
      {names[op]}
    </Button>
  );
  const required = [{ required: true }];

  const connectorNames = useMemo(
    () =>
      (p?.connectors ?? [])
        .map((id) => data.catalog?.connectors?.[id]?.name || id.slice(0, 8))
        .filter(Boolean),
    [p, data.catalog],
  );
  const skillNames = useMemo(
    () => (p?.skills ?? []).map((id) => data.catalog?.skills?.[id]?.name || id.slice(0, 8)).filter(Boolean),
    [p, data.catalog],
  );

  const planColumns: ProColumns<PlanItem>[] = [
    { title: "标题", dataIndex: "title" },
    {
      title: "派发",
      width: 115,
      render: (_, r) =>
        r.taskId ? (
          <Button type="link" onClick={() => open(r.taskId!)}>
            查看任务
          </Button>
        ) : (
          <Button
            onClick={() => {
              selectPlan(r.id);
              edit("add");
            }}
          >
            派发任务
          </Button>
        ),
    },
    {
      title: "状态",
      dataIndex: "status",
      width: 110,
      render: (_, row) => <Tag>{planLabels[row.status] || row.status}</Tag>,
    },
    { title: "优先级", dataIndex: "priority", width: 100, render: (_, r) => r.priority || "—" },
    {
      title: "截止日期",
      dataIndex: "dueAt",
      width: 160,
      render: (_, r) => r.dueAt || "—",
    },
  ];
  const taskColumns: ProColumns<Task>[] = [
    {
      title: "任务",
      render: (_, r) => (
        <Button type="link" onClick={() => open(r.id)}>
          {r.title}
        </Button>
      ),
    },
    {
      title: "执行岗位",
      render: (_, r) => data.agents.find((a) => a.id === r.agent)?.role,
    },
    {
      title: "责任人",
      render: (_, r) => shortId(r.assignee, data.me),
    },
    {
      title: "状态",
      render: (_, r) => (
        <Tag color={r.status === "review" ? "blue" : r.status === "done" ? "green" : "default"}>
          {r.depends.some((id) => p?.tasks.find((a) => a.id === id)?.status !== "done")
            ? "等待前置验收"
            : labels[r.status]}
        </Tag>
      ),
    },
    {
      title: "截止时间",
      render: (_, r) => (
        <Typography.Text type={late(r) ? "danger" : undefined}>
          {new Date(r.due).toLocaleString()}
        </Typography.Text>
      ),
    },
  ];

  return (
    <>
      {error && !operation && <Alert type="error" message={error} closable onClose={() => fail("")} />}
      <Card
        title={p.title}
        extra={
          <Space wrap>
            {["invite", "add", "add_plan", "add_asset", "add_feed", "add_schedule"].map(action)}
          </Space>
        }
      >
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <Space wrap>
            <Tag>{p.members.length} 位成员</Tag>
            <Tag>{Object.keys(p.nodes).length} 台在线节点</Tag>
            <Tag>连接器 {p.connectors?.length || 0}</Tag>
            <Tag>专家 {p.experts?.length || 0}</Tag>
            <Tag>技能 {p.skills?.length || 0}</Tag>
            <Typography.Text type="secondary">成员编号</Typography.Text>
            {p.members.map((id) => (
              <Typography.Text key={id} copyable={{ text: id }}>
                {shortId(id, data.me)}
              </Typography.Text>
            ))}
          </Space>

          <Space wrap>
            {(
              [
                ["overview", "概览配置"],
                ["feed", "动态"],
                ["plan", "计划"],
                ["tasks", "任务"],
                ["assets", "资产"],
              ] as const
            ).map(([key, title]) => (
              <Button key={key} type={tab === key ? "primary" : "default"} onClick={() => setTab(key)}>
                {title}
              </Button>
            ))}
          </Space>

          {tab === "overview" && (
            <Space direction="vertical" size="middle" style={{ width: "100%" }}>
              <Card size="small" title="指令">
                <Typography.Paragraph style={{ whiteSpace: "pre-wrap", marginBottom: 0 }}>
                  {p.goal || "未填写指令"}
                </Typography.Paragraph>
              </Card>
              <Card size="small" title={`连接器 · ${p.connectors?.length || 0}`}>
                {connectorNames.length ? (
                  <Space wrap>
                    {connectorNames.map((name) => (
                      <Tag key={name} color="processing">
                        {name}
                      </Tag>
                    ))}
                  </Space>
                ) : (
                  <Typography.Text type="secondary">尚未绑定连接器</Typography.Text>
                )}
              </Card>
              <Card size="small" title={`专家 · ${p.experts?.length || 0}`}>
                {p.experts?.length ? (
                  <Space wrap>
                    {p.experts.map((e) => (
                      <Tag key={e.id}>{e.name || e.action || e.id.slice(0, 8)}</Tag>
                    ))}
                  </Space>
                ) : (
                  <Typography.Text type="secondary">尚未绑定专家</Typography.Text>
                )}
              </Card>
              <Card size="small" title={`技能 · ${p.skills?.length || 0}`}>
                {skillNames.length ? (
                  <Space wrap>
                    {skillNames.map((name) => (
                      <Tag key={name}>{name}</Tag>
                    ))}
                  </Space>
                ) : (
                  <Typography.Text type="secondary">尚未绑定技能</Typography.Text>
                )}
              </Card>
              <Card size="small" title={`定时配置 · ${p.schedules?.length || 0}`}>
                {p.schedules?.length ? (
                  <Space direction="vertical" style={{ width: "100%" }}>
                    {p.schedules.map((s) => (
                      <Typography.Text key={s.id}>
                        {s.title}
                        {s.cron ? ` · ${s.cron}` : ""}
                        {s.enabled ? "" : "（停用）"}
                      </Typography.Text>
                    ))}
                  </Space>
                ) : (
                  <Typography.Text type="secondary">仅保存计划配置，未接入自动调度。</Typography.Text>
                )}
              </Card>
            </Space>
          )}

          {tab === "feed" && (
            <Space direction="vertical" style={{ width: "100%" }}>
              {(p.feed ?? []).length === 0 && <Empty description="暂无动态" />}
              {(p.feed ?? []).map((f) => (
                <Card key={f.id} size="small" title={`${f.name} · ${new Date(f.at).toLocaleString()}`}>
                  <Typography.Paragraph style={{ whiteSpace: "pre-wrap", marginBottom: 0 }}>
                    {f.text}
                  </Typography.Paragraph>
                </Card>
              ))}
            </Space>
          )}

          {tab === "plan" && (
            <FactoryProTable<PlanItem>
              rowKey="id"
              search={false}
              options={false}
              pagination={{ pageSize: 20 }}
              dataSource={p.planItems ?? []}
              columns={planColumns}
            />
          )}

          {tab === "tasks" && (
            <FactoryProTable<Task>
              rowKey="id"
              search={false}
              options={false}
              pagination={{ pageSize: 20 }}
              dataSource={p.tasks}
              columns={taskColumns}
            />
          )}

          {tab === "assets" && (
            <Assets key={p.id} title={p.title} items={p.assets} project={pid} source="device" owner refresh={refresh} />
          )}
        </Space>
      </Card>
      <Drawer width={560} open={!!t} title={t?.title} onClose={() => open("")}>
        {t && (
          <>
            <Typography.Paragraph>{t.criteria}</Typography.Paragraph>
            <Space wrap>
              {action("message")}
              {t.status === "review" && ["accept", "return"].map(action)}
              {t.assignee === data.me && t.mode === "manual" && t.status === "pending" && action("submit")}
              {!["done", "review"].includes(t.status) && action("assign")}
              {t.mode !== "manual" &&
                !["done", "review"].includes(t.status) &&
                action(["queued", "running"].includes(t.status) ? "pause" : "start")}
            </Space>
            {t.versions.map((v, i) => (
              <Card key={v.at} title={"成果 v" + (i + 1)} style={{ marginTop: 16 }}>
                <Typography.Paragraph copyable style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                  {v.text}
                </Typography.Paragraph>
              </Card>
            ))}
            <h3>任务会话与执行记录</h3>
            {t.events.map((e, i) => (
              <p key={i}>
                {new Date(e.at).toLocaleString()} · {names[e.action] ?? e.action} {e.text}
              </p>
            ))}
          </>
        )}
      </Drawer>

      <Modal
        key={operation}
        open={!!operation}
        title={names[operation]}
        onCancel={() => edit("")}
        footer={null}
      >
        <Form
          layout="vertical"
          form={form}
          clearOnDestroy
          onValuesChange={change => { if ("agent" in change) form.setFieldValue("skill", "digest"); }}
          onFinish={submit}
          initialValues={{
            title: operation === "add" ? p.planItems.find((x) => x.id === planId)?.title : undefined,
            mode: "auto",
            skill: "digest",
            repeatDays: 0,
            status: "todo",
            kind: "file",
          }}
        >
          {["add", "add_plan", "add_asset", "add_schedule"].includes(operation) && (
            <Form.Item label="名称" name={operation === "add_asset" ? "name" : "title"} rules={required}>
              <Input maxLength={120} />
            </Form.Item>
          )}
          {operation === "invite" && (
            <Form.Item
              label="客户端成员公开编号"
              name="member"
              rules={[{ required: true, pattern: /^[a-f0-9]{64}$/ }]}
            >
              <Input />
            </Form.Item>
          )}
          {["assign", "add"].includes(operation) && (
            <Form.Item label="责任人" name={operation === "assign" ? "member" : "assignee"} rules={required}>
              <Select options={options} />
            </Form.Item>
          )}
          {operation === "add" && (
            <>
              <Form.Item label="岗位" name="agent" rules={required}>
                <Select options={data.agents.map((a) => ({ label: a.role, value: a.id }))} />
              </Form.Item>
              <Form.Item label="执行方式" name="mode">
                <Select
                  options={[
                    { label: "自动领取", value: "auto" },
                    { label: "人工启动", value: "guided" },
                    { label: "人工提交", value: "manual" },
                  ]}
                />
              </Form.Item>
              <Form.Item noStyle dependencies={["agent"]}>
                {({ getFieldValue }) => {
                  const actions = data.agents.find(a => a.id === getFieldValue("agent"))?.actions ?? [];
                  return (
                    <Form.Item label="处理能力" name="skill">
                      <Select options={[
                        { label: actions.find(s => s.action === "digest")?.name || "资料摘编", value: "digest" },
                        ...actions.filter(s => s.action !== "digest").map(s => ({ label: s.name, value: s.action })),
                      ]} />
                    </Form.Item>
                  );
                }}
              </Form.Item>
              <Form.Item label="依赖" name="depends">
                <Select mode="multiple" options={p?.tasks.map((a) => ({ value: a.id, label: a.title }))} />
              </Form.Item>
              <Form.Item label="截止时间" name="due" rules={required}>
                <Input type="datetime-local" />
              </Form.Item>
              <Form.Item label="重复间隔（天，0 为单次）" name="repeatDays">
                <InputNumber min={0} max={365} precision={0} />
              </Form.Item>
              <Form.Item label="交付与验收标准" name="criteria" rules={required}>
                <Input.TextArea rows={3} />
              </Form.Item>
            </>
          )}
          {operation === "add_plan" && (
            <>
              <Form.Item label="描述" name="description">
                <Input.TextArea rows={3} />
              </Form.Item>
              <Form.Item label="状态" name="status">
                <Select
                  options={[
                    { label: "待开始", value: "todo" },
                    { label: "进行中", value: "doing" },
                    { label: "已暂停", value: "paused" },
                    { label: "已完成", value: "done" },
                  ]}
                />
              </Form.Item>
            </>
          )}
          {operation === "add_asset" && (
            <>
              <Form.Item label="类型" name="kind">
                <Select
                  options={[
                    { label: "文件", value: "file" },
                    { label: "文件夹", value: "folder" },
                  ]}
                />
              </Form.Item>
              <Form.Item label="MIME / 扩展说明" name="mime">
                <Input placeholder="例如 application/pdf" />
              </Form.Item>
            </>
          )}
          {operation === "add_feed" && (
            <Form.Item label="留言" name="text" rules={required}>
              <Input.TextArea rows={5} />
            </Form.Item>
          )}
          {operation === "add_schedule" && (
            <>
              <Form.Item label="说明" name="description">
                <Input.TextArea rows={3} />
              </Form.Item>
              <Alert type="info" message="此处只登记周期，暂不自动执行。" />
              <Form.Item label="周期表达式" name="cron">
                <Input placeholder="例如 每天 09:00" />
              </Form.Item>
            </>
          )}
          {["message", "return", "submit"].includes(operation) && (
            <Form.Item label="内容" name="text" rules={required}>
              <Input.TextArea rows={6} />
            </Form.Item>
          )}
          {error && <Alert type="error" message={error} />}
          <Button type="primary" loading={saving} htmlType="submit">
            {names[operation]}
          </Button>
        </Form>
      </Modal>
    </>
  );
}
