import {
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  ThunderboltOutlined,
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

type CollabSkill = {
  id: string;
  name: string;
  description: string;
  category: string;
  content: string;
  enabled: boolean;
  updatedAt: number;
};

type SkillForm = {
  name: string;
  description: string;
  category?: string;
  content?: string;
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

export default function CollabSkillsPage() {
  const { message } = App.useApp();
  const [items, setItems] = useState<CollabSkill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<SkillForm>();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ items: CollabSkill[] }>("/api/agent/collab/skills");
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
    () => items.filter((item) => item.enabled).length,
    [items],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter === "enabled" && !item.enabled) return false;
      if (statusFilter === "disabled" && item.enabled) return false;
      if (!q) return true;
      return `${item.name}${item.description}${item.category}`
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
      category: selected.category,
      content: selected.content,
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
      category: "鸿蒙",
      content: "",
      enabled: true,
    });
  }

  function selectItem(row: CollabSkill) {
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
        category: values.category?.trim() || "",
        content: values.content?.trim() || "",
        enabled: values.enabled,
      };
      if (creating) {
        const created = await apiRequest<CollabSkill>("/api/agent/collab/skills", {
          method: "POST",
          body: JSON.stringify(body),
        });
        message.success("技能已创建");
        setCreating(false);
        setDirty(false);
        const next = await load();
        setSelectedId(created.id ?? next?.[0]?.id ?? null);
      } else if (selected) {
        await apiRequest(`/api/agent/collab/skills/${selected.id}`, {
          method: "PUT",
          body: JSON.stringify(body),
        });
        message.success("技能已更新");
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
      await apiRequest(`/api/agent/collab/skills/${selected.id}`, {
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
    <PrimaryPageShell title="技能" fill className="collab-catalog-page">
      <div className="collab-catalog">
        {error ? (
          <Alert
            className="collab-catalog-alert"
            type="error"
            showIcon
            message="技能加载失败"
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
              共 <strong>{items.length}</strong> 项能力
            </span>
            <span>
              启用 <strong>{enabledCount}</strong>
            </span>
            <Segmented
              size="small"
              value={statusFilter}
              onChange={(value) => setStatusFilter(value as StatusFilter)}
              options={[
                { label: "全部", value: "all" },
                { label: "启用", value: "enabled" },
                { label: "停用", value: "disabled" },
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
              新建技能
            </Button>
          </div>
        </div>

        <div className="collab-catalog-panel">
          <aside className="collab-catalog-list" aria-label="技能列表">
            <div className="collab-catalog-list-head">
              <Input
                className="collab-catalog-search"
                allowClear
                prefix={<SearchOutlined />}
                placeholder="搜索名称、说明或分类"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="搜索技能"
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
                    description={query || statusFilter !== "all" ? "没有匹配的技能" : "暂无技能"}
                    hint={
                      query || statusFilter !== "all"
                        ? "调整筛选条件后再试"
                        : "把可复用的专家方法沉淀为技能，供项目与 Agent 选用"
                    }
                  />
                  {!query && statusFilter === "all" ? (
                    <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                      新建技能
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
                          item.enabled ? "collab-catalog-pill--on" : "collab-catalog-pill--off"
                        }`}
                      >
                        {item.enabled ? "启用" : "停用"}
                      </span>
                    </div>
                    <p className="collab-catalog-item-desc">
                      {item.description || "暂无说明"}
                    </p>
                    <div className="collab-catalog-item-meta">
                      {item.category ? (
                        <span className="collab-catalog-pill collab-catalog-pill--tag">
                          {item.category}
                        </span>
                      ) : null}
                    </div>
                  </button>
                ))
              )}
            </div>
          </aside>

          <section className="collab-catalog-detail" aria-label="技能详情">
            {showEditor ? (
              <>
                <div className="collab-catalog-detail-head">
                  <div className="collab-catalog-detail-title">
                    <h2>
                      <ThunderboltOutlined style={{ marginRight: 6 }} />
                      {creating ? "新建技能" : selected?.name}
                    </h2>
                    <p>
                      {creating
                        ? "填写用途与执行约定，创建后可供协作项目选用"
                        : `最近更新 ${formatUpdatedAt(selected?.updatedAt ?? 0)}`}
                    </p>
                  </div>
                  <div className="collab-catalog-detail-actions">
                    {!creating && selected ? (
                      <Popconfirm
                        title={`删除技能「${selected.name}」？`}
                        description="删除后，新建项目将无法再选择该技能。"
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
                    技能是可复用的专家方法与验收约定。名称与说明面向业务人员，详细说明供 Agent
                    执行时参考。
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
                        <Input placeholder="例如：鸿蒙政策核验" maxLength={120} />
                      </Form.Item>
                      <Form.Item name="category" label="分类">
                        <Input placeholder="例如：政策研究" maxLength={60} />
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
                          placeholder="一句话说明技能用途与适用场景"
                          maxLength={500}
                          showCount
                        />
                      </Form.Item>
                      <Form.Item
                        className="collab-catalog-span-2"
                        name="content"
                        label="详细说明"
                      >
                        <Input.TextArea
                          rows={8}
                          placeholder="可选：步骤、判断规则、验收标准或执行约定"
                          maxLength={100000}
                        />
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
                  description="选择左侧技能查看详情"
                  hint="或新建一项，把专家方法沉淀为可复用能力"
                />
                <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                  新建技能
                </Button>
              </div>
            )}
          </section>
        </div>
      </div>
    </PrimaryPageShell>
  );
}
