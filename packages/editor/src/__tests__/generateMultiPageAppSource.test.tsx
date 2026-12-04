import type { ProjectSchema } from "@low-code/core";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import type { ComponentType, JSX } from "react";
import * as jsxRuntime from "react/jsx-runtime";
import ts from "typescript";
import { afterEach, describe, expect, it } from "vitest";

import { generateMultiPageAppSource } from "../export/generateMultiPageAppSource";
import { createExportPage } from "./testPages";

const project: ProjectSchema = {
  schemaVersion: 1,
  id: "project-navigation-test",
  title: "导航项目",
  pages: [
    { path: "/home", page: { ...createExportPage(), id: "home", title: "首页" } },
    { path: "/details", page: { ...createExportPage(), id: "details", title: "详情" } },
  ],
};

function StatefulPage(): JSX.Element {
  const [count, setCount] = React.useState(0);
  return <><button onClick={() => setCount(count + 1)}>页面状态：{count}</button><a href="#/home">首页</a><a href="#/details">详情</a></>;
}

function loadGeneratedApp(sourceProject: ProjectSchema = project): ComponentType {
  const compiled = ts.transpileModule(generateMultiPageAppSource(sourceProject), {
    fileName: "App.tsx",
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const moduleExports: Record<string, unknown> = {};
  const resolveModule = (moduleName: string): unknown => {
    if (moduleName === "react") return React;
    if (moduleName === "react/jsx-runtime") return jsxRuntime;
    if (moduleName === "./Page1" || moduleName === "./Page2") {
      return { App: StatefulPage };
    }
    throw new Error(`导出工程引用了意外的模块：${moduleName}`);
  };
  // 执行实际生成的导航源码，仅替换各页组件以独立验证路由及卸载行为。
  new Function("require", "exports", compiled.outputText)(resolveModule, moduleExports);
  const isComponent = (value: unknown): value is ComponentType => typeof value === "function";
  const app = moduleExports.App;
  if (!isComponent(app)) throw new Error("导出工程缺少 App 组件");
  return app;
}

function setHash(hash: string): void {
  act(() => {
    window.history.replaceState(null, "", `/${hash}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
  document.title = "";
});

describe("生成的多页面导航运行行为", () => {
  it("路由切换同步浏览器标题，并为未知路由显示页面不存在", () => {
    const App = loadGeneratedApp();
    render(<App />);
    expect(document.title).toBe("首页 - 导航项目");
    setHash("#/details");
    expect(document.title).toBe("详情 - 导航项目");
    setHash("#/missing");
    expect(document.title).toBe("页面不存在 - 导航项目");
  });

  it("空标题页面也不注入默认导航栏", () => {
    const App = loadGeneratedApp({
      ...project,
      pages: project.pages.map((entry, index) => ({
        ...entry,
        page: { ...entry.page, title: index === 0 ? "" : "  \t " },
      })),
    });
    render(<App />);
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByText("未命名页面")).toBeNull();
  });

  it("缺省显示首页，导航改变路由并在重新进入页面时重置状态", async () => {
    const App = loadGeneratedApp();
    render(<App />);
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(document.title).toBe("首页 - 导航项目");
    fireEvent.click(screen.getByRole("button", { name: "页面状态：0" }));
    expect(screen.getByRole("button", { name: "页面状态：1" })).toBeTruthy();

    fireEvent.click(screen.getByRole("link", { name: "详情" }));
    await waitFor(() => {
      expect(window.location.hash).toBe("#/details");
      expect(document.title).toBe("详情 - 导航项目");
      expect(screen.getByRole("button", { name: "页面状态：0" })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("link", { name: "首页" }));
    await waitFor(() => {
      expect(document.title).toBe("首页 - 导航项目");
      expect(screen.getByRole("button", { name: "页面状态：0" })).toBeTruthy();
    });
  });

  it("直接进入路由及重新挂载恢复当前页面，并响应历史变化", () => {
    setHash("#/details");
    const App = loadGeneratedApp();
    const view = render(<App />);
    expect(document.title).toBe("详情 - 导航项目");
    view.unmount();
    render(<App />);
    expect(document.title).toBe("详情 - 导航项目");

    setHash("#/home");
    expect(document.title).toBe("首页 - 导航项目");
    setHash("#/details");
    expect(document.title).toBe("详情 - 导航项目");
  });

  it.each(["#/missing", "#/%68ome", "#/home/", "#/home?test=1"])(
    "未知路由 %s 显示 404 并可返回首页",
    async (hash) => {
      setHash(hash);
      const App = loadGeneratedApp();
      render(<App />);
      expect(screen.getByRole("heading", { name: "404 · 页面不存在" })).toBeTruthy();
      expect(document.querySelector('[aria-current="page"]')).toBeNull();
      fireEvent.click(screen.getByRole("link", { name: "返回首页" }));
      await waitFor(() => {
        expect(document.title).toBe("首页 - 导航项目");
        expect(screen.queryByRole("heading", { name: "404 · 页面不存在" })).toBeNull();
      });
    },
  );
});
