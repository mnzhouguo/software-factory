import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  type Ref,
} from "react";
import {
  BlockTypeSelect,
  BoldItalicUnderlineToggles,
  CreateLink,
  DiffSourceToggleWrapper,
  InsertTable,
  InsertThematicBreak,
  ListsToggle,
  MDXEditor,
  type MDXEditorMethods,
  UndoRedo,
  codeBlockPlugin,
  codeMirrorPlugin,
  diffSourcePlugin,
  headingsPlugin,
  imagePlugin,
  linkDialogPlugin,
  linkPlugin,
  listsPlugin,
  markdownShortcutPlugin,
  quotePlugin,
  tablePlugin,
  thematicBreakPlugin,
  toolbarPlugin,
} from "@mdxeditor/editor";
import "@mdxeditor/editor/style.css";
import "./WorkspaceMarkdownEditor.css";

export type WorkspaceMarkdownEditorHandle = {
  focus: (opts?: {
    defaultSelection?: "rootStart" | "rootEnd";
    preventScroll?: boolean;
  }) => void;
};

export type WorkspaceMarkdownEditorProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onSave?: () => void;
  className?: string;
  ariaLabel?: string;
  documentMode?: boolean;
  readOnly?: boolean;
  editorRef?: Ref<WorkspaceMarkdownEditorHandle | null>;
};

export function WorkspaceMarkdownEditor({
  value,
  onChange,
  placeholder,
  onSave,
  className,
  ariaLabel = "需求文档 Markdown 编辑器",
  readOnly = false,
  documentMode = false,
  editorRef: editorHandleRef,
}: WorkspaceMarkdownEditorProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<MDXEditorMethods>(null);
  const currentMarkdownRef = useRef(value);

  useImperativeHandle(
    editorHandleRef,
    () => ({
      focus(opts) {
        editorRef.current?.focus(undefined, {
          defaultSelection: opts?.defaultSelection,
          preventScroll: opts?.preventScroll ?? true,
        });
      },
    }),
    [],
  );

  const plugins = useMemo(() => {
    const base = [
      headingsPlugin({ allowedHeadingLevels: documentMode ? [1, 2, 3, 4, 5, 6] : [1, 2, 3] }),
      listsPlugin(),
      quotePlugin(),
      tablePlugin(),
      thematicBreakPlugin(),
      linkPlugin(),
      linkDialogPlugin(),
      markdownShortcutPlugin(),
    ];
    if (documentMode) {
      base.push(
        codeBlockPlugin({ defaultCodeBlockLanguage: "" }),
        codeMirrorPlugin({
          codeBlockLanguages: {
            "": "纯文本", text: "Text", mermaid: "Mermaid", bash: "Bash",
            json: "JSON", json5: "JSON5", xml: "XML", c: "C", cpp: "C++",
            python: "Python", markdown: "Markdown", gni: "GN",
          },
          autoLoadLanguageSupport: false,
        }),
        imagePlugin(),
        diffSourcePlugin(),
      );
    }
    if (readOnly) return base;
    const commands = <>
      <UndoRedo />
      <BlockTypeSelect />
      <BoldItalicUnderlineToggles options={["Bold", "Italic"]} />
      <ListsToggle options={["bullet", "number"]} />
      <CreateLink />
      <InsertTable />
      <InsertThematicBreak />
    </>;
    return [
      ...base,
      toolbarPlugin({
        toolbarClassName: "cw-workspace-markdown-toolbar",
        toolbarContents: () => documentMode
          ? <DiffSourceToggleWrapper options={["rich-text", "source"]}>{commands}</DiffSourceToggleWrapper>
          : commands,
      }),
    ];
  }, [documentMode, readOnly]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const labelEditor = () => {
      const editor = root.querySelector<HTMLElement>(
        '[contenteditable="true"], [role="textbox"]',
      );
      editor?.setAttribute("aria-label", ariaLabel);
      return Boolean(editor);
    };
    if (labelEditor()) return;

    const observer = new MutationObserver(() => {
      if (labelEditor()) observer.disconnect();
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [ariaLabel]);

  useEffect(() => {
    if (value === currentMarkdownRef.current) return;

    const root = rootRef.current;
    const editable = root?.querySelector<HTMLElement>(
      '[contenteditable="true"], [role="textbox"]',
    );
    const active = document.activeElement;
    const isEditing =
      !!editable &&
      !!active &&
      (active === editable || editable.contains(active));

    // 编辑中忽略外部回写，避免 setMarkdown 把光标重置到文首。
    if (isEditing) return;

    currentMarkdownRef.current = value;
    editorRef.current?.setMarkdown(value);
  }, [value]);

  return (
    <div
      className={`cw-workspace-markdown-shell${className ? ` ${className}` : ""}`}
    >
      <div
        ref={rootRef}
        className="cw-workspace-markdown-editor"
        onKeyDown={(event) => {
          event.stopPropagation();
          if (!(event.ctrlKey || event.metaKey)) return;
          if (event.key.toLowerCase() !== "s") return;
          event.preventDefault();
          onSave?.();
        }}
      >
        <MDXEditor
          ref={editorRef}
          className="mdxeditor-full-height"
          markdown={value}
          readOnly={readOnly}
          onChange={(next, initialMarkdownNormalize) => {
            currentMarkdownRef.current = next;
            if (!initialMarkdownNormalize) onChange(next);
          }}
          plugins={plugins}
          placeholder={placeholder}
          contentEditableClassName="cw-workspace-markdown-content"
          spellCheck={false}
          trim={false}
        />
      </div>
    </div>
  );
}
