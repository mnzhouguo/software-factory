import { AppstoreOutlined, LockOutlined, UserOutlined } from "@ant-design/icons";
import { Alert, Button, Form, Input, Result, Select, Spin } from "antd";
import { useEffect, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { apiRequest, currentSpace, endSession, hasSession, login, loginPath } from "./api/http";
import { WorkspaceProvider } from "./workspace/WorkspaceContext";
import ConsoleLayout from "./layout/ConsoleLayout";

type Session = { name: string; expires: number; platform: boolean; admin: boolean; homeSpace: number };
type Space = { id: number; name: string };

function destination() {
  const path = new URLSearchParams(location.search).get("returnTo");
  if (path?.startsWith("/") && !path.startsWith("//") && !path.includes("\\")) {
    const url = new URL(path, location.origin);
    if (url.origin === location.origin && !url.pathname.startsWith("//") && url.pathname !== "/login")
      return url.pathname + url.search + url.hash;
  }
  return "/home";
}

function Login() {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [form] = Form.useForm();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = "管理员登录 · 鸿蒙AI大脑";
    apiRequest<{ items: Space[] }>("/api/console/workspaces")
      .then(({ items }) => {
        if (!items.length) setError("尚未开通管理员账号，请联系系统管理员");
        setSpaces(items);
        form.setFieldValue("space", items.find((w) => w.id === currentSpace())?.id ?? items[0]?.id);
      })
      .catch(() => setError("工作空间加载失败，请刷新重试"));
  }, [form]);

  async function submit({ space, name, password }: { space: number; name: string; password: string }) {
    setBusy(true);
    setError("");
    try {
      await login(space, name, password);
      location.replace(destination());
    } catch (err) {
      setError(err instanceof TypeError ? "暂时无法连接服务，请稍后重试" : (err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-panel" aria-labelledby="login-title">
        <div className="login-brand">
          <span className="brand-symbol">
            <AppstoreOutlined />
          </span>
          鸿蒙AI大脑
        </div>
        <h1 id="login-title">管理员登录</h1>
        <Form form={form} layout="vertical" requiredMark={false} onFinish={submit}>
          <Form.Item name="space" label="工作空间" rules={[{ required: true, message: "请选择工作空间" }]}>
            <Select
              placeholder="选择工作空间"
              loading={!spaces.length && !error}
              options={spaces.map((w) => ({ label: w.name, value: w.id }))}
            />
          </Form.Item>
          <Form.Item
            name="name"
            label="管理员账号"
            rules={[{ required: true, whitespace: true, message: "请输入管理员账号" }]}
          >
            <Input
              autoFocus
              prefix={<UserOutlined />}
              autoComplete="username"
              maxLength={80}
              placeholder="请输入账号"
            />
          </Form.Item>
          <Form.Item name="password" label="密码" rules={[{ required: true, message: "请输入密码" }]}>
            <Input.Password
              prefix={<LockOutlined />}
              autoComplete="current-password"
              placeholder="请输入密码"
              maxLength={128}
            />
          </Form.Item>
          {error && (
            <Alert
              type="error"
              showIcon
              message={error}
              action={!spaces.length ? <Button onClick={() => location.reload()}>刷新</Button> : undefined}
            />
          )}
          <Button
            type="primary"
            size="large"
            htmlType="submit"
            block
            disabled={!spaces.length}
            loading={busy}
          >
            登录管理台
          </Button>
        </Form>
      </section>
    </main>
  );
}

export default function ConsoleAccess({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [session, setSession] = useState<Session>();
  const [failed, setFailed] = useState(false);
  const signedIn = hasSession();

  useEffect(() => {
    if (!signedIn) return;
    const check = () =>
      apiRequest<Session>("/api/console/session")
        .then(setSession)
        .catch(() => setFailed(true));
    void check();
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, [signedIn]);

  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(() => endSession(), session.expires - Date.now());
    return () => clearTimeout(timer);
  }, [session]);

  if (!signedIn) return pathname === "/login" ? <Login /> : <Navigate replace to={loginPath()} />;
  if (failed)
    return (
      <Result
        status="error"
        title="无法验证登录"
        extra={[
          <Button key="retry" onClick={() => location.reload()}>
            重试
          </Button>,
          <Button key="login" onClick={() => endSession()}>
            重新登录
          </Button>,
        ]}
      />
    );
  if (!session) return <Spin fullscreen tip="正在验证登录…" />;
  if (pathname === "/login") return <Navigate replace to={destination()} />;
  return (
    <WorkspaceProvider platform={session.platform} admin={session.admin}>
      <ConsoleLayout account={session.name} homeSpace={session.homeSpace}>
        {children}
      </ConsoleLayout>
    </WorkspaceProvider>
  );
}
