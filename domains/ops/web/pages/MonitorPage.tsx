import { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnsType } from "antd/es/table";
import { FactoryTable } from "@/components/FactoryTable";
import { PrimaryPageShell } from "@/components/PrimaryPageShell";
import {
  api,
  formatBytesFromKb,
  type MonitorSnapshot,
  type PublicConfig,
} from "../api";
import "../ops.css";

function meterClass(pct: number) {
  if (pct >= 90) return "danger";
  if (pct >= 80) return "warn";
  return "";
}

type DiskRow = MonitorSnapshot["disks"][number];
type ProcessRow = MonitorSnapshot["topProcesses"][number];

export default function MonitorPage() {
  const [cfg, setCfg] = useState<PublicConfig | null>(null);
  const [data, setData] = useState<MonitorSnapshot | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [auto, setAuto] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [c, m] = await Promise.all([api.config(), api.monitor()]);
      setCfg(c);
      setData(m);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!auto) return;
    const id = window.setInterval(() => void refresh(), 15_000);
    return () => window.clearInterval(id);
  }, [auto, refresh]);

  const memUsedPct =
    data && data.memory.totalKb > 0
      ? Math.round((data.memory.usedKb / data.memory.totalKb) * 100)
      : 0;

  const peakDisk = data?.disks.reduce(
    (max, d) => Math.max(max, d.usePercent),
    0,
  );

  const diskColumns: ColumnsType<DiskRow> = useMemo(
    () => [
      {
        title: "挂载点",
        dataIndex: "mountedOn",
        ellipsis: true,
        render: (v: string) => <span className="ops-mono">{v}</span>,
      },
      {
        title: "文件系统",
        dataIndex: "filesystem",
        width: "18%",
        ellipsis: true,
        render: (v: string) => <span className="ops-mono">{v}</span>,
      },
      { title: "容量", dataIndex: "size", width: 88 },
      { title: "已用", dataIndex: "used", width: 88 },
      { title: "可用", dataIndex: "avail", width: 88 },
      {
        title: "使用率",
        dataIndex: "usePercent",
        width: 140,
        className: "factory-table-cell-wrap",
        render: (pct: number) => (
          <span className="ops-disk-use">
            <span className="ops-meter" aria-hidden="true">
              <i
                className={meterClass(pct)}
                style={{ width: `${Math.min(pct, 100)}%` }}
              />
            </span>
            <span className="ops-mono">{pct}%</span>
          </span>
        ),
      },
    ],
    [],
  );

  const processColumns: ColumnsType<ProcessRow> = useMemo(
    () => [
      {
        title: "PID",
        dataIndex: "pid",
        width: 80,
        render: (v: string) => <span className="ops-mono">{v}</span>,
      },
      { title: "用户", dataIndex: "user", width: 100, ellipsis: true },
      {
        title: "CPU%",
        dataIndex: "cpu",
        width: 72,
        render: (v: string) => <span className="ops-mono">{v}</span>,
      },
      {
        title: "MEM%",
        dataIndex: "mem",
        width: 72,
        render: (v: string) => <span className="ops-mono">{v}</span>,
      },
      {
        title: "命令",
        dataIndex: "command",
        ellipsis: true,
        render: (v: string) => <span className="ops-mono">{v}</span>,
      },
    ],
    [],
  );

  return (
    <PrimaryPageShell title="服务监控" className="ops-bay" fill>
      <div className="ops-board ops-bay-fill">
        <div className="ops-board-chrome">
          <div>
            <strong>编译主机遥测</strong>
            <div className="ops-host">
              {cfg ? `${cfg.user}@${cfg.host}:${cfg.port}` : "读取配置中…"}
              {data ? ` · ${data.hostname}` : ""}
            </div>
          </div>
          <div className="ops-board-actions">
            <label className="ops-check">
              <input
                type="checkbox"
                checked={auto}
                onChange={(e) => setAuto(e.target.checked)}
              />
              15s 自动刷新
            </label>
            <button
              type="button"
              className="ops-btn"
              onClick={() => void refresh()}
              disabled={loading}
            >
              {loading ? "采集中…" : "立即刷新"}
            </button>
          </div>
        </div>

        <div className="ops-board-body">
          {error && (
            <div className="ops-alert" role="alert">
              无法读取服务器状态：{error}{" "}
              <button type="button" className="ops-btn" onClick={() => void refresh()}>
                重试
              </button>{" "}
              <a href="/ops/config">检查连接配置</a>
            </div>
          )}

          {!data && !error && (
            <p className="ops-host" role="status">
              {loading
                ? "正在经 SSH 采集负载与资源…"
                : "暂无采集数据，请刷新重试。"}
            </p>
          )}

          {data && (
            <>
              <div className="ops-gauge-row">
                <article className="ops-gauge">
                  <div className="ops-gauge-label">Load Average</div>
                  <div className="ops-gauge-value ops-mono">
                    {data.loadAverage.map((n) => n.toFixed(2)).join(" / ") ||
                      "—"}
                  </div>
                  <div className="ops-gauge-sub">{data.uptime}</div>
                </article>
                <article className="ops-gauge">
                  <div className="ops-gauge-label">内存占用</div>
                  <div className="ops-gauge-value ops-mono">{memUsedPct}%</div>
                  <div className="ops-gauge-sub">
                    已用 {formatBytesFromKb(data.memory.usedKb)} / 总计{" "}
                    {formatBytesFromKb(data.memory.totalKb)} · 可用{" "}
                    {formatBytesFromKb(data.memory.availableKb)}
                  </div>
                  <div className="ops-meter" aria-hidden="true">
                    <i
                      className={meterClass(memUsedPct)}
                      style={{ width: `${Math.min(memUsedPct, 100)}%` }}
                    />
                  </div>
                </article>
                <article className="ops-gauge">
                  <div className="ops-gauge-label">磁盘峰值 / 采集</div>
                  <div className="ops-gauge-value ops-mono">
                    {peakDisk ?? 0}%
                  </div>
                  <div className="ops-gauge-sub ops-mono">
                    {new Date(data.collectedAt).toLocaleString()}
                  </div>
                </article>
              </div>

              <div className="ops-board">
                <div className="ops-board-chrome">
                  <strong>磁盘挂载</strong>
                </div>
                <div className="ops-table-wrap">
                  <FactoryTable<DiskRow>
                    rowKey={(r) => `${r.filesystem}-${r.mountedOn}`}
                    columns={diskColumns}
                    dataSource={data.disks}
                    pagination={false}
                    size="small"
                  />
                </div>
              </div>

              <div className="ops-board" style={{ marginTop: 10 }}>
                <div className="ops-board-chrome">
                  <strong>CPU 占用进程</strong>
                </div>
                <div className="ops-table-wrap">
                  <FactoryTable<ProcessRow>
                    rowKey={(r) => `${r.pid}-${r.command}`}
                    columns={processColumns}
                    dataSource={data.topProcesses}
                    pagination={false}
                    size="small"
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </PrimaryPageShell>
  );
}
