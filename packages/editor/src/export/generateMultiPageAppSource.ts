import type { ProjectSchema } from "@low-code/core";

/**
 * 为已校验项目生成 Hash 导航入口，与 ProjectRenderer 共用严格路径匹配语义。
 * 页面组件以路径作为 key，离开页面即卸载其运行态；直接访问未知路径显示 404。
 */
export function generateMultiPageAppSource(project: ProjectSchema): string {
  const firstPage = project.pages[0];
  if (firstPage === undefined) {
    throw new Error("源码导出失败：项目至少需要一个页面");
  }

  const imports = project.pages.map(
    (_entry, index) => `import { App as Page${index + 1} } from "./Page${index + 1}";`,
  );
  const routes = project.pages.map(
    ({ path, page }, index) =>
      `  { path: ${JSON.stringify(path)}, title: ${JSON.stringify(page.title)}, Page: Page${index + 1} }`,
  );

  return `import { useEffect, useSyncExternalStore } from "react";
import type { ComponentType, JSX } from "react";

${imports.join("\n")}

interface PageRoute {
  readonly path: string;
  readonly title: string;
  readonly Page: ComponentType;
}

const routes: readonly PageRoute[] = [
${routes.join(",\n")}
];
const defaultPath = ${JSON.stringify(firstPage.path)};

function subscribeToHashChange(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function getRoutePath(): string {
  const hash = window.location.hash.slice(1);
  return hash.length === 0 ? defaultPath : hash;
}

export function App(): JSX.Element {
  const path = useSyncExternalStore(subscribeToHashChange, getRoutePath, () => defaultPath);
  const currentRoute = routes.find((route) => route.path === path);
  const CurrentPage = currentRoute?.Page;

  useEffect(() => {
    document.title = (currentRoute === undefined ? "页面不存在" : currentRoute.title) + " - " + ${JSON.stringify(project.title)};
  }, [currentRoute]);

  return (
    <div className="project-shell">
      <div className="project-content">
        {CurrentPage === undefined ? (
          <main className="project-not-found">
            <h1>404 · 页面不存在</h1>
            <p>当前地址未对应任何页面，请返回首页。</p>
            <a href={\`#\${defaultPath}\`}>返回首页</a>
          </main>
        ) : (
          <CurrentPage key={path} />
        )}
      </div>
    </div>
  );
}
`;
}
