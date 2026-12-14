import { Empty, Tree } from "antd";
import { useEffect, useMemo, useState, type Key } from "react";

type DocumentEntry = { id: string; path: string };
type DocumentNode = {
  key: string;
  title: string;
  path: string;
  isLeaf: boolean;
  disabled?: boolean;
  children?: DocumentNode[];
};

function buildDirectoryTree(
  documents: DocumentEntry[],
  disableFiles: boolean,
): DocumentNode[] {
  const root: DocumentNode[] = [];
  const folders = new Map<string, DocumentNode[]>();
  for (const document of documents) {
    const parts = document.path.split("/");
    const name = parts.pop()!;
    let entries = root;
    let path = "";
    for (const part of parts) {
      path = path ? `${path}/${part}` : part;
      let children = folders.get(path);
      if (!children) {
        children = [];
        folders.set(path, children);
        entries.push({
          key: `folder:${path}`,
          title: part,
          path,
          isLeaf: false,
          children,
        });
      }
      entries = children;
    }
    entries.push({
      key: document.id,
      title: name,
      path: document.path,
      isLeaf: true,
      disabled: disableFiles,
    });
  }
  const collator = new Intl.Collator("zh-CN", { numeric: true });
  for (const entries of [root, ...folders.values()]) {
    entries.sort(
      (a, b) =>
        Number(a.isLeaf) - Number(b.isLeaf) ||
        collator.compare(a.title, b.title),
    );
  }
  return root;
}

type Props = {
  documents: DocumentEntry[];
  selectedId?: string;
  disabled?: boolean;
  search?: string;
  onOpen: (id: string) => void;
  onFolderChange?: (folderPath: string) => void;
};

export function KnowledgeDocumentTree({
  documents,
  selectedId,
  search,
  disabled = false,
  onOpen,
  onFolderChange,
}: Props) {
  const nodes = useMemo(
    () => buildDirectoryTree(documents, disabled),
    [documents, disabled],
  );
  const [expanded, setExpanded] = useState<Key[]>([]);
  const selectedPath = documents.find((item) => item.id === selectedId)?.path;

  useEffect(() => {
    if (!selectedPath) return;
    const ancestors: string[] = [];
    for (
      let i = selectedPath.indexOf("/");
      i >= 0;
      i = selectedPath.indexOf("/", i + 1)
    ) {
      ancestors.push(`folder:${selectedPath.slice(0, i)}`);
    }
    if (ancestors.length)
      setExpanded((current) => [...new Set([...current, ...ancestors])]);
  }, [selectedPath]);

  if (!documents.length)
    return (
      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无文档" />
    );
  return (
    <Tree.DirectoryTree<DocumentNode>
      key={search}
      defaultExpandAll={Boolean(search)}
      aria-label="文档目录"
      treeData={nodes}
      selectedKeys={selectedId ? [selectedId] : []}
      {...(search ? {} : { expandedKeys: expanded })}
      onExpand={search ? undefined : setExpanded}
      titleRender={(node) => <span title={node.path}>{node.title}</span>}
      onSelect={(_, { node }) => {
        if (!node.isLeaf) {
          onFolderChange?.(node.path);
        } else {
          onFolderChange?.(node.path.substring(0, node.path.lastIndexOf("/")));
          if (node.key !== selectedId) onOpen(node.key);
        }
      }}
    />
  );
}
