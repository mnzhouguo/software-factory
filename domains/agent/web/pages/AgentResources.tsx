import {
  FileMarkdownOutlined,
  PlusOutlined,
  SearchOutlined,
  DeleteOutlined,
  FolderOpenOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Button,
  Empty,
  Input,
  Popconfirm,
  Segmented,
  Spin,
  Tag,
  message,
} from "antd";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/api/http";
import { WorkspaceMarkdownEditor } from "@/components/WorkspaceMarkdownEditor";
import { KnowledgeDocumentTree } from "./KnowledgeDocumentTree";
import "./resources.css";

type Skill = {
  id: string;
  name: string;
  action: string;
  content: string;
  version: number;
  publishedName: string | null;
  publishedContent: string | null;
  publishedVersion: number | null;
};

type DocumentSummary = { id: string; path: string; version: number };
type Document = DocumentSummary & { content: string };
type Knowledge = { id: string; name: string; documents: DocumentSummary[] };

const basePath = (agentId: string) =>
  `/api/agent/employees/${encodeURIComponent(agentId)}`;
const body = (value: object) => JSON.stringify(value);
const newSkillContent =
  "---\nname: new-skill\ndescription: 描述这个 Skill 的用途\n---\n\n# Skill 说明\n";

export function AgentSkills({
  agentId,
  onDirtyChange,
  revision,
}: {
  agentId: string;
  onDirtyChange: (value: boolean) => void;
  revision: number;
}) {
  const [query, setQuery] = useState("");
  const [published, setPublished] = useState(false);
  const [items, setItems] = useState<Skill[]>([]);
  const [selected, setSelected] = useState<Skill | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [action, setAction] = useState("");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [packaging, setPackaging] = useState(false);
  const [packageVersion, setPackageVersion] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const result = await apiRequest<{ items: Skill[] }>(
        `${basePath(agentId)}/skills`,
      );
      setItems(result.items);
      try {
        const pack = await apiRequest<{
          items: Array<{ version: number }>;
        }>(`${basePath(agentId)}/expert-package`);
        setPackageVersion(pack.items[0]?.version ?? null);
      } catch {
        setPackageVersion(null);
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useEffect(() => {
    void load();
  }, [load, revision]);

  useEffect(() => {
    if (!selected && !creating && !saving && items.length) select(items[0]);
  }, [items, selected, creating, saving]);

  function select(skill: Skill | null) {
    setPublished(false);
    setSelected(skill);
    setCreating(false);
    setName(skill?.name ?? "");
    setAction(skill?.action ?? "");
    setContent(skill?.content ?? "");
  }

  function create() {
    select(null);
    setQuery("");
    setCreating(true);
    setContent(newSkillContent);
  }

  const dirty =
    creating ||
    Boolean(
      selected && (name !== selected.name || content !== selected.content),
    );

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  async function save() {
    if (!name.trim() || !action.trim() || !content.trim()) {
      message.warning("请填写名称、功能标识和 Skill 内容");
      return;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(action.trim())) {
      message.warning("标识请使用小写字母、数字和单个短横线分隔的单词");
      return;
    }
    setSaving(true);
    setConflict("");
    try {
      const skill = await apiRequest<Skill>(
        `${basePath(agentId)}/skills${selected ? `/${encodeURIComponent(selected.id)}` : ""}`,
        {
          method: selected ? "PUT" : "POST",
          body: body(
            selected
              ? { name: name.trim(), content, version: selected.version }
              : { name: name.trim(), action: action.trim(), content },
          ),
        },
      );
      select(skill);
      setQuery("");
      await load();
      message.success("Skill 草稿已保存");
    } catch (err) {
      if (/版本|冲突|409/.test(String(err))) setConflict(String(err));
      message.error(`保存失败：${String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  async function publish() {
    if (!selected || dirty) return;
    setSaving(true);
    setConflict("");
    try {
      const skill = await apiRequest<Skill>(
        `${basePath(agentId)}/skills/${encodeURIComponent(selected.id)}/publish`,
        {
          method: "POST",
          body: body({ version: selected.version }),
        },
      );
      select(skill);
      await load();
      message.success("Skill 已发布，客户端可同步");
    } catch (err) {
      if (/版本|冲突|409/.test(String(err))) setConflict(String(err));
      message.error(`发布失败：${String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!selected) return;
    setSaving(true);
    setConflict("");
    try {
      await apiRequest(
        `${basePath(agentId)}/skills/${encodeURIComponent(selected.id)}`,
        {
          method: "DELETE",
          body: body({ version: selected.version }),
        },
      );
      select(null);
      await load();
      message.success("Skill 已删除");
    } catch (err) {
      if (/版本|冲突|409/.test(String(err))) setConflict(String(err));
      message.error(`删除失败：${String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  async function publishPackage() {
    const publishedCount = items.filter((item) => item.publishedVersion).length;
    if (!publishedCount) {
      message.warning("请先发布至少一条 Skill，再打包专家包");
      return;
    }
    setPackaging(true);
    try {
      const pack = await apiRequest<{
        version: number;
        manifest: { skillCount: number; knowledgeCount: number };
      }>(`${basePath(agentId)}/expert-package/publish`, {
        method: "POST",
        body: body({}),
      });
      setPackageVersion(pack.version);
      message.success(
        `专家包 v${pack.version} 已发布（Skill ${pack.manifest.skillCount} · 知识 ${pack.manifest.knowledgeCount}）`,
      );
    } catch (err) {
      message.error(`发布专家包失败：${String(err)}`);
    } finally {
      setPackaging(false);
    }
  }

  const filtered = items.filter((item) =>
    (item.name + " " + item.action)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const live = selected?.publishedVersion;
  const current = Boolean(live && live === selected?.version);
  const source = published ? (selected?.publishedContent ?? "") : content;
  return (
    <>
      <div className="profile-section-heading">
        <div>
          <h2>Skill 管理</h2>
          <p>
            共 {items.length} 项，已发布{" "}
            {items.filter((item) => item.publishedVersion).length}{" "}
            项。客户端仅同步已发布的版本。
            {packageVersion
              ? ` 专家包最新 v${packageVersion}。`
              : " 尚未发布专家包。"}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Button
            disabled={dirty || saving || packaging || loading}
            onClick={() => void publishPackage()}
            loading={packaging}
          >
            发布专家包
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            disabled={dirty || saving || packaging || loading}
            onClick={create}
          >
            新建 Skill
          </Button>
        </div>
      </div>
      {error && (
        <Alert
          className="resource-alert"
          type="error"
          showIcon
          message="Skill 加载失败"
          description={error}
          action={<Button onClick={() => void load()}>重试</Button>}
        />
      )}
      {conflict && (
        <Alert
          className="resource-alert"
          type="warning"
          showIcon
          message="Skill 已被其他操作修改"
          description={
            <span>
              {conflict}。请先复制需要保留的草稿，再重新加载。{" "}
              <Popconfirm
                title="重新加载将丢弃未保存的更改，继续吗？"
                onConfirm={() => {
                  setItems([]);
                  select(null);
                  setConflict("");
                  void load();
                }}
              >
                <Button size="small">重新加载</Button>
              </Popconfirm>
            </span>
          }
        />
      )}
      {loading ? (
        <div className="resource-loading">
          <Spin />
        </div>
      ) : (
        <div className="resource-layout">
          <aside className="resource-list" aria-label="Skill 列表">
            <Input
              allowClear
              prefix={<SearchOutlined />}
              aria-label="搜索 Skill"
              placeholder="搜索名称或标识"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {filtered.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={items.length ? "没有匹配的 Skill" : "暂无 Skill"}
              />
            ) : (
              filtered.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className="resource-item"
                  aria-pressed={selected?.id === item.id}
                  disabled={dirty || saving}
                  onClick={() => select(item)}
                >
                  <strong>{item.name}</strong>
                  <code>{item.action}</code>
                  <span>
                    <Tag color={item.publishedVersion ? "green" : "default"}>
                      {item.publishedVersion
                        ? "已发布 v" + item.publishedVersion
                        : "未发布"}
                    </Tag>
                    {item.publishedVersion !== item.version && (
                      <span>草稿 v{item.version}</span>
                    )}
                  </span>
                </button>
              ))
            )}
          </aside>
          {selected || creating ? (
            <div className="resource-editor">
              <div className="resource-title">
                <h3>
                  {creating
                    ? "新建 Skill"
                    : published
                      ? selected?.publishedName
                      : selected?.name}
                </h3>
                {live ? (
                  <Segmented
                    aria-label="查看版本"
                    value={published ? "live" : "draft"}
                    onChange={(value) => setPublished(value === "live")}
                    options={[
                      { label: "编辑 v" + selected?.version, value: "draft" },
                      { label: "已发布 v" + live, value: "live" },
                    ]}
                  />
                ) : (
                  <Tag>未发布</Tag>
                )}
              </div>
              {!published && (
                <div className="resource-fields">
                  <label>
                    名称
                    <Input
                      value={name}
                      disabled={saving}
                      maxLength={120}
                      placeholder="例如 事实核验"
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                  <label>
                    功能标识
                    <Input
                      value={action}
                      maxLength={64}
                      disabled={!creating || saving}
                      placeholder="例如 fact-check"
                      onChange={(e) => {
                        const next = e.target.value;
                        setAction(next);
                        setContent((prev) =>
                          prev.replace(/^---\nname: ([^\n]*)\n/, (line, old) =>
                            old === (action || "new-skill")
                              ? "---\nname: " + (next || "new-skill") + "\n"
                              : line,
                          ),
                        );
                      }}
                    />
                  </label>
                </div>
              )}
              <label className="skill-source">
                <span>
                  <FileMarkdownOutlined /> SKILL.md{" "}
                  <small>{published ? "只读" : source.length + " 字符"}</small>
                </span>
                <Input.TextArea
                  aria-label="SKILL.md 内容"
                  spellCheck={false}
                  readOnly={published || saving}
                  value={source}
                  onChange={(e) => setContent(e.target.value)}
                />
              </label>
              {published ? (
                <div className="resource-help">
                  客户端同步此版本。切换到编辑视图可继续修改草稿。
                </div>
              ) : (
                <>
                  <div className="resource-help">
                    文件开头的 name 须与功能标识一致，description
                    用于说明适用场景。
                  </div>
                  <div className="resource-actions">
                    {selected && (
                      <Popconfirm
                        title="删除此 Skill 及其已发布版本？"
                        okText="删除"
                        okButtonProps={{ danger: true }}
                        onConfirm={remove}
                      >
                        <Button
                          danger
                          type="text"
                          icon={<DeleteOutlined />}
                          disabled={saving || dirty}
                        >
                          删除
                        </Button>
                      </Popconfirm>
                    )}
                    <span className="edit-state" role="status">
                      {dirty
                        ? "未保存"
                        : current
                          ? "当前版本已发布"
                          : "草稿已保存"}
                    </span>
                    {dirty && (
                      <Button
                        disabled={saving}
                        onClick={() => select(selected)}
                      >
                        {creating ? "取消" : "撤销更改"}
                      </Button>
                    )}
                    <Button
                      type={dirty ? "primary" : "default"}
                      disabled={!dirty || saving}
                      onClick={() => void save()}
                    >
                      保存草稿
                    </Button>
                    <Popconfirm
                      title={"发布 v" + selected?.version + "？"}
                      description="发布后，客户端下次同步时将使用此版本。"
                      onConfirm={publish}
                      okText="发布"
                    >
                      <Button
                        type={dirty ? "default" : "primary"}
                        disabled={!selected || dirty || current || saving}
                      >
                        发布
                      </Button>
                    </Popconfirm>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="resource-placeholder">
              <FileMarkdownOutlined />
              <h3>创建第一个 Skill</h3>
              <p>新建并发布工作规则，供客户端同步使用。</p>
            </div>
          )}
        </div>
      )}
    </>
  );
}

export function AgentKnowledge({
  agentId,
  onDirtyChange,
  isSolution,
  onInitialized,
}: {
  agentId: string;
  onDirtyChange: (value: boolean) => void;
  isSolution: boolean;
  onInitialized: () => void;
}) {
  const [filter, setFilter] = useState("");
  const [knowledge, setKnowledge] = useState<Knowledge | null>(null);
  const [selected, setSelected] = useState<Document | null>(null);
  const [folder, setFolder] = useState("");
  const [opening, setOpening] = useState(false);
  const openRequest = useRef(0);
  const [creating, setCreating] = useState(false);
  const [path, setPath] = useState("");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setKnowledge(
        await apiRequest<Knowledge>(`${basePath(agentId)}/knowledge`),
      );
    } catch (err) {
      setKnowledge(null);
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function open(id: string) {
    if (dirty || saving) return;
    const request = ++openRequest.current;
    setOpening(true);
    try {
      const document = await apiRequest<Document>(
        `${basePath(agentId)}/knowledge/documents/${encodeURIComponent(id)}`,
      );
      if (openRequest.current !== request) return;
      setSelected(document);
      setCreating(false);
      setPath(document.path);
      setContent(document.content);
    } catch (err) {
      if (openRequest.current === request)
        message.error(`打开失败：${String(err)}`);
    } finally {
      if (openRequest.current === request) setOpening(false);
    }
  }

  function reset() {
    setCreating(false);
    setPath(selected?.path ?? "");
    setContent(selected?.content ?? "");
  }

  const dirty =
    creating ||
    Boolean(
      selected && (path !== selected.path || content !== selected.content),
    );

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  async function initialize() {
    setSaving(true);
    try {
      await apiRequest(`${basePath(agentId)}/initialize`, { method: "POST" });
      await load();
      onInitialized();
      message.success("鸿蒙解决方案知识库和 Skill 已初始化");
    } catch (err) {
      message.error(`初始化失败：${String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  async function save() {
    if (saving || opening || !dirty) return;
    if (!path.trim()) {
      message.warning("请填写文档路径");
      return;
    }
    setSaving(true);
    setConflict("");
    try {
      const document = await apiRequest<Document>(
        `${basePath(agentId)}/knowledge/documents${selected ? `/${encodeURIComponent(selected.id)}` : ""}`,
        {
          method: selected ? "PUT" : "POST",
          body: body(
            selected
              ? { path: path.trim(), content, version: selected.version }
              : { path: path.trim(), content },
          ),
        },
      );
      setFilter("");
      setSelected(document);
      setFolder(
        document.path.slice(0, Math.max(0, document.path.lastIndexOf("/"))),
      );
      setCreating(false);
      setPath(document.path);
      setContent(document.content);
      await load();
      message.success("文档已保存");
    } catch (err) {
      if (/版本|冲突|409/.test(String(err))) setConflict(String(err));
      message.error(`保存失败：${String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!selected) return;
    setSaving(true);
    setConflict("");
    try {
      await apiRequest(
        `${basePath(agentId)}/knowledge/documents/${encodeURIComponent(selected.id)}`,
        {
          method: "DELETE",
          body: body({ version: selected.version }),
        },
      );
      setSelected(null);
      setPath("");
      setContent("");
      await load();
      message.success("文档已删除");
    } catch (err) {
      if (/版本|冲突|409/.test(String(err))) setConflict(String(err));
      message.error(`删除失败：${String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  const documents = knowledge?.documents ?? [];
  const matches = documents.filter((item) =>
    item.path.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  const uninitialized = error.includes("尚未初始化");
  return (
    <>
      <div className="profile-section-heading">
        <div>
          <h2>专有知识库</h2>
          <p>
            {knowledge
              ? knowledge.name + "，共 " + documents.length + " 篇文档"
              : "管理 Agent 使用的参考资料和交付文档"}
          </p>
        </div>
        {knowledge && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            disabled={dirty || saving || opening}
            onClick={() => {
              setSelected(null);
              setCreating(true);
              setPath(folder ? folder + "/" : "");
              setContent("");
            }}
          >
            新建文档
          </Button>
        )}
      </div>
      {conflict && (
        <Alert
          className="resource-alert"
          type="warning"
          showIcon
          message="文档已被其他操作修改"
          description={
            <span>
              {conflict}。请先复制需要保留的内容，再重新加载。{" "}
              <Popconfirm
                title="重新加载将丢弃未保存的更改，继续吗？"
                onConfirm={() => {
                  setSelected(null);
                  setCreating(false);
                  setPath("");
                  setContent("");
                  setConflict("");
                  void load();
                }}
              >
                <Button size="small">重新加载</Button>
              </Popconfirm>
            </span>
          }
        />
      )}
      {loading ? (
        <div className="resource-loading">
          <Spin />
        </div>
      ) : knowledge ? (
        <div className="resource-layout">
          <aside
            className="resource-list knowledge-files"
            aria-label="知识库文件"
          >
            <Input
              prefix={<SearchOutlined />}
              allowClear
              placeholder="查找文档或目录"
              aria-label="查找文档或目录"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <h3>
              文档目录 <small>{matches.length}</small>
            </h3>
            {matches.length || !filter ? (
              <KnowledgeDocumentTree
                documents={matches}
                selectedId={selected?.id}
                search={filter.trim()}
                disabled={dirty || saving || opening}
                onOpen={open}
                onFolderChange={setFolder}
              />
            ) : (
              <p>未找到匹配的文档</p>
            )}
          </aside>
          {selected || creating ? (
            <div className="resource-editor" aria-busy={opening || saving}>
              <div className="resource-title">
                <h3>
                  <FileMarkdownOutlined />{" "}
                  {creating ? "新建文档" : selected?.path.split("/").pop()}
                </h3>
                {selected && (
                  <div>
                    <Tag>v{selected.version}</Tag>
                    <Button
                      type="link"
                      disabled={dirty || opening || saving}
                      onClick={() => {
                        setSelected(null);
                        setFolder("");
                        setFilter("");
                        setConflict("");
                      }}
                    >
                      返回全部文档
                    </Button>
                  </div>
                )}
              </div>
              <label>
                文档路径
                <Input
                  value={path}
                  maxLength={500}
                  disabled={saving || opening}
                  placeholder="例如 方案/介绍.md"
                  onChange={(e) => setPath(e.target.value)}
                />
              </label>
              <div
                className="knowledge-document-body"
                inert={saving || opening}
              >
                <WorkspaceMarkdownEditor
                  key={selected?.id ?? "new"}
                  documentMode
                  value={content}
                  ariaLabel="知识库 Markdown 正文"
                  placeholder="在此编写 Markdown 正文…"
                  onChange={setContent}
                  onSave={() => void save()}
                />
              </div>
              <div className="resource-actions">
                {selected && (
                  <Popconfirm
                    title="确定删除此文档？"
                    okText="删除"
                    okButtonProps={{ danger: true }}
                    onConfirm={remove}
                  >
                    <Button
                      danger
                      type="text"
                      icon={<DeleteOutlined />}
                      disabled={dirty || saving || opening}
                    >
                      删除
                    </Button>
                  </Popconfirm>
                )}
                <span className="edit-state" role="status">
                  {opening ? "正在打开…" : dirty ? "未保存" : "已保存"}
                </span>
                {dirty && (
                  <Button disabled={saving} onClick={reset}>
                    {creating ? "取消" : "撤销更改"}
                  </Button>
                )}
                <Button
                  type="primary"
                  loading={saving}
                  disabled={!dirty || opening}
                  onClick={() => void save()}
                >
                  保存文档
                </Button>
              </div>
            </div>
          ) : (
            <div className="knowledge-index">
              <div className="resource-title">
                <h3>
                  <FolderOpenOutlined /> {filter ? "查找结果" : "全部文档"}
                </h3>
                {opening && <Spin size="small" />}
              </div>
              {matches.length ? (
                matches.map((doc) => (
                  <button
                    key={doc.id}
                    className="knowledge-entry"
                    disabled={opening}
                    onClick={() => void open(doc.id)}
                  >
                    <FileMarkdownOutlined />
                    <span>{doc.path}</span>
                    <small>v{doc.version}</small>
                  </button>
                ))
              ) : (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={
                    filter ? "试试其他文件名或路径" : "新建文档，添加第一份资料"
                  }
                />
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="resource-placeholder">
          <FolderOpenOutlined />
          <h3>{uninitialized ? "知识库尚未初始化" : "知识库加载失败"}</h3>
          {uninitialized && isSolution ? (
            <>
              <p>初始化会添加鸿蒙方案文档和预设 Skill。</p>
              <Button
                type="primary"
                loading={saving}
                onClick={() => void initialize()}
              >
                初始化知识库
              </Button>
            </>
          ) : (
            <>
              <p>
                {uninitialized ? "此 Agent 还没有可用的专有知识库。" : error}
              </p>
              <Button onClick={() => void load()}>重新加载</Button>
            </>
          )}
        </div>
      )}
    </>
  );
}
