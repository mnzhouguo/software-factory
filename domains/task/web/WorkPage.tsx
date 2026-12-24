import { useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Alert, Button, Empty, Form, Input, Modal, Segmented, Select, Space, Switch, Popover } from "antd";
import { ArrowLeftOutlined, InfoCircleOutlined, PlusOutlined } from "@ant-design/icons";
import { PrimaryPageShell } from "@/components/PrimaryPageShell";
import { Filter, Loading, Panel, Status, Toolbar, useResource } from "@/components/ConsoleUI";
import { FactoryTable } from "@/components/FactoryTable";
import { device, loadWork, projectUrl, sourceTitle, team, time, type Source, type Work } from "./work";
import { useWorkspace } from "@/workspace/WorkspaceContext";
import DeviceProject from "./DeviceProject";
import ProjectAdmins from "./ProjectAdmins";
import ProjectGallery from "./ProjectGallery";
import TeamDetail, { ProjectHistory } from "./TeamDetail";

function ProjectForm({
  source,
  data,
  close,
  created,
  project,
}: {
  source: Source;
  project?: Work["staff"]["projects"][number];
  data: Work;
  close: () => void;
  created: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form] = Form.useForm();
  const people = data.staff.people
    .filter((p) => !p.disabled && !p.external)
    .map((p) => ({ label: data.person(p.id), value: p.id }));
  const required = [{ required: true, whitespace: true, message: "请填写此项" }];
  async function save(values: { title: string; goal: string; criteria?: string }) {
    setBusy(true);
    try {
      const result =
        source === "team"
          ? await team<{ id: string }>({
              ...values,
              op: project ? "configure" : "create",
              project: project?.id,
              rev: project?.rev,
              criteria: values.criteria
                ?.split("\n")
                .map((s) => s.trim())
                .filter(Boolean),
            })
          : await device<{ id: string }>("create", values);
      created(result.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={project ? "完善项目配置" : "新建项目"}
      open
      onCancel={close}
      okText={project ? "保存配置" : "创建项目"}
      onOk={() => form.submit()}
      confirmLoading={busy}
      centered
      width={project ? 660 : 520}
      maskClosable={false}
    >
      <Form
        layout="vertical"
        form={form}
        onFinish={save}
        initialValues={{
          title: project?.title,
          goal: project?.goal,
          developer: project?.developer,
          tester: project?.tester,
          criteria: project?.criteria.join("\n"),
          agent: project?.agent || "auto",
          approved: !!project?.approved,
        }}
      >
        <Form.Item label="项目名称" name="title" rules={required}>
          <Input maxLength={80} />
        </Form.Item>
        <Form.Item label={source === "team" ? "项目描述" : "交付目标"} name="goal" rules={required}>
          <Input.TextArea rows={project ? 2 : 4} maxLength={3000} />
        </Form.Item>
        {project && (
          <>
            <Form.Item label="验收标准" name="criteria" rules={required}>
              <Input.TextArea rows={3} placeholder="每行一项，最多 20 项" />
            </Form.Item>
            <div className="console-pair">
              {["developer", "tester"].map((name, i) => (
                <Form.Item key={name} label={i ? "测试人员" : "开发人员"} name={name} rules={required}>
                  <Select options={people} placeholder="选择员工" showSearch optionFilterProp="label" />
                </Form.Item>
              ))}
            </div>
            <div className="console-pair">
              <Form.Item label="适配 Agent" name="agent">
                <Select
                  options={[
                    { label: "按 ArkUI / ArkTS 技能匹配", value: "auto" },
                    ...data.staff.agents.map((a) => ({ label: a.role, value: a.id })),
                  ]}
                />
              </Form.Item>
              <Form.Item name="approved" valuePropName="checked" label="允许客户端开工及自动返工">
                <Switch checkedChildren="已授权" unCheckedChildren="逐次确认" />
              </Form.Item>
            </div>
            <p className="console-note">
              保存后生成开发、测试和验收任务。未授权开工时，项目将等待负责人确认。
            </p>
          </>
        )}
        {source === "device" && (
          <Form.Item label="项目资料" name="knowledge">
            <Input.TextArea rows={3} />
          </Form.Item>
        )}
        {error && <Alert type="error" message={error} />}
      </Form>
    </Modal>
  );
}

export default function WorkPage() {
  const { current, platform, workspaces, switchWorkspace } = useWorkspace();
  const { pathname } = useLocation();
  const [editing, edit] = useState<Work["staff"]["projects"][number]>();
  const [params, setParams] = useSearchParams();
  const source = useResource(loadWork, 15000);
  const [query, search] = useState("");
  const [group, setGroup] = useState("all");
  const filter = params.get("filter") || "all";
  const setFilter = (value: string) => setParams(value === "all" ? {} : { filter: value }, { replace: true });
  if (!source.data) return <Loading source={source} />;
  const data = source.data;
  const pid = params.get("project");
  const task = params.get("task") || "";
  const kind = params.get("source") === "device" ? "device" : "team";
  const create = params.get("new") === "device" ? "device" : params.get("new") === "team" ? "team" : null;
  const projectsPage = pathname === "/work";
  const review = pathname === "/reviews";
  const title = projectsPage ? "项目" : review ? "成果验收" : "任务跟踪";
  const match = (s: string) => s.toLowerCase().includes(query.trim().toLowerCase());
  const projects = data.projects.filter((p) => match(p.title + p.owner + p.goal));
  const tasks = data.tasks.filter(
    (t) =>
      (group === "all" || t.source === group) &&
      match(t.title + t.project + t.assigneeName) &&
      (review
        ? t.delivery && t.status === (filter === "done" ? "done" : "review")
        : filter === "all" ||
          (filter === "late" ? t.late : filter === "open" ? t.status !== "done" : t.status === filter)),
  );
  if (pid && projectsPage) {
    const p = data.staff.projects.find((x) => x.id === pid);
    const exists = kind === "team" ? p : data.devices.projects.find((x) => x.id === pid);
    return (
      <PrimaryPageShell title="项目详情">
        <div className="project-heading">
          <Toolbar
            title={
              <span className="project-name">
                <Link to="/work" aria-label="返回项目列表" title="返回项目列表">
                  <ArrowLeftOutlined />
                </Link>
                <span title={exists?.title}>{exists?.title || "项目详情"}</span>
                {exists?.goal && (
                  <Popover
                    title="项目描述"
                    content={<div className="project-description">{exists.goal}</div>}
                    trigger={["hover", "focus", "click"]}
                    placement="bottomLeft"
                  >
                    <Button type="text" size="small" icon={<InfoCircleOutlined />} aria-label="项目描述" />
                  </Popover>
                )}
              </span>
            }
            source={source}
          >
            {kind === "team" && p?.canManage && ["draft", "pending"].includes(p.phase) && (
              <Button type="primary" onClick={() => edit(p)}>
                {p.phase === "draft" ? "完善项目" : "修改配置"}
              </Button>
            )}
            {kind === "device" && exists && !!data.staff.account.admin && (
              <ProjectAdmins data={data} source={kind} project={exists} refresh={source.refresh} />
            )}
            {kind === "team" && p && <ProjectHistory project={p} person={data.person} />}
          </Toolbar>
        </div>
        {editing && editing.id === pid && (
          <ProjectForm
            source="team"
            data={data}
            project={editing}
            close={() => edit(undefined)}
            created={() => {
              edit(undefined);
              void source.refresh();
            }}
          />
        )}
        {!exists ? (
          <Empty description="项目不存在或当前账号无权访问" />
        ) : kind === "team" && p ? (
          <TeamDetail key={pid} project={p} data={data} task={task} refresh={source.refresh} />
        ) : (
          <DeviceProject key={pid} data={data.devices} pid={pid} task={task} refresh={source.refresh} />
        )}
      </PrimaryPageShell>
    );
  }
  return (
    <PrimaryPageShell title={title}>
      <Toolbar title={title} source={source}>
        {projectsPage && platform && workspaces.length > 1 && (
          <Select
            aria-label="选择空间"
            style={{ width: 180 }}
            value={current?.id}
            onChange={switchWorkspace}
            options={workspaces.map((w) => ({ value: w.id, label: w.name }))}
          />
        )}
        <Filter
          hint={projectsPage ? "搜索项目或负责人" : "搜索任务、项目或责任人"}
          value={query}
          change={search}
        />
        {projectsPage && !!data.staff.account.admin && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setParams({ new: "team" })}>
            新建项目
          </Button>
        )}
      </Toolbar>
      {projectsPage ? (
        <ProjectGallery data={data} rows={projects} space={current?.name || "—"} refresh={source.refresh} />
      ) : (
        <Panel>
          <div className="console-toolbar">
            <Segmented
              value={group}
              onChange={setGroup}
              options={[
                { label: "全部来源", value: "all" },
                { label: "团队项目", value: "team" },
                { label: "设备项目", value: "device" },
              ]}
            />
            <Space>
              <span className="console-note">共 {tasks.length} 项</span>
              <Select
                aria-label="任务状态"
                style={{ width: 134 }}
                value={review && filter === "all" ? "review" : filter}
                onChange={setFilter}
                options={(review
                  ? [
                      ["review", "待验收"],
                      ["done", "已完成"],
                    ]
                  : [
                      ["all", "全部状态"],
                      ["open", "未完成"],
                      ["late", "已逾期"],
                      ["authorize", "待授权"],
                      ["pending", "待处理"],
                      ["queued", "待领取"],
                      ["ready", "待执行"],
                      ["running", "执行中"],
                      ["share", "待共享"],
                      ["test", "真机验证"],
                      ["review", "待验收"],
                      ["paused", "已暂停"],
                      ["failed", "执行失败"],
                      ["interrupted", "执行中断"],
                      ["help", "等待协助"],
                      ["waiting", "等待前置"],
                      ["done", "已完成"],
                    ]
                ).map(([value, label]) => ({ value, label }))}
              />
            </Space>
          </div>
          <FactoryTable
            rowKey="key"
            dataSource={tasks}
            locale={{ emptyText: review ? "当前没有符合条件的验收事项" : "暂无匹配的任务" }}
            columns={[
              {
                title: "工作任务",
                render: (_, t) => (
                  <>
                    <Link className="console-title" to={t.url}>
                      {t.title}
                    </Link>
                    <span className="console-sub">{t.project}</span>
                  </>
                ),
              },
              { title: "来源", width: 100, render: (_, t) => sourceTitle[t.source] },
              { title: "责任人", width: 146, dataIndex: "assigneeName" },
              { title: "当前状态", width: 112, render: (_, t) => <Status value={t.status} /> },
              {
                title: review ? "项目负责人" : "截止时间",
                width: 146,
                render: (_, t) =>
                  review ? (
                    t.owner
                  ) : (
                    <span style={{ color: t.late ? "#b83a30" : undefined }}>
                      {t.late ? "逾期 " : ""}
                      {time(t.due)}
                    </span>
                  ),
              },
              {
                title: "操作",
                width: 96,
                render: (_, t) => <Link to={t.url}>{review ? "查看成果" : "查看任务"}</Link>,
              },
            ]}
          />
        </Panel>
      )}
      {create && !!data.staff.account.admin && (
        <ProjectForm
          source={create}
          data={data}
          close={() => setParams({})}
          created={async (id) => {
            await source.refresh();
            setParams(new URL(projectUrl(create, id), location.origin).searchParams, { replace: true });
          }}
        />
      )}
    </PrimaryPageShell>
  );
}
