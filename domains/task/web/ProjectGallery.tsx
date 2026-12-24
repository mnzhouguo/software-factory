import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Alert,
  App,
  Avatar,
  Button,
  Dropdown,
  Empty,
  Form,
  Input,
  Modal,
  Progress,
  Segmented,
  Space,
  Tag,
  Tooltip,
} from "antd";
import {
  AppstoreOutlined,
  ArrowRightOutlined,
  ClockCircleOutlined,
  EllipsisOutlined,
  FolderOpenFilled,
  UnorderedListOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { FactoryTable } from "@/components/FactoryTable";
import { Panel } from "@/components/ConsoleUI";
import { team, time, type Work, type TeamProject } from "./work";
import "./ProjectGallery.css";

type Row = Work["projects"][number];
const labels = {
  settings: "项目设置",
  members: "成员",
  archive: "归档项目",
  restore: "恢复项目",
  remove_project: "删除项目",
};
type Action = keyof typeof labels;
function state(row: Row) {
  if (row.status === "archived") return "已归档";
  if (row.status === "done" || (row.tasks.length && row.done === row.tasks.length)) return "已完成";
  if (["idle", "draft", "authorize", "ready", "queued"].includes(row.status) && !row.done) return "未开始";
  return "进行中";
}
function badge(row: Row) {
  const text = state(row);
  return (
    <Tag bordered={false} color={text === "已完成" ? "green" : text === "进行中" ? "blue" : "default"}>
      {text}
    </Tag>
  );
}
function ProjectArt() {
  return (
    <svg className="pg-art" viewBox="0 0 420 200" aria-hidden="true">
      {Array.from({ length: 17 }, (_, i) => (
        <path
          key={i}
          d={`M${i * 32 - 210} 200l380 -200 M${i * 32 - 100} 0l380 200`}
          stroke="#92b8ff"
          strokeOpacity=".23"
        />
      ))}
      {[0, 1, 2].map((k) => (
        <g key={k} transform={`translate(0 ${-k * 28})`}>
          <path d="M140 123l90 -46 90 46v10l-90 47 -90 -47Z" fill={["#4778ef", "#77a6ff", "#a4c9ff"][k]} />
          <path
            d="M140 123l90 -46 90 46 -90 47Z"
            fill={["#6691fa", "#a4c8ff", "#e5f2ff"][k]}
            stroke="white"
            strokeWidth="2"
          />
          <path d="M230 170v10l90 -47v-10Z" fill="#2359dc" opacity=".4" />
        </g>
      ))}
      <path d="M188 66l42 -21 42 21 -42 22Z" fill="#4778ef" />
      <path d="M209 66l21 -11 21 11 -21 11Z" fill="#fff" />
    </svg>
  );
}
export default function ProjectGallery({
  data,
  rows,
  space,
  refresh,
}: {
  data: Work;
  rows: Row[];
  space: string;
  refresh: () => Promise<void>;
}) {
  const [mode, setMode] = useState("卡片");
  const [filter, setFilter] = useState("全部");
  const [dialog, open] = useState<{ action: Action; project: TeamProject }>();
  const [saving, save] = useState(false);
  const [error, fail] = useState("");
  const { message } = App.useApp();
  const visible = rows.filter((r) => filter === "全部" || state(r) === filter);
  const { staff } = data;
  const { action, project } = dialog || {};
  const short = (s: string) => s.split(" · ")[0];
  async function submit(values: Record<string, unknown>) {
    if (!project || !action) return;
    save(true);
    try {
      await team({ ...values, op: action, project: project.id, rev: project.rev });
      open(undefined);
      await refresh();
      message.success("项目已更新");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      save(false);
    }
  }
  function options(row: Row) {
    const p = row.source === "team" && staff.projects.find((t) => t.id === row.id);
    if (!p || !p.canManage) return null;
    const actions: Action[] = p.phase === "archived" ? ["restore"] : ["settings", "members"];
    if (!["archived", "running", "interrupted"].includes(p.phase)) actions.push("archive");
    if (staff.account.admin && ["draft", "pending"].includes(p.phase)) actions.push("remove_project");
    return (
      <Dropdown
        trigger={["click"]}
        menu={{
          items: actions.map((key) => ({
            key,
            label: key === "members" ? <Link to={row.url + "&tab=members"}>{labels[key]}</Link> : labels[key],
            danger: key === "remove_project",
            onClick: key === "members" ? undefined : () => {
              fail("");
              open({ action: key, project: p });
            },
          })),
        }}
      >
        <Button aria-label={row.title + " 更多操作"} type="text" icon={<EllipsisOutlined />} />
      </Dropdown>
    );
  }
  return (
    <div className="pg">
      <div className="pg-strip">
        <div className="pg-states">
          {["全部", "未开始", "进行中", "已完成", "已归档"].map((key) => (
            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {key}
              <span>{rows.filter((r) => key === "全部" || state(r) === key).length}</span>
            </button>
          ))}
        </div>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { label: "卡片", value: "卡片", icon: <AppstoreOutlined /> },
            { label: "列表", value: "列表", icon: <UnorderedListOutlined /> },
          ]}
        />
      </div>
      {!visible.length ? (
        <Panel>
          <Empty description="暂无符合条件的项目" />
        </Panel>
      ) : mode === "卡片" ? (
        <div className="pg-grid">
          {visible.map((r) => (
            <article key={r.key} className="pg-card">
              <div className="pg-head">
                <ProjectArt />
                <div className="pg-meta">
                  <FolderOpenFilled />
                  {space}
                  {badge(r)}
                  {options(r)}
                </div>
                <h3>
                  <Link to={r.url}>{r.title}</Link>
                </h3>
                <p title={r.goal}>{r.goal || "暂无项目描述"}</p>
              </div>
              <div className="pg-body">
                <div>
                  <span>负责人</span>
                  <strong>
                    <Avatar size={26}>{short(r.owner).slice(0, 1).toUpperCase()}</Avatar>
                    {short(r.owner)}
                  </strong>
                </div>
                <div>
                  <span>项目成员</span>
                  <Tooltip title={r.members.map((id) => short(data.person(id))).join("、")}>
                    <strong>
                      <TeamOutlined />
                      {r.members.length} 人
                    </strong>
                  </Tooltip>
                </div>
                <div className="pg-tasks">
                  <span>
                    任务进度{" "}
                    <b>
                      {r.done} / {r.tasks.length}
                    </b>
                  </span>
                  <Progress
                    percent={r.tasks.length ? (100 * r.done) / r.tasks.length : 0}
                    showInfo={false}
                    size="small"
                  />
                </div>
              </div>
              <footer>
                <span>
                  <ClockCircleOutlined /> 更新于 {time(r.updated)}
                </span>
                <Link to={r.url}>
                  进入项目 <ArrowRightOutlined />
                </Link>
              </footer>
            </article>
          ))}
        </div>
      ) : (
        <Panel>
          <FactoryTable<Row>
            rowKey="key"
            dataSource={visible}
            pagination={{ hideOnSinglePage: true }}
            columns={[
              {
                title: "项目名称",
                render: (_, r) => (
                  <>
                    <Link to={r.url}>{r.title}</Link>
                    <span className="console-sub">{r.goal}</span>
                  </>
                ),
              },
              { title: "所属空间", width: 140, render: () => space },
              { title: "负责人", width: 108, render: (_, r) => short(r.owner) },
              { title: "成员", width: 72, render: (_, r) => r.members.length + " 人" },
              { title: "状态", width: 96, render: (_, r) => badge(r) },
              { title: "任务进度", width: 96, render: (_, r) => r.done + " / " + r.tasks.length },
              { title: "最近更新", width: 124, render: (_, r) => time(r.updated) },
              { title: "操作", width: 72, render: (_, r) => options(r) },
            ]}
          />
        </Panel>
      )}
      {project && action && (
        <Modal
          open
          centered
          title={labels[action]}
          onCancel={() => open(undefined)}
          footer={null}
          maskClosable={false}
        >
          <Form
            layout="vertical"
            initialValues={{
              title: action === "remove_project" ? "" : project.title,
              goal: project.goal,
            }}
            onFinish={submit}
          >
            {action === "settings" ? (
              <>
                <Form.Item label="项目名称" name="title" rules={[{ required: true, whitespace: true }]}>
                  <Input maxLength={80} />
                </Form.Item>
                <Form.Item label="项目描述" name="goal" rules={[{ required: true, whitespace: true }]}>
                  <Input.TextArea rows={4} maxLength={3000} />
                </Form.Item>
              </>
            ) : action === "remove_project" ? (
              <>
                <Alert type="warning" message="删除后项目、任务和项目资产均无法恢复。" />
                <Form.Item
                  label={"输入项目名称确认删除 · " + project.title}
                  name="title"
                  rules={[
                    {
                      validator: (_, v) =>
                        v === project.title ? Promise.resolve() : Promise.reject(new Error("项目名称不匹配")),
                    },
                  ]}
                >
                  <Input />
                </Form.Item>
              </>
            ) : (
              <p>
                确认{action === "archive" ? "归档" : "恢复"}「{project.title}」？
                {action === "archive" && "归档后将暂停执行，可随时恢复。"}
              </p>
            )}
            {error && <Alert type="error" message={error} />}
            <div className="pg-actions">
              <Space>
                <Button onClick={() => open(undefined)}>取消</Button>
                <Button
                  type="primary"
                  danger={action === "remove_project"}
                  loading={saving}
                  htmlType="submit"
                >
                  {action === "settings" ? "保存" : labels[action]}
                </Button>
              </Space>
            </div>
          </Form>
        </Modal>
      )}
    </div>
  );
}
