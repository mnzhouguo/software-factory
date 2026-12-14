import {
  ApiOutlined,
  SearchOutlined,
  CloudServerOutlined,
  DeleteOutlined,
  PlusOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Button,
  Empty,
  Form,
  Input,
  Popconfirm,
  Select,
  Space,
  Spin,
  Switch,
  Tag,
  message,
} from "antd";
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/api/http";
import "./mcp.css";

type Connector = {
  id: string;
  name: string;
  kind: "managed-search" | "http";
  endpoint?: string;
  headers: { name: string; valueEnv: string }[];
  enabled: boolean;
  region?: string;
  safeSearch?: "STRICT" | "MODERATE" | "OFF";
  status: "disabled" | "ready" | "unavailable";
  message?: string;
};

type ConnectorValues = Pick<
  Connector,
  "name" | "endpoint" | "enabled" | "region" | "safeSearch" | "headers"
>;
type TestResult = {
  ok: boolean;
  message: string;
  tools?: { name: string; description?: string }[];
};

const statusText: Record<Connector["status"], string> = {
  disabled: "已停用",
  ready: "已连接",
  unavailable: "不可用",
};

export function AgentMcp({
  agentId,
  onDirtyChange,
}: {
  agentId: string;
  onDirtyChange: (value: boolean) => void;
}) {
  const [form] = Form.useForm<ConnectorValues>();
  const [items, setItems] = useState<Connector[]>([]);
  const [selected, setSelected] = useState<Connector | null>(null);
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [searching, setSearching] = useState(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<TestResult | null>(null);
  const [searchResult, setSearchResult] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const root = `/api/agent/employees/${encodeURIComponent(agentId)}/connectors`;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest<{ items: Connector[] }>(root);
      setItems(data.items);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, [root]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!loading && !saving && !selected && !creating && items.length)
      select(items[0]);
  }, [items, loading, saving, selected, creating]);

  function select(item: Connector | null) {
    setQuery("");
    setSelected(item);
    setCreating(false);
    setDirty(false);
    setResult(null);
    setSearchResult(null);
    form.resetFields();
    if (item) form.setFieldsValue(item);
  }

  function create() {
    setFilter("");
    select(null);
    setCreating(true);
    setDirty(true);
    form.setFieldsValue({ name: "", endpoint: "", enabled: true, headers: [] });
  }

  async function save(values: ConnectorValues) {
    setSaving(true);
    setResult(null);
    try {
      const payload =
        selected?.kind === "managed-search"
          ? {
              enabled: values.enabled,
              region: values.region?.trim() ?? "",
              safeSearch: values.safeSearch,
            }
          : {
              name: values.name.trim(),
              endpoint: values.endpoint?.trim(),
              enabled: values.enabled,
              headers: values.headers ?? [],
            };
      const item = await apiRequest<Connector>(
        `${root}${selected ? `/${encodeURIComponent(selected.id)}` : ""}`,
        {
          method: selected ? "PUT" : "POST",
          body: JSON.stringify(payload),
        },
      );
      setFilter("");
      select(item);
      await load();
      message.success("MCP 连接器配置已保存");
    } catch (err) {
      message.error(`保存失败：${String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!selected) return;
    setSaving(true);
    try {
      await apiRequest(`${root}/${encodeURIComponent(selected.id)}`, {
        method: "DELETE",
      });
      select(null);
      await load();
      message.success("MCP 连接器已删除");
    } catch (err) {
      message.error(`删除失败：${String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  async function test() {
    if (!selected) return;
    setTesting(true);
    setResult(null);
    try {
      const data = await apiRequest<TestResult>(
        `${root}/${encodeURIComponent(selected.id)}/test`,
        {
          method: "POST",
          body: JSON.stringify({}),
        },
      );
      setResult(data);
    } catch (err) {
      setResult({ ok: false, message: String(err) });
    } finally {
      setTesting(false);
    }
  }

  async function search() {
    if (!selected || !query.trim()) return;
    setSearching(true);
    setSearchResult(null);
    try {
      const data = await apiRequest<{ text: string }>(
        `${root}/${encodeURIComponent(selected.id)}/search`,
        {
          method: "POST",
          body: JSON.stringify({ query: query.trim(), maxResults: 3 }),
        },
      );
      setSearchResult({ ok: true, text: data.text });
    } catch (err) {
      setSearchResult({ ok: false, text: String(err) });
    } finally {
      setSearching(false);
    }
  }

  const busy = saving || testing || searching;
  const matches = items.filter((item) =>
    item.name.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  return (
    <>
      <div className="profile-section-heading">
        <div>
          <h2>MCP 插件</h2>
          <p>
            共 {items.length} 个连接器，
            {items.filter((item) => item.status === "ready").length} 个已连接
          </p>
        </div>
        <Space wrap>
          <Button
            icon={<ReloadOutlined />}
            disabled={dirty || busy || loading}
            onClick={() => {
              select(null);
              void load();
            }}
          >
            刷新
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            disabled={dirty || busy || loading}
            onClick={create}
          >
            新建连接器
          </Button>
        </Space>
      </div>
      {error && (
        <Alert
          className="resource-alert"
          type="error"
          showIcon
          message="连接器加载失败"
          description={error}
        />
      )}
      {loading ? (
        <div className="resource-loading">
          <Spin />
        </div>
      ) : (
        <div className="resource-layout">
          <aside className="resource-list" aria-label="MCP 连接器列表">
            <Input
              prefix={<SearchOutlined />}
              allowClear
              placeholder="搜索连接器"
              aria-label="搜索连接器"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            {matches.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={filter ? "没有匹配的连接器" : "暂无连接器"}
              />
            ) : (
              matches.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className="resource-item"
                  aria-pressed={selected?.id === item.id}
                  disabled={dirty || busy}
                  onClick={() => select(item)}
                >
                  <strong>{item.name}</strong>
                  <span>
                    {item.kind === "managed-search"
                      ? "托管搜索"
                      : "Streamable HTTP"}
                  </span>
                  <Tag
                    color={
                      item.status === "ready"
                        ? "green"
                        : item.status === "unavailable"
                          ? "error"
                          : "default"
                    }
                  >
                    {statusText[item.status]}
                  </Tag>
                </button>
              ))
            )}
          </aside>
          {selected || creating ? (
            <div className="resource-editor">
              <div className="resource-title">
                <h3>
                  <ApiOutlined /> {creating ? "新建连接器" : selected?.name}
                </h3>
                <span>
                  {selected?.kind === "managed-search"
                    ? "为事实核验提供联网搜索"
                    : "Streamable HTTP"}
                </span>
              </div>
              {selected?.message && (
                <Alert
                  className="mcp-status"
                  type={selected.status === "unavailable" ? "warning" : "info"}
                  showIcon
                  message={selected.message}
                />
              )}
              <Form<ConnectorValues>
                form={form}
                layout="vertical"
                disabled={saving || testing || searching}
                onFinish={(values) => void save(values)}
                onValuesChange={() => {
                  setDirty(true);
                  setResult(null);
                  setSearchResult(null);
                }}
              >
                {selected?.kind !== "managed-search" && (
                  <>
                    <div className="resource-fields">
                      <Form.Item
                        name="name"
                        label="连接器名称"
                        rules={[
                          {
                            required: true,
                            whitespace: true,
                            message: "请输入名称",
                          },
                        ]}
                      >
                        <Input maxLength={120} />
                      </Form.Item>
                      <Form.Item
                        name="endpoint"
                        label="MCP 服务地址"
                        rules={[
                          { required: true, message: "请输入 MCP 服务地址" },
                          {
                            validator: (_, value: string) => {
                              try {
                                const url = new URL(value);
                                if (
                                  ["http:", "https:"].includes(url.protocol) &&
                                  !url.username &&
                                  !url.password
                                )
                                  return Promise.resolve();
                              } catch {
                                // The same message covers invalid URLs and unsupported protocols.
                              }
                              return Promise.reject(
                                new Error(
                                  "请输入不含用户名或密码的 HTTP 或 HTTPS 地址",
                                ),
                              );
                            },
                          },
                        ]}
                      >
                        <Input placeholder="https://example.com/mcp" />
                      </Form.Item>
                    </div>
                    <Form.List name="headers">
                      {(fields, { add, remove: removeHeader }) => (
                        <div className="mcp-headers">
                          <div className="mcp-headers-title">请求头</div>
                          <p>
                            值引用服务端环境变量，请在运行服务的环境中配置。
                          </p>
                          {fields.map(({ key, name }) => (
                            <div className="mcp-header-row" key={key}>
                              <Form.Item
                                name={[name, "name"]}
                                rules={[
                                  {
                                    required: true,
                                    whitespace: true,
                                    message: "请输入请求头名称",
                                  },
                                ]}
                              >
                                <Input
                                  aria-label="请求头名称"
                                  placeholder="请求头名称"
                                />
                              </Form.Item>
                              <Form.Item
                                name={[name, "valueEnv"]}
                                rules={[
                                  {
                                    required: true,
                                    pattern: /^[A-Za-z_][A-Za-z0-9_]*$/,
                                    message: "请输入有效的环境变量名",
                                  },
                                ]}
                              >
                                <Input
                                  aria-label="环境变量名"
                                  placeholder="环境变量名"
                                />
                              </Form.Item>
                              <Button
                                aria-label="移除请求头"
                                icon={<DeleteOutlined />}
                                onClick={() => removeHeader(name)}
                              />
                            </div>
                          ))}
                          <Button
                            size="small"
                            icon={<PlusOutlined />}
                            onClick={() => add()}
                          >
                            添加请求头
                          </Button>
                        </div>
                      )}
                    </Form.List>
                  </>
                )}
                <Form.Item
                  name="enabled"
                  label="启用连接器"
                  valuePropName="checked"
                >
                  <Switch />
                </Form.Item>
                {selected?.kind === "managed-search" && (
                  <div className="resource-fields">
                    <Form.Item
                      name="region"
                      label="搜索地区"
                      extra="留空使用默认地区。"
                      rules={[
                        {
                          pattern: /^[A-Za-z0-9-]*$/,
                          message: "只能包含英文字母、数字或短横线",
                        },
                      ]}
                    >
                      <Input maxLength={20} placeholder="例如 wt-wt" />
                    </Form.Item>
                    <Form.Item
                      name="safeSearch"
                      label="安全搜索"
                      rules={[{ required: true }]}
                    >
                      <Select
                        options={[
                          { value: "STRICT", label: "严格" },
                          { value: "MODERATE", label: "适中" },
                          { value: "OFF", label: "关闭" },
                        ]}
                      />
                    </Form.Item>
                  </div>
                )}
                <div className="resource-actions">
                  {selected?.kind === "http" && (
                    <Popconfirm
                      title="确定删除此连接器？"
                      okText="删除"
                      okButtonProps={{ danger: true }}
                      onConfirm={remove}
                    >
                      <Button
                        type="text"
                        danger
                        icon={<DeleteOutlined />}
                        disabled={busy || dirty}
                      >
                        删除
                      </Button>
                    </Popconfirm>
                  )}
                  <span className="edit-state" role="status">
                    {dirty ? "未保存" : "已保存"}
                  </span>
                  {dirty && (
                    <Button disabled={busy} onClick={() => select(selected)}>
                      {creating ? "取消" : "撤销更改"}
                    </Button>
                  )}
                  <Button
                    type="primary"
                    htmlType="submit"
                    loading={saving}
                    disabled={!dirty || busy}
                  >
                    保存配置
                  </Button>
                </div>
              </Form>
              {selected && (
                <div className="mcp-test">
                  <h3>连接诊断</h3>
                  <p>
                    {dirty
                      ? "请先保存配置再测试。"
                      : !selected.enabled
                        ? "启用并保存连接器后即可测试。"
                        : "检查服务是否可达，并列出可用工具。"}
                  </p>
                  <Button
                    className="mcp-test-button"
                    disabled={!selected.enabled || dirty || saving || searching}
                    loading={testing}
                    onClick={() => void test()}
                  >
                    测试连接
                  </Button>
                  {result && (
                    <Alert
                      className="mcp-status"
                      type={result.ok ? "success" : "error"}
                      showIcon
                      message={result.ok ? "连接成功" : "连接失败"}
                      description={
                        <>
                          <div>{result.message}</div>
                          {Boolean(result.tools?.length) && (
                            <div>
                              工具：
                              {result.tools
                                ?.map((tool) => tool.name)
                                .join("、")}
                            </div>
                          )}
                        </>
                      }
                    />
                  )}
                  {selected.kind === "managed-search" && (
                    <>
                      <h3 className="mcp-search-title">测试联网搜索</h3>
                      <Space.Compact block>
                        <Input
                          value={query}
                          onChange={(event) => setQuery(event.target.value)}
                          placeholder="输入测试关键词"
                          aria-label="测试关键词"
                        />
                        <Button
                          disabled={
                            !selected.enabled ||
                            dirty ||
                            saving ||
                            testing ||
                            !query.trim()
                          }
                          loading={searching}
                          onClick={() => void search()}
                        >
                          搜索
                        </Button>
                      </Space.Compact>
                      {searchResult && (
                        <Alert
                          className="mcp-status"
                          type={searchResult.ok ? "success" : "error"}
                          showIcon
                          message={searchResult.ok ? "搜索成功" : "搜索失败"}
                          description={
                            <pre className="mcp-test-result">
                              {searchResult.text}
                            </pre>
                          }
                        />
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="resource-placeholder">
              <CloudServerOutlined />
              <h3>连接外部工具</h3>
              <p>新建连接器，配置 MCP 服务地址与请求头。</p>
            </div>
          )}
        </div>
      )}
    </>
  );
}
