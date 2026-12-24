import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRightOutlined,
  ClockCircleOutlined,
  PlusOutlined,
  CloudServerOutlined,
  AuditOutlined,
} from "@ant-design/icons";
import { Button, Empty } from "antd";
import { agentApi } from "@domains/agent/api";
import { loadWork, sourceTitle, time } from "@domains/task/work";
import { PrimaryPageShell } from "@/components/PrimaryPageShell";
import { Loading, Panel, Status, Toolbar, useResource } from "@/components/ConsoleUI";
import { FactoryTable } from "@/components/FactoryTable";
import "./home.css";

async function load() {
  const [work, agents, nodes] = await Promise.all([loadWork(), agentApi.employees(), agentApi.workers()]);
  return { ...work, agents: agents.items, nodes: nodes.items };
}

export default function HomePage() {
  const navigate = useNavigate();
  const source = useResource(load, 15000);
  if (!source.data) return <Loading source={source} />;
  const { projects, tasks, agents, nodes } = source.data;
  const attention = tasks.filter(
    (t) =>
      t.status === "review" ||
      t.late ||
      ["failed", "paused", "help", "authorize", "interrupted"].includes(t.status),
  );
  const late = tasks.filter((t) => t.late).length;
  const review = tasks.filter((t) => t.status === "review").length;
  const unbound = agents.filter((a) => !a.workerId).length;
  const online = nodes.filter((n) => n.online).length;
  const done = tasks.filter((t) => t.status === "done").length;
  const totals = [
    {
      label: "全部项目",
      count: projects.length,
      path: "/work",
      note: projects.filter((p) => p.source === "team").length + " 个团队项目",
    },
    {
      label: "未完成任务",
      count: tasks.length - done,
      path: "/tasks?filter=open",
      note: tasks.filter((t) => t.status === "running").length + " 个执行中",
    },
    { label: "待验收", count: review, path: "/reviews", note: "核对交付与证据" },
    { label: "已逾期", count: late, path: "/tasks?filter=late", note: "检查截止时间" },
  ];
  return (
    <PrimaryPageShell title="工作台">
      <Toolbar title="工作概览" source={source}>
        <Button onClick={() => navigate("/work?new=team")} type="primary" icon={<PlusOutlined />}>
          新建项目
        </Button>
      </Toolbar>
      <div className="overview">
        <div className="overview-totals">
          {totals.map(({ label, count, path, note }) => (
            <Link key={path} to={path}>
              <span>
                {label} <ArrowRightOutlined />
              </span>
              <strong>{count}</strong>
              <small>{note}</small>
            </Link>
          ))}
        </div>
        <div className="overview-grid">
          <Panel
            title="近期项目"
            action={
              <Link to="/work">
                全部项目 <ArrowRightOutlined />
              </Link>
            }
          >
            <FactoryTable
              pagination={false}
              rowKey="key"
              dataSource={projects.slice(0, 7)}
              columns={[
                {
                  title: "项目",
                  render: (_, p) => (
                    <>
                      <Link to={p.url} className="console-title">
                        {p.title}
                      </Link>
                      <span className="console-sub">
                        {sourceTitle[p.source]} · {p.owner}
                      </span>
                    </>
                  ),
                },
                { title: "阶段", width: 100, render: (_, p) => <Status value={p.status} /> },
                {
                  title: "完成任务",
                  width: 100,
                  render: (_, p) => (p.tasks.length ? p.done + " / " + p.tasks.length : "—"),
                },
                { title: "最近更新", width: 132, render: (_, p) => time(p.updated) },
              ]}
            />
          </Panel>
          <div>
            <Panel title="需要关注" action={<Link to="/tasks">查看任务</Link>}>
              {!attention.length && <Empty description="没有需要跟进的任务" />}
              {attention.slice(0, 6).map((t) => (
                <Link key={t.key} className="attention-row" to={t.url}>
                  {t.late ? <ClockCircleOutlined /> : <AuditOutlined />}
                  <div>
                    <strong>{t.title}</strong>
                    <span className="console-sub">
                      {t.project} · {t.assigneeName}
                    </span>
                  </div>
                  {t.late ? <span className="late">已逾期</span> : <Status value={t.status} />}
                </Link>
              ))}
            </Panel>
            <Panel title="执行服务" action={<Link to="/agent/workers">管理 Agent</Link>}>
              <div className="execution-summary">
                <CloudServerOutlined />
                <div>
                  <strong>
                    {online} / {nodes.length} 个节点在线
                  </strong>
                  <span className="console-sub">
                    {agents.length} 个岗位中有 {unbound} 个未绑定节点
                  </span>
                </div>
              </div>
              <div className="node-strip" aria-label="岗位绑定状态">
                {agents.map((a) => {
                  const worker = nodes.find((n) => n.workerId === a.workerId);
                  return (
                    <Link
                      key={a.id}
                      aria-label={a.role}
                      title={a.role + " · " + (worker?.online ? "在线" : a.workerId ? "离线" : "未绑定")}
                      className={worker?.online ? "online" : a.workerId ? "offline" : ""}
                      to={"/agent/workers/" + encodeURIComponent(a.id)}
                    />
                  );
                })}
              </div>
              <div className="node-key">
                <span>在线</span>
                <span>离线</span>
                <span>未绑定</span>
              </div>
            </Panel>
          </div>
        </div>
      </div>
    </PrimaryPageShell>
  );
}
