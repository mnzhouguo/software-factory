import {
  LoadingOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import type { ProColumns } from "@ant-design/pro-components";
import {
  Alert,
  Button,
  Input,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import dayjs from "dayjs";
import { useCallback, useEffect, useMemo, useState, type Key } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FactoryEmpty } from "@/components/FactoryEmpty";
import { FactoryProTable } from "@/components/FactoryProTable";
import { PrimaryPageShell } from "@/components/PrimaryPageShell";
import { requirementsApi, type Requirement } from "../api/requirements";
import {
  DEFAULT_REQUIREMENT_MODULES,
  getModuleMeta,
  type RequirementModule,
} from "../domain/requirementModules";
import CreateRequirementDrawer from "./CreateRequirementDrawer";
import ModuleTreePanel from "./ModuleTreePanel";

type TreeFilter =
  | { type: "all" }
  | { type: "domain"; domainKey: string }
  | { type: "module"; moduleKey: string }
  | { type: "item"; id: number };

const statusMap: Record<string, { color: string; text: string }> = {
  draft: { color: "default", text: "草稿" },
  clarifying: { color: "orange", text: "待澄清" },
  ready: { color: "green", text: "就绪" },
  archived: { color: "purple", text: "归档" },
};

const runStatusMap: Record<string, { color: string; text: string }> = {
  queued: { color: "processing", text: "排队中" },
  running: { color: "processing", text: "生成中" },
  succeeded: { color: "success", text: "生成完成" },
  failed: { color: "error", text: "生成失败" },
};

function isGenerating(row: Requirement) {
  return (
    row.latest_run_status === "queued" || row.latest_run_status === "running"
  );
}

function displayTitle(row: Requirement) {
  return row.title || `需求 #${row.id}`;
}

function moduleKeyOf(
  row: Pick<Requirement, "module_key"> | { module_key?: string },
) {
  return row.module_key || "uncategorized";
}

function matchesFilter(
  row: Requirement,
  filter: TreeFilter,
  modules: RequirementModule[],
) {
  if (filter.type === "all") return true;
  if (filter.type === "item") return row.id === filter.id;
  if (filter.type === "module") return moduleKeyOf(row) === filter.moduleKey;
  if (filter.type === "domain") {
    const meta = getModuleMeta(modules, moduleKeyOf(row));
    return meta.domainKey === filter.domainKey;
  }
  return true;
}

function parseTreeKey(key: string): TreeFilter {
  if (!key || key === "all") return { type: "all" };
  if (key.startsWith("domain:")) {
    return { type: "domain", domainKey: key.slice(7) };
  }
  if (key.startsWith("module:")) {
    return { type: "module", moduleKey: key.slice(7) };
  }
  if (key.startsWith("item:")) {
    return { type: "item", id: Number(key.slice(5)) };
  }
  return { type: "all" };
}

export default function RequirementListPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [drawerOpen, setDrawerOpen] = useState(params.get("create") === "1");
  const [error, setError] = useState("");
  const status = params.get("status") || undefined;
  const [loading, setLoading] = useState(false);
  const [hasRunning, setHasRunning] = useState(false);
  const [allItems, setAllItems] = useState<Requirement[]>([]);
  const [modules, setModules] = useState<RequirementModule[]>(
    DEFAULT_REQUIREMENT_MODULES,
  );
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [expandedKeys, setExpandedKeys] = useState<Key[]>([]);
  const [keyword, setKeyword] = useState<string | undefined>();

  const filter = useMemo(
    () => parseTreeKey(selectedKeys[0] || ""),
    [selectedKeys],
  );

  const filteredItems = useMemo(() => {
    let rows = allItems.filter(
      (row) =>
        matchesFilter(row, filter, modules) &&
        (!status || row.status === status),
    );
    if (keyword) {
      const kw = keyword.toLowerCase();
      rows = rows.filter(
        (row) =>
          row.title.toLowerCase().includes(kw) ||
          String(row.id).includes(kw) ||
          (row.markdown_content || "").toLowerCase().includes(kw) ||
          getModuleMeta(modules, moduleKeyOf(row))
            .name.toLowerCase()
            .includes(kw),
      );
    }
    return rows;
  }, [allItems, filter, keyword, modules, status]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [data, moduleRes] = await Promise.all([
        requirementsApi.list(),
        requirementsApi
          .modules()
          .catch(() => ({ items: DEFAULT_REQUIREMENT_MODULES })),
      ]);
      setError("");
      setAllItems(data.items);
      const nextModules = moduleRes.items?.length
        ? moduleRes.items
        : DEFAULT_REQUIREMENT_MODULES;
      setModules(nextModules);
      setExpandedKeys((prev) => {
        if (prev.length) return prev;
        return Array.from(
          new Set(nextModules.map((m) => `domain:${m.domainKey}`)),
        );
      });
      setHasRunning(data.items.some(isGenerating));
      return data.items;
    } catch (err) {
      setError(`需求加载失败：${String(err)}`);
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!hasRunning) return;
    const timer = window.setInterval(() => {
      void loadAll();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [hasRunning, loadAll]);

  const columns: ProColumns<Requirement>[] = [
    { title: "ID", dataIndex: "id", width: 72, search: false },
    {
      title: "标题",
      dataIndex: "title",
      ellipsis: true,
      render: (_, row) => (
        <a
          href={`/requirements/${row.id}`}
          onClick={(e) => {
            if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
              e.preventDefault();
              navigate(`/requirements/${row.id}`);
            }
          }}
        >
          {row.title}
        </a>
      ),
    },
    {
      title: "功能模块",
      dataIndex: "module_key",
      width: 130,
      search: false,
      render: (_, row) => {
        const meta = getModuleMeta(modules, moduleKeyOf(row));
        return <Tag>{meta.name}</Tag>;
      },
    },
    {
      title: "状态",
      dataIndex: "status",
      width: 120,
      search: false,
      render: (_, row) => {
        if (isGenerating(row)) {
          return (
            <Tag icon={<LoadingOutlined />} color="processing">
              生成中
            </Tag>
          );
        }
        if (row.latest_run_status === "failed") {
          return (
            <Tooltip title={row.latest_run_error || "生成失败"}>
              <Tag color="error">生成失败</Tag>
            </Tooltip>
          );
        }
        const s = statusMap[row.status] || statusMap.draft;
        return <Tag color={s.color}>{s.text}</Tag>;
      },
    },
    {
      title: "Agent",
      dataIndex: "latest_run_status",
      width: 110,
      search: false,
      render: (_, row) => {
        if (!row.latest_run_status) return <span className="muted">—</span>;
        const s = runStatusMap[row.latest_run_status];
        if (!s) return row.latest_run_status;
        return (
          <Tag
            color={s.color}
            icon={isGenerating(row) ? <LoadingOutlined /> : undefined}
          >
            {s.text}
          </Tag>
        );
      },
    },
    {
      title: "更新时间",
      dataIndex: "updated_at",
      width: 170,
      search: false,
      render: (_, row) => dayjs(row.updated_at).format("YYYY-MM-DD HH:mm"),
    },
    {
      title: "操作",
      valueType: "option",
      width: 100,
      render: (_, row) => [
        <a key="view" onClick={() => navigate(`/requirements/${row.id}`)}>
          查看
        </a>,
      ],
    },
  ];

  const currentTitle = useMemo(() => {
    if (filter.type === "all") return "全部需求";
    if (filter.type === "item") {
      const row = allItems.find((item) => item.id === filter.id);
      return row ? displayTitle(row) : "需求详情";
    }
    if (filter.type === "module") {
      return getModuleMeta(modules, filter.moduleKey).name;
    }
    if (filter.type === "domain") {
      return (
        modules.find((m) => m.domainKey === filter.domainKey)?.domain ||
        filter.domainKey
      );
    }
    return "需求文档";
  }, [filter, allItems, modules]);

  return (
    <PrimaryPageShell title="目标中心" className="requirements-page" fill>
      {error && (
        <Alert
          type="error"
          showIcon
          message="需求数据暂时不可用"
          description={error}
          action={<Button onClick={() => void loadAll()}>重试</Button>}
        />
      )}
      <div className="tc-req-layout">
        <ModuleTreePanel
          modules={modules}
          items={allItems}
          selectedKeys={selectedKeys}
          expandedKeys={expandedKeys}
          onSelect={setSelectedKeys}
          onExpand={setExpandedKeys}
          onChanged={loadAll}
        />

        <div className="tc-req-table-panel" tabIndex={0}>
          <FactoryProTable<Requirement>
            rowKey="id"
            columns={columns}
            dataSource={filteredItems}
            loading={loading}
            className="tc-pro-table"
            locale={{
              emptyText: (
                <FactoryEmpty
                  description={
                    filter.type === "all" && !keyword && !status
                      ? "暂无需求"
                      : "没有匹配的需求"
                  }
                  hint={
                    filter.type === "all" && !keyword && !status
                      ? "创建需求后会显示在这里"
                      : "可点左侧「全部」查看全部，或调整筛选条件"
                  }
                />
              ),
            }}
            toolBarRender={() => [
              <Input
                key="keyword"
                allowClear
                prefix={<SearchOutlined />}
                aria-label="按标题搜索"
                placeholder="搜索标题"
                style={{ width: 220 }}
                defaultValue={keyword || ""}
                onPressEnter={(e) => {
                  const value = (e.target as HTMLInputElement).value.trim();
                  setKeyword(value || undefined);
                }}
                onChange={(e) => {
                  if (!e.target.value) setKeyword(undefined);
                }}
              />,
              <Select
                key="status"
                aria-label="筛选需求状态"
                value={status || "all"}
                style={{ width: 120 }}
                options={[
                  { value: "all", label: "全部状态" },
                  ...Object.entries(statusMap).map(([value, s]) => ({
                    value,
                    label: s.text,
                  })),
                ]}
                onChange={(value) => {
                  setParams(value === "all" ? {} : { status: value });
                }}
              />,
              <Button
                key="create"
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => setDrawerOpen(true)}
              >
                创建需求
              </Button>,
            ]}
            pagination={{ pageSize: 10 }}
            options={{
              reload: () => {
                void loadAll();
              },
            }}
            headerTitle={
              <Space size={8}>
                {currentTitle}
                <Typography.Text type="secondary">
                  {filteredItems.length} 条
                </Typography.Text>
                {hasRunning ? (
                  <Tag icon={<LoadingOutlined />} color="processing">
                    有任务生成中
                  </Tag>
                ) : null}
              </Space>
            }
            rowClassName={(row) =>
              filter.type === "item" && filter.id === row.id
                ? "tc-req-row-active"
                : ""
            }
          />
        </div>
      </div>
      <CreateRequirementDrawer
        open={drawerOpen}
        modules={modules}
        preferredModuleKey={
          filter.type === "module"
            ? filter.moduleKey
            : filter.type === "item"
              ? moduleKeyOf(
                  allItems.find((i) => i.id === filter.id) || {
                    module_key: "uncategorized",
                  },
                )
              : undefined
        }
        onClose={() => {
          setDrawerOpen(false);
          if (params.has("create")) {
            params.delete("create");
            setParams(params, { replace: true });
          }
        }}
        onCreated={(requirementId) => {
          void loadAll().then((items) => {
            const created = (items || []).find((i) => i.id === requirementId);
            const key = moduleKeyOf(created || { module_key: "uncategorized" });
            const domainKey = getModuleMeta(modules, key).domainKey;
            setSelectedKeys([`module:${key}`]);
            setExpandedKeys((prev) =>
              Array.from(
                new Set([...prev, `domain:${domainKey}`, `module:${key}`]),
              ),
            );
          });
        }}
      />
    </PrimaryPageShell>
  );
}
