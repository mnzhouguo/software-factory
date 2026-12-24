import { useState } from "react";
import { App, Button, Form, Input, Modal, Select, Popconfirm, Space } from "antd";
import { PlusOutlined, CalendarOutlined, ArrowRightOutlined } from "@ant-design/icons";
import { team, type PlanCard, type TeamProject, type Work } from "./work";
import { Status } from "@/components/ConsoleUI";

const stages = { todo: "待开始", doing: "进行中", review: "待验收", done: "已完成" };
type Stage = keyof typeof stages;
type Draft = Partial<PlanCard> & { stage: Stage };
function lane(status: string): Stage {
  if (status === "done" || status === "review") return status;
  return ["waiting", "pending", "ready", "queued"].includes(status) ? "todo" : "doing";
}
export default function PlanBoard({
  p,
  data,
  refresh,
  tasks,
}: {
  p: TeamProject;
  data: Work;
  refresh: () => Promise<void>;
  tasks: () => void;
}) {
  const { message } = App.useApp();
  const [draft, edit] = useState<Draft>();
  const [busy, save] = useState(false);
  const [hover, highlight] = useState<Stage>();
  const writable = p.canManage && p.phase !== "archived";
  const person = (id: string) => data.person(id).split(" · ")[0];
  async function change(input: Draft, remove = false) {
    if (busy) return;
    save(true);
    try {
      await team({
        ...input,
        op: remove ? "delete_plan" : "save_plan",
        project: p.id,
        due: input.due || null,
        assignee: input.assignee || null,
      });
      edit(undefined);
      await refresh();
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      save(false);
    }
  }
  return (
    <>
      <div className="hub-line">
        <strong>计划看板</strong>
        <span>
          计划 {p.plans.length} · 执行任务 {p.tasks.length}
        </span>
        {writable && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => edit({ stage: "todo" })}>
            新建计划
          </Button>
        )}
      </div>
      <div className="hub-board">
        {(Object.keys(stages) as Stage[]).map((stage) => {
          const cards = p.plans.filter((c) => c.stage === stage),
            items = p.tasks.filter((t) => lane(t.status) === stage);
          return (
            <section
              key={stage}
              data-stage={stage}
              className={hover === stage ? "over" : ""}
              onDragOver={(e) => {
                if (writable && e.dataTransfer.types.includes("application/x-plan")) {
                  e.preventDefault();
                  highlight(stage);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                highlight(undefined);
                const card = p.plans.find((c) => c.id === e.dataTransfer.getData("application/x-plan"));
                if (writable && card && stage !== card.stage) void change({ ...card, stage });
              }}
            >
              <header>
                {stages[stage]}
                <span>{cards.length + items.length}</span>
                {writable && (
                  <Button
                    type="text"
                    aria-label={"在" + stages[stage] + "新建计划"}
                    icon={<PlusOutlined />}
                    onClick={() => edit({ stage })}
                  />
                )}
              </header>
              {cards.map((c) => (
                <button
                  key={c.id}
                  className="hub-card"
                  draggable={writable}
                  onDragStart={(e) => e.dataTransfer.setData("application/x-plan", c.id)}
                  onDragEnd={() => highlight(undefined)}
                  onClick={() => edit(c)}
                >
                  <small>计划</small>
                  <strong>{c.title}</strong>
                  {c.description && <p>{c.description}</p>}
                  <footer>
                    {c.assignee ? person(c.assignee) : "未指派"}
                    {c.due && (
                      <span>
                        <CalendarOutlined /> {c.due}
                      </span>
                    )}
                  </footer>
                </button>
              ))}
              {items.map((t) => (
                <button key={t.id} className="hub-card" onClick={tasks}>
                  <small>
                    执行任务 <ArrowRightOutlined />
                  </small>
                  <strong>{t.title}</strong>
                  <footer>
                    {person(t.assignee)}
                    <Status value={t.status === "pending" ? "authorize" : t.status} />
                  </footer>
                </button>
              ))}
              {!cards.length && !items.length && <div className="hub-blank">暂无事项</div>}
            </section>
          );
        })}
      </div>
      <p className="console-note">
        拖动计划卡片可调整状态。执行任务随客户端进度更新，点击可查看任务和交付记录。
      </p>
      {draft && (
        <Modal
          open
          centered
          title={draft.id ? "计划详情" : "新建计划"}
          footer={null}
          onCancel={() => edit(undefined)}
          maskClosable={false}
        >
          <Form
            layout="vertical"
            disabled={!writable || busy}
            initialValues={draft}
            onFinish={(v) => change({ ...draft, ...v })}
          >
            <Form.Item
              name="title"
              label="计划名称"
              rules={[{ required: true, whitespace: true, message: "请填写计划名称" }]}
            >
              <Input maxLength={80} />
            </Form.Item>
            <Form.Item name="description" label="计划说明">
              <Input.TextArea rows={3} maxLength={2000} />
            </Form.Item>
            <div className="console-pair">
              <Form.Item name="stage" label="状态">
                <Select options={Object.entries(stages).map(([value, label]) => ({ value, label }))} />
              </Form.Item>
              <Form.Item name="due" label="截止日期">
                <Input type="date" />
              </Form.Item>
            </div>
            <Form.Item name="assignee" label="负责人">
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="选择项目成员"
                options={p.members.map((value) => ({ value, label: data.person(value) }))}
              />
            </Form.Item>
            {writable && (
              <div className="hub-line">
                {draft.id && (
                  <Popconfirm title="删除这条计划？" onConfirm={() => change(draft, true)}>
                    <Button danger>删除计划</Button>
                  </Popconfirm>
                )}
                <Space>
                  <Button onClick={() => edit(undefined)}>取消</Button>
                  <Button type="primary" htmlType="submit" loading={busy}>
                    保存计划
                  </Button>
                </Space>
              </div>
            )}
          </Form>
        </Modal>
      )}
    </>
  );
}
