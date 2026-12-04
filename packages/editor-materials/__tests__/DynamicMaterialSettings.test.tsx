import type { PageSchema } from "@low-code/core";
import {
  createEditorStore,
  EditorNodeProvider,
  EditorProvider,
} from "@low-code/editor-engine";
import { buttonDefaultProps, materialMetaRegistry } from "@low-code/materials";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DynamicMaterialSettings } from "../setters/DynamicMaterialSettings";

const initialPage: PageSchema = {
  schemaVersion: 1,
  id: "settings-page",
  title: "设置测试",
  canvas: { width: 800, height: 600 },
  components: [{
    id: "button-1",
    componentName: "Button",
    props: buttonDefaultProps,
    layout: { mode: "absolute", x: 20, y: 30, width: 120, height: 40 },
    children: [],
  }],
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string): MediaQueryList => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: (): void => undefined,
    removeListener: (): void => undefined,
    addEventListener: (): void => undefined,
    removeEventListener: (): void => undefined,
    dispatchEvent: (): boolean => false,
  }));
});

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("属性面板合法文档与输入草稿", () => {
  it("旧图表在 option 编辑器显示等效配置，编辑和撤销不丢失原数据", () => {
    const legacyProps = {
      title: "原有图表", data: [{ name: "历史数据", value: 42 }], seriesName: "销量",
      color: "#123456", textColor: "#475569", backgroundColor: "#ffffff",
      showLegend: true, showLabel: false,
    };
    const page: PageSchema = { ...initialPage, components: [{
      id: "chart-1", componentName: "BarChart", props: legacyProps, children: [],
      layout: { mode: "absolute", x: 20, y: 20, width: 480, height: 300 },
    }] };
    const store = createEditorStore(page, materialMetaRegistry);
    const view = render(
      <EditorProvider store={store}>
        <EditorNodeProvider id="chart-1"><DynamicMaterialSettings /></EditorNodeProvider>
      </EditorProvider>,
    );
    const input = view.getByRole("textbox", { name: "ECharts option JSON" });
    expect(input).toHaveProperty("value", expect.stringContaining("历史数据"));
    expect(view.queryByText("图表颜色")).toBeNull();
    const option = { title: { text: "修改后的标题" }, series: [{ type: "pie", data: [{ name: "新数据", value: 10 }] }] };
    fireEvent.change(input, { target: { value: JSON.stringify(option) } });
    fireEvent.blur(input);
    expect(store.getSnapshot().nodes.get("chart-1")?.props.option).toEqual(option);
    act(() => store.undo());
    expect(input).toHaveProperty("value", expect.stringContaining("历史数据"));
    expect(store.getSnapshot().nodes.get("chart-1")?.props).toEqual(legacyProps);
  });

  it("颜色输入可清空再修正，失败不入历史，撤销会清除旧草稿", () => {
    const store = createEditorStore(initialPage, materialMetaRegistry);
    const view = render(
      <EditorProvider store={store}>
        <EditorNodeProvider id="button-1"><DynamicMaterialSettings /></EditorNodeProvider>
      </EditorProvider>,
    );
    const colorInput = view.getByDisplayValue(buttonDefaultProps.backgroundColor);
    fireEvent.change(colorInput, { target: { value: "" } });
    expect(view.getByText("当前输入尚未保存")).toBeDefined();
    expect(colorInput).toHaveProperty("value", "");
    expect(store.getSnapshot().nodes.get("button-1")?.props.backgroundColor).toBe(buttonDefaultProps.backgroundColor);
    expect(store.getSnapshot().canUndo).toBe(false);

    fireEvent.change(colorInput, { target: { value: "#FF0000" } });
    expect(store.getSnapshot().nodes.get("button-1")?.props.backgroundColor).toBe("#FF0000");
    expect(view.queryByText("当前输入尚未保存")).toBeNull();

    fireEvent.change(colorInput, { target: { value: "" } });
    expect(view.getByText("当前输入尚未保存")).toBeDefined();
    act(() => store.undo());
    expect(view.getByDisplayValue(buttonDefaultProps.backgroundColor)).toBe(colorInput);
    expect(view.queryByText("当前输入尚未保存")).toBeNull();
    expect(store.getSnapshot().canUndo).toBe(false);
    act(() => store.redo());
    expect(view.getByDisplayValue("#FF0000")).toBe(colorInput);
  });

  it("自定义代码清空时保留事件草稿，只有明确移除才删除绑定", () => {
    const source = "() => {}";
    const page: PageSchema = {
      ...initialPage,
      components: initialPage.components.map((node) => ({
        ...node,
        events: { click: { kind: "customCode", source } },
      })),
    };
    const store = createEditorStore(page, materialMetaRegistry);
    const view = render(
      <EditorProvider store={store}>
        <EditorNodeProvider id="button-1"><DynamicMaterialSettings /></EditorNodeProvider>
      </EditorProvider>,
    );
    const codeInput = view.getByDisplayValue(source);
    fireEvent.change(codeInput, { target: { value: "" } });
    expect(codeInput).toHaveProperty("value", "");
    expect(store.getSnapshot().nodes.get("button-1")?.events.click).toEqual({ kind: "customCode", source });
    expect(store.getSnapshot().canUndo).toBe(false);
    fireEvent.change(codeInput, { target: { value: "(event) => {}" } });
    expect(store.getSnapshot().nodes.get("button-1")?.events.click).toEqual({ kind: "customCode", source: "(event) => {}" });
    expect(view.queryByText("当前输入尚未保存")).toBeNull();
    fireEvent.click(view.getByRole("button", { name: /移除事件/ }));
    expect(store.getSnapshot().nodes.get("button-1")?.events.click).toBeUndefined();
  });
});
