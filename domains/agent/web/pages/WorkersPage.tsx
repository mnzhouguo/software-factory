import { useCallback, useEffect, useMemo, useState } from "react";
import { Drawer } from "antd";
import { PrimaryPageShell } from "@/components/PrimaryPageShell";
import EmployeeTeam from "./EmployeeTeam";
import "./workforce.css";
import { agentApi, type WorkerCliConfig, type WorkerInfo } from "../api";

const emptyForm = (): WorkerCliConfig => ({
  sandboxMode: "bypass",
  model: "",
  forceHttps: true,
  webSearch: "live",
  skipGitRepoCheck: true,
  ephemeral: true,
  ignoreUserConfig: false,
  httpsProxy: "",
  approvalPolicy: "never",
});

export default function WorkersPage() {
  const [workers, setWorkers] = useState<WorkerInfo[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [auto, setAuto] = useState(true);
  const [configOpen, setConfigOpen] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [form, setForm] = useState<WorkerCliConfig>(emptyForm);
  const [sandboxHints, setSandboxHints] = useState<
    Array<{ mode: WorkerCliConfig["sandboxMode"]; hint: string }>
  >([]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [res, meta] = await Promise.all([
        agentApi.workers(),
        agentApi.cliConfigMeta(),
      ]);
      setWorkers(res.items);
      setSandboxHints(meta.sandboxModes);
      setSelectedId((prev) => {
        if (prev && res.items.some((w) => w.workerId === prev)) return prev;
        return res.items[0]?.workerId || "";
      });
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
    const id = window.setInterval(() => void refresh(), 3_000);
    return () => window.clearInterval(id);
  }, [auto, refresh]);

  const selected = useMemo(
    () => workers.find((w) => w.workerId === selectedId) || null,
    [workers, selectedId],
  );

  useEffect(() => {
    if (!selected) {
      setForm(emptyForm());
      return;
    }
    const src =
      selected.cliConfigDesired || selected.cliConfigApplied || emptyForm();
    setForm({
      sandboxMode: src.sandboxMode || "bypass",
      model: src.model || "",
      forceHttps: src.forceHttps ?? true,
      webSearch: src.webSearch || "live",
      skipGitRepoCheck: src.skipGitRepoCheck ?? true,
      ephemeral: src.ephemeral ?? true,
      ignoreUserConfig: src.ignoreUserConfig ?? false,
      httpsProxy: src.httpsProxy || "",
      approvalPolicy: src.approvalPolicy || "never",
    });
  }, [
    selected?.workerId,
    JSON.stringify(selected?.cliConfigDesired),
    JSON.stringify(selected?.cliConfigApplied),
  ]);

  const currentHint =
    sandboxHints.find((h) => h.mode === form.sandboxMode)?.hint ||
    (form.sandboxMode === "read-only"
      ? "只读分析：默认不改代码、命令受限"
      : "");

  async function saveAndSync() {
    if (!selected) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await agentApi.putWorkerCliConfig(selected.workerId, {
        ...form,
        model: form.model?.trim() || undefined,
        httpsProxy: form.httpsProxy?.trim() || undefined,
        sync: true,
      });
      setNotice(
        res.pushed
          ? `已保存并下发到远端：sandbox=${res.desired.sandboxMode}`
          : `已保存期望配置，但 Worker 当前离线，上线后会自动同步`,
      );
      await refresh();
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  }

  async function syncOnly() {
    if (!selected) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await agentApi.syncWorkerCliConfig(selected.workerId);
      setNotice("已重新推送 CLI 配置到远端");
      await refresh();
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  }

  async function saveGlobal() {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await agentApi.putGlobalCliConfig({
        ...form,
        model: form.model?.trim() || undefined,
        httpsProxy: form.httpsProxy?.trim() || undefined,
        sync: true,
      });
      setNotice(
        `已更新全局默认并推送：${res.push?.sent.join(", ") || "无在线 Worker"}`,
      );
      await refresh();
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <PrimaryPageShell
      title="Agent 集群"
      className="digital-twin-page"
      fill
    >
      {error && (
        <div className="banner error" role="alert">
          {error}
        </div>
      )}
      {notice && <div className="banner">{notice}</div>}

      <EmployeeTeam
        workers={workers}
        loading={loading}
        autoRefresh={auto}
        onAutoRefreshChange={setAuto}
        onRefresh={() => void refresh()}
        onConfigure={(id) => {
          setSelectedId(id);
          setConfigOpen(true);
        }}
      />
      <Drawer
        className="workforce-config"
        title="Agent · 执行配置"
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        width={760}
      >
        <div tabIndex={0} className="panel" style={{ marginTop: 16 }}>
          <h2 style={{ marginTop: 0 }}>Codex CLI 配置</h2>
          <p className="muted" style={{ marginBottom: 12 }}>
            保存后经 TCP <code>configure</code> 下发；远端 Worker 应用于后续{" "}
            <code>codex exec</code>。只读分析（read-only）默认不会改代码。
          </p>
          {!selected ? (
            <p className="muted">请先选择一位已连接的Agent。</p>
          ) : (
            <>
              <p className="muted" style={{ marginBottom: 12 }}>
                当前：<code>{selected.workerId}</code>
                {selected.cliConfigSynced
                  ? " · 已与远端一致"
                  : " · 期望配置可能尚未被 ACK"}
              </p>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: 12,
                }}
              >
                <label>
                  <div className="muted">沙箱模式 sandboxMode</div>
                  <select
                    value={form.sandboxMode}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        sandboxMode: e.target
                          .value as WorkerCliConfig["sandboxMode"],
                      }))
                    }
                    style={{ width: "100%", marginTop: 4 }}
                  >
                    {(
                      [
                        "read-only",
                        "workspace-write",
                        "danger-full-access",
                        "approve-for-me",
                        "bypass",
                      ] as const
                    ).map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <div className="muted">Web 搜索 webSearch</div>
                  <select
                    value={form.webSearch || "live"}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        webSearch: e.target
                          .value as WorkerCliConfig["webSearch"],
                      }))
                    }
                    style={{ width: "100%", marginTop: 4 }}
                  >
                    {(["cached", "live", "indexed", "disabled"] as const).map(
                      (m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                <label>
                  <div className="muted">审批 approvalPolicy（仅 -s 模式）</div>
                  <select
                    value={form.approvalPolicy || "never"}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        approvalPolicy: e.target.value as
                          "on-request" | "never",
                      }))
                    }
                    style={{ width: "100%", marginTop: 4 }}
                  >
                    <option value="never">never</option>
                    <option value="on-request">on-request</option>
                  </select>
                </label>
                <label>
                  <div className="muted">模型 model（可空）</div>
                  <input
                    value={form.model || ""}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, model: e.target.value }))
                    }
                    placeholder="例如 gpt-5.6-luna"
                    style={{ width: "100%", marginTop: 4 }}
                  />
                </label>
                <label>
                  <div className="muted">HTTPS_PROXY（可空=远端自检）</div>
                  <input
                    value={form.httpsProxy || ""}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, httpsProxy: e.target.value }))
                    }
                    placeholder="http://127.0.0.1:21691"
                    style={{ width: "100%", marginTop: 4 }}
                  />
                </label>
              </div>

              <p className="muted" style={{ marginTop: 10 }}>
                {currentHint}
              </p>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 16,
                  marginTop: 8,
                }}
              >
                {(
                  [
                    ["forceHttps", "强制 HTTPS（关 WSS）"],
                    ["skipGitRepoCheck", "跳过 Git 仓库检查"],
                    ["ephemeral", "ephemeral 不落 session"],
                    ["ignoreUserConfig", "忽略用户 config.toml"],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="check">
                    <input
                      type="checkbox"
                      checked={Boolean(form[key])}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, [key]: e.target.checked }))
                      }
                    />
                    {label}
                  </label>
                ))}
              </div>

              <div className="actions" style={{ marginTop: 16 }}>
                <button
                  type="button"
                  onClick={() => void saveAndSync()}
                  disabled={saving || !selected.online}
                >
                  {saving ? "同步中…" : "保存并同步到此Agent"}
                </button>
                <button
                  type="button"
                  onClick={() => void syncOnly()}
                  disabled={saving || !selected.online}
                >
                  仅重新推送
                </button>
                <button
                  type="button"
                  onClick={() => void saveGlobal()}
                  disabled={saving}
                >
                  设为全局默认并推送全部在线
                </button>
              </div>

              {selected.cliConfigApplied && (
                <pre
                  tabIndex={0}
                  className="mono"
                  style={{
                    marginTop: 16,
                    padding: 12,
                    background: "#fafafa",
                    borderRadius: 8,
                    overflow: "auto",
                    fontSize: 12,
                  }}
                >
                  {JSON.stringify(
                    {
                      desired: selected.cliConfigDesired,
                      applied: selected.cliConfigApplied,
                    },
                    null,
                    2,
                  )}
                </pre>
              )}
            </>
          )}
        </div>
      </Drawer>
    </PrimaryPageShell>
  );
}
