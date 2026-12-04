// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { materialMetaRegistry } from "@low-code/materials";
import type { PageSchema, ProjectSchema } from "@low-code/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ProjectNavigation } from "../ProjectNavigation";
import { ProjectRenderer } from "../ProjectRenderer";

function createPage(id: string, title: string): PageSchema {
  return {
    schemaVersion: 1,
    id,
    title,
    canvas: { width: 1024, height: 768 },
    components: [
      {
        id: "text-target",
        componentName: "Text",
        props: { ...materialMetaRegistry.Text.defaultProps, text: `${title}内容` },
        children: [],
      },
      {
        id: "change-button",
        componentName: "Button",
        props: { ...materialMetaRegistry.Button.defaultProps, text: "更新内容" },
        events: { click: {
          kind: "action",
          action: "setComponentProps",
          args: { targetId: "text-target", props: { text: "更新后的内容" } },
        } },
        children: [],
      },
      {
        id: "page-link", componentName: "Button",
        props: { ...materialMetaRegistry.Button.defaultProps, text: "前往关于页面" },
        events: { click: { kind: "action", action: "navigatePage", args: { pageId: id === "welcome" ? "welcome" : "about", replace: false } } },
        children: [],
      },
    ],
  };
}

function createProject(): ProjectSchema {
  return {
    schemaVersion: 1,
    id: "project-test",
    title: "测试项目",
    pages: [
      { path: "/", page: createPage("home", "首页") },
      { path: "/about", page: createPage("about", "关于我们") },
    ],
  };
}

function setRoute(path: string): void {
  act(() => {
    window.history.replaceState(null, "", `#${path}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

beforeEach(() => {
  window.history.replaceState(null, "", window.location.pathname);
  document.title = "原始标题";
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ProjectNavigation", () => {
  it.each(["", "   "])("导入标题为 %j 的页面仍提供可访问的导航名称", (title) => {
    const project: ProjectSchema = {
      ...createProject(),
      pages: [{ path: "/", page: createPage("home", title) }],
    };
    render(<ProjectNavigation activePath="/" project={project} />);
    expect(screen.getByRole("link", { name: "未命名页面" })).toHaveAttribute("href", "#/");
  });

  it("为每个页面提供可访问的原生 Hash 链接并标记当前页", () => {
    render(<ProjectNavigation activePath="/about" project={createProject()} />);
    expect(screen.getByRole("navigation", { name: "页面导航" })).toBeVisible();
    expect(screen.getByRole("link", { name: "首页" })).toHaveAttribute("href", "#/");
    expect(screen.getByRole("link", { name: "首页" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "关于我们" })).toHaveAttribute("href", "#/about");
    expect(screen.getByRole("link", { name: "关于我们" })).toHaveAttribute("aria-current", "page");
  });
});

describe("ProjectRenderer", () => {
  it("空 Hash 渲染首页并更新文档标题", () => {
    render(<ProjectRenderer project={createProject()} />);
    expect(screen.getByText("首页内容")).toBeVisible();
    expect(screen.queryByText("关于我们内容")).not.toBeInTheDocument();
    expect(document.title).toBe("首页 - 测试项目");
  });

  it("通过深链接直接进入目标页", () => {
    window.history.replaceState(null, "", "#/about");
    render(<ProjectRenderer project={createProject()} />);
    expect(screen.getByText("关于我们内容")).toBeVisible();
    expect(document.title).toBe("关于我们 - 测试项目");
  });

  it("点击导航链接改变 Hash 并显示对应页面", async () => {
    render(<ProjectRenderer project={createProject()} />);
    fireEvent.click(screen.getByRole("button", { name: "前往关于页面" }));
    await waitFor(() => {
      expect(window.location.hash).toBe("#/about");
      expect(screen.getByText("关于我们内容")).toBeVisible();
    });
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("切换页面后重置组件运行态，重复组件 ID 不相互干扰", () => {
    render(<ProjectRenderer project={createProject()} />);
    fireEvent.click(screen.getByRole("button", { name: "更新内容" }));
    expect(screen.getByText("更新后的内容")).toBeVisible();

    setRoute("/about");
    expect(screen.getByText("关于我们内容")).toBeVisible();
    expect(screen.queryByText("更新后的内容")).not.toBeInTheDocument();

    setRoute("/");
    expect(screen.getByText("首页内容")).toBeVisible();
    expect(screen.queryByText("更新后的内容")).not.toBeInTheDocument();
  });

  it("浏览器后退和前进保持页面与导航同步", async () => {
    window.history.replaceState(null, "", "#/");
    render(<ProjectRenderer project={createProject()} />);
    fireEvent.click(screen.getByRole("button", { name: "前往关于页面" }));
    await screen.findByText("关于我们内容");

    act(() => window.history.back());
    await screen.findByText("首页内容");
    expect(document.title).toBe("首页 - 测试项目");

    act(() => window.history.forward());
    await screen.findByText("关于我们内容");
    expect(document.title).toBe("关于我们 - 测试项目");
  });

  it.each(["/missing", "/%61bout", "/about/", "/about?x=1"])(
    "未知路由 %s 显示 404，仅提供返回入口",
    (path) => {
      window.history.replaceState(null, "", `#${path}`);
      render(<ProjectRenderer project={createProject()} />);
      expect(screen.getByRole("heading", { name: "404 · 页面不存在" })).toBeVisible();
      expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
      expect(screen.getByRole("link", { name: "返回首页" })).toHaveAttribute("href", "#/");
      expect(document.title).toBe("页面不存在 - 测试项目");
    },
  );

  it("首页为自定义路由时仍可默认打开并从 404 返回", () => {
    const project: ProjectSchema = {
      ...createProject(),
      pages: [{ path: "/welcome", page: createPage("welcome", "欢迎") }],
    };
    render(<ProjectRenderer project={project} />);
    expect(screen.getByText("欢迎内容")).toBeVisible();
    setRoute("/missing");
    expect(screen.getByRole("link", { name: "返回首页" })).toHaveAttribute("href", "#/welcome");
  });

  it("卸载时清理 Hash 监听器", () => {
    const addEventListener = vi.spyOn(window, "addEventListener");
    const removeEventListener = vi.spyOn(window, "removeEventListener");
    const { unmount } = render(<ProjectRenderer project={createProject()} />);
    const listener = addEventListener.mock.calls.find(([type]) => type === "hashchange")?.[1];
    expect(listener).toBeDefined();
    unmount();
    expect(removeEventListener).toHaveBeenCalledWith("hashchange", listener);
  });
});
