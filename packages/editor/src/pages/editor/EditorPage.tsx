import { getProjectRoutePath } from "@low-code/core";
import { EventEditorContext, type EventEditorHost } from "@low-code/editor-materials";
import {
  EditorProvider,
  useEditorSnapshot,
} from "@low-code/editor-engine";
import { Alert, Button, Result, Spin } from "antd";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { FunctionCodeEditor } from "../../components/FunctionCodeEditor";
import { parseEventCode } from "../../export/parseEventCode";

import { EditorCanvas } from "../../components/EditorCanvas";
import { EditorLayout } from "../../components/EditorLayout";
import { EditorStateBridge } from "../../components/EditorStateBridge";
import { EditorToolbar } from "../../components/EditorToolbar";
import { FreeCanvasProvider } from "../../components/FreeCanvasProvider";
import { MaterialPanel } from "../../components/MaterialPanel";
import { PreviewFrame } from "../../components/PreviewFrame";
import { PageNavigation } from "../../components/PageNavigation";
import { SettingPanel } from "../../components/SettingPanel";
import { useEditorStore } from "../../hooks/useEditorStore";
import { readProjectCatalog } from "../../persistence/projectCatalogRepository";
import { navigateApp } from "../../app/router";

function EditorContent(): ReactNode {
  const { page } = useEditorSnapshot();
  const canvasZoom = useEditorStore((state) => state.canvasZoom);
  const canvasFitRequest = useEditorStore((state) => state.canvasFitRequest);
  const setCanvasZoom = useEditorStore((state) => state.setCanvasZoom);
  const projectId = useEditorStore((state) => state.project.id);
  const projectPages = useEditorStore((state) => state.project.pages);
  const eventEditorHost = useMemo<EventEditorHost>(() => ({
    routes: projectPages.map(({ page, path }) => ({ pageId: page.id, title: page.title, path })),
    validateFunction: (source: string): void => { parseEventCode(source); },
    renderFunctionEditor: (props): ReactNode => <FunctionCodeEditor {...props} />,
  }), [projectPages]);
  const error = useEditorStore((state) => state.error);
  const setError = useEditorStore((state) => state.setError);

  return (
    <div className="editor-app" data-testid="editor-app">
      <EditorToolbar />
      <EditorLayout
        materials={<div className="editor-left-content"><PageNavigation /><MaterialPanel /></div>}
        canvas={
          <FreeCanvasProvider>
            <PreviewFrame
              fitRequest={canvasFitRequest}
              height={page.canvas.height}
              onZoomChange={setCanvasZoom}
              pageId={page.id}
              projectId={projectId}
              width={page.canvas.width}
              zoom={canvasZoom}
            >
              <EditorCanvas />
            </PreviewFrame>
          </FreeCanvasProvider>
        }
        settings={<EventEditorContext.Provider value={eventEditorHost}><SettingPanel /></EventEditorContext.Provider>}
      />
      {error === null ? null : (
        <Alert
          className="editor-error"
          closable
          message={error}
          onClose={() => setError(null)}
          showIcon
          type="error"
        />
      )}
      <EditorStateBridge />
    </div>
  );
}

/** 切页时重挂面板。各页文档和撤销记录保存在 editorSessions 中。 */
function EditorSession(): ReactNode {
  const pageSchema = useEditorStore((state) => state.pageSchema);
  const sessionKey = useEditorStore((state) => state.sessionKey);
  const store = useEditorStore((state) => state.editorSessions.get(state.pageSchema.id));

  useEffect(() => {
    // 浏览器前进/后退触发 hashchange。程序内 pushState/replaceState 的页面操作
    // 由项目 store 自行同步；这里每次读取最新项目，避免闭包保留过期的路由表。
    const syncRoute = (): void => {
      const state = useEditorStore.getState();
      const path = getProjectRoutePath(window.location.hash, state.project);
      const target = state.project.pages.find((entry) => entry.path === path);
      if (target !== undefined) {
        state.activatePage(target.page.id);
        if (window.location.hash !== `#${path}`) {
          window.history.replaceState(null, "", `#${path}`);
        }
      } else {
        const current = state.project.pages.find((entry) => entry.page.id === state.pageSchema.id);
        if (current !== undefined) {
          window.history.replaceState(null, "", `#${current.path}`);
          state.setError(`路由 ${path} 不存在，已返回当前页面`);
        }
      }
    };
    syncRoute();
    window.addEventListener("hashchange", syncRoute);
    return () => window.removeEventListener("hashchange", syncRoute);
  }, []);

  if (store === undefined) {
    throw new Error("当前页面的编辑会话不存在");
  }
  return (
    <EditorProvider key={`${sessionKey}-${pageSchema.id}`} store={store}>
      <EditorContent />
    </EditorProvider>
  );
}

export interface EditorPageProps { readonly projectId: string }

export function EditorPage({ projectId }: EditorPageProps): ReactNode {
  const [status, setStatus] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let loaded = false;
    let active = true;
    // 等待当前路由提交；已被切走或 StrictMode 撤销的打开请求不再写入全局会话。
    void Promise.resolve().then((): void => {
      if (!active) return;
      try {
        const entry = readProjectCatalog().find((item) => item.project.id === projectId);
        if (entry === undefined) throw new Error("项目不存在，请从首页选择项目");
        useEditorStore.getState().openProject(entry.project);
        loaded = true;
        setStatus(null);
      } catch (cause: unknown) {
        setStatus(cause instanceof Error ? cause.message : "项目打开失败");
      }
    });
    return (): void => {
      active = false;
      if (!loaded) return;
      try { useEditorStore.getState().saveChanges(); }
      catch (cause: unknown) { useEditorStore.getState().setError(cause instanceof Error ? cause.message : "保存失败"); }
    };
  }, [projectId]);
  if (status === undefined) return <div className="app-loading"><Spin tip="正在打开项目" size="large"><div /></Spin></div>;
  if (status !== null) return <Result status="warning" title="无法打开项目" subTitle={status} extra={<Button onClick={() => navigateApp("/workspace")}>返回项目首页</Button>} />;
  return <EditorSession />;
}
