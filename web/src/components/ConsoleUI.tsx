import { ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { Alert, Button, Input, Space, Spin, Tag } from "antd";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import "./console.css";

export function useResource<T>(load: () => Promise<T>, interval = 0) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const version = useRef(0);
  const refresh = useCallback(
    async (silent = false) => {
      const id = ++version.current;
      if (!silent) setLoading(true);
      try {
        const result = await load();
        if (id === version.current) {
          setData(result);
          setError("");
        }
      } catch (err) {
        if (id === version.current) setError((err as Error).message);
      } finally {
        if (id === version.current) setLoading(false);
      }
    },
    [load],
  );
  useEffect(() => {
    void refresh();
    const timer = interval
      ? setInterval(() => {
          if (!document.hidden) void refresh(true);
        }, interval)
      : undefined;
    return () => {
      version.current++;
      clearInterval(timer);
    };
  }, [interval, refresh]);
  return { data, error, refresh, loading };
}

type State = { error: string; loading: boolean; refresh: () => void };

export function Toolbar({
  title,
  children,
  source,
}: {
  title: ReactNode;
  children?: ReactNode;
  source?: State;
}) {
  return (
    <>
      <div className="console-toolbar">
        <h2>{title}</h2>
        <Space wrap size={10}>
          {children}
          {source && (
            <Button
              icon={<ReloadOutlined />}
              aria-label="刷新"
              title="刷新"
              loading={source.loading}
              onClick={() => source.refresh()}
            />
          )}
        </Space>
      </div>
      {source?.error && <Alert type="error" showIcon message={source.error} />}
    </>
  );
}

export function Loading({ source }: { source: State }) {
  return source.error ? (
    <Alert
      type="error"
      message={source.error}
      action={<Button onClick={() => source.refresh()}>重试</Button>}
    />
  ) : (
    <div className="console-loading">
      <Spin />
    </div>
  );
}

export function Filter({
  value,
  change,
  hint,
}: {
  value: string;
  change: (q: string) => void;
  hint: string;
}) {
  return (
    <Input
      className="console-filter"
      allowClear
      value={value}
      aria-label={hint}
      placeholder={hint}
      prefix={<SearchOutlined />}
      onChange={(e) => change(e.target.value)}
    />
  );
}

export function Panel({
  title,
  action,
  children,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="console-panel">
      {title && (
        <header>
          <h2>{title}</h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

const states: Record<string, [string, string]> = {
  done: ["已完成", "success"],
  pending: ["待处理", "orange"],
  queued: ["待领取", "blue"],
  ready: ["待执行", "blue"],
  running: ["执行中", "processing"],
  waiting: ["等待前置", "default"],
  failed: ["执行失败", "error"],
  interrupted: ["执行中断", "error"],
  paused: ["已暂停", "orange"],
  share: ["待共享", "orange"],
  test: ["真机验证", "blue"],
  review: ["待验收", "gold"],
  help: ["等待协助", "orange"],
  active: ["进行中", "blue"],
  idle: ["未开始", "default"],
  archived: ["已归档","default"],
  draft: ["待完善", "default"],
  authorize: ["待授权", "orange"],
  online: ["在线", "success"],
  offline: ["离线", "default"],
  unbound: ["未绑定", "default"],
};

export function Status({ value }: { value: string }) {
  const [label, color] = states[value] ?? [value, "default"];
  return (
    <Tag color={color} bordered={false}>
      {label}
    </Tag>
  );
}
