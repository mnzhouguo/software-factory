import { ConfigProvider, App as AntApp, Button, Result, Spin } from "antd";
import { Component, lazy, Suspense, type ReactNode } from "react";
import zhCN from "antd/locale/zh_CN";
import { Navigate, Route, Routes } from "react-router-dom";
import ConsoleLayout from "./layout/ConsoleLayout";
const WorkPage = lazy(() => import('@domains/task/WorkPage'));
const HomePage = lazy(() => import("@domains/portal/pages/HomePage"));
const RequirementListPage = lazy(() => import("@domains/goal/pages/ListPage"));
const RequirementDetailPage = lazy(
  () => import("@domains/goal/pages/DetailPage"),
);
const MonitorPage = lazy(() => import("@domains/ops/pages/MonitorPage"));
const CommandPage = lazy(() => import("@domains/ops/pages/CommandPage"));
const OpsPage = lazy(() => import("@domains/ops/pages/OpsPage"));
const ConfigPage = lazy(() => import("@domains/ops/pages/ConfigPage"));
const WorkersPage = lazy(() => import("@domains/agent/pages/WorkersPage"));
const AgentProfilePage = lazy(() => import("@domains/agent/pages/AgentProfilePage"));
const RunsPage = lazy(() => import("@domains/agent/pages/RunsPage"));
const TrafficPage = lazy(() => import("@domains/agent/pages/TrafficPage"));
import { consoleTheme } from "./theme";
import { WorkspaceProvider } from "./workspace/WorkspaceContext";
import "./styles.css";

/** 一级路由页面必须使用 PrimaryPageShell；详情页使用 DetailWorkspaceShell。 */

class PageBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <Result
        status="error"
        title="页面加载遇到问题"
        subTitle="请刷新页面重试。已保存的内容不会丢失。"
        extra={
          <Button onClick={() => window.location.reload()}>刷新页面</Button>
        }
      />
    ) : (
      this.props.children
    );
  }
}

export default function App() {
  return (
    <ConfigProvider locale={zhCN} theme={consoleTheme}>
      <AntApp>
        <WorkspaceProvider>
          <ConsoleLayout>
            <PageBoundary>
              <Suspense
                fallback={
                  <div
                    role="status"
                    aria-label="页面加载中"
                    style={{ padding: 64, textAlign: "center" }}
                  >
                    <Spin size="large" />
                    <p>正在加载工作空间…</p>
                  </div>
                }
              >
                <Routes>
                  <Route path="/work" element={<WorkPage />} />
                  <Route path="/" element={<Navigate to="/home" replace />} />
                  <Route path="/home" element={<HomePage />} />
                  <Route
                    path="/requirements"
                    element={<RequirementListPage />}
                  />
                  <Route
                    path="/requirements/generate"
                    element={<Navigate to="/requirements" replace />}
                  />
                  <Route
                    path="/requirements/:id"
                    element={<RequirementDetailPage />}
                  />
                  <Route path="/agent/workers" element={<WorkersPage />} />
                  <Route
                    path="/agent/workers/:id"
                    element={<AgentProfilePage />}
                  />
                  <Route path="/agent/runs" element={<RunsPage />} />
                  <Route path="/agent/traffic" element={<TrafficPage />} />
                  <Route path="/ops/monitor" element={<MonitorPage />} />
                  <Route path="/ops/command" element={<CommandPage />} />
                  <Route path="/ops/presets" element={<OpsPage />} />
                  <Route path="/ops/config" element={<ConfigPage />} />
                  <Route
                    path="*"
                    element={
                      <Result
                        status="404"
                        title="页面未找到"
                        subTitle="请检查地址，或从左侧导航继续工作。"
                        extra={<a href="/home">返回工作台</a>}
                      />
                    }
                  />
                </Routes>
              </Suspense>
            </PageBoundary>
          </ConsoleLayout>
        </WorkspaceProvider>
      </AntApp>
    </ConfigProvider>
  );
}

