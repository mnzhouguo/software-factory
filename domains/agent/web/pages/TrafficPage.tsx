import { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnsType } from "antd/es/table";
import { FactoryTable } from "@/components/FactoryTable";
import { PrimaryPageShell } from "@/components/PrimaryPageShell";
import { agentApi, type TrafficEntry, type WorkerInfo } from "../api";

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString();
  } catch {
    return iso;
  }
}

function directionLabel(d: TrafficEntry["direction"]): string {
  if (d === "in") return "← 客户端";
  if (d === "out") return "→ 客户端";
  return "系统";
}

function directionColor(d: TrafficEntry["direction"]): string {
  if (d === "in") return "#276b10";
  if (d === "out") return "#0958d9";
  return "#59677c";
}

export default function TrafficPage() {
  const [items, setItems] = useState<TrafficEntry[]>([]);
  const [workers, setWorkers] = useState<WorkerInfo[]>([]);
  const [error, setError] = useState("");
  const [auto, setAuto] = useState(true);
  const [includeHeartbeat, setIncludeHeartbeat] = useState(false);
  const [workerFilter, setWorkerFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [traffic, w] = await Promise.all([
        agentApi.traffic({
          limit: 300,
          includeHeartbeat,
          workerId: workerFilter || undefined,
        }),
        agentApi.workers(),
      ]);
      setItems(traffic.items);
      setWorkers(w.items);
      setError("");
      setSelectedId((prev) => {
        if (prev && traffic.items.some((i) => i.id === prev)) return prev;
        return traffic.items[0]?.id || null;
      });
    } catch (err) {
      setError(String(err));
    }
  }, [includeHeartbeat, workerFilter]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!auto) return;
    const id = window.setInterval(() => void refresh(), 1500);
    return () => window.clearInterval(id);
  }, [auto, refresh]);

  const selected = useMemo(
    () => items.find((i) => i.id === selectedId) || null,
    [items, selectedId],
  );

  const visible = useMemo(() => {
    if (!typeFilter) return items;
    return items.filter((i) => i.type === typeFilter);
  }, [items, typeFilter]);

  const types = useMemo(() => {
    const set = new Set(items.map((i) => i.type));
    return [...set].sort();
  }, [items]);

  const columns: ColumnsType<TrafficEntry> = useMemo(
    () => [
      {
        title: "时间",
        dataIndex: "at",
        width: 96,
        render: (v: string) => <span className="mono">{formatTime(v)}</span>,
      },
      {
        title: "方向",
        dataIndex: "direction",
        width: 110,
        render: (d: TrafficEntry["direction"]) => (
          <span style={{ color: directionColor(d) }}>{directionLabel(d)}</span>
        ),
      },
      {
        title: "类型",
        dataIndex: "type",
        ellipsis: true,
        render: (v: string) => <span className="mono">{v}</span>,
      },
      {
        title: "Worker",
        dataIndex: "workerId",
        width: "28%",
        ellipsis: true,
        render: (v: string | null) => (
          <span className="mono" style={{ fontSize: 12 }}>
            {v || "—"}
          </span>
        ),
      },
    ],
    [],
  );

  async function onClear() {
    try {
      await agentApi.clearTraffic();
      await refresh();
    } catch (err) {
      setError(String(err));
    }
  }

  return (
    <PrimaryPageShell title="通信监控" className="page">
      {error && (
        <div className="banner error" role="alert">
          {error}
        </div>
      )}

      <div
        tabIndex={0}
        className="panel"
        style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}
      >
        <label className="check">
          <input
            type="checkbox"
            checked={includeHeartbeat}
            onChange={(e) => setIncludeHeartbeat(e.target.checked)}
          />
          显示心跳
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => setAuto(e.target.checked)}
          />
          1.5s 自动刷新
        </label>
        <button type="button" onClick={() => void refresh()}>
          立即刷新
        </button>
        <button type="button" onClick={() => void onClear()}>
          清空
        </button>
        <label>
          Worker{" "}
          <select
            value={workerFilter}
            onChange={(e) => setWorkerFilter(e.target.value)}
          >
            <option value="">全部</option>
            {workers.map((w) => (
              <option key={w.workerId} value={w.workerId}>
                {w.name} ({w.online ? "在线" : "离线"})
              </option>
            ))}
          </select>
        </label>
        <label>
          类型{" "}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="">全部</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <span className="muted">共 {visible.length} 条</span>
      </div>

      <div className="split-workspace">
        <div
          className="panel"
          style={{ marginBottom: 0, maxHeight: 620, overflow: "auto" }}
        >
          <div className="muted" style={{ marginBottom: 8 }}>
            通信流水（新→旧）
          </div>
          <FactoryTable<TrafficEntry>
            rowKey="id"
            columns={columns}
            dataSource={visible}
            pagination={false}
            size="small"
            locale={{
              emptyText: "暂无通信记录。启动 daemon 或发送任务后会出现。",
            }}
            onRow={(row) => ({
              tabIndex: 0,
              "aria-label": `查看 ${row.type} 报文`,
              onClick: () => setSelectedId(row.id),
              onKeyDown: (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelectedId(row.id);
                }
              },
              style: {
                cursor: "pointer",
                background: selectedId === row.id ? "#f0f5ff" : undefined,
              },
            })}
          />
        </div>

        <div tabIndex={0} className="panel" style={{ marginBottom: 0 }}>
          <div className="muted" style={{ marginBottom: 8 }}>
            报文内容
          </div>
          {!selected ? (
            <div className="muted">点击左侧一条通信查看完整 JSON</div>
          ) : (
            <>
              <div style={{ marginBottom: 8, fontSize: 13 }}>
                <div>
                  <span style={{ color: directionColor(selected.direction) }}>
                    {directionLabel(selected.direction)}
                  </span>{" "}
                  · <span className="mono">{selected.type}</span>
                </div>
                <div className="muted mono" style={{ fontSize: 12 }}>
                  {selected.at}
                  {selected.remoteAddress ? ` · ${selected.remoteAddress}` : ""}
                  {selected.workerId ? ` · ${selected.workerId}` : ""}
                </div>
              </div>
              <pre
                tabIndex={0}
                className="term"
                style={{ maxHeight: 520, margin: 0 }}
              >
                {JSON.stringify(selected.payload, null, 2)}
              </pre>
            </>
          )}
        </div>
      </div>
    </PrimaryPageShell>
  );
}
