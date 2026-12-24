import { useState } from "react";
import { Alert, Button, List, Modal, Popconfirm, Select, Space, Tag } from "antd";
import { TeamOutlined } from "@ant-design/icons";
import { team, type Source, type Work } from "./work";

export default function ProjectAdmins({
  data,
  project,
  source,
  refresh,
}: {
  data: Work;
  project: { id: string; title: string; owner: string; managers?: string[] };
  source: Source;
  refresh: () => Promise<void>;
}) {
  const [open, show] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const [selected, select] = useState<string>();
  const managers = project.managers ?? [];
  const candidates = data.staff.people.filter(
    (p) => !p.disabled && !p.external && !p.admin && p.id !== project.owner && !managers.includes(p.id),
  );
  async function change(id: string, grant: boolean) {
    setBusy(true);
    fail("");
    try {
      await team({ op: "project_admin", source, project: project.id, id, grant });
      select(undefined);
      await refresh();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button
        icon={<TeamOutlined />}
        onClick={() => {
          show(true);
          fail("");
          select(undefined);
        }}
      >
        项目管理员
      </Button>
      <Modal centered title="项目管理员" open={open} onCancel={() => show(false)} footer={null}>
        <p className="console-copy">{project.title}</p>
        <p className="console-note">
          权限仅在本项目生效。管理员可维护资产、管理任务和验收。变更后桌面客户端刷新即可。
        </p>
        <Space.Compact block>
          <Select
            style={{ flex: 1, minWidth: 0 }}
            showSearch
            optionFilterProp="label"
            aria-label="选择本空间员工" placeholder="选择本空间员工"
            disabled={busy}
            value={selected}
            onChange={select}
            notFoundContent="暂无可授权的员工"
            options={candidates.map((p) => ({ label: data.person(p.id), value: p.id }))}
          />
          <Button
            type="primary"
            disabled={!selected}
            loading={busy}
            onClick={() => selected && change(selected, true)}
          >
            添加管理员
          </Button>
        </Space.Compact>
        {error && <Alert type="error" message={error} />}
        <List
          dataSource={[project.owner, ...managers]}
          renderItem={(id) => (
            <List.Item
              extra={
                id === project.owner ? (
                  <Tag>负责人</Tag>
                ) : (
                  <Popconfirm title="撤销此人的项目管理权限？" onConfirm={() => change(id, false)}>
                    <Button type="link" disabled={busy} danger>
                      撤销
                    </Button>
                  </Popconfirm>
                )
              }
            >
              {data.person(id)}
            </List.Item>
          )}
        />
      </Modal>
    </>
  );
}
