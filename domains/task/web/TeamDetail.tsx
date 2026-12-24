import { useSearchParams } from "react-router-dom";
import {
  HistoryOutlined,
  TeamOutlined,
  RobotOutlined,
  ToolOutlined,
  ApiOutlined,
  ProjectOutlined,
  CheckSquareOutlined,
  FolderOpenOutlined,
} from "@ant-design/icons";
import ProjectMembers from "./ProjectMembers";
import PlanBoard from "./PlanBoard";
import "./ProjectHub.css";
import { useState } from "react";
import { Alert, Button, Drawer, Tag, Empty, Input, List, Modal, Space, Tabs, App } from "antd";
import { FactoryTable } from "@/components/FactoryTable";
import { Panel, Status } from "@/components/ConsoleUI";
import { apiFetch } from "@/api/http";
import Assets, { download } from "./Assets";
import { team, time, type TeamProject, type Work } from "./work";

const actions: Record<string, string> = {
  create: "创建项目",
  archive: "归档项目",
  restore: "恢复项目",
  settings: "更新项目信息",
  members: "调整项目成员",
  member_add: "添加成员",
  member_remove: "移出成员",
  configure: "更新项目配置",
  claim: "领取任务",
  authorize: "授权开工",
  capabilities: "调整能力授权",
  finish: "执行结束",
  upload: "共享成果",
  verify: "提交测试",
  accept: "验收通过",
  return: "退回整改",
};
const verdicts: Record<string, string> = { pass: "通过", missing: "缺证", fail: "未通过" };

export function ProjectHistory({ project: p, person }: { project: TeamProject; person: Work["person"] }) {
  const [eventsOpen, showEvents] = useState(false);
  return (
    <>
      <Button type="text" icon={<HistoryOutlined />} onClick={() => showEvents(true)}>
        活动记录
      </Button>
      <Drawer title="活动记录" open={eventsOpen} onClose={() => showEvents(false)}>
        <List
          dataSource={p.events}
          renderItem={(e) => (
            <List.Item extra={time(e.created)}>
              <div>
                #{e.rev}　{person(e.actor)}　{actions[e.op] || e.op}　{e.detail.reason}
                {e.detail.run && <span className="console-sub">运行编号 {e.detail.run}</span>}
              </div>
            </List.Item>
          )}
        />
      </Drawer>
    </>
  );
}

export default function TeamDetail({
  project: p,
  data,
  task,
  refresh,
}: {
  project: TeamProject;
  data: Work;
  task: string;
  refresh: () => Promise<void>;
}) {
  const { message } = App.useApp();
  const { person, staff } = data;
  const owner = p.canManage;

  const [decision, confirm] = useState<{ op: string; title: string; rev: number; enabled?: boolean }>();
  const [reason, setReason] = useState("");
  const [error, fail] = useState("");
  const [busy, save] = useState(false);
  const build = p.files.find((f) => f.kind === "build");
  const test = p.events.find(
    (e) => e.op === "verify" && build && e.detail.build === build.id && e.detail.digest === build.digest,
  )?.detail;
  function action(op: string, title: string, enabled?: boolean) {
    return (
      <Button
        type={op === "capabilities" || op === "return" ? "default" : "primary"}
        onClick={() => {
          fail("");
          setReason("");
          confirm({ title, op, rev: p.rev, enabled });
        }}
      >
        {title}
      </Button>
    );
  }
  async function submit() {
    if (!decision) return;
    save(true);
    try {
      await team({ op: decision.op, project: p.id, rev: decision.rev, enabled: decision.enabled, reason });
      confirm(undefined);
      message.success("项目已更新");
      refresh();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      save(false);
    }
  }
  async function getFile(id: string, name: string) {
    try {
      const res = await apiFetch("/api/work/team?op=download&id=" + id);
      if (!res.ok) throw Error("文件不可用或无权访问");
      download(await res.blob(), name);
    } catch (e) {
      message.error((e as Error).message);
    }
  }
  const [params, setParams] = useSearchParams();

  const active = params.get("tab") || (task ? "tasks" : "plans");
  function tab(key: string) {
    const next = new URLSearchParams(params);
    next.set("tab", key);
    if (key !== "tasks") next.delete("task");
    setParams(next, { replace: true });
  }
  const writable = owner && p.phase !== "archived";
  const agent = staff.agents.find((a) => a.id === p.agent);
  return (
    <div className="project-hub">
      <Tabs
        activeKey={active}
        onChange={tab}
        items={[
          {
            key: "ai",
            label: "AI 能力",
            icon: <RobotOutlined />,
            children: (
              <Panel
                title="项目 AI 能力"
                action={
                  <Space>
                    <Tag color={p.capabilityVersion ? "green" : "default"}>
                      {p.capabilityVersion ? "已启用" : "未启用"}
                    </Tag>
                    {writable &&
                      p.agent &&
                      p.phase !== "done" &&
                      action(
                        "capabilities",
                        p.capabilityVersion ? "停用能力" : "恢复能力",
                        !p.capabilityVersion,
                      )}
                  </Space>
                }
              >
                {p.agent ? (
                  <div className="hub-ai">
                    <section>
                      <RobotOutlined />
                      <h3>{agent?.role || "Agent 不可用"}</h3>
                      <p>{agent?.responsibility || "执行项目开发和编译任务"}</p>
                      {agent?.skills?.map((s) => (
                        <Tag key={s}>{s}</Tag>
                      ))}
                    </section>
                    <section>
                      <ToolOutlined />
                      <h3>项目技能</h3>
                      <p>开发 · 横竖屏适配</p>
                      <p>测试与验收 · 真机核验</p>
                    </section>
                    <section>
                      <ApiOutlined />
                      <h3>连接器与执行</h3>
                      <p>开发 · 项目查询</p>
                      <p>返工授权 · {p.approved ? "已预授权" : "逐次确认"}</p>
                    </section>
                  </div>
                ) : (
                  <Empty description="完善项目后可配置执行能力" />
                )}
              </Panel>
            ),
          },
          {
            key: "plans",
            label: "计划",
            icon: <ProjectOutlined />,
            children: <PlanBoard p={p} data={data} refresh={refresh} tasks={() => tab("tasks")} />,
          },
          {
            key: "tasks",
            label: "任务",
            icon: <CheckSquareOutlined />,
            children: (
              <div className="console-stack">
                <Panel
                  title={"执行任务 · " + p.tasks.length}
                  action={
                    <Space>
                      <Status value={p.phase === "pending" ? "authorize" : p.phase} />
                      {writable &&
                        p.capabilityVersion &&
                        ["pending", "paused", "failed", "interrupted"].includes(p.phase) &&
                        action("authorize", "授权开工")}
                    </Space>
                  }
                >
                  <FactoryTable
                    rowKey="id"
                    dataSource={p.tasks}
                    pagination={false}
                    rowClassName={(r) => (r.id === task ? "task-row-active" : "")}
                    columns={[
                      {
                        title: "阶段",
                        width: 124,
                        render: (_, __, i) => ["01 开发", "02 测试", "03 验收"][i],
                      },
                      { title: "任务", dataIndex: "title" },
                      { title: "责任人", width: 180, render: (_, t) => person(t.assignee) },
                      {
                        title: "状态",
                        width: 130,
                        render: (_, t) => <Status value={t.status === "pending" ? "authorize" : t.status} />,
                      },
                    ]}
                  />
                </Panel>
                <Panel title="交付与验收">
                  <List
                    dataSource={p.files}
                    locale={{ emptyText: "尚未共享交付文件" }}
                    renderItem={(f) => (
                      <List.Item extra={<Button onClick={() => getFile(f.id, f.filename)}>下载</Button>}>
                        <div>
                          <strong>{f.filename}</strong> · {time(f.created)}
                          <span className="console-sub">{f.digest}</span>
                        </div>
                      </List.Item>
                    )}
                  />
                  {test?.report && (
                    <p className="console-copy">
                      {test.device} · {test.system}　{test.report}
                    </p>
                  )}
                  <List
                    header="验收标准"
                    dataSource={p.criteria}
                    renderItem={(c, i) => (
                      <List.Item extra={verdicts[test?.results?.[i] || ""] || "待验证"}>{c}</List.Item>
                    )}
                  />
                  {owner && p.phase === "review" && (
                    <Space>
                      {action("return", "退回整改")}
                      {action("accept", "通过验收")}
                    </Space>
                  )}
                </Panel>
              </div>
            ),
          },
          {
            key: "assets",
            label: "资产",
            icon: <FolderOpenOutlined />,
            children: (
              <Assets key={p.id} title={p.title} items={p.assets} project={p.id} source="team" owner={writable} refresh={refresh} />
            ),
          },
          {
            key: "members",
            label: "成员",
            icon: <TeamOutlined />,
            children: <ProjectMembers project={p} staff={staff} refresh={refresh} />,
          },
        ]}
      />
      {decision && (
        <Modal
          open
          title={decision.title}
          confirmLoading={busy}
          onCancel={() => confirm(undefined)}
          onOk={submit}
          okButtonProps={{ disabled: decision.op === "return" && !reason.trim() }}
        >
          <p>
            确认对「{p.title}」的修订版 {decision.rev} 执行此操作？
          </p>
          {decision.op === "return" && (
            <Input.TextArea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="说明需要整改的问题"
            />
          )}
          {error && <Alert type="error" message={error} />}
        </Modal>
      )}
    </div>
  );
}
