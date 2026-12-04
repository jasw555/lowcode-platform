// @vitest-environment jsdom

import type { ComponentLayout, JsonObject, LowCodeComponentCommands, LowCodeEventContext, MaterialMethodConfig, PageSchema, ProjectRoute } from "@low-code/core";
import { materialMetaRegistry } from "@low-code/materials";
import { act, cleanup, fireEvent, render, renderHook } from "@testing-library/react";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";

import { generateAppSource } from "../export/generateAppAst";
import { GENERATED_LOW_CODE_RUNTIME_SOURCE } from "../export/generatedRuntimeTemplate";
import { createExportPage } from "./testPages";

interface RuntimeNode {
  readonly props: JsonObject;
  readonly layout?: ComponentLayout;
  readonly methods: readonly MaterialMethodConfig[];
}

interface Runtime {
  readonly getStyle: (id: string) => React.CSSProperties;
  readonly getContentStyle: (id: string) => React.CSSProperties;
  readonly createEventContext: (sourceId: string, eventName: string) => LowCodeEventContext;
  readonly runEvent: (context: LowCodeEventContext, steps: readonly (() => unknown)[]) => void | Promise<void>;
  readonly renderError: () => React.ReactElement | null;
  readonly components: LowCodeComponentCommands;
  readonly getRef: (id: string) => (instance: unknown) => void;
}

type RuntimeState = Readonly<Record<string, RuntimeNode>>;
type RuntimeHook = (state: RuntimeState, routes?: readonly ProjectRoute[]) => Runtime;

/** 执行实际出码产物；只替换模块加载器，不复制被测运行时算法。 */
function loadSource(source: string, resolveModule: (name: string) => unknown): Record<string, unknown> {
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports: Record<string, unknown> = {};
  new Function("require", "exports", compiled.outputText)(resolveModule, exports);
  return exports;
}

const runtimeModule = loadSource(GENERATED_LOW_CODE_RUNTIME_SOURCE, (name) => {
  if (name === "react") return React;
  throw new Error(`意外运行时依赖：${name}`);
});
const isRuntimeHook = (value: unknown): value is RuntimeHook => typeof value === "function";
const exportedHook = runtimeModule.useLowCodeRuntime;
if (!isRuntimeHook(exportedHook)) throw new Error("未生成运行时 Hook");
const useGeneratedRuntime = exportedHook;

function createState(): RuntimeState {
  return {
    node: {
      props: { value: "初始值" },
      layout: { mode: "absolute", x: 10, y: 20, zIndex: 0, width: 100, height: 50 },
      methods: [{ name: "accept", label: "接收", description: "测试方法", parameters: [{ name: "value", label: "值", type: "json" }], returns: "void" }],
    },
  };
}

afterEach(cleanup);

describe("独立导出运行时与页面协议一致", () => {
  it("导出布局包含透明度，运行态允许 0 并拒绝越界修改", (): void => {
    const { result } = renderHook(() => useGeneratedRuntime(createState()));
    act((): void => result.current.components.setLayout("node", { opacity: 0 }));
    expect(result.current.getStyle("node").opacity).toBe(0);
    expect(result.current.getContentStyle("node").height).toBe("100%");
    expect(() => result.current.components.setLayout("node", { opacity: 2 })).toThrow();
    expect(result.current.components.getLayout("node").opacity).toBe(0);
    const page = createExportPage();
    const source = generateAppSource({ ...page, components: page.components.map((node) => ({ ...node,
      layout: { mode: "absolute", x: 0, y: 0, opacity: 0 },
    })) }, materialMetaRegistry);
    expect(source).toContain("opacity: 0");
  });
  it("同步自定义动作之间不引入异步等待，后续步骤仍能读取 currentTarget", (): void => {
    const page = createExportPage();
    const input: PageSchema = { ...page, components: page.components.filter((node) => node.id !== "button-custom").map((node) => node.id === "button-alert" ? {
      ...node, events: { click: { kind: "sequence", actions: [
        { kind: "customCode", source: "() => 1" },
        { kind: "customCode", source: '(event, ctx) => { if (event && typeof event === "object" && "currentTarget" in event && event.currentTarget instanceof HTMLElement) ctx.components.setProps("text-special", { text: event.currentTarget.textContent || "" }); }' },
      ] } },
    } : node) };
    const trackedHook = vi.fn(useGeneratedRuntime);
    const app = loadSource(generateAppSource(input, materialMetaRegistry), (name) => {
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name === "./lowCodeRuntime") return { useLowCodeRuntime: trackedHook };
      if (name === "./components/Text") return { Text: (): null => null };
      if (name === "./components/Button") return { Button: (props: React.ComponentProps<"button"> & { text: string }): React.ReactElement => <button onClick={props.onClick}>{props.text}</button> };
      throw new Error(`意外依赖：${name}`);
    });
    const isComponent = (value: unknown): value is React.ComponentType => typeof value === "function";
    if (!isComponent(app.App)) throw new Error("未生成 App");
    const view = render(React.createElement(app.App));
    fireEvent.click(view.getByRole("button", { name: "弹窗" }));
    const runtime = trackedHook.mock.results[0]?.value;
    if (!isRuntime(runtime)) throw new Error("缺少运行时");
    expect(runtime.components.getProps("text-special").text).toBe("弹窗");
  });
  it("事件命令支持负数、路由及异步步骤，失败显示定位信息", async (): Promise<void> => {
    const routes = [{ pageId: "home", path: "/", title: "首页" }, { pageId: "details", path: "/details", title: "详情" }];
    const { result, unmount } = renderHook(() => useGeneratedRuntime(createState(), routes));
    const context = result.current.createEventContext("node", "click");
    await act(async () => {
      await result.current.runEvent(context, [
        () => context.components.setLayout("node", { zIndex: -1 }),
        async () => { await Promise.resolve(); context.router.navigateTo("details", { replace: true }); },
      ]);
    });
    expect(result.current.components.getLayout("node").zIndex).toBe(-1);
    expect(window.location.hash).toBe("#/details");
    const next = vi.fn();
    await act(async () => {
      await result.current.runEvent(context, [() => Promise.reject(new Error("异步失败")), next]);
    });
    expect(next).not.toHaveBeenCalled();
    render(result.current.renderError());
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("组件 node · click · 动作 1：异步失败");
    unmount();
    expect(context.signal.aborted).toBe(true);
    expect(() => context.components.setProps("node", { value: "迟到" })).toThrow(/页面已离开/);
    expect(() => context.router.navigate("/")).toThrow(/页面已离开/);
    window.history.replaceState(null, "", "/");
  });

  it("StrictMode 重放挂载后，新事件有效，卸载取消未完成步骤", async (): Promise<void> => {
    const { result, unmount } = renderHook(() => useGeneratedRuntime(createState()), { wrapper: React.StrictMode });
    const context = result.current.createEventContext("node", "click");
    expect(context.signal.aborted).toBe(false);
    const after = vi.fn();
    const pending = result.current.runEvent(context, [() => Promise.resolve(), after]);
    unmount();
    await pending;
    expect(after).not.toHaveBeenCalled();
  });
  it.each(["toString", "constructor", "__proto__"])("拒绝未声明的继承属性目标 %s", (id) => {
    const { result } = renderHook(() => useGeneratedRuntime(createState()));
    expect(() => result.current.components.getProps(id)).toThrow(/不存在的目标组件/);
  });

  it("将 __proto__ 组件 ID 生成为普通自有键，状态更新后仍可切换回初始值", () => {
    const page = createExportPage();
    const first = page.components[0];
    if (first === undefined) throw new Error("缺少测试节点");
    const input: PageSchema = { ...page, components: [{ ...first, id: "__proto__" }] };
    const trackedHook = vi.fn(useGeneratedRuntime);
    const appModule = loadSource(generateAppSource(input, materialMetaRegistry), (name) => {
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name === "./lowCodeRuntime") return { useLowCodeRuntime: trackedHook };
      if (name === "./components/Text") return { Text: (): null => null };
      throw new Error(`意外页面依赖：${name}`);
    });
    const isComponent = (value: unknown): value is React.ComponentType => typeof value === "function";
    const App = appModule.App;
    if (!isComponent(App)) throw new Error("未生成 App");
    render(<App />);
    const initial = trackedHook.mock.calls[0]?.[0];
    expect(initial).toBeDefined();
    expect(Object.hasOwn(initial ?? {}, "__proto__")).toBe(true);
    const runtime = trackedHook.mock.results[0]?.value;
    if (!isRuntime(runtime)) throw new Error("未捕获运行时");
    act(() => runtime.components.toggleProp("__proto__", "text", "更新"));
    act(() => runtime.components.toggleProp("__proto__", "text", "更新"));
    expect(runtime.components.getProps("__proto__")).toEqual(first.props);
  });

  it.each([{ x: 100_001 }, { y: 100_001 }, { width: 100_001 }, { height: 100_001 }, { zIndex: 0.5 }, { zIndex: 10_000 }, { zIndex: -10_000 }])(
    "拒绝超出 core 协议的布局补丁 %j，失败不改状态", (patch) => {
      const { result } = renderHook(() => useGeneratedRuntime(createState()));
      expect(() => result.current.components.setLayout("node", patch)).toThrow(/布局/);
      expect(result.current.components.getLayout("node")).toEqual(createState().node?.layout);
    },
  );

  it("拒绝稀疏及访问器方法参数，且不执行 getter 或实例方法", () => {
    const getter = vi.fn(() => "内容");
    const accessor: string[] = [];
    Object.defineProperty(accessor, "0", { enumerable: true, get: getter });
    const { result } = renderHook(() => useGeneratedRuntime(createState()));
    const accept = vi.fn();
    result.current.getRef("node")({ accept });
    expect(() => result.current.components.invoke("node", "accept", new Array<string>(1))).toThrow();
    expect(() => result.current.components.invoke("node", "accept", accessor)).toThrow();
    expect(getter).not.toHaveBeenCalled();
    expect(accept).not.toHaveBeenCalled();
  });

  it("拒绝属性补丁中的稀疏数组、Symbol 和非枚举属性", () => {
    const { result } = renderHook(() => useGeneratedRuntime(createState()));
    const symbolValue = { value: "值", [Symbol("隐藏")]: "值" };
    const hiddenValue = Object.defineProperty({ value: "值" }, "hidden", { value: "不可枚举" });
    for (const patch of [{ value: new Array<string>(1) }, symbolValue, hiddenValue]) {
      expect(() => result.current.components.setProps("node", patch)).toThrow(/JSON/);
    }
    expect(result.current.components.getProps("node")).toEqual({ value: "初始值" });
  });

  it("边界合法布局立即可读，同次事件的后续命令读取到最新值", () => {
    const { result } = renderHook(() => useGeneratedRuntime(createState()));
    act(() => {
      result.current.components.setLayout("node", { x: 100_000, width: 100_000, zIndex: -9_999 });
      expect(result.current.components.getLayout("node").x).toBe(100_000);
      result.current.components.setProps("node", { value: "新值" });
      expect(result.current.components.getProps("node").value).toBe("新值");
    });
  });

  it("方法 ref 跨重渲染稳定、保留实例 this，卸载后拒绝再调用", () => {
    const { result, rerender } = renderHook(() => useGeneratedRuntime(createState()));
    const ref = result.current.getRef("node");
    const instance = {
      value: "未调用",
      accept(this: { value: string }, value: string): void { this.value = value; },
    };
    ref(instance);
    result.current.components.invoke("node", "accept", ["已调用"]);
    expect(instance.value).toBe("已调用");
    rerender();
    expect(result.current.getRef("node")).toBe(ref);
    ref(null);
    expect(() => result.current.components.invoke("node", "accept", ["卸载后"])).toThrow(/实例/);
  });
});

function isRuntime(value: unknown): value is Runtime {
  return typeof value === "object" && value !== null && "components" in value && "getRef" in value;
}
