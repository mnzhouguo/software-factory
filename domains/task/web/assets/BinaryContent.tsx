import { lazy, Suspense, useEffect, useState, Component, type ReactNode } from "react";

const Word = lazy(() => import("./DocxPreview"));
const Office = lazy(() => import("./OfficePreview").then((m) => ({ default: m.OfficePreview })));

function Pdf({ data, path }: { data: Uint8Array; path: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const src = URL.createObjectURL(new Blob([data.slice()], { type: "application/pdf" }));
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [data]);
  return url ? <iframe title={path} src={url} width="100%" height="100%" style={{ border: 0 }} /> : null;
}

class PreviewBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="preview-status">预览失败，请下载原件查看。</div>
    ) : (
      this.props.children
    );
  }
}

export function BinaryContent({ path, data }: { path: string; data: Uint8Array }) {
  const ext = path.split(".").pop()?.toLowerCase();
  return (
    <PreviewBoundary>
      <Suspense fallback={<div className="preview-status">正在加载预览…</div>}>
        {ext === "pdf" ? (
          <Pdf path={path} data={data} />
        ) : ext === "docx" ? (
          <Word name={path} data={data} />
        ) : ext === "pptx" || ext === "xlsx" ? (
          <Office name={path} data={data} kind={ext} />
        ) : (
          <div className="preview-status">此格式暂不支持在线预览，请下载原件查看。</div>
        )}
      </Suspense>
    </PreviewBoundary>
  );
}
