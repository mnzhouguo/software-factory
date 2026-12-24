import { useState } from "react";
import { ApiOutlined, RobotOutlined, ToolOutlined } from "@ant-design/icons";
import { Alert, App, Button, Form, Modal, Select, Space, Tag } from "antd";
import { Panel } from "@/components/ConsoleUI";
import { team, type ProjectBinding, type TeamProject, type Work } from "./work";

export default function ProjectCapabilities({
  project: p, data, refresh,
}: {
  project: TeamProject;
  data: Work;
  refresh: () => Promise<void>;
}) {
  const { message, modal } = App.useApp();
  const [edit, setEdit] = useState<{ rev: number; binding: ProjectBinding }>();
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const { agents, catalog, people } = data.staff;
  const binding = p.binding;
  if (!binding) return <Alert type="info" message="仅项目管理人员可查看授权配置" />;
  const choices = {
    experts: agents.map(a => ({ value: a.id, label: a.role })),
    skills: Object.entries(catalog.skills).map(([value, s]) => ({ value, label: s.name })),
    connectors: Object.entries(catalog.connectors).map(([value, c]) => ({ value, label: c.name })),
    members: people.filter(m => p.members.includes(m.id) && !m.disabled && !m.external)
      .map(m => ({ value: m.id, label: data.person(m.id) })),
  };
  const sections = [
    { key: "experts", title: "专家", icon: <RobotOutlined /> },
    { key: "skills", title: "技能", icon: <ToolOutlined /> },
    { key: "connectors", title: "MCP 连接器", icon: <ApiOutlined /> },
  ] as const;
  const current = (key: keyof ProjectBinding) => binding[key].filter(id => choices[key].some(c => c.value === id));
  const valid = {
    experts: current("experts"), skills: current("skills"), connectors: current("connectors"), members: current("members"),
  };
  const enabled = !!p.capabilityVersion;
  const writable = p.canManage && !["archived", "done"].includes(p.phase);
  async function save(values: ProjectBinding, enabled: boolean, rev: number) {
    setBusy(true);
    fail("");
    try {
      await team({ op: "capabilities", project: p.id, rev, enabled, binding: values });
      setEdit(undefined);
      message.success(enabled ? "项目能力授权已保存" : "项目能力已停用");
      await refresh();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title="项目 AI 能力" action={
      <Space>
        <Tag color={enabled ? "green" : "default"}>{enabled ? "已启用" : "未启用"}</Tag>
        {writable && (enabled || p.phase === "running") && <Button loading={busy} onClick={() => modal.confirm({
          title: "停用项目 AI 能力？",
          content: "成员将失去本项目的能力授权，正在执行的任务将暂停。已选配置会保留。",
          okText: "停用", onOk: () => save(valid, false, p.rev),
        })}>停用能力</Button>}
        {writable && <Button type="primary" disabled={busy || p.phase === "running"}
          onClick={() => { fail(""); setEdit({ rev: p.rev, binding: valid }); }}>配置能力</Button>}
      </Space>
    }>
      {error && !edit && <Alert type="error" message={error} />}
      <div className="hub-ai">
        {sections.map(({ key, title, icon }) => (
          <section key={key}>
            {icon}
            <h3>{title}</h3>
            {binding[key].length ? binding[key].map(id => {
              const item = choices[key].find(c => c.value === id);
              return <Tag key={id} color={item ? undefined : "warning"}>{item?.label || "已失效"}</Tag>;
            }) : <p>未配置</p>}
          </section>
        ))}
      </div>
      <Space wrap>
        <strong>授权成员</strong>
        {valid.members.length ? valid.members.map(id => <Tag key={id}>{data.person(id)}</Tag>) : "未选择"}
      </Space>
      {edit && (
        <Modal open title="配置项目 AI 能力" okText="保存并启用" confirmLoading={busy}
          onCancel={() => setEdit(undefined)} okButtonProps={{ form: "project-capabilities", htmlType: "submit" }}>
          <Form<ProjectBinding> id="project-capabilities" layout="vertical" initialValues={edit.binding}
            onFinish={values => save(values, true, edit.rev)}>
            {sections.map(({ key, title }) => (
              <Form.Item key={key} name={key} label={title}>
                <Select mode="multiple" allowClear optionFilterProp="label" options={choices[key]}
                  placeholder={choices[key].length ? "请选择" : "当前空间暂无可用" + title} />
              </Form.Item>
            ))}
            <Form.Item name="members" label="授权成员" rules={[{ required: true, message: "请选择授权成员" }]}
              extra="仅所选成员可在本项目中使用以上能力。执行任务时，执行人还需获授权的专家。">
              <Select mode="multiple" allowClear optionFilterProp="label" options={choices.members} placeholder="选择项目成员" />
            </Form.Item>
            {error && <Alert type="error" message={error} />}
          </Form>
        </Modal>
      )}
    </Panel>
  );
}
