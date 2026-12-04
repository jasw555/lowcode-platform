import { afterEach, describe, expect, it, vi } from "vitest";
import { createProjectRouter } from "../runtime/projectRouter";

const routes = [
  { pageId: "home", path: "/", title: "首页" },
  { pageId: "details", path: "/details", title: "详情" },
];

afterEach((): void => { vi.restoreAllMocks(); window.history.replaceState(null, "", "/"); });

describe("项目路由命令", (): void => {
  it("按路径或稳定页面 ID 跳转，立即通知订阅并保留预览 token", (): void => {
    window.history.replaceState(null, "", "/preview.html?token=test#/");
    const router = createProjectRouter(routes);
    const changed = vi.fn();
    window.addEventListener("hashchange", changed);
    try {
      router.navigateTo("details");
      expect(router.currentPath).toBe("/details");
      expect(window.location.search).toBe("?token=test");
      expect(changed).toHaveBeenCalledOnce();
      router.navigate("/details");
      expect(changed).toHaveBeenCalledOnce();
      router.navigate("/");
      expect(changed).toHaveBeenCalledTimes(2);
    } finally { window.removeEventListener("hashchange", changed); }
  });

  it("替换跳转使用 replaceState，后退委托浏览器历史", (): void => {
    const replace = vi.spyOn(window.history, "replaceState");
    const push = vi.spyOn(window.history, "pushState");
    const back = vi.spyOn(window.history, "back").mockImplementation((): void => {});
    const router = createProjectRouter(routes);
    router.navigate("/details", { replace: true });
    expect(replace).toHaveBeenCalledWith(null, "", "#/details");
    expect(push).not.toHaveBeenCalled();
    router.back();
    expect(back).toHaveBeenCalledOnce();
  });

  it.each(["/missing", "https://example.com", "//example.com", "#/details", "/details?x=1"])("拒绝未注册路径 %s", (path: string): void => {
    expect(() => createProjectRouter(routes).navigate(path)).toThrow("页面路由不存在");
    expect(window.location.hash).toBe("");
  });

  it("缺失页面 ID 明确报错，更新路由后页面 ID 保持有效", (): void => {
    const router = createProjectRouter([{ pageId: "home", path: "/", title: "首页" }, { pageId: "details", path: "/new-path", title: "详情" }]);
    expect(() => router.navigateTo("missing")).toThrow("目标页面不存在");
    router.navigateTo("details");
    expect(window.location.hash).toBe("#/new-path");
  });
});
