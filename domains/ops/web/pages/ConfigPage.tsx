import { useCallback, useEffect, useState, type FormEvent } from "react";
import { PrimaryPageShell } from "@/components/PrimaryPageShell";
import { api, type PublicConfig } from "../api";
import "../ops.css";

type FormState = {
  host: string;
  port: number;
  user: string;
  uid: number | "";
  description: string;
};

export default function ConfigPage() {
  const [form, setForm] = useState<FormState | null>(null);
  const [meta, setMeta] = useState<Pick<
    PublicConfig,
    "hasSshPassword" | "hasSmbPassword" | "apiPort"
  > | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [identity, setIdentity] = useState("");

  const load = useCallback(() => {
    setError("");
    api
      .config()
      .then((c) => {
        setForm({
          host: c.host,
          port: c.port,
          user: c.user,
          uid: c.uid ?? "",
          description: c.description || "",
        });
        setMeta({
          hasSshPassword: c.hasSshPassword,
          hasSmbPassword: c.hasSmbPassword,
          apiPort: c.apiPort,
        });
      })
      .catch((err) => setError(String(err)));
  }, []);
  useEffect(load, [load]);

  async function onSave(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await api.saveConfig({
        host: form.host,
        port: Number(form.port),
        user: form.user,
        uid: form.uid === "" ? undefined : Number(form.uid),
        description: form.description,
      });
      setMessage("配置已写入 config/server.yaml");
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  }

  async function onTest() {
    setTesting(true);
    setError("");
    setIdentity("");
    try {
      const res = await api.testConnection();
      setIdentity(res.identity);
      setMessage(`SSH 连通（${res.durationMs} ms）`);
    } catch (err) {
      setError(String(err));
    } finally {
      setTesting(false);
    }
  }

  if (!form) {
    return (
      <PrimaryPageShell title="连接配置" className="ops-bay">
        {!error && (
          <p className="ops-host" role="status">
            正在加载连接配置…
          </p>
        )}
        {error && (
          <div className="ops-alert" role="alert">
            {error}{" "}
            <button type="button" className="ops-btn" onClick={load}>
              重试
            </button>
          </div>
        )}
      </PrimaryPageShell>
    );
  }

  return (
    <PrimaryPageShell title="连接配置" className="ops-bay">
      <div className="ops-config-layout">
        <form className="ops-board" onSubmit={onSave}>
          <div className="ops-board-chrome">
            <strong>编译主机连接</strong>
            <span className="ops-host">SSH / SMB 凭证在服务端保管</span>
          </div>
          <div className="ops-board-body">
            <div className="ops-config-grid">
              <label>
                Host
                <input
                  className="ops-field"
                  value={form.host}
                  onChange={(e) => setForm({ ...form, host: e.target.value })}
                  required
                />
              </label>
              <label>
                SSH 端口
                <input
                  className="ops-field"
                  type="number"
                  min={1}
                  max={65535}
                  value={form.port}
                  onChange={(e) =>
                    setForm({ ...form, port: Number(e.target.value) })
                  }
                  required
                />
              </label>
              <label>
                用户
                <input
                  className="ops-field"
                  value={form.user}
                  onChange={(e) => setForm({ ...form, user: e.target.value })}
                  required
                />
              </label>
              <label>
                UID
                <input
                  className="ops-field"
                  type="number"
                  value={form.uid}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      uid: e.target.value === "" ? "" : Number(e.target.value),
                    })
                  }
                />
              </label>
            </div>
            <div className="ops-config-full">
              <label>
                描述
                <input
                  className="ops-field"
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                />
              </label>
            </div>

            <div className="ops-secret-row">
              <span
                className={`ops-pill${meta?.hasSshPassword ? " is-on" : ""}`}
              >
                <i />
                SSH 密码 {meta?.hasSshPassword ? "已配置" : "未配置"}
              </span>
              <span
                className={`ops-pill${meta?.hasSmbPassword ? " is-on" : ""}`}
              >
                <i />
                SMB 密码 {meta?.hasSmbPassword ? "已配置" : "未配置"}
              </span>
              <span className="ops-pill">
                <i />
                API {meta?.apiPort ?? "—"}
              </span>
            </div>

            <div className="ops-config-actions">
              <button
                type="submit"
                className="ops-btn ops-btn-primary"
                disabled={saving}
              >
                {saving ? "保存中…" : "保存配置"}
              </button>
              <button
                type="button"
                className="ops-btn"
                onClick={() => void onTest()}
                disabled={testing}
              >
                {testing ? "测试中…" : "测试 SSH"}
              </button>
            </div>

            {message && (
              <div className="ops-ok" role="status">
                {message}
              </div>
            )}
            {error && (
              <div className="ops-alert" role="alert">
                {error}
              </div>
            )}
          </div>
        </form>

        <div className="ops-board">
          <div className="ops-board-chrome">
            <strong>连接身份</strong>
          </div>
          <pre className="ops-identity" tabIndex={0}>
            {identity || "测试 SSH 后，这里显示远程 identity。"}
          </pre>
        </div>
      </div>
    </PrimaryPageShell>
  );
}
