import {
  ApiOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import {
  Alert,
  App,
  Button,
  Form,
  Input,
  Popconfirm,
  Segmented,
  Space,
  Spin,
  Switch,
} from "antd";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FactoryEmpty } from "@/components/FactoryEmpty";
import { PrimaryPageShell } from "@/components/PrimaryPageShell";
import { apiRequest } from "@/api/http";
import "./collab-catalog.css";

type CollabConnector = {
  id: string;
  name: string;
  description: string;
  kind: string;
  endpoint: string;
  enabled: boolean;
  updatedAt: number;
};

type ConnectorForm = {
  name: string;
  description: string;
  kind?: string;
  endpoint?: string;
  enabled: boolean;
};

type StatusFilter = "all" | "enabled" | "disabled";

function formatUpdatedAt(ts: number) {
  if (!ts) return "尚未保存";
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(ts));
  } catch {
    return "—";
  }
}

export default function CollabConnectorsPage() {
  const { message } = App.useApp();
  const [items, setItems] = useState<CollabConnector[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<ConnectorForm>();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ items: CollabConnector[] }>(
        "/api/agent/collab/connectors",
      );
      setItems(data.items);
      setError("");
      return data.items;
    } catch (err) {
      setError(String(err));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = useMemo(
    () => items.find((item) => item.id === selectedId) ?? null,
    [items, selectedId],
  );

  const enabledCount = useMemo(
    () => items.filter((item) => item.enabled && item.endpoint).length,
    [items],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter === "enabled" && (!item.enabled || !item.endpoint)) return false;
      if (statusFilter === "disabled" && item.enabled && item.endpoint) return false;
      if (!q) return true;
      return `${item.name}${item.description}${item.kind}${item.endpoint}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, query, statusFilter]);

  useEffect(() => {
    if (loading || saving || creating || dirty) return;
    if (selectedId && items.some((item) => item.id === selectedId)) return;
    if (items.length) {
      setSelectedId(items[0].id);
      return;
    }
    setSelectedId(null);
  }, [items, loading, saving, creating, dirty, selectedId]);

  useEffect(() => {
    if (creating) return;
    if (!selected) {
      form.resetFields();
      return;
    }
    form.setFieldsValue({
      name: selected.name,
      description: selected.description,
      kind: selected.kind,
      endpoint: selected.endpoint,
      enabled: selected.enabled,
    });
    setDirty(false);
  }, [selected, creating, form]);

  function guardLeave() {
    if (!dirty) return true;
    return window.confirm("当前修改尚未保存，确定离开？");
  }

  function openCreate() {
    if (!guardLeave()) return;
    setCreating(true);
    setSelectedId(null);
    setDirty(true);
    form.setFieldsValue({
      name: "",
      description: "",
      kind: "harmony",
      endpoint: "",
      enabled: true,
    });
  }

  function selectItem(row: CollabConnector) {
    if (selectedId === row.id && !creating) return;
    if (!guardLeave()) return;
    setCreating(false);
    setSelectedId(row.id);
    setDirty(false);
  }

  async function onSave() {
    const values = await form.validateFields();
    setSaving(true);
    try {
      const body = {
        name: values.name.trim(),
        description: values.description.trim(),
        kind: values.kind?.trim() || "harmony",
        endpoint: values.endpoint?.trim() || "",
        enabled: values.enabled,
      };
      if (creating) {
        const created = await apiRequest<CollabConnector>(
          "/api/agent/collab/connectors",
          {
            method: "POST",
            body: JSON.stringify(body),
          },
        );
        message.success("连接器已创建");
        setCreating(false);
        setDirty(false);
        const next = await load();
        setSelectedId(created.id ?? next?.[0]?.id ?? null);
      } else if (selected) {
        await apiRequest(`/api/agent/collab/connectors/${selected.id}`, {
          method: "PUT",
          body: JSON.stringify(body),
        });
        message.success("连接器已更新");
        setDirty(false);
        await load();
      }
    } catch (err) {
      message.error(String(err));
    } finally {
      setSaving(false);
    }
  }

  async function onDelete() {
    if (!selected) return;
    setSaving(true);
    try {
      await apiRequest(`/api/agent/collab/connectors/${selected.id}`, {
        method: "DELETE",
      });
      message.success("已删除");
      setSelectedId(null);
      setCreating(false);
      setDirty(false);
      await load();
    } catch (err) {
      message.error(String(err));
    } finally {
      setSaving(false);
    }
  }

  async function onReload() {
    if (!guardLeave()) return;
    setCreating(false);
    setDirty(false);
    await load();
  }

  const showEditor = creating || Boolean(selected);
  const busy = saving || loading;

  return (
    <PrimaryPageShell title="连接器" fill className="collab-catalog-page">
      <div className="collab-catalog">
        {error ? (
          <Alert
            className="collab-catalog-alert"
            type="error"
            showIcon
            message="连接器加载失败"
            description={error}
            action={
              <Button size="small" onClick={() => void load()}>
                重试
              </Button>
            }
          />
        ) : null}

        <div className="collab-catalog-toolbar">
          <div className="collab-catalog-toolbar-meta">
            <span>
              共 <strong>{items.length}</strong> 个接入
            </span>
            <span>
              已配置 <strong>{enabledCount}</strong>
            </span>
            <Segmented
              size="small"
              value={statusFilter}
              onChange={(value) => setStatusFilter(value as StatusFilter)}
              options={[
                { label: "全部", value: "all" },
                { label: "已配置", value: "enabled" },
                { label: "未就绪", value: "disabled" },
              ]}
            />
          </div>
          <div className="collab-catalog-toolbar-actions">
            <Button
              icon={<ReloadOutlined />}
              disabled={saving}
              onClick={() => void onReload()}
            >
              刷新
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              disabled={saving}
              onClick={openCreate}
            >
              新建连接器
            </Button>
          </div>
        </div>

        <div className="collab-catalog-panel">
          <aside className="collab-catalog-list" aria-label="连接器列表">
            <div className="collab-catalog-list-head">
              <Input
                className="collab-catalog-search"
                allowClear
                prefix={<SearchOutlined />}
                placeholder="搜索名称、类型或地址"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="搜索连接器"
              />
            </div>
            <div className="collab-catalog-list-body">
              {loading ? (
                <div className="collab-catalog-empty">
                  <Spin />
                </div>
              ) : visible.length === 0 ? (
                <div className="collab-catalog-empty">
                  <FactoryEmpty
                    description={
                      query || statusFilter !== "all" ? "没有匹配的连接器" : "暂无连接器"
                    }
                    hint={
                      query || statusFilter !== "all"
                        ? "调整筛选条件后再试"
                        : "接入飞书、研发与业务系统，供项目与 Agent 按授权调用"
                    }
                  />
                  {!query && statusFilter === "all" ? (
                    <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                      新建连接器
                    </Button>
                  ) : null}
                </div>
              ) : (
                visible.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className="collab-catalog-item"
                    aria-pressed={selectedId === item.id && !creating}
                    disabled={saving}
                    onClick={() => selectItem(item)}
                  >
                    <div className="collab-catalog-item-top">
                      <span className="collab-catalog-item-name">{item.name}</span>
                      <span
                        className={`collab-catalog-pill ${
                          item.enabled && item.endpoint ? "collab-catalog-pill--on" : "collab-catalog-pill--off"
                        }`}
                      >
                        {!item.enabled ? "停用" : item.endpoint ? "已配置" : "待配置"}
                      </span>
                    </div>
                    <p className="collab-catalog-item-desc">
                      {item.description || "暂无说明"}
                    </p>
                    <div className="collab-catalog-item-meta">
                      <span className="collab-catalog-pill collab-catalog-pill--tag">
                        {item.kind || "harmony"}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </aside>

          <section className="collab-catalog-detail" aria-label="连接器详情">
            {showEditor ? (
              <>
                <div className="collab-catalog-detail-head">
                  <div className="collab-catalog-detail-title">
                    <h2>
                      <ApiOutlined style={{ marginRight: 6 }} />
                      {creating ? "新建连接器" : selected?.name}
                    </h2>
                    <p>
                      {creating
                        ? "登记可授权的外部系统，创建后供协作项目选用"
                        : `最近更新 ${formatUpdatedAt(selected?.updatedAt ?? 0)}`}
                    </p>
                  </div>
                  <div className="collab-catalog-detail-actions">
                    {!creating && selected ? (
                      <Popconfirm
                        title={`删除连接器「${selected.name}」？`}
                        description="删除后，新建项目将无法再选择该连接器。"
                        okText="删除"
                        cancelText="取消"
                        okButtonProps={{ danger: true }}
                        onConfirm={() => void onDelete()}
                      >
                        <Button danger disabled={busy}>
                          删除
                        </Button>
                      </Popconfirm>
                    ) : null}
                  </div>
                </div>

                <div className="collab-catalog-detail-body">
                  <p className="collab-catalog-form-hint">
                    填写接入地址并启用后才会出现在设备项目目录中。实际可用性取决于端侧授权和连接测试。
                  </p>
                  <Form
                    form={form}
                    layout="vertical"
                    requiredMark={false}
                    disabled={saving}
                    onValuesChange={() => setDirty(true)}
                    onFinish={() => void onSave()}
                  >
                    <div className="collab-catalog-form-grid">
                      <Form.Item
                        name="name"
                        label="名称"
                        rules={[
                          { required: true, message: "请输入名称" },
                          { max: 120 },
                        ]}
                      >
                        <Input placeholder="例如：飞书连接器" maxLength={120} />
                      </Form.Item>
                      <Form.Item name="kind" label="类型标识">
                        <Input placeholder="例如：harmony-feishu" maxLength={60} />
                      </Form.Item>
                      <Form.Item
                        className="collab-catalog-span-2"
                        name="description"
                        label="说明"
                        rules={[
                          { required: true, message: "请输入说明" },
                          { max: 500 },
                        ]}
                      >
                        <Input.TextArea
                          rows={3}
                          placeholder="说明可授权的系统、数据范围与用途"
                          maxLength={500}
                          showCount
                        />
                      </Form.Item>
                      <Form.Item
                        className="collab-catalog-span-2"
                        name="endpoint"
                        label="接入地址"
                        rules={[{ pattern: /^https?:\/\/[^\s/]+/i, message: "请输入 HTTP 或 HTTPS 地址" }]}
                      >
                        <Input placeholder="https://..." maxLength={2048} />
                      </Form.Item>
                      <Form.Item
                        name="enabled"
                        label="启用状态"
                        valuePropName="checked"
                      >
                        <Switch checkedChildren="启用" unCheckedChildren="停用" />
                      </Form.Item>
                    </div>
                  </Form>
                </div>

                <div className="collab-catalog-detail-foot">
                  <span className="collab-catalog-detail-foot-note">
                    {dirty ? "有未保存的更改" : "已与服务器同步"}
                  </span>
                  <Space>
                    {creating ? (
                      <Button
                        disabled={saving}
                        onClick={() => {
                          if (!guardLeave()) return;
                          setCreating(false);
                          setDirty(false);
                          if (items[0]) setSelectedId(items[0].id);
                        }}
                      >
                        取消
                      </Button>
                    ) : null}
                    <Button
                      type="primary"
                      loading={saving}
                      disabled={!dirty && !creating}
                      onClick={() => void onSave()}
                    >
                      保存
                    </Button>
                  </Space>
                </div>
              </>
            ) : (
              <div className="collab-catalog-placeholder">
                <FactoryEmpty
                  description="选择左侧连接器查看详情"
                  hint="或新建一项，登记可授权的外部系统"
                />
                <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                  新建连接器
                </Button>
              </div>
            )}
          </section>
        </div>
      </div>
    </PrimaryPageShell>
  );
}
