import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { PrimaryPageShell } from "@/components/PrimaryPageShell";
import { api } from "../api";
import "../ops.css";

const EXAMPLES = [
  "uptime",
  "df -h",
  "free -h",
  "ls -la ~",
  "for i in 1 2 3 4 5; do echo tick-$i; sleep 1; done",
];

type Line = {
  id: number;
  kind: "meta" | "stdout" | "stderr" | "system";
  text: string;
};

let lineSeq = 0;

export default function CommandPage() {
  const [command, setCommand] = useState("uptime");
  const [timeoutMs, setTimeoutMs] = useState(120000);
  const [running, setRunning] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [exitMeta, setExitMeta] = useState<{
    code: number;
    durationMs: number;
  } | null>(null);
  const [error, setError] = useState("");
  const outputRef = useRef<HTMLPreElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const stickBottomRef = useRef(true);

  useEffect(() => {
    const el = outputRef.current;
    if (!el || !stickBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [lines]);

  useEffect(() => () => abortRef.current?.abort(), []);

  function append(kind: Line["kind"], text: string) {
    setLines((prev) => [...prev, { id: ++lineSeq, kind, text }]);
  }

  function clearOutput() {
    setLines([]);
    setExitMeta(null);
    setError("");
  }

  function stop() {
    abortRef.current?.abort();
    abortRef.current = null;
  }

  async function runCommand(raw: string) {
    const cmd = raw.trim();
    if (!cmd || running) return;

    stop();
    const ac = new AbortController();
    abortRef.current = ac;

    setRunning(true);
    setError("");
    setExitMeta(null);
    setLines([]);
    stickBottomRef.current = true;
    append("meta", `$ ${cmd}`);

    try {
      await api.execStream(
        cmd,
        {
          onStdout: (data) => append("stdout", data),
          onStderr: (data) => append("stderr", data),
          onExit: (code, durationMs) => {
            setExitMeta({ code, durationMs });
            append("system", `\n[exit ${code} · ${durationMs} ms]`);
          },
          onError: (message) => {
            setError(message);
            append("system", `\n[error] ${message}`);
          },
        },
        { timeoutMs, signal: ac.signal },
      );
    } catch (err) {
      const msg = String(err);
      if (!msg.includes("aborted") && !ac.signal.aborted) {
        setError(msg);
        append("system", `\n[error] ${msg}`);
      } else {
        append("system", "\n[aborted]");
      }
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void runCommand(command);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void runCommand(command);
    }
  }

  function onOutputScroll() {
    const el = outputRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickBottomRef.current = distance < 48;
  }

  const statusClass = running
    ? "ops-live"
    : exitMeta && exitMeta.code !== 0
      ? "ops-fail"
      : "";

  return (
    <PrimaryPageShell title="命令执行" className="ops-bay" fill>
      <div className="ops-terminal-bay">
        <div className="ops-terminal-screen">
          <div className="ops-terminal-bar">
            <span className={statusClass}>
              {running
                ? "streaming"
                : exitMeta
                  ? `exit ${exitMeta.code}`
                  : "idle"}
            </span>
            {exitMeta && <span>{exitMeta.durationMs} ms</span>}
            <span>SSH 流式输出 · Enter 执行 · Shift+Enter 换行</span>
            <div className="ops-board-actions">
              <button
                type="button"
                className="ops-btn"
                onClick={clearOutput}
                disabled={running}
              >
                清空
              </button>
              {running && (
                <button
                  type="button"
                  className="ops-btn ops-btn-danger"
                  onClick={stop}
                >
                  停止
                </button>
              )}
            </div>
          </div>
          <pre
            tabIndex={0}
            ref={outputRef}
            className="ops-terminal-out"
            onScroll={onOutputScroll}
          >
            {lines.length === 0 ? (
              <span className="muted-term">等待命令输出…</span>
            ) : (
              lines.map((line) => (
                <span key={line.id} className={`line-${line.kind}`}>
                  {line.text}
                </span>
              ))
            )}
          </pre>
        </div>

        {error && (
          <div className="ops-alert" role="alert">
            {error}
          </div>
        )}

        <form className="ops-command-dock" onSubmit={onSubmit}>
          <label>
            命令
            <textarea
              rows={3}
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="输入要在编译主机执行的命令…"
              spellCheck={false}
              disabled={running}
            />
          </label>
          <div className="ops-command-row">
            <label>
              超时（毫秒）
              <input
                type="number"
                min={1000}
                max={300000}
                value={timeoutMs}
                onChange={(e) =>
                  setTimeoutMs(Number(e.target.value) || 120000)
                }
                disabled={running}
              />
            </label>
            <button
              type="submit"
              className="ops-btn ops-btn-primary"
              disabled={running || !command.trim()}
            >
              {running ? "执行中…" : "执行"}
            </button>
          </div>
          <div className="ops-chip-row">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                className="ops-chip"
                disabled={running}
                onClick={() => setCommand(ex)}
              >
                {ex}
              </button>
            ))}
          </div>
        </form>
      </div>
    </PrimaryPageShell>
  );
}
