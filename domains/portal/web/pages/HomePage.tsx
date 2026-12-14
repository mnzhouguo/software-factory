import {
  ArrowRightOutlined,
  PlusOutlined,
  ReloadOutlined,
  FileTextOutlined,
  CheckCircleOutlined,
  QuestionCircleOutlined,
  RobotOutlined,
  CodeOutlined,
  CloudServerOutlined,
} from "@ant-design/icons";
import { Alert, Button, Empty, Skeleton, Tag } from "antd";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  requirementsApi,
  type Requirement,
} from "@domains/goal/api/requirements";
import { agentApi, type WorkerInfo } from "@domains/agent/api";
import { PrimaryPageShell } from "@/components/PrimaryPageShell";
const statuses: Record<string, { text: string; color: string }> = {
  draft: { text: "草稿", color: "default" },
  ready: { text: "已就绪", color: "success" },
  clarifying: { text: "待澄清", color: "warning" },
  archived: { text: "已归档", color: "default" },
};
export default function HomePage() {
  const [items, setItems] = useState<Requirement[] | null>(null);
  const [workers, setWorkers] = useState<WorkerInfo[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [updated, setUpdated] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true);
    const [r, w] = await Promise.allSettled([
      requirementsApi.list(),
      agentApi.workers(),
    ]);
    setItems(r.status === "fulfilled" ? r.value.items : null);
    setWorkers(w.status === "fulfilled" ? w.value.items : null);
    setErrors([
      ...(r.status === "rejected" ? ["需求数据暂时无法读取"] : []),
      ...(w.status === "rejected" ? ["Agent 状态暂时无法读取"] : []),
    ]);
    setUpdated(
      new Date().toLocaleTimeString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    );
    setLoading(false);
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const metrics = [
    {
      title: "全部需求",
      value: items?.length,
      icon: <FileTextOutlined />,
      note: "工作空间中的需求文档",
      to: "/requirements",
    },
    {
      title: "已就绪",
      value: items?.filter((i) => i.status === "ready").length,
      icon: <CheckCircleOutlined />,
      note: "可进入下一步交付",
      to: "/requirements?status=ready",
    },
    {
      title: "待澄清",
      value: items?.filter((i) => i.status === "clarifying").length,
      icon: <QuestionCircleOutlined />,
      note: "需要补充确认的需求",
      to: "/requirements?status=clarifying",
    },
    {
      title: "在线数字员工",
      value: workers?.filter((w) => w.online).length,
      icon: <RobotOutlined />,
      note: workers
        ? `${workers.filter((w) => w.online && !w.busy).length} 个空闲，可分配任务`
        : "等待连接状态",
      to: "/agent/workers",
    },
  ];
  return (
    <PrimaryPageShell title="工作台" className="dashboard">
      <div className="dashboard-inline-actions">
        <Button
          icon={<ReloadOutlined />}
          loading={loading}
          onClick={() => void refresh()}
        >
          刷新
        </Button>
        <Link className="primary-link" to="/requirements?create=1">
          <PlusOutlined /> 创建需求
        </Link>
      </div>
      {errors.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message={errors.join("；")}
          description="请确认 API 服务已启动，然后重试。未读取的数据以 — 显示。"
          action={<Button onClick={() => void refresh()}>重试</Button>}
        />
      )}
      <div className="overview-metrics" aria-busy={loading}>
        {metrics.map((m) => (
          <Link to={m.to} className="overview-metric" key={m.title}>
            <div className="metric-top">
              <span>{m.title}</span>
              {m.icon}
            </div>
            <div className="overview-value">
              {loading ? (
                <Skeleton.Input active size="small" />
              ) : (
                (m.value ?? "—")
              )}
            </div>
            <div className="metric-note">
              {m.note}
              <ArrowRightOutlined />
            </div>
          </Link>
        ))}
      </div>
      <section className="workflow-banner">
        <div>
          <Tag bordered={false}>需求工作流</Tag>
          <h2>从零散信息，走向清晰需求</h2>
          <p>汇集群聊与会议纪要，让 Agent 整理文档，把关键决策留在工作空间。</p>
          <Link to="/requirements?create=1">
            开始整理需求 <ArrowRightOutlined />
          </Link>
        </div>
        <div className="workflow-track" aria-label="需求流程">
          <span>
            <FileTextOutlined />
            收集材料
          </span>
          <i />
          <span>
            <RobotOutlined />
            生成需求
          </span>
          <i />
          <span>
            <CheckCircleOutlined />
            确认就绪
          </span>
        </div>
      </section>
      <div className="dashboard-columns">
        <section className="surface recent-panel">
          <div className="section-heading">
            <div>
              <h2>最近更新的需求</h2>
              <p>持续跟进，从草稿到就绪</p>
            </div>
            <Link to="/requirements">
              全部需求 <ArrowRightOutlined />
            </Link>
          </div>
          {loading ? (
            <Skeleton active />
          ) : items === null ? (
            <Empty description="需求数据未加载，请重试" />
          ) : items.length === 0 ? (
            <Empty description="还没有需求，从一份会议纪要开始">
              <Link className="primary-link" to="/requirements?create=1">
                创建第一份需求
              </Link>
            </Empty>
          ) : (
            <div className="recent-list">
              {[...items]
                .sort(
                  (a, b) =>
                    new Date(b.updated_at).getTime() -
                    new Date(a.updated_at).getTime(),
                )
                .slice(0, 5)
                .map((i) => (
                  <Link
                    key={i.id}
                    to={`/requirements/${i.id}`}
                    className="recent-row"
                  >
                    <span className="document-symbol">
                      <FileTextOutlined />
                    </span>
                    <span className="recent-title">
                      <strong>{i.title || `需求 #${i.id}`}</strong>
                      <small>
                        #{i.id} ·{" "}
                        {new Date(i.updated_at).toLocaleDateString("zh-CN")}
                      </small>
                    </span>
                    <Tag color={statuses[i.status]?.color}>
                      {statuses[i.status]?.text || i.status}
                    </Tag>
                    <ArrowRightOutlined />
                  </Link>
                ))}
            </div>
          )}
          <div className="panel-foot">
            {updated ? `最近同步于 ${updated}` : "正在同步工作空间"}
          </div>
        </section>
        <section className="surface quick-panel">
          <div className="section-heading">
            <div>
              <h2>构建与协作</h2>
              <p>常用工作入口</p>
            </div>
          </div>
          {[
            {
              to: "/agent/runs",
              icon: <RobotOutlined />,
              title: "任务调度",
              text: "分配工作，跟进 Agent 执行",
            },
            {
              to: "/ops/monitor",
              icon: <CloudServerOutlined />,
              title: "服务监控",
              text: "掌握编译服务器资源状态",
            },
            {
              to: "/ops/command",
              icon: <CodeOutlined />,
              title: "远程终端",
              text: "执行命令，实时查看输出",
            },
          ].map((p) => (
            <Link className="quick-link" to={p.to} key={p.to}>
              <span>{p.icon}</span>
              <div>
                <strong>{p.title}</strong>
                <small>{p.text}</small>
              </div>
              <ArrowRightOutlined />
            </Link>
          ))}
          <div className="quick-tip">
            首次使用？先在<Link to="/ops/config">连接配置</Link>
            中确认服务器信息。
          </div>
        </section>
      </div>
    </PrimaryPageShell>
  );
}
