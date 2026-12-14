import { useCallback, useEffect, useState } from "react";
import { PrimaryPageShell } from "@/components/PrimaryPageShell";
import { api, type ExecResult, type OpPreset } from "../api";
import "../ops.css";

export default function OpsPage() {
  const [ops, setOps] = useState<OpPreset[]>([]);
  const [loadingId, setLoadingId] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<
    (ExecResult & { title?: string }) | null
  >(null);

  const load = useCallback(() => {
    setError("");
    api
      .ops()
      .then(setOps)
      .catch((err) => setError(String(err)));
  }, []);
  useEffect(load, [load]);

  async function run(op: OpPreset) {
    setLoadingId(op.id);
    setError("");
    try {
      const res = await api.runOp(op.id);
      setResult({ ...res, title: op.title });
    } catch (err) {
      setError(String(err));
    } finally {
      setLoadingId("");
    }
  }

  return (
    <PrimaryPageShell title="常用操作" className="ops-bay" fill>
      {error && (
        <div className="ops-alert" role="alert">
          {error}{" "}
          <button type="button" className="ops-btn" onClick={load}>
            重试
          </button>
        </div>
      )}

      <div className="ops-preset-layout">
        <div className="ops-board">
          <div className="ops-board-chrome">
            <strong>预设动作</strong>
            <span className="ops-host">{ops.length || 0} 项</span>
          </div>
          <div className="ops-recipe-list">
            {!ops.length && !error && (
              <p className="ops-host" role="status">
                正在读取预设操作…
              </p>
            )}
            {ops.map((op) => (
              <article key={op.id} className="ops-recipe">
                <div>
                  <h3>{op.title}</h3>
                  <p>{op.description}</p>
                  <code>{op.command}</code>
                </div>
                <button
                  type="button"
                  className="ops-btn ops-btn-primary"
                  onClick={() => void run(op)}
                  disabled={Boolean(loadingId)}
                >
                  {loadingId === op.id ? "执行中…" : "运行"}
                </button>
              </article>
            ))}
          </div>
        </div>

        <div className="ops-result-pane" aria-live="polite">
          <div className="ops-terminal-bar">
            <span>{result ? result.title : "执行结果"}</span>
            {result && (
              <>
                <span className={result.code === 0 ? "ops-live" : "ops-fail"}>
                  exit {result.code}
                </span>
                <span>{result.durationMs} ms</span>
              </>
            )}
          </div>
          {result ? (
            <pre className="ops-terminal-out" tabIndex={0}>
              {result.stdout ? (
                <span className="line-stdout">{result.stdout}</span>
              ) : null}
              {result.stderr ? (
                <span className="line-stderr">
                  {result.stdout ? "\n" : ""}
                  {result.stderr}
                </span>
              ) : null}
              {!result.stdout && !result.stderr ? (
                <span className="muted-term">命令无标准输出。</span>
              ) : null}
            </pre>
          ) : (
            <div className="ops-result-empty">
              选择左侧动作并运行，输出会显示在这里。
            </div>
          )}
        </div>
      </div>
    </PrimaryPageShell>
  );
}
