import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { ReactElement } from "react";
import {
  getProjectRoutePath,
  createProjectRouter,
  validateProjectSchema,
  type ProjectSchema,
} from "@low-code/core";

import { PageRenderer, type PageRendererProps } from "./PageRenderer";
import { defaultMaterialRuntimeMetaRegistry } from "./RenderNode";

export interface ProjectRendererProps extends Omit<PageRendererProps, "page"> {
  readonly project: ProjectSchema;
}

function subscribeToHashChange(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return (): void => window.removeEventListener("hashchange", onChange);
}

function getHashSnapshot(): string {
  return window.location.hash;
}

function getServerHashSnapshot(): string {
  return "";
}

/**
 * 以 Hash 为唯一运行时路由来源，订阅浏览器历史变化并同步标题。
 * 仅空 Hash 回退首页，未知路径保留并显示 404；页面 key 隔离组件实例与联动状态。
 */
export function ProjectRenderer({
  project,
  metaRegistry = defaultMaterialRuntimeMetaRegistry,
  ...pageRendererProps
}: ProjectRendererProps): ReactElement {
  const validatedProject = useMemo(
    () => validateProjectSchema(project, metaRegistry),
    [metaRegistry, project],
  );
  const hash = useSyncExternalStore(
    subscribeToHashChange,
    getHashSnapshot,
    getServerHashSnapshot,
  );
  const router = useMemo(() => createProjectRouter(validatedProject.pages.map(({ page, path }) => ({
    pageId: page.id, title: page.title, path,
  }))), [validatedProject]);
  const eventRuntime = useMemo(() => ({
    alert: (message: string): void => window.alert(message),
    ...pageRendererProps.eventRuntime,
    router,
  }), [pageRendererProps.eventRuntime, router]);
  const activePath = getProjectRoutePath(hash, validatedProject);
  const activePage = validatedProject.pages.find(({ path }) => path === activePath);

  useEffect(() => {
    document.title = activePage === undefined
      ? `页面不存在 - ${validatedProject.title}`
      : `${activePage.page.title} - ${validatedProject.title}`;
  }, [activePage, validatedProject.title]);

  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc" }}>
      <div style={{ overflow: "auto" }}>
        {activePage === undefined ? (
          <main style={{ padding: "64px 24px", textAlign: "center" }}>
            <h1>404 · 页面不存在</h1>
            <p>未找到路由 {activePath} 对应的页面。</p>
            <a href={`#${validatedProject.pages[0]?.path ?? "/"}`}>返回首页</a>
          </main>
        ) : (
          <PageRenderer
            key={activePage.page.id}
            {...pageRendererProps}
            eventRuntime={eventRuntime}
            metaRegistry={metaRegistry}
            page={activePage.page}
          />
        )}
      </div>
    </div>
  );
}
