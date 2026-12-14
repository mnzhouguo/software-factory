import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, App, Button, Input, Modal, Select, Switch } from "antd";
import { PlusOutlined, ReloadOutlined, SearchOutlined, StopOutlined, FileTextOutlined } from "@ant-design/icons";
import { Link } from "react-router-dom";
import { PrimaryPageShell } from "@/components/PrimaryPageShell";
import { agentApi, type AgentRun, type DigitalEmployee, type WorkerInfo } from "../api";
import "./runs.css";

const statusLabels: Record<string, string> = { queued: "待分配", dispatched: "已下发", running: "执行中", succeeded: "已完成", failed: "失败", cancelled: "已请求取消", timed_out: "超时" };
const active = (s: string) => ["queued", "dispatched", "running"].includes(s);
const failed = (s: string) => ["failed", "timed_out"].includes(s);
function time(value?: string) { if (!value) return "—"; const d = new Date(value); return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("zh-CN", { hour12: false }); }
function Status({ status }: { status: string }) { return <span className={`run-status status-${status}`}><i />{statusLabels[status] || status}</span>; }

export default function RunsPage() {
  const { modal, message } = App.useApp();
  const [workers, setWorkers] = useState<WorkerInfo[]>([]);
  const [employees, setEmployees] = useState<DigitalEmployee[]>([]);
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [auto, setAuto] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [workerId, setWorkerId] = useState<string>();
  const [cwd, setCwd] = useState("");
  const [sending, setSending] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [detailTab, setDetailTab] = useState<"result" | "progress">("result");

  const refresh = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const [w, r, e] = await Promise.all([agentApi.workers(), agentApi.runs(), agentApi.employees()]);
      setWorkers(w.items); setRuns(r.items); setEmployees(e.items); setError("");
      setSelectedId(prev => prev && r.items.some(item => item.runId === prev) ? prev : r.items[0]?.runId || null);
    } catch (err) { setError(`无法更新任务：${String(err)}`); }
    finally { setLoading(false); if (manual) setRefreshing(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const hasActive = runs.some(r => active(r.status));
  useEffect(() => { if (!auto) return; const timer = window.setInterval(() => void refresh(), hasActive ? 2000 : 5000); return () => window.clearInterval(timer); }, [auto, hasActive, refresh]);
  const idle = workers.filter(w => w.online && !w.busy && w.capacity > 0);
  const agentName = useCallback((id: string | null) => {
    if (!id) return "未分配";
    const employee = employees.find(e => e.workerId === id);
    return employee ? `${employee.role} Agent` : workers.find(w => w.workerId === id)?.name || id;
  }, [employees, workers]);
  const visible = useMemo(() => runs.filter(r => {
    const match = filter === "all" || (filter === "active" ? active(r.status) : filter === "failed" ? failed(r.status) : r.status === filter);
    return match && `${r.prompt} ${r.runId} ${agentName(r.workerId)}`.toLowerCase().includes(query.trim().toLowerCase());
  }), [runs, filter, query, agentName]);
  const selected = runs.find(r => r.runId === selectedId) || null;
  const counts = { active: runs.filter(r => active(r.status)).length, succeeded: runs.filter(r => r.status === "succeeded").length, failed: runs.filter(r => failed(r.status)).length };
  async function send() {
    const text = prompt.trim(); if (!text || sending) return;
    setSending(true);
    try {
      const run = await agentApi.createRun({ prompt: text, workerId: workerId || undefined, cwd: cwd.trim() || undefined });
      setRuns(prev => [run, ...prev.filter(item => item.runId !== run.runId)]);
      setSelectedId(run.runId); setFilter("all"); setQuery(""); setDetailTab("progress");
      setOpen(false); setPrompt(""); setCwd(""); setWorkerId(undefined);
      if (run.status === "failed") message.error("任务未能下发，请查看任务详情"); else message.success("任务已提交");
      await refresh();
    } catch (err) { message.error(`下发失败：${String(err)}`); }
    finally { setSending(false); }
  }
  function cancel() {
    if (!selected || !active(selected.status)) return;
    modal.confirm({ title: "取消当前任务？", content: "取消请求将发送给执行服务，已执行的操作不会自动撤销。", okText: "确认取消", okButtonProps: { danger: true }, cancelText: "返回", onOk: async () => {
      setCancelling(true);
      try { await agentApi.cancelRun(selected.runId); await refresh(); message.success("已请求取消任务"); }
      catch (err) { message.error(`取消失败：${String(err)}`); }
      finally { setCancelling(false); }
    } });
  }
  return <PrimaryPageShell title="任务调度" className="page runs-page" fill>
    {error && <Alert className="runs-alert" type="error" showIcon message={error} action={<Button size="small" onClick={() => void refresh(true)}>重试</Button>} />}
    <div className="runs-workspace"><section className="run-list-panel" aria-label="任务列表"><div className="run-list-head"><div><h2>任务记录 <span>{runs.length}</span></h2><p>可用 {idle.length} · 进行中 {counts.active} · 完成 {counts.succeeded} · 失败 {counts.failed}</p></div><div className="runs-overview-actions"><label className="runs-auto"><Switch size="small" checked={auto} onChange={setAuto} aria-label="自动更新任务" />自动更新</label><Button icon={<ReloadOutlined />} loading={refreshing} onClick={() => void refresh(true)}>刷新</Button><Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>新建任务</Button></div></div><div className="run-filters"><Input prefix={<SearchOutlined />} aria-label="搜索任务" placeholder="搜索任务内容、Agent 或编号" value={query} onChange={e => setQuery(e.target.value)} allowClear /><Select aria-label="筛选任务状态" value={filter} onChange={setFilter} options={[{value:"all",label:"全部状态"},{value:"active",label:"进行中"},{value:"succeeded",label:"已完成"},{value:"failed",label:"失败 / 超时"},{value:"cancelled",label:"已请求取消"}]} /></div><div className="run-list" aria-busy={loading}>{visible.length ? visible.map(run => <button type="button" className={`run-row ${selectedId === run.runId ? "selected" : ""}`} key={run.runId} onClick={() => { setSelectedId(run.runId); setDetailTab("result"); }} aria-pressed={selectedId === run.runId}><div className="run-row-top"><Status status={run.status} /><time>{time(run.createdAt)}</time></div><strong>{run.prompt}</strong><div className="run-row-bottom"><span>{agentName(run.workerId)}</span><span>{run.runId.slice(0, 8)}</span></div></button>) : <div className="run-empty"><FileTextOutlined /><strong>{loading ? "正在加载任务" : runs.length ? "没有匹配的任务" : "还没有任务记录"}</strong><p>{runs.length ? "调整搜索词或状态筛选。" : "创建任务后，可以在这里跟踪执行进度。"}</p>{!loading && !runs.length && <Button onClick={() => setOpen(true)}>新建任务</Button>}</div>}</div><div className="run-list-foot">显示 {visible.length} 条，共 {runs.length} 条</div></section>
    <section className="run-detail" aria-label="任务详情">{selected ? <><div className="run-detail-head"><div><span className="run-detail-kicker">任务详情</span><h2>{selected.prompt}</h2></div><Status status={selected.status} /></div><div className="run-metadata"><div><span>执行 Agent</span><strong>{agentName(selected.workerId)}</strong></div><div><span>创建时间</span><strong>{time(selected.createdAt)}</strong></div><div><span>最近更新</span><strong>{time(selected.updatedAt)}</strong></div><div><span>任务编号</span><strong className="run-id">{selected.runId}</strong></div>{selected.cwd && <div><span>工作目录</span><strong className="run-id">{selected.cwd}</strong></div>}</div><div className="run-detail-actions">{active(selected.status) && <Button danger icon={<StopOutlined />} loading={cancelling} onClick={cancel}>取消任务</Button>}<Button onClick={() => { setPrompt(selected.prompt); setCwd(selected.cwd || ""); setWorkerId(undefined); setOpen(true); }}>再次创建</Button></div><div className="run-tabs" role="tablist" aria-label="任务内容"><button type="button" role="tab" aria-selected={detailTab === "result"} onClick={() => setDetailTab("result")}>执行结果</button><button type="button" role="tab" aria-selected={detailTab === "progress"} onClick={() => setDetailTab("progress")}>执行过程 <span>{selected.progress.length}</span></button></div><div className="run-detail-content">{detailTab === "result" ? <>{selected.error && <div className="run-error"><strong>{selected.status === "cancelled" ? "取消说明" : "错误信息"}</strong><pre>{selected.error}</pre></div>}{selected.output ? <pre className="run-output">{selected.output}</pre> : <div className="run-content-empty">{active(selected.status) ? "任务执行结束后，结果会显示在这里。" : selected.error ? "此任务没有返回结果。" : "暂无执行结果。"}</div>}</> : selected.progress.length ? <ol className="run-progress">{selected.progress.map((line,index) => <li key={index}><span>{String(index + 1).padStart(2,"0")}</span><pre>{line}</pre></li>)}</ol> : <div className="run-content-empty">暂时没有执行过程记录。</div>}</div></> : <div className="run-empty detail-empty"><FileTextOutlined /><strong>选择一条任务</strong><p>查看任务内容、执行过程和结果。</p></div>}</section></div>
    <Modal title="新建任务" open={open} onCancel={() => setOpen(false)} footer={null} destroyOnClose><div className="run-create"><p>任务会立即下发给在线且空闲的 Agent。</p>{idle.length === 0 && <Alert type="warning" showIcon message="当前没有可用的 Agent" description={<span>请到 <Link to="/agent/workers">Agent 集群</Link> 检查执行服务，空闲后再提交。</span>} />}<label htmlFor="run-prompt">任务内容 <span>*</span></label><Input.TextArea id="run-prompt" rows={5} maxLength={20000} showCount value={prompt} onChange={e => setPrompt(e.target.value)} placeholder="说明任务目标、必要背景和预期结果" /><label htmlFor="run-worker">执行 Agent</label><Select id="run-worker" aria-label="执行 Agent" value={workerId} onChange={setWorkerId} placeholder="自动选择空闲 Agent" allowClear options={idle.map(w=>({value:w.workerId,label:`${agentName(w.workerId)}（${w.workerId}）`}))} /><p className="run-create-help">默认自动分配；也可以指定一位当前空闲的 Agent。</p><label htmlFor="run-cwd">工作目录 <small>选填</small></label><Input id="run-cwd" value={cwd} onChange={e => setCwd(e.target.value)} maxLength={500} placeholder="留空使用执行服务的默认目录" /><p className="run-create-help">填写执行服务所在机器上的绝对路径。</p><div className="run-create-actions"><Button onClick={() => setOpen(false)}>取消</Button><Button type="primary" loading={sending} disabled={!prompt.trim() || idle.length === 0 || (!!workerId && !idle.some(w => w.workerId === workerId))} onClick={() => void send()}>立即下发</Button></div></div></Modal>
  </PrimaryPageShell>;
}
