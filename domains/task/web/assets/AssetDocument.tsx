import { useEffect, useState, lazy, Suspense } from "react";
import { Download, Save, FileQuestion, RefreshCw } from "lucide-react";
import { time as projectDate, type Asset } from "../work";
import { FileTypeIcon } from "./MarkdownFileIcon";
import { BinaryContent } from "./BinaryContent";
const AssetMarkdown = lazy(() => import("./AssetMarkdown"));
export function assetName(a: Asset) {
  return a.mime === "text/markdown" && !/\.(md|markdown)$/i.test(a.name) ? a.name + ".md" : a.name;
}
export function assetSize(size: number) {
  if (size < 1024) return size + " B";
  if (size < 1048576) return (size / 1024).toFixed(1) + " KB";
  return (size / 1048576).toFixed(1) + " MB";
}

type Loaded = { bytes: Uint8Array; version: number; text: string };
export type Draft = { text: string; version: number };
export function AssetDocument({
  asset,
  project,
  owner,
  initialEdit,
  drafts,
  request,
  refresh: sync,
}: {
  asset: Asset;
  project: string;
  owner: boolean;
  initialEdit: boolean;
  drafts: Map<string, Draft>;
  request: (op: string, values: object) => Promise<{ version: number; data?: string }>;
  refresh: () => void;
}) {
  const name = assetName(asset);
  const kind = name.split(".").pop()?.toLowerCase();
  const md = kind === "markdown" || kind === "md";
  const key = asset.id;
  function updateDraft(id: string, value?: Draft) {
    if (value) drafts.set(id, value);
    else drafts.delete(id);
  }
  const [file, setFile] = useState<Loaded>();
  const [draft, setDraft] = useState(drafts.get(key));
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const [retry, reload] = useState(0);
  const dirty = !!draft && owner;
  const text = dirty ? draft.text : (file?.text ?? "");
  const conflict = dirty && file && draft.version !== file.version;
  useEffect(() => {
    let active = true;
    fail("");
    setFile(undefined);
    void (async () => {
      try {
        const result = await request("asset_read", { id: asset.id });
        if (!active) return;
        if (!result.version || typeof result.data !== "string")
          throw Error("原件尚未共享，请在原设备确认共享。");
        const bytes = Uint8Array.from(atob(result.data), (c) => c.charCodeAt(0));
        setFile({ bytes, version: result.version, text: md ? new TextDecoder().decode(bytes) : "" });
      } catch (e) {
        if (active) fail(String(e));
      }
    })();
    return () => {
      active = false;
    };
  }, [project, asset.id, md, retry]);
  const newer = file && (asset.version ?? 0) > file.version;
  function change(value: string) {
    if (!file) return;
    const next = value === file.text ? undefined : { text: value, version: draft?.version ?? file.version };
    updateDraft(key, next);
    setDraft(next);
  }
  async function save() {
    if (!file || busy || !dirty || conflict || newer) return;
    setBusy(true);
    fail("");
    try {
      const result = await request("asset_save", {
        id: asset.id,

        text,
        version: file.version,
        confirm: true,
      });
      if (drafts.get(key) === draft) updateDraft(key);
      setDraft(undefined);
      setFile({ bytes: new TextEncoder().encode(text), text, version: result.version });
      sync();
    } catch (e) {
      fail(String(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (md && owner && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!document.querySelector(".asset-dialog")) void save();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });
  function download() {
    if (!file) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([md ? text : file.bytes.slice()]));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  function refresh() {
    if (dirty && !window.confirm("重新加载会丢失当前未保存的修改，继续吗？")) return;
    updateDraft(key);
    setDraft(undefined);
    reload((n) => n + 1);
  }
  const issue =
    conflict || newer
      ? dirty
        ? "项目中的文件已更新。请下载保留草稿后重新加载。"
        : "项目中的文件已更新，请重新加载。"
      : error;
  return (
    <div className="asset-document">
      <header>
        <FileTypeIcon path={name} size={25} />
        <div className="asset-title">
          <strong title={name}>{name}</strong>
          <small>
            {projectDate(asset.updatedAt)}
            {file && " · v" + file.version + " · " + assetSize(file.bytes.length)}
            {dirty ? " · 未保存" : !md || !owner ? " · 只读" : ""}
          </small>
        </div>
        {md && owner && file && (
          <button
            className="project-btn primary"
            title="保存到项目 (Ctrl+S)"
            onClick={save}
            disabled={!dirty || busy || !!conflict || !!newer}
          >
            <Save size={15} />
            {busy ? "保存中…" : "保存"}
          </button>
        )}
        {file && (
          <button className="project-btn icon-only" title="下载文件" aria-label="下载文件" onClick={download}>
            <Download size={17} />
          </button>
        )}
      </header>
      {issue && (
        <div role="alert" className="asset-alert">
          <FileQuestion size={18} />
          {issue}
          <button className="project-btn" onClick={refresh}>
            <RefreshCw size={14} />
            重新加载
          </button>
        </div>
      )}
      <div className="asset-canvas">
        {!file ? (
          !issue && (
            <div className="preview-status" role="status">
              正在读取文件…
            </div>
          )
        ) : md ? (
          <Suspense fallback={<div className="preview-status">正在加载文档…</div>}>
            <div className="asset-writing" inert={busy}>
              <AssetMarkdown text={text} editable={owner} onChange={change} autoFocus={initialEdit} />
            </div>
          </Suspense>
        ) : (
          <BinaryContent path={name} data={file.bytes} />
        )}
      </div>
    </div>
  );
}
