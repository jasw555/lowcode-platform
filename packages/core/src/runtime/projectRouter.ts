/** 预览与独立导出共同使用的路由契约；该模块不依赖编辑器或 React。 */
export interface ProjectRoute {
  readonly pageId: string;
  readonly path: string;
  readonly title: string;
}

export interface NavigateOptions {
  readonly replace?: boolean;
}

export interface LowCodeRouter {
  readonly routes: readonly ProjectRoute[];
  readonly currentPath: string;
  navigate(path: string, options?: NavigateOptions): void;
  navigateTo(pageId: string, options?: NavigateOptions): void;
  back(): void;
}

export function createProjectRouter(routes: readonly ProjectRoute[]): LowCodeRouter {
  const entries = Object.freeze(routes.map((route) => Object.freeze({ ...route })));
  const getPath = (): string => window.location.hash.slice(1) || entries[0]?.path || "/";
  const navigate = (path: string, options: NavigateOptions = {}): void => {
    if (!entries.some((route) => route.path === path)) {
      throw new Error(`页面路由不存在：${path}`);
    }
    if (getPath() === path) return;
    const oldURL = window.location.href;
    window.history[options.replace === true ? "replaceState" : "pushState"](null, "", `#${path}`);
    // History API 不产生 hashchange；主动通知现有路由订阅者，同时保留浏览器前进/后退。
    window.dispatchEvent(new HashChangeEvent("hashchange", { oldURL, newURL: window.location.href }));
  };
  return Object.freeze({
    routes: entries,
    get currentPath(): string { return getPath(); },
    navigate,
    navigateTo(pageId: string, options?: NavigateOptions): void {
      const route = entries.find((entry) => entry.pageId === pageId);
      if (route === undefined) throw new Error(`目标页面不存在：${pageId}`);
      navigate(route.path, options);
    },
    back(): void { window.history.back(); },
  });
}
