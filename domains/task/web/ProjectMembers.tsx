import { useState } from "react";
import {
  App,
  Avatar,
  Empty,
  Segmented,
  Tooltip,
  Button,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Tag,
} from "antd";
import {
  AppstoreOutlined,
  UnorderedListOutlined,
  CrownFilled,
  CrownOutlined,
  LockOutlined,
  CheckSquareOutlined,
  UserDeleteOutlined,
  UserAddOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import "./ProjectMembers.css";
import { FactoryTable } from "@/components/FactoryTable";

import { team, type Team, type TeamProject } from "./work";

export default function ProjectMembers({
  project: p,
  staff,
  refresh,
}: {
  project: TeamProject;
  staff: Team;
  refresh: () => Promise<void>;
}) {
  const { message } = App.useApp();
  const [query, search] = useState("");
  const [open, show] = useState(false);
  const [selected, select] = useState<string>();
  const [busy, setBusy] = useState(false);
  const editable = p.canManage && p.phase !== "archived";
  const people = new Map(staff.people.map((m) => [m.id, m]));
  const rows = p.members.map((id) => {
    const m = people.get(id);
    const manager = p.managers?.includes(id) ?? false;
    const roles = [p.owner === id && "验收", p.developer === id && "开发", p.tester === id && "测试"].filter(
      Boolean,
    );
    return {
      id,
      manager,
      account: m?.name || "—",
      name: m?.fullName || m?.name || "未知成员",
      position: m?.position || "—",
      admin: m?.admin,
      disabled: m?.disabled,
      roles,
      pending:
        p.phase === "archived" ? 0 : p.tasks.filter((t) => t.assignee === id && t.status !== "done").length,
    };
  });
  const candidates = staff.people.filter((m) => !m.disabled && !m.external && !p.members.includes(m.id));
  async function change(id: string, op: "member_add" | "member_remove" | "project_admin", manager = false) {
    setBusy(true);
    try {
      await team({ op, id, project: p.id, rev: p.rev, source: "team", grant: !manager, revoke: manager });
      show(false);
      select(undefined);
      if (op === "member_add") search("");
      await refresh();
      message.success(
        op === "member_add"
          ? "已添加成员"
          : op === "member_remove"
            ? "已移出项目"
            : manager
              ? "已取消管理员，保留成员资格"
              : "已设为项目管理员",
      );
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const [view, setView] = useState(() =>
    sessionStorage.getItem("oh.memberView") === "list" ? "list" : "cards",
  );
  type Member = (typeof rows)[number];
  const visible = rows.filter((r) =>
    [r.name, r.account, r.position].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  function badge(r: Member) {
    return (
      <span className={"member-role " + (r.id === p.owner ? "lead" : r.manager ? "manager" : "peer")}>
        {r.id === p.owner ? "负责人" : r.manager ? "项目管理员" : "项目成员"}
      </span>
    );
  }
  function identity(r: Member) {
    const card = view === "cards";
    return (
      <div className="member-person">
        <Avatar size={card ? 46 : 32}>{r.name.charAt(0).toUpperCase()}</Avatar>
        <div className="member-copy">
          <div>
            <strong title={r.name}>{r.name}</strong>
            {r.disabled ? <Tag>已停用</Tag> : null}
          </div>
          {card && (
            <div className="member-meta">
              <span title={r.account}>{r.account}</span>
              {r.position !== "—" && <span title={r.position}>{r.position}</span>}
            </div>
          )}
        </div>
      </div>
    );
  }
  function actions(r: Member) {
    if (!editable) return <span className="console-note">只读</span>;
    const reason =
      r.id === p.owner
        ? "负责人不可移出"
        : r.roles.length
          ? "请先交接任务"
          : r.manager && !staff.account.admin
            ? "由空间管理员维护"
            : "";
    const role = r.manager ? "取消管理员" : "设为项目管理员";
    return (
      <div className="member-actions">
        {r.id !== p.owner && !!staff.account.admin && !r.admin && (!r.disabled || r.manager) && (
          <Tooltip title={role}>
            <Button
              type="text"
              className={r.manager ? "is-manager" : ""}
              aria-label={role + " · " + r.name}
              disabled={busy}
              icon={r.manager ? <CrownFilled /> : <CrownOutlined />}
              onClick={() => change(r.id, "project_admin", r.manager)}
            />
          </Tooltip>
        )}
        {reason ? (
          <Tooltip title={reason}>
            <span className="member-lock" aria-label={reason} tabIndex={0}>
              <LockOutlined />
            </span>
          </Tooltip>
        ) : (
          <Popconfirm
            title={"将「" + r.name + "」移出项目？"}
            description={r.manager ? "同时撤销此项目的管理员权限。" : "保留员工账号和其他项目权限。"}
            okText="移出项目"
            cancelText="取消"
            okButtonProps={{ danger: true }}
            onConfirm={() => change(r.id, "member_remove", r.manager)}
          >
            <Button
              type="text"
              danger
              title="移出项目"
              aria-label={"移出项目 · " + r.name}
              disabled={busy}
              icon={<UserDeleteOutlined />}
            />
          </Popconfirm>
        )}
      </div>
    );
  }
  return (
    <section className="member-directory">
      <header className="member-tools">
        <Space size={16}>
          {editable && (
            <Button type="primary" icon={<UserAddOutlined />} onClick={() => show(true)}>
              添加成员
            </Button>
          )}
          <span className="member-total">
            {query.trim() ? "匹配" : "共"} {visible.length} 人
          </span>
        </Space>
        <Space size={12}>
          <Input
            prefix={<SearchOutlined />}
            placeholder="搜索姓名、工号或岗位"
            aria-label="搜索项目成员"
            value={query}
            allowClear
            onChange={(e) => search(e.target.value)}
          />
          <Segmented
            value={view}
            onChange={(v) => {
              setView(v);
              sessionStorage.setItem("oh.memberView", v);
            }}
            options={[
              { label: "卡片", value: "cards", icon: <AppstoreOutlined /> },
              { label: "列表", value: "list", icon: <UnorderedListOutlined /> },
            ]}
          />
        </Space>
      </header>
      {!visible.length ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无匹配成员" />
      ) : view === "cards" ? (
        <div className="member-grid">
          {visible.map((r) => (
            <article key={r.id} className="member-card">
              <header>
                {identity(r)}
                {badge(r)}
              </header>
              <footer>
                <div className="member-work">
                  <CheckSquareOutlined /> 待办 <b>{r.pending}</b>
                  {r.roles.length > 0 && <span>{r.roles.join(" · ")}</span>}
                </div>
                {actions(r)}
              </footer>
            </article>
          ))}
        </div>
      ) : (
        <FactoryTable<Member>
          rowKey="id"
          dataSource={visible}
          pagination={{ hideOnSinglePage: true }}
          columns={[
            { title: "成员", render: (_, r) => identity(r) },
            { title: "工号 / 账号", dataIndex: "account", width: 130 },
            { title: "岗位", dataIndex: "position" },
            { title: "项目角色", width: 150, render: (_, r) => badge(r) },
            { title: "任务分工", width: 145, render: (_, r) => r.roles.join(" · ") || "—" },
            { title: "待办", dataIndex: "pending", width: 75 },
            { title: "操作", width: 120, align: "center", render: (_, r) => actions(r) },
          ]}
        />
      )}
      <Modal
        title="添加成员"
        centered
        open={open}
        onCancel={() => {
          show(false);
          select(undefined);
        }}
        okText="添加"
        okButtonProps={{ disabled: !selected }}
        confirmLoading={busy}
        onOk={() => selected && change(selected, "member_add")}
      >
        <Select
          style={{ width: "100%", marginBlock: 16 }}
          aria-label="选择员工"
          placeholder="输入姓名、工号或岗位搜索"
          showSearch
          optionFilterProp="label"
          value={selected}
          onChange={select}
          notFoundContent="暂无可添加的员工"
          options={candidates.map((m) => ({
            value: m.id,
            label: [m.fullName, m.name, m.position].filter(Boolean).join(" · "),
          }))}
        />
      </Modal>
    </section>
  );
}
