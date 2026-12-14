import {
  AppstoreOutlined,
  DeleteOutlined,
  EditOutlined,
  FolderOpenOutlined,
  PlusOutlined,
  UnorderedListOutlined,
} from "@ant-design/icons";
import { Input, Popconfirm, Tree, Typography, message } from "antd";
import type { InputRef } from "antd/es/input";
import type { DataNode } from "antd/es/tree";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Key,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { requirementsApi, type Requirement } from "../api/requirements";
import {
  getModuleMeta,
  type RequirementModule,
} from "../domain/requirementModules";

type Props = {
  modules: RequirementModule[];
  items: Requirement[];
  selectedKeys: string[];
  expandedKeys: Key[];
  onSelect: (keys: string[]) => void;
  onExpand: (keys: Key[]) => void;
  onChanged: () => Promise<unknown>;
};

type DraftNode = {
  domainKey: string;
  domain: string;
};

function moduleKeyOf(row: Pick<Requirement, "module_key"> | { module_key?: string }) {
  return row.module_key || "uncategorized";
}

function suggestKey(name: string): string {
  const ascii = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
  return ascii || `mod_${Date.now().toString(36)}`;
}

function formatCount(count: number) {
  return count > 0 ? <span className="tc-req-tree-count">{count}</span> : null;
}

function stopRowSelect(e: MouseEvent | KeyboardEvent) {
  e.stopPropagation();
}

export default function ModuleTreePanel({
  modules,
  items,
  selectedKeys,
  expandedKeys,
  onSelect,
  onExpand,
  onChanged,
}: Props) {
  const [draft, setDraft] = useState<DraftNode | null>(null);
  const [draftName, setDraftName] = useState("");
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [busy, setBusy] = useState(false);
  const draftInputRef = useRef<InputRef>(null);
  const editInputRef = useRef<InputRef>(null);
  const skipBlurRef = useRef(false);

  useEffect(() => {
    if (draft) {
      window.setTimeout(() => draftInputRef.current?.focus(), 0);
    }
  }, [draft]);

  useEffect(() => {
    if (editingKey) {
      window.setTimeout(() => {
        editInputRef.current?.focus();
        editInputRef.current?.select();
      }, 0);
    }
  }, [editingKey]);

  const startDraft = useCallback(
    (domainKey?: string) => {
      setEditingKey(null);
      const hit =
        modules.find((m) => m.domainKey === domainKey) ||
        modules.find((m) => m.domainKey === "other") ||
        modules[0];
      setDraft({
        domainKey: hit?.domainKey || "other",
        domain: hit?.domain || "其他",
      });
      setDraftName("");
      if (hit) {
        onExpand(
          Array.from(new Set([...expandedKeys, `domain:${hit.domainKey}`])),
        );
      }
    },
    [modules, expandedKeys, onExpand],
  );

  const cancelDraft = useCallback(() => {
    setDraft(null);
    setDraftName("");
  }, []);

  const commitDraft = useCallback(async () => {
    if (!draft || busy) return;
    const name = draftName.trim();
    if (!name) {
      cancelDraft();
      return;
    }
    setBusy(true);
    try {
      const key = suggestKey(name);
      const res = await requirementsApi.createModule({
        key,
        name,
        domain: draft.domain,
        domainKey: draft.domainKey,
        description: "",
      });
      message.success("已新增模块");
      cancelDraft();
      await onChanged();
      onSelect([`module:${res.item.key}`]);
      onExpand(
        Array.from(
          new Set([
            ...expandedKeys,
            `domain:${res.item.domainKey}`,
            `module:${res.item.key}`,
          ]),
        ),
      );
    } catch (err) {
      message.error(String(err));
    } finally {
      setBusy(false);
    }
  }, [
    draft,
    draftName,
    busy,
    cancelDraft,
    onChanged,
    onSelect,
    onExpand,
    expandedKeys,
  ]);

  const startEdit = useCallback((mod: RequirementModule) => {
    setDraft(null);
    setEditingKey(mod.key);
    setEditName(mod.name);
  }, []);

  const cancelEdit = useCallback(() => {
    setEditingKey(null);
    setEditName("");
  }, []);

  const commitEdit = useCallback(async () => {
    if (!editingKey || busy) return;
    const name = editName.trim();
    if (!name) {
      message.error("名称不能为空");
      return;
    }
    const current = modules.find((m) => m.key === editingKey);
    if (current && current.name === name) {
      cancelEdit();
      return;
    }
    setBusy(true);
    try {
      await requirementsApi.updateModule(editingKey, { name });
      message.success("已保存");
      cancelEdit();
      await onChanged();
    } catch (err) {
      message.error(String(err));
    } finally {
      setBusy(false);
    }
  }, [editingKey, editName, busy, modules, cancelEdit, onChanged]);

  const removeModule = useCallback(
    async (mod: RequirementModule) => {
      if (busy) return;
      setBusy(true);
      try {
        await requirementsApi.deleteModule(mod.key);
        message.success("已删除模块");
        if (editingKey === mod.key) cancelEdit();
        await onChanged();
        if (selectedKeys[0] === `module:${mod.key}`) onSelect([]);
      } catch (err) {
        message.error(String(err));
      } finally {
        setBusy(false);
      }
    },
    [busy, editingKey, cancelEdit, onChanged, selectedKeys, onSelect],
  );

  const onDraftKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    stopRowSelect(e);
    if (e.key === "Enter") {
      e.preventDefault();
      void commitDraft();
    } else if (e.key === "Escape") {
      e.preventDefault();
      skipBlurRef.current = true;
      cancelDraft();
    }
  };

  const onEditKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    stopRowSelect(e);
    if (e.key === "Enter") {
      e.preventDefault();
      void commitEdit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      skipBlurRef.current = true;
      cancelEdit();
    }
  };

  const onDraftBlur = () => {
    if (skipBlurRef.current) {
      skipBlurRef.current = false;
      return;
    }
    void commitDraft();
  };

  const onEditBlur = () => {
    if (skipBlurRef.current) {
      skipBlurRef.current = false;
      return;
    }
    void commitEdit();
  };

  const treeData = useMemo(() => {
    const domains: Array<{
      domainKey: string;
      domain: string;
      modules: RequirementModule[];
    }> = [];
    const seen = new Set<string>();
    for (const m of modules) {
      if (seen.has(m.domainKey)) {
        domains.find((d) => d.domainKey === m.domainKey)?.modules.push(m);
        continue;
      }
      seen.add(m.domainKey);
      domains.push({
        domainKey: m.domainKey,
        domain: m.domain,
        modules: [m],
      });
    }

    if (draft && !seen.has(draft.domainKey)) {
      domains.push({
        domainKey: draft.domainKey,
        domain: draft.domain,
        modules: [],
      });
    }

    const domainNodes: DataNode[] = domains.map((domain) => {
      const domainRows = items.filter((row) => {
        const meta = getModuleMeta(modules, moduleKeyOf(row));
        return meta.domainKey === domain.domainKey;
      });

      const children: DataNode[] = domain.modules.map((mod) => {
        const count = items.filter((row) => moduleKeyOf(row) === mod.key).length;
        const editing = editingKey === mod.key;
        return {
          key: `module:${mod.key}`,
          className: "tc-req-tree-module",
          icon: <FolderOpenOutlined />,
          isLeaf: true,
          title: (
            <span
              className={`tc-req-tree-label tc-req-tree-label-module${
                editing ? " is-editing" : ""
              }`}
            >
              {editing ? (
                <Input
                  ref={editInputRef}
                  size="small"
                  className="tc-req-tree-inline-input"
                  value={editName}
                  disabled={busy}
                  aria-label="修改模块名称"
                  onClick={stopRowSelect}
                  onChange={(e) => setEditName(e.target.value)}
                  onBlur={onEditBlur}
                  onKeyDown={onEditKeyDown}
                />
              ) : (
                <>
                  <span className="tc-req-tree-name">{mod.name}</span>
                  {formatCount(count)}
                  <span className="tc-req-tree-actions">
                    <button
                      type="button"
                      className="tc-req-tree-action"
                      aria-label={`修改${mod.name}`}
                      title="修改"
                      disabled={busy}
                      onClick={(e) => {
                        stopRowSelect(e);
                        startEdit(mod);
                      }}
                    >
                      <EditOutlined />
                    </button>
                    {mod.key !== "uncategorized" ? (
                      <Popconfirm
                        title="删除此模块？"
                        description="其下需求将归入「未分类」。"
                        okText="删除"
                        cancelText="取消"
                        okButtonProps={{ danger: true }}
                        onConfirm={() => void removeModule(mod)}
                      >
                        <button
                          type="button"
                          className="tc-req-tree-action is-danger"
                          aria-label={`删除${mod.name}`}
                          title="删除"
                          disabled={busy}
                          onClick={stopRowSelect}
                        >
                          <DeleteOutlined />
                        </button>
                      </Popconfirm>
                    ) : null}
                  </span>
                </>
              )}
            </span>
          ),
        };
      });

      if (draft && draft.domainKey === domain.domainKey) {
        children.push({
          key: `draft:${domain.domainKey}`,
          className: "tc-req-tree-module is-draft",
          icon: <FolderOpenOutlined />,
          isLeaf: true,
          selectable: false,
          title: (
            <span className="tc-req-tree-label tc-req-tree-label-module is-editing">
              <Input
                ref={draftInputRef}
                size="small"
                className="tc-req-tree-inline-input"
                value={draftName}
                disabled={busy}
                placeholder="输入名称，回车保存"
                aria-label="新模块名称"
                onClick={stopRowSelect}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={onDraftBlur}
                onKeyDown={onDraftKeyDown}
              />
            </span>
          ),
        });
      }

      return {
        key: `domain:${domain.domainKey}`,
        className: "tc-req-tree-domain",
        icon: <AppstoreOutlined />,
        title: (
          <span className="tc-req-tree-label tc-req-tree-label-domain">
            <span className="tc-req-tree-name">{domain.domain}</span>
            {formatCount(domainRows.length)}
            <span className="tc-req-tree-actions">
              <button
                type="button"
                className="tc-req-tree-action"
                aria-label={`在${domain.domain}下新增模块`}
                title="新增"
                disabled={busy || !!draft}
                onClick={(e) => {
                  stopRowSelect(e);
                  startDraft(domain.domainKey);
                }}
              >
                <PlusOutlined />
              </button>
            </span>
          </span>
        ),
        children,
      } satisfies DataNode;
    });

    const allNode: DataNode = {
      key: "all",
      className: "tc-req-tree-all",
      icon: <UnorderedListOutlined />,
      isLeaf: true,
      title: (
        <span className="tc-req-tree-label tc-req-tree-label-domain">
          <span className="tc-req-tree-name">全部</span>
          {formatCount(items.length)}
        </span>
      ),
    };

    return [allNode, ...domainNodes];
  }, [
    modules,
    items,
    draft,
    draftName,
    editingKey,
    editName,
    busy,
    startDraft,
    startEdit,
    removeModule,
    commitDraft,
    commitEdit,
  ]);

  const treeSelectedKeys =
    selectedKeys.length === 0 || selectedKeys[0] === "all"
      ? ["all"]
      : selectedKeys;

  return (
    <aside className="tc-req-tree-panel">
      <div className="tc-req-tree-head">
        <Typography.Text strong>功能模块</Typography.Text>
        <div className="tc-req-tree-head-actions">
          <button
            type="button"
            className="tc-req-tree-action"
            aria-label="新增功能模块"
            title="新增"
            disabled={busy || !!draft}
            onClick={() => startDraft()}
          >
            <PlusOutlined />
          </button>
        </div>
      </div>
      <div className="tc-req-tree-scroll">
        <Tree
          className="tc-req-tree"
          showIcon
          blockNode
          treeData={treeData}
          selectedKeys={treeSelectedKeys}
          expandedKeys={expandedKeys}
          onExpand={(keys) => onExpand(keys)}
          onSelect={(keys) => {
            if (!keys.length) {
              onSelect([]);
              return;
            }
            const key = String(keys[0]);
            if (key.startsWith("draft:")) return;
            if (key === "all") {
              onSelect([]);
              return;
            }
            onSelect([key]);
          }}
        />
      </div>
    </aside>
  );
}
