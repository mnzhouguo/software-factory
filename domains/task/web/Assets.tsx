import { Modal } from "antd";
import { team, device, time as projectDate, type Asset, type Source } from "./work";
import { FileTypeIcon } from "./assets/MarkdownFileIcon";
import { AssetDocument, assetName, assetSize, type Draft } from "./assets/AssetDocument";
import { assetLimit, readDataUrl } from "./assets/assetFiles";
import "./assets/assets.css";
import "./assets/cloud.css";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ChevronDown,
  ChevronRight,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  Files,
  RefreshCw,
  Search,
  Upload,
  X,
} from "lucide-react";
export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const accept = ".md,.markdown,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.pdf";

type Action = "folder" | "file" | "upload";

type Props = {
  items?: Asset[];
  project: string;
  source: Source;
  title: string;
  owner: boolean;
  refresh: () => void;
};
export default function Assets({ items: assets = [], project, title, source, owner, refresh }: Props) {
  const drafts = useRef(new Map<string, Draft>()).current;
  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      if (drafts.size) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [drafts]);
  function request(op: string, values: object) {
    type Result = { id: string; version: number; data?: string };
    const args = { project, ...values };
    return source === "team" ? team<Result>({ op, ...args }) : device<Result>(op, args);
  }
  const [selected, select] = useState(() => assets.find((a) => a.kind === "file")?.id ?? "");
  const [editing, setEditing] = useState(false);
  const [opened, expand] = useState<Set<string>>(
    () => new Set(assets.filter((a) => a.kind === "folder").map((a) => a.id)),
  );
  const [query, search] = useState("");
  const [action, setAction] = useState<Action>();
  const [uploads, setUploads] = useState<File[]>([]);
  const [issue, fail] = useState("");
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const current = assets.find((a) => a.id === selected);
  const parent = current?.kind === "folder" ? current.id : (current?.parent ?? "");
  const folder = assets.find((a) => a.id === parent);
  const term = query.trim().toLowerCase();
  const matches = assets.filter((a) => a.name.toLowerCase().includes(term));
  const files = assets.filter((a) => a.kind === "file");
  const names = new Set<string>();
  const duplicates = new Set<string>();
  const children = new Map<string, Asset[]>();
  for (const a of assets) {
    if (names.has(a.name)) duplicates.add(a.name);
    names.add(a.name);
    const dir = a.parent || "";
    if (!children.has(dir)) children.set(dir, []);
    children.get(dir)!.push(a);
  }
  const contents = children.get(parent) ?? [];
  function choose(a: Asset) {
    if (a.kind === "folder") {
      const next = new Set(opened);
      if (next.has(a.id) && !term) next.delete(a.id);
      else next.add(a.id);
      expand(next);
    }
    if (term) {
      search("");
      const next = new Set(opened);
      let ancestor = a.kind === "folder" ? a.id : a.parent;
      while (ancestor && !next.has(ancestor)) {
        next.add(ancestor);
        ancestor = assets.find((item) => item.id === ancestor)?.parent;
      }
      expand(next);
    }
    select(a.id);
    if (selected !== a.id) setEditing(false);
  }
  function open(action: Action, list: File[] = []) {
    fail("");
    setAction(action);
    setUploads(list);
  }
  function close() {
    setAction(undefined);
    setUploads([]);
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !owner) return;
    fail("");
    setBusy(true);
    try {
      const create = (fields: Record<string, unknown>) => request("asset_create", { parent, ...fields });
      let id = "";
      if (action === "upload") {
        for (const file of uploads) {
          if (!accept.split(",").some((ext) => file.name.toLowerCase().endsWith(ext)))
            throw Error("不支持的文件格式：" + file.name);
          if (file.size > assetLimit) throw Error(file.name + " 超过 10 MB");
        }
        for (const file of uploads) {
          const result = await create({
            kind: "file",
            name: file.name,
            data: (await readDataUrl(file)).split(",")[1],
            confirm: true,
          });
          if (!id) id = result.id;
          setUploads((rest) => rest.slice(1));
        }
      } else {
        let name = field.current!.value.trim();
        if (!name) throw Error("请输入名称");
        if (action === "file" && !/\.(md|markdown)$/i.test(name)) name += ".md";
        id = (await create({ kind: action, name })).id;
      }
      expand(new Set([...opened, parent, id]));
      search("");
      select(id);
      setEditing(action === "file");
      close();
    } catch (error) {
      fail(String(error));
    } finally {
      refresh();
      setBusy(false);
    }
  }
  function row(a: Asset, depth: number) {
    const dir = a.kind === "folder";
    const expanded = opened.has(a.id);
    const Icon = expanded ? FolderOpen : Folder;
    const Toggle = expanded ? ChevronDown : ChevronRight;
    const name = assetName(a);
    return (
      <li key={a.id}>
        <button
          type="button"
          className="asset-item"
          style={{ paddingLeft: 10 + Math.min(depth, 7) * 14 }}
          aria-current={selected === a.id ? "true" : undefined}
          aria-expanded={dir && !term ? expanded : undefined}
          onClick={() => choose(a)}
          title={name + " · " + projectDate(a.updatedAt)}
        >
          {dir ? (
            <>
              <Toggle size={13} />
              <Icon className="asset-folder" size={18} />
            </>
          ) : (
            <>
              <span className="asset-indent" />
              <FileTypeIcon path={name} size={19} />
            </>
          )}
          <span className="asset-label">
            <span>{a.name}</span>
            {duplicates.has(a.name) && <time>{projectDate(a.updatedAt)}</time>}
          </span>
        </button>
        {!term && dir && expanded && tree(a.id, depth + 1)}
      </li>
    );
  }
  function tree(id: string, depth: number): React.ReactNode {
    const items = (children.get(id) ?? []).sort(
      (a, b) =>
        Number(b.kind === "folder") - Number(a.kind === "folder") ||
        a.name.localeCompare(b.name, "zh-CN", { numeric: true }),
    );
    return items.length ? <ul>{items.map((a) => row(a, depth))}</ul> : null;
  }
  const heading =
    action === "folder" ? "新建文件夹" : action === "file" ? "新建 Markdown 文档" : "上传到项目";
  return (
    <div className="asset-space">
      <aside className="asset-nav" aria-label="项目文件">
        <header>
          <h2>项目文件</h2>
          <span>{files.length}</span>
          <button
            className="project-btn icon-only"
            title="刷新文件"
            aria-label="刷新文件"
            onClick={() => void refresh()}
          >
            <RefreshCw size={15} />
          </button>
        </header>
        {owner && (
          <div className="asset-tools">
            <button className="project-btn primary" onClick={() => open("file")}>
              <FilePlus2 size={16} />
              新建文档
            </button>
            <button
              className="project-btn"
              title="新建文件夹"
              aria-label="新建文件夹"
              onClick={() => open("folder")}
            >
              <FolderPlus size={17} />
            </button>
            <button
              className="project-btn"
              title="上传文件"
              aria-label="上传文件"
              onClick={() => picker.current?.click()}
            >
              <Upload size={16} />
            </button>
            <input
              type="file"
              hidden
              multiple
              accept={accept}
              ref={picker}
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (files.length) open("upload", files);
              }}
            />
          </div>
        )}
        <div className="project-search">
          <Search size={15} />
          <input
            placeholder="搜索文件和文件夹"
            aria-label="搜索文件和文件夹"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {query && (
            <button aria-label="清除搜索" onClick={() => search("")}>
              <X size={14} />
            </button>
          )}
        </div>
        <div className="asset-tree">
          {term ? (
            <ul>{matches.map((a) => row(a, 0))}</ul>
          ) : (
            <>
              <button
                className="asset-item root"
                aria-current={!current ? "true" : undefined}
                onClick={() => select("")}
              >
                <Files size={16} />
                全部文件
              </button>
              {tree("", 0)}
            </>
          )}
          {!matches.length && <p>{term ? "没有匹配的文件" : "还没有项目文件"}</p>}
        </div>
        <footer>{owner ? "可编辑" : "只读"}</footer>
      </aside>
      {current?.kind === "file" ? (
        <AssetDocument
          key={current.id}
          asset={current}
          drafts={drafts}
          request={request}
          refresh={refresh}
          project={project}
          owner={owner}
          initialEdit={editing}
        />
      ) : (
        <div className="asset-folder-view">
          <h2>
            <FolderOpen size={20} />
            {folder?.name || "全部文件"}
          </h2>
          {contents.length ? (
            contents.map((a) => (
              <button className="asset-list-row" key={a.id} onClick={() => choose(a)}>
                {a.kind === "folder" ? (
                  <Folder className="asset-folder" size={20} />
                ) : (
                  <FileTypeIcon path={assetName(a)} size={21} />
                )}
                <span>{a.name}</span>
                <small>{a.kind === "file" && a.size ? assetSize(a.size) : "—"}</small>
                <time>{projectDate(a.updatedAt)}</time>
              </button>
            ))
          ) : (
            <div className="project-empty">
              <FolderOpen size={32} />
              <strong>文件夹为空</strong>
              {owner && <p>新建 Markdown 文档，或上传 PDF、Word、Excel、PPT 文件。</p>}
            </div>
          )}
        </div>
      )}
      {action && (
        <Modal
          open
          title={heading}
          className="asset-dialog"
          footer={null}
          closable={!busy}
          maskClosable={!busy}
          keyboard={!busy}
          onCancel={close}
        >
          <form className="ui-form" onSubmit={submit}>
            <small>
              保存到　{title} / {folder?.name || "全部文件"}
            </small>
            {action === "upload" ? (
              <>
                <ul>
                  {uploads.map((f, i) => (
                    <li key={i}>
                      <FileTypeIcon path={f.name} size={19} />
                      <span>{f.name}</span>
                      <small>{assetSize(f.size)}</small>
                    </li>
                  ))}
                </ul>
                <p>
                  确认后将上传到云端，项目成员均可查看和下载。支持
                  Markdown、PDF、Word、Excel、PPT，单个文件不超过 10 MB。
                </p>
              </>
            ) : (
              <label>
                {action === "file" ? "文档名称" : "文件夹名称"}
                <input
                  required
                  disabled={busy}
                  ref={field}
                  maxLength={action === "file" ? 117 : 120}
                  placeholder={action === "file" ? "输入名称，自动添加 .md" : "输入文件夹名称"}
                />
              </label>
            )}
            {issue && <p role="alert">{issue}</p>}
            <footer>
              <button type="button" disabled={busy} onClick={() => close()}>
                取消
              </button>
              <button className="ink-btn" disabled={busy}>
                {busy
                  ? action === "upload"
                    ? "上传中 · 剩余 " + uploads.length + " 份"
                    : "正在保存…"
                  : action === "upload"
                    ? "确认上传"
                    : "创建"}
              </button>
            </footer>
          </form>
        </Modal>
      )}
    </div>
  );
}
