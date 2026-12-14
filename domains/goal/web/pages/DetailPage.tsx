import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  DownloadOutlined,
  FileTextOutlined,
  FormOutlined,
  InfoCircleOutlined,
  QuestionCircleOutlined,
  ReloadOutlined,
  SaveOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import {
  App,
  Alert,
  Button,
  Select,
  Spin,
  Tag,
  message as staticMessage,
} from "antd";
import dayjs from "dayjs";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { DetailWorkspaceShell } from "@/components/DetailWorkspaceShell";
import {
  requirementsApi,
  type AgentRun,
  type Requirement,
  type RequirementSource,
} from "../api/requirements";
import { WorkspaceMarkdownEditor } from "@/components/WorkspaceMarkdownEditor";
import {
  DEFAULT_REQUIREMENT_MODULES,
  buildModuleSelectOptions,
  getModuleMeta,
  type RequirementModule,
} from "../domain/requirementModules";
import "./detail.css";

const statusMap: Record<string, { color: string; text: string }> = {
  draft: { color: "default", text: "草稿" },
  clarifying: { color: "orange", text: "待澄清" },
  ready: { color: "green", text: "就绪" },
  archived: { color: "purple", text: "归档" },
};

const sourceTypeMap: Record<string, string> = {
  wechat_chat: "企业微信群聊",
  meeting_transcript: "会议纪要",
  manual: "手动录入",
};

type SectionId = "document" | "overview" | "clarifications" | "generation" | "source";

const sections: Array<{
  id: SectionId;
  title: string;
  description: string;
  icon: ReactNode;
}> = [
  {
    id: "document",
    title: "需求文档",
    description: "在同一编辑器中编写并预览 Markdown",
    icon: <FormOutlined />,
  },
  {
    id: "overview",
    title: "基本信息",
    description: "状态、模块、来源与时间等只读/轻量配置",
    icon: <InfoCircleOutlined />,
  },
  {
    id: "clarifications",
    title: "待澄清",
    description: "生成时识别出的待确认问题",
    icon: <QuestionCircleOutlined />,
  },
  {
    id: "generation",
    title: "生成记录",
    description: "最近一次 Agent / Codex 执行状态",
    icon: <ThunderboltOutlined />,
  },
  {
    id: "source",
    title: "原始材料",
    description: "创建需求时使用的原始输入",
    icon: <FileTextOutlined />,
  },
];

export default function RequirementDetailPage() {
  const { id } = useParams();
  const reqId = Number(id);
  const { message } = App.useApp();
  const navigate = useNavigate();

  const [requirement, setRequirement] = useState<Requirement | null>(null);
  const [source, setSource] = useState<RequirementSource | null>(null);
  const [latestRun, setLatestRun] = useState<AgentRun | null>(null);
  const [titleDraft, setTitleDraft] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [modules, setModules] = useState<RequirementModule[]>(
    DEFAULT_REQUIREMENT_MODULES,
  );

  const moduleOptions = useMemo(
    () => buildModuleSelectOptions(modules),
    [modules],
  );

  const load = useCallback(async () => {
    if (!reqId) return;
    setLoading(true);
    try {
      const [detail, moduleRes] = await Promise.all([
        requirementsApi.detail(reqId),
        requirementsApi
          .modules()
          .catch(() => ({ items: DEFAULT_REQUIREMENT_MODULES })),
      ]);
      setRequirement(detail.requirement);
      setSource(detail.source);
      setLatestRun(detail.latestRun);
      setTitleDraft(detail.requirement.title || "");
      setMarkdown(detail.requirement.markdown_content || "");
      setDirty(false);
      setModules(
        moduleRes.items?.length ? moduleRes.items : DEFAULT_REQUIREMENT_MODULES,
      );
    } catch (err) {
      message.error(String(err));
    } finally {
      setLoading(false);
    }
  }, [message, reqId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!latestRun || latestRun.status !== "running") return;
    const timer = window.setInterval(() => void load(), 3000);
    return () => window.clearInterval(timer);
  }, [latestRun, load]);

  const clarifications = Array.isArray(requirement?.clarification_json)
    ? (requirement?.clarification_json as Array<{
        question: string;
        reason?: string;
      }>)
    : [];

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!saving && dirty) void save();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, saving, requirement, markdown, titleDraft]);

  const moduleMeta = getModuleMeta(
    modules,
    requirement?.module_key || "uncategorized",
  );
  const st = statusMap[requirement?.status || "draft"] || statusMap.draft;

  async function save() {
    if (!requirement) return;
    setSaving(true);
    try {
      await requirementsApi.update(requirement.id, {
        markdown_content: markdown,
        title: titleDraft.trim() || requirement.title,
        module_key: requirement.module_key,
      });
      message.success("需求文档已保存");
      setDirty(false);
      await load();
    } catch (err) {
      message.error(String(err));
    } finally {
      setSaving(false);
    }
  }

  async function changeModule(moduleKey: string) {
    if (!requirement) return;
    try {
      const res = await requirementsApi.update(requirement.id, {
        module_key: moduleKey,
      });
      setRequirement(res.requirement);
      message.success("功能模块已更新");
    } catch (err) {
      message.error(String(err));
    }
  }

  async function markReady() {
    if (!requirement) return;
    if (dirty) {
      staticMessage.warning("请先保存文档再标记就绪");
      navigate({ hash: "#document" }, { preventScrollReset: true });
      return;
    }
    await requirementsApi.update(requirement.id, { status: "ready" });
    message.success("已标记为就绪");
    await load();
  }

  async function onRegenerate() {
    if (!requirement) return;
    try {
      await requirementsApi.regenerate(requirement.id);
      message.success("已重新启动生成");
      await load();
    } catch (err) {
      message.error(String(err));
    }
  }

  function downloadMarkdown() {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(titleDraft || requirement?.title || "需求文档")
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
      .slice(0, 100)}.md`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (loading && !requirement) {
    return (
      <div className="req-detail-loading">
        <Spin /> 正在加载需求详情
      </div>
    );
  }

  if (!requirement) {
    return (
      <div className="req-detail-missing">
        <Link className="detail-workspace-back" to="/requirements" aria-label="返回目标中心" title="返回目标中心">
          <ArrowLeftOutlined />
        </Link>
        <Alert
          type="error"
          showIcon
          message="需求不存在"
          description="请返回目标中心选择其他需求。"
        />
      </div>
    );
  }

  const navItems = sections
    .filter((section) => {
      if (section.id === "clarifications") return clarifications.length > 0;
      if (section.id === "source") return !!source;
      return true;
    })
    .map((section) => ({
      id: section.id,
      title: section.title,
      icon: section.icon,
      badge:
        section.id === "clarifications"
          ? `（${clarifications.length}）`
          : undefined,
    }));

  return (
    <DetailWorkspaceShell
      className="req-detail-page"
      backTo="/requirements"
      backLabel="返回目标中心"
      title={requirement.title || `需求 #${requirement.id}`}
      titleExtra={
        <>
          {dirty ? <Tag color="gold">未保存</Tag> : null}
          {latestRun?.status === "running" ? (
            <Tag color="processing">生成中</Tag>
          ) : null}
        </>
      }
      actions={
        <>
          <Button icon={<ReloadOutlined />} onClick={() => void load()}>
            刷新
          </Button>
          <Button onClick={() => void onRegenerate()}>重新生成</Button>
          <Button icon={<DownloadOutlined />} onClick={downloadMarkdown}>
            导出
          </Button>
          <Button
            type="primary"
            icon={<SaveOutlined />}
            loading={saving}
            onClick={() => void save()}
          >
            保存文档
          </Button>
          <Button
            icon={<CheckCircleOutlined />}
            onClick={() => void markReady()}
            disabled={requirement.status === "ready"}
          >
            标记就绪
          </Button>
        </>
      }
      navLabel="详情内容"
      navAriaLabel="需求详情板块"
      navItems={navItems}
      defaultSection="document"
    >
      {(activeSection) => (
        <>
          <section
            id="document"
            className="req-detail-section req-detail-doc"
            hidden={activeSection !== "document"}
          >
            <div className="req-detail-editor">
              <WorkspaceMarkdownEditor
                className="req-doc-markdown-editor"
                value={markdown}
                placeholder="在此编写需求正文…"
                ariaLabel="需求文档 Markdown"
                onSave={() => void save()}
                onChange={(v) => {
                  setMarkdown(v);
                  setDirty(true);
                }}
              />
            </div>
          </section>

          <section
            id="overview"
            className="req-detail-section"
            hidden={activeSection !== "overview"}
          >
            <div className="req-detail-section-heading">
              <span className="req-detail-section-icon">
                <InfoCircleOutlined />
              </span>
              <div>
                <h2>基本信息</h2>
                <p>需求属性、分类与来源；正文请到「需求文档」编辑。</p>
              </div>
            </div>

            <div className="req-detail-desc-groups">
              <div className="req-detail-desc-group">
                <h3>基础属性</h3>
                <dl className="req-detail-desc">
                  <div className="req-detail-desc-row">
                    <dt>需求标题</dt>
                    <dd>{requirement.title || "—"}</dd>
                  </div>
                  <div className="req-detail-desc-row">
                    <dt>需求 ID</dt>
                    <dd>
                      <code>{requirement.id}</code>
                    </dd>
                  </div>
                  <div className="req-detail-desc-row">
                    <dt>状态</dt>
                    <dd>
                      <Tag color={st.color}>{st.text}</Tag>
                    </dd>
                  </div>
                  <div className="req-detail-desc-row">
                    <dt>关联 Run</dt>
                    <dd>
                      {requirement.latest_run_id != null
                        ? `#${requirement.latest_run_id}`
                        : "—"}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="req-detail-desc-group">
                <h3>分类归属</h3>
                <dl className="req-detail-desc">
                  <div className="req-detail-desc-row">
                    <dt>功能模块</dt>
                    <dd>
                      <Select
                        aria-label="需求功能模块"
                        style={{ width: "100%", maxWidth: 360 }}
                        value={requirement.module_key || "uncategorized"}
                        options={moduleOptions}
                        onChange={(v) => void changeModule(String(v))}
                      />
                    </dd>
                  </div>
                  <div className="req-detail-desc-row">
                    <dt>所属域</dt>
                    <dd>{moduleMeta.domain}</dd>
                  </div>
                  <div className="req-detail-desc-row">
                    <dt>模块名称</dt>
                    <dd>{moduleMeta.name}</dd>
                  </div>
                  <div className="req-detail-desc-row">
                    <dt>模块说明</dt>
                    <dd className="is-muted">
                      {moduleMeta.description || "—"}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="req-detail-desc-group">
                <h3>来源信息</h3>
                <dl className="req-detail-desc">
                  <div className="req-detail-desc-row">
                    <dt>来源类型</dt>
                    <dd>
                      {source
                        ? sourceTypeMap[source.type] || source.type
                        : "—"}
                    </dd>
                  </div>
                  <div className="req-detail-desc-row">
                    <dt>来源标题</dt>
                    <dd>{source?.title || "—"}</dd>
                  </div>
                  <div className="req-detail-desc-row">
                    <dt>来源 ID</dt>
                    <dd>
                      {source?.id != null ? (
                        <code>{source.id}</code>
                      ) : (
                        "—"
                      )}
                    </dd>
                  </div>
                  <div className="req-detail-desc-row">
                    <dt>关联 source_id</dt>
                    <dd>
                      {requirement.source_id != null ? (
                        <code>{requirement.source_id}</code>
                      ) : (
                        "—"
                      )}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="req-detail-desc-group">
                <h3>时间信息</h3>
                <dl className="req-detail-desc">
                  <div className="req-detail-desc-row">
                    <dt>创建时间</dt>
                    <dd>
                      {dayjs(requirement.created_at).format(
                        "YYYY-MM-DD HH:mm:ss",
                      )}
                    </dd>
                  </div>
                  <div className="req-detail-desc-row">
                    <dt>更新时间</dt>
                    <dd>
                      {dayjs(requirement.updated_at).format(
                        "YYYY-MM-DD HH:mm:ss",
                      )}
                    </dd>
                  </div>
                  <div className="req-detail-desc-row">
                    <dt>来源创建时间</dt>
                    <dd>
                      {source?.created_at
                        ? dayjs(source.created_at).format(
                            "YYYY-MM-DD HH:mm:ss",
                          )
                        : "—"}
                    </dd>
                  </div>
                  <div className="req-detail-desc-row">
                    <dt>最近生成状态</dt>
                    <dd>
                      {latestRun ? (
                        <Tag
                          color={
                            latestRun.status === "succeeded"
                              ? "green"
                              : latestRun.status === "failed"
                                ? "red"
                                : "processing"
                          }
                        >
                          {latestRun.status}
                        </Tag>
                      ) : (
                        "—"
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>

          {clarifications.length > 0 && (
            <section
              id="clarifications"
              className="req-detail-section"
              hidden={activeSection !== "clarifications"}
            >
              <div className="req-detail-section-heading">
                <span className="req-detail-section-icon">
                  <QuestionCircleOutlined />
                </span>
                <div>
                  <h2>待澄清问题</h2>
                  <p>生成阶段识别的不确定点，确认后可继续完善文档。</p>
                </div>
              </div>
              <div className="req-detail-clarify">
                {clarifications.map((c, idx) => (
                  <Alert
                    key={`${idx}-${c.question}`}
                    type="warning"
                    showIcon
                    message={c.question}
                    description={c.reason}
                  />
                ))}
              </div>
            </section>
          )}

          <section
            id="generation"
            className="req-detail-section"
            hidden={activeSection !== "generation"}
          >
            <div className="req-detail-section-heading">
              <span className="req-detail-section-icon">
                <ThunderboltOutlined />
              </span>
              <div>
                <h2>生成记录</h2>
                <p>最近一次 Agent / Codex 执行详情。</p>
              </div>
            </div>
            {!latestRun ? (
              <Alert type="info" showIcon message="尚无生成记录" />
            ) : (
              <div className="req-detail-desc-groups">
                <div className="req-detail-desc-group">
                  <div className="req-detail-desc-group-head">
                    <h3>最近一次运行</h3>
                    <Button size="small" onClick={() => void onRegenerate()}>
                      重新生成
                    </Button>
                  </div>
                  <dl className="req-detail-desc">
                    <div className="req-detail-desc-row">
                      <dt>Run ID</dt>
                      <dd>
                        <code>#{latestRun.id}</code>
                      </dd>
                    </div>
                    <div className="req-detail-desc-row">
                      <dt>状态</dt>
                      <dd>
                        <Tag
                          color={
                            latestRun.status === "succeeded"
                              ? "green"
                              : latestRun.status === "failed"
                                ? "red"
                                : "processing"
                          }
                        >
                          {latestRun.status}
                        </Tag>
                      </dd>
                    </div>
                    <div className="req-detail-desc-row">
                      <dt>Agent 类型</dt>
                      <dd>{latestRun.agent_type || "—"}</dd>
                    </div>
                    <div className="req-detail-desc-row">
                      <dt>开始时间</dt>
                      <dd>
                        {latestRun.started_at
                          ? dayjs(latestRun.started_at).format(
                              "YYYY-MM-DD HH:mm:ss",
                            )
                          : "—"}
                      </dd>
                    </div>
                    <div className="req-detail-desc-row">
                      <dt>结束时间</dt>
                      <dd>
                        {latestRun.finished_at
                          ? dayjs(latestRun.finished_at).format(
                              "YYYY-MM-DD HH:mm:ss",
                            )
                          : "—"}
                      </dd>
                    </div>
                    <div className="req-detail-desc-row">
                      <dt>创建时间</dt>
                      <dd>
                        {dayjs(latestRun.created_at).format(
                          "YYYY-MM-DD HH:mm:ss",
                        )}
                      </dd>
                    </div>
                    {latestRun.error_text ? (
                      <div className="req-detail-desc-row is-block">
                        <dt>错误信息</dt>
                        <dd className="is-error">{latestRun.error_text}</dd>
                      </div>
                    ) : null}
                  </dl>
                </div>
              </div>
            )}
          </section>

          {source && (
            <section
              id="source"
              className="req-detail-section"
              hidden={activeSection !== "source"}
            >
              <div className="req-detail-section-heading">
                <span className="req-detail-section-icon">
                  <FileTextOutlined />
                </span>
                <div>
                  <h2>原始材料</h2>
                  <p>创建时提交的原始输入，仅供对照，不在此编辑。</p>
                </div>
              </div>
              <pre className="req-detail-source">{source.raw_content}</pre>
            </section>
          )}
        </>
      )}
    </DetailWorkspaceShell>
  );
}
