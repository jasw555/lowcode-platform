import { useSyncExternalStore } from "react";

export type AppRoute =
  | { readonly name: "login" }
  | { readonly name: "workspace" }
  | { readonly name: "editor"; readonly projectId: string }
  | { readonly name: "not-found" };

/** 平台使用 pathname，作品页面独立使用 Hash，避免登录、项目和作品路由互相覆盖。 */
export function resolveAppRoute(pathname: string): AppRoute {
  if (pathname === "/login") return { name: "login" };
  if (pathname === "/" || pathname === "/workspace") return { name: "workspace" };
  const match = /^\/editor\/([^/]+)$/.exec(pathname);
  if (match?.[1] !== undefined) {
    try { return { name: "editor", projectId: decodeURIComponent(match[1]) }; } catch { /* 无效转义显示 404。 */ }
  }
  return { name: "not-found" };
}

export function editorUrl(projectId: string): string {
  return `/editor/${encodeURIComponent(projectId)}`;
}

export function navigateApp(path: string, replace = false): void {
  window.history[replace ? "replaceState" : "pushState"](null, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  return (): void => window.removeEventListener("popstate", onChange);
}

export function useAppRoute(): AppRoute {
  const pathname = useSyncExternalStore(subscribe, (): string => window.location.pathname, (): string => "/");
  return resolveAppRoute(pathname);
}
