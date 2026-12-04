import { Button, Result, Spin } from "antd";
import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { navigateApp, useAppRoute } from "./app/router";
import { useMockSession } from "./features/auth/mockAuth";
import { LoginPage } from "./pages/login/LoginPage";

const WorkspacePage = lazy(async () => ({ default: (await import("./pages/workspace/WorkspacePage")).WorkspacePage }));
const EditorPage = lazy(async () => ({ default: (await import("./pages/editor/EditorPage")).EditorPage }));

export function App(): ReactNode {
  const route = useAppRoute();
  const authenticated = useMockSession();
  useEffect(() => {
    if (!authenticated && route.name !== "login") navigateApp("/login", true);
    else if (authenticated && route.name === "login") navigateApp("/workspace", true);
    document.title = route.name === "editor" ? "可视化编辑器 · VisCraft" : route.name === "login" ? "登录 · VisCraft" : "项目工作台 · VisCraft";
  }, [authenticated, route.name]);
  if (!authenticated) return <LoginPage />;
  return <Suspense fallback={<div className="app-loading"><Spin size="large" /></div>}>
    {route.name === "editor" ? <EditorPage key={route.projectId} projectId={route.projectId} /> :
      route.name === "not-found" ? <Result status="404" title="页面不存在" extra={<Button onClick={() => navigateApp("/workspace", true)}>返回项目首页</Button>} /> : <WorkspacePage />}
  </Suspense>;
}
