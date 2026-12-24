import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Tabs,
  Radio,
  Select,
  Tooltip,
  Badge,
  Alert,
  Button,
  Checkbox,
  Dropdown,
  Form,
  Input,
  Modal,
  Space,
  Tag,
  App,
} from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { Filter, Loading, Panel, Toolbar, useResource } from "@/components/ConsoleUI";
import { FactoryTable } from "@/components/FactoryTable";
import { PrimaryPageShell } from "@/components/PrimaryPageShell";
import { team } from "./work";

type Member = {
  id: string;
  name: string;
  fullName?: string;
  position?: string;
  admin: boolean;
  platform: boolean;
  projectAdmin: boolean;
  disabled: boolean;
  canCreate: boolean;
  sessions: number;
  projects: string[];
};
type Log = { id: number; actor: string; action: string; target: string; created: number };
const roles = { system: "系统管理员", space: "空间管理员", project: "项目管理员", staff: "普通员工" };
function roleOf(m: Member) {
  return m.platform ? "system" : m.admin ? "space" : m.projectAdmin ? "project" : "staff";
}
type Directory = {
  projects: { code: string; title: string; owner: string | null }[];
  items: Member[];
  log: Log[];
  platform: boolean;
  me: string;
};
const load = () => team<Directory>({ op: "directory" });
const actions: Record<string, string> = {
  role: "设置角色",
  provision: "添加员工",
  reset: "重置密码",
  revoke: "退出所有会话",
  disable: "停用账号",
  enable: "启用账号",
  grant: "允许创建项目",
  restrict: "取消创建权限",
  promote: "设为空间管理员",
  demote: "取消空间管理权限",
};

function describe(action: string) {
  if (actions[action]) return actions[action];
  if (!/^[+-][td]:/.test(action)) return action;
  return (
    (action[0] === "+" ? "授予" : "撤销") +
    (action[1] === "t" ? "团队" : "设备") +
    "项目管理权 · " +
    action.slice(3, 11)
  );
}

export default function DirectoryPage() {
  const { message } = App.useApp();
  const audit = useLocation().pathname === "/audit";
  const source = useResource(load);
  const [query, search] = useState("");
  const [dialog, setDialog] = useState<{ action: string; member?: Member }>();
  const [error, fail] = useState("");
  const [saving, save] = useState(false);
  const [form] = Form.useForm();
  const [filter, setFilter] = useState("all");
  const [status, setStatus] = useState("全部状态");
  const selected = Form.useWatch("role", form);
  const data = source.data;
  if (!data) return <Loading source={source} />;
  function open(action: string, member?: Member) {
    setDialog({ action, member });
    fail("");
  }
  async function submit(fields: object) {
    if (!dialog) return;
    save(true);
    try {
      const { member, action } = dialog;
      await team(
        action === "role"
          ? { op: "role", id: member?.id, ...fields }
          : member
            ? { op: "account", id: member.id, action, ...fields }
            : { op: "provision", ...fields },
      );
      setDialog(undefined);
      message.success(actions[action] + "成功");
      await source.refresh();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      save(false);
    }
  }
  const title = audit ? "账号审计" : "员工与权限";
  const match = (text: string) => text.toLowerCase().includes(query.trim().toLowerCase());
  const filtered = data.items.filter(
    (m) =>
      (filter === "all" || roleOf(m) === filter) &&
      (status === "全部状态" || !!m.disabled === (status === "已停用")) &&
      match([m.name, m.fullName, m.position].join(" ")),
  );
  const owned = data.projects.filter((p) => p.owner === dialog?.member?.id);
  const target = dialog?.member;
  return (
    <PrimaryPageShell title={title}>
      <Toolbar title={title} source={source}>
        <Filter
          hint={audit ? "搜索操作人、账号或操作" : "搜索工号、姓名或岗位"}
          value={query}
          change={search}
        />
        {!audit && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => open("provision")}>
            添加员工
          </Button>
        )}
      </Toolbar>
      {audit ? (
        <Panel title="最近 200 次账号变更" action={<Link to="/staff">员工与权限</Link>}>
          <FactoryTable
            rowKey="id"
            dataSource={data.log.filter((e) => match(e.actor + e.target + describe(e.action)))}
            columns={[
              { title: "时间", render: (_, e) => new Date(e.created).toLocaleString("zh-CN") },
              { title: "操作人", dataIndex: "actor" },
              {
                title: "操作",
                render: (_, e) => (
                  <span title={actions[e.action] || e.action.slice(3)}>{describe(e.action)}</span>
                ),
              },
              { title: "员工账号", dataIndex: "target" },
            ]}
          />
        </Panel>
      ) : (
        <Panel
          title={"员工列表 · " + filtered.length}
          action={
            <Space size={16}>
              <Select
                aria-label="账号状态"
                value={status}
                style={{ width: 116 }}
                onChange={setStatus}
                options={["全部状态", "正常", "已停用"].map((value) => ({ value, label: value }))}
              />
              <Link to="/audit">账号审计</Link>
            </Space>
          }
        >
          <Tabs
            activeKey={filter}
            onChange={setFilter}
            items={Object.entries({ all: "全部", ...roles }).map(([key, label]) => ({
              key,
              label: label + "  " + data.items.filter((m) => key === "all" || roleOf(m) === key).length,
            }))}
          />
          <FactoryTable<Member>
            key={[query, filter, status].join(":")}
            rowKey="id"
            dataSource={filtered}
            pagination={{
              showSizeChanger: true,
              pageSizeOptions: [10, 20, 50],
              showTotal: (n) => "共 " + n + " 人",
            }}
            columns={[
              {
                title: "姓名 / 工号",
                width: 148,
                render: (_, m) => (
                  <>
                    <strong>
                      {m.fullName || m.name}
                      {m.id === data.me ? "（我）" : ""}
                    </strong>
                    <div className="console-note">{m.fullName ? m.name : "系统账号"}</div>
                  </>
                ),
              },
              { title: "岗位", dataIndex: "position", render: (v) => v || "—" },
              {
                title: "角色",
                width: 120,
                render: (_, m) => (
                  <Tag
                    bordered={false}
                    color={m.platform ? "purple" : m.admin ? "blue" : m.projectAdmin ? "cyan" : "default"}
                  >
                    {roles[roleOf(m)]}
                  </Tag>
                ),
              },
              {
                title: "管理范围",
                render: (_, m) => {
                  const list = data.projects
                    .filter((p) => p.owner === m.id || m.projects.includes(p.code))
                    .map((p) => p.title + (p.owner === m.id ? "（负责人）" : ""));
                  return m.platform ? (
                    "全部空间"
                  ) : m.admin ? (
                    "本空间全部项目"
                  ) : list.length ? (
                    <Tooltip title={list.join("、")}>
                      <span>
                        {list.length > 1 ? list.length + " 个项目 · " : ""}
                        {list[0]}
                      </span>
                    </Tooltip>
                  ) : (
                    <span className="console-note">无管理权限</span>
                  );
                },
              },
              { title: "创建项目", width: 90, render: (_, m) => (m.canCreate ? "允许" : "—") },
              {
                title: "账号状态",
                width: 102,
                render: (_, m) => (
                  <Badge status={m.disabled ? "default" : "success"} text={m.disabled ? "已停用" : "正常"} />
                ),
              },
              {
                title: "操作",
                width: 160,
                render: (_, m) => {
                  if (m.platform || m.id === data.me || (m.admin && !data.platform))
                    return <span className="console-note">受保护账号</span>;
                  const keys = ["reset", m.disabled ? "enable" : "disable", "revoke"];
                  return (
                    <Space>
                      <Button type="link" disabled={!!m.disabled} onClick={() => open("role", m)}>
                        设置角色
                      </Button>
                      <Dropdown
                        trigger={["click"]}
                        menu={{
                          items: keys.map((k) => ({ key: k, label: actions[k], onClick: () => open(k, m) })),
                        }}
                      >
                        <Button type="link">更多</Button>
                      </Dropdown>
                    </Space>
                  );
                },
              },
            ]}
          />
        </Panel>
      )}
      {dialog && (
        <Modal
          open
          title={actions[dialog.action]}
          onCancel={() => setDialog(undefined)}
          onOk={() => form.submit()}
          confirmLoading={saving}
          destroyOnHidden
          maskClosable={false}
        >
          <Form
            initialValues={{
              role: target ? roleOf(target) : "staff",
              projects: target?.projects || [],
              canCreate: !!target?.canCreate && !target?.admin,
            }}
            form={form}
            layout="vertical"
            onFinish={submit}
            clearOnDestroy
          >
            {dialog.member ? (
              <p>
                <strong>
                  {target?.fullName} {target?.name}
                </strong>{" "}
                · {target?.position} · {target?.sessions} 个有效会话
                {dialog.action !== "role" && "（操作后需重新登录）"}
              </p>
            ) : (
              <Form.Item
                label="员工账号"
                name="name"
                rules={[{ required: true, whitespace: true, message: "请输入员工账号" }]}
              >
                <Input placeholder="用于登录客户端" maxLength={80} autoComplete="off" />
              </Form.Item>
            )}
            {!dialog.member && (
              <Space.Compact block>
                <Form.Item name="fullName" label="姓名" style={{ flex: 1 }}>
                  <Input maxLength={80} />
                </Form.Item>
                <Form.Item name="position" label="岗位" style={{ flex: 1 }}>
                  <Input maxLength={120} />
                </Form.Item>
              </Space.Compact>
            )}
            {["provision", "reset"].includes(dialog.action) && (
              <Form.Item
                label="登录密码"
                name="password"
                rules={[{ required: true, min: 10, max: 128, message: "请输入 10 至 128 位密码" }]}
              >
                <Input.Password placeholder="至少 10 位" autoComplete="new-password" />
              </Form.Item>
            )}
            {["role", "provision"].includes(dialog.action) && (
              <>
                <Form.Item name="role" label="角色" rules={[{ required: true }]}>
                  <Radio.Group
                    options={Object.entries(roles)
                      .filter(([k]) => k !== "system" && (k !== "space" || data.platform))
                      .map(([value, label]) => ({
                        value,
                        label,
                        disabled: value === "staff" && !!owned.length,
                      }))}
                  />
                </Form.Item>
                {owned.length > 0 && <p>负责项目（不可撤销） · {owned.map((p) => p.title).join("、")}</p>}
                {selected === "project" && (
                  <Form.Item
                    name="projects"
                    label="管理项目"
                    rules={
                      owned.length
                        ? []
                        : [{ required: true, type: "array", min: 1, message: "请选择管理项目" }]
                    }
                  >
                    <Select
                      mode="multiple"
                      showSearch
                      optionFilterProp="label"
                      placeholder="选择一个或多个项目"
                      options={data.projects
                        .filter((p) => !owned.includes(p))
                        .map((p) => ({
                          value: p.code,
                          label:
                            (p.code.startsWith("team:") ? "团队" : "设备") +
                            " · " +
                            p.title +
                            " · " +
                            p.code.split(":")[1].slice(0, 6),
                        }))}
                    />
                  </Form.Item>
                )}
                {selected === "space" ? (
                  <Alert type="info" message="可管理本空间全部员工和项目，保存后将清除单独授予的项目权限。" />
                ) : (
                  <Form.Item name="canCreate" valuePropName="checked">
                    <Checkbox>允许创建团队项目</Checkbox>
                  </Form.Item>
                )}
                {dialog.member && (
                  <div className="console-note">保存后将替换现有角色与项目授权，桌面客户端刷新后显示新权限。</div>
                )}
              </>
            )}
            {error && <Alert type="error" message={error} />}
          </Form>
        </Modal>
      )}
    </PrimaryPageShell>
  );
}
