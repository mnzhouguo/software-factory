import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Button, Checkbox, Popconfirm, Select } from "antd";
import { Toolbar, Panel } from "@/components/ConsoleUI";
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

  const visible = useMemo(() => {
    if (!typeFilter) return items;
    return items.filter((i) => i.type === typeFilter);
  }, [items, typeFilter]);

  const selected = visible.find((i) => i.id === selectedId) ?? visible[0];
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
        title: "节点",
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
    <PrimaryPageShell title="通信记录">
      <Toolbar title="通信记录">
        <Select
          aria-label="执行节点"
          style={{ width: 150 }}
          value={workerFilter}
          onChange={setWorkerFilter}
          options={[
            { value: "", label: "全部节点" },
            ...workers.map((w) => ({
              value: w.workerId,
              label: w.name + (w.online ? "（在线）" : "（离线）"),
            })),
          ]}
        />
        <Select
          aria-label="报文类型"
          style={{ width: 150 }}
          value={typeFilter}
          onChange={setTypeFilter}
          options={[{ value: "", label: "全部类型" }, ...types.map((value) => ({ value, label: value }))]}
        />
        <Checkbox checked={includeHeartbeat} onChange={(e) => setIncludeHeartbeat(e.target.checked)}>
          显示心跳
        </Checkbox>
        <Checkbox checked={auto} onChange={(e) => setAuto(e.target.checked)}>
          自动刷新
        </Checkbox>
        <Button onClick={() => void refresh()}>刷新</Button>
        <Popconfirm title="清空所有节点的通信记录？" onConfirm={onClear}>
          <Button danger disabled={!items.length}>
            清空
          </Button>
        </Popconfirm>
      </Toolbar>
      {error && <Alert type="error" showIcon message={error} />}
      <div className="split-workspace">
        <Panel title={"通信流水 · " + visible.length}>
          <FactoryTable<TrafficEntry>
            rowKey="id"
            columns={columns}
            dataSource={visible}
            pagination={{ pageSize: 10, showSizeChanger: false, hideOnSinglePage: true }}
            size="small"
            locale={{
              emptyText: "暂无通信记录。节点接入并发送报文后会显示在这里。",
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
                background: selected?.id === row.id ? "#f0f5ff" : undefined,
              },
            })}
          />
        </Panel>
        <Panel title="报文内容">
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
              <pre tabIndex={0} className="term" style={{ maxHeight: 520, margin: 0 }}>
                {JSON.stringify(selected.payload, null, 2)}
              </pre>
            </>
          )}
        </Panel>
      </div>
    </PrimaryPageShell>
  );
}
