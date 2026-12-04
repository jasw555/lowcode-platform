import { createEditorStore, EDITOR_ROOT_NODE_ID, EditorProvider } from "@low-code/editor-engine";
import * as materials from "@low-code/materials";
import { materialMetaRegistry } from "@low-code/materials";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SettingPanel } from "../components/SettingPanel";
import { createNestedPage } from "./testPages";

beforeEach((): void => {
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

afterEach((): void => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("属性面板组件尺寸", (): void => {
  it.each(["container-1", "button-1"])("%s 的不透明度可设为 0，并支持撤销和重做", (id: string): void => {
    const store = createEditorStore(createNestedPage(), materialMetaRegistry);
    store.selectNode(id);
    const view = render(<EditorProvider store={store}><SettingPanel /></EditorProvider>);
    const opacity = view.getByRole("spinbutton", { name: "组件不透明度" });
    expect(opacity).toHaveProperty("value", "100");
    fireEvent.change(opacity, { target: { value: "0" } });
    expect(store.getSnapshot().nodes.get(id)?.layout?.opacity).toBe(0);
    act((): void => store.undo());
    expect(opacity).toHaveProperty("value", "100");
    act((): void => store.redo());
    expect(opacity).toHaveProperty("value", "0");
  });
  it.each([false, true])("父 DOM 缺失或被内容撑大时，宽高上限仍服从 DSL 边界（DOM：%s）", (hasDom: boolean): void => {
    const store = createEditorStore(createNestedPage(), materialMetaRegistry);
    if (hasDom) {
      const parent = document.createElement("div");
      Object.defineProperties(parent, { clientWidth: { value: 1200 }, clientHeight: { value: 900 } });
      store.registerDom("container-1", parent);
    }
    store.selectNode("button-1");
    const view = render(<EditorProvider store={store}><SettingPanel /></EditorProvider>);
    expect(view.getByRole("spinbutton", { name: "组件宽度" }).getAttribute("aria-valuemax")).toBe("460");
    expect(view.getByRole("spinbutton", { name: "组件高度" }).getAttribute("aria-valuemax")).toBe("260");
  });

  it("卡片内子节点的宽高上限取实际定位内容区，不取卡片外框", (): void => {
    const store = createEditorStore(createNestedPage(), materialMetaRegistry);
    const wrapper = document.createElement("div");
    const content = document.createElement("div");
    const node = document.createElement("div");
    Object.defineProperties(wrapper, { clientWidth: { value: 480 }, clientHeight: { value: 360 } });
    Object.defineProperties(content, { clientWidth: { value: 450 }, clientHeight: { value: 300 } });
    Object.defineProperty(node, "offsetParent", { value: content });
    store.registerDom("container-1", wrapper);
    store.registerDom("button-1", node);
    store.selectNode("button-1");
    const view = render(<EditorProvider store={store}><SettingPanel /></EditorProvider>);
    expect(view.getByRole("spinbutton", { name: "组件宽度" }).getAttribute("aria-valuemax")).toBe("430");
    expect(view.getByRole("spinbutton", { name: "组件高度" }).getAttribute("aria-valuemax")).toBe("200");
  });

  it("宽高输入保留可访问名称与单位，并且不触发弃用警告", (): void => {
    const errors = vi.spyOn(console, "error").mockImplementation((): void => undefined);
    const warnings = vi.spyOn(console, "warn").mockImplementation((): void => undefined);
    const store = createEditorStore(createNestedPage(), materialMetaRegistry);
    store.selectNode("button-1");
    const view = render(<EditorProvider store={store}><SettingPanel /></EditorProvider>);

    expect(view.getByRole("spinbutton", { name: "组件宽度" })).toHaveProperty("value", "120");
    expect(view.getByRole("spinbutton", { name: "组件高度" })).toHaveProperty("value", "24");
    expect(view.getByText("宽")).toBeDefined();
    expect(view.getByText("高")).toBeDefined();
    expect(view.getAllByText("px")).toHaveLength(4);
    const inputNumberWarnings = [...errors.mock.calls, ...warnings.mock.calls]
      .map((args: unknown[]): string => args.map(String).join(" "))
      .filter((message: string): boolean => message.includes("[antd: InputNumber]"));
    expect(inputNumberWarnings).toEqual([]);
  });

  it("尺寸可编辑、清空保留原值，越界失焦后收敛到限制并支持撤销", (): void => {
    const store = createEditorStore(createNestedPage(), materialMetaRegistry);
    const parent = document.createElement("div");
    Object.defineProperties(parent, {
      clientWidth: { value: 480 },
      clientHeight: { value: 360 },
    });
    store.registerDom("container-1", parent);
    store.selectNode("button-1");
    const view = render(<EditorProvider store={store}><SettingPanel /></EditorProvider>);
    const width = view.getByRole("spinbutton", { name: "组件宽度" });
    const height = view.getByRole("spinbutton", { name: "组件高度" });

    fireEvent.change(width, { target: { value: "240" } });
    fireEvent.change(height, { target: { value: "72" } });
    expect(store.getSnapshot().nodes.get("button-1")?.layout).toMatchObject({ width: 240, height: 72 });
    act((): void => store.undo());
    expect(height).toHaveProperty("value", "24");
    act((): void => store.redo());
    expect(height).toHaveProperty("value", "72");

    fireEvent.change(width, { target: { value: "" } });
    expect(store.getSnapshot().nodes.get("button-1")?.layout?.width).toBe(240);
    fireEvent.change(width, { target: { value: "999" } });
    fireEvent.blur(width);
    expect(store.getSnapshot().nodes.get("button-1")?.layout?.width).toBe(460);
    fireEvent.change(height, { target: { value: "1" } });
    fireEvent.blur(height);
    expect(store.getSnapshot().nodes.get("button-1")?.layout?.height).toBe(24);
  });
});

describe("属性面板组件坐标", (): void => {
  it("显示直属父容器坐标，移动子节点不改变父节点、尺寸和事件", (): void => {
    const store = createEditorStore(createNestedPage(), materialMetaRegistry);
    store.selectNode("button-1");
    const originalParentLayout = store.getSnapshot().nodes.get("container-1")?.layout;
    const originalButton = store.exportPage().components[0]?.children[1];
    const view = render(<EditorProvider store={store}><SettingPanel /></EditorProvider>);
    const x = view.getByRole("spinbutton", { name: "组件 X 坐标" });
    const y = view.getByRole("spinbutton", { name: "组件 Y 坐标" });

    expect(x).toHaveProperty("value", "20");
    expect(y).toHaveProperty("value", "100");
    fireEvent.change(x, { target: { value: "80" } });
    fireEvent.change(y, { target: { value: "140" } });

    const button = store.exportPage().components[0]?.children[1];
    expect(button?.layout).toEqual({ ...originalButton?.layout, x: 80, y: 140 });
    expect(button?.props).toEqual(originalButton?.props);
    expect(button?.events).toEqual(originalButton?.events);
    expect(store.getSnapshot().nodes.get("container-1")?.layout).toBe(originalParentLayout);
  });

  it("未挂载 DOM 时按直属父布局边界限制坐标，负值归零且小数取整", (): void => {
    const store = createEditorStore(createNestedPage(), materialMetaRegistry);
    store.selectNode("button-1");
    const view = render(<EditorProvider store={store}><SettingPanel /></EditorProvider>);
    const x = view.getByRole("spinbutton", { name: "组件 X 坐标" });
    const y = view.getByRole("spinbutton", { name: "组件 Y 坐标" });

    fireEvent.change(x, { target: { value: "9999" } });
    fireEvent.blur(x);
    fireEvent.change(y, { target: { value: "9999" } });
    fireEvent.blur(y);
    expect(store.getSnapshot().nodes.get("button-1")?.layout).toMatchObject({ x: 360, y: 336 });
    expect(x).toHaveProperty("value", "360");
    expect(y).toHaveProperty("value", "336");

    fireEvent.change(x, { target: { value: "-10" } });
    fireEvent.blur(x);
    fireEvent.change(y, { target: { value: "47.6" } });
    fireEvent.blur(y);
    expect(store.getSnapshot().nodes.get("button-1")?.layout).toMatchObject({ x: 0, y: 48 });
  });

  it("根组件按页面边界限制坐标，移动容器保留子节点的相对坐标", (): void => {
    const store = createEditorStore(createNestedPage(), materialMetaRegistry);
    store.selectNode("container-1");
    const childrenBefore = store.exportPage().components[0]?.children;
    const view = render(<EditorProvider store={store}><SettingPanel /></EditorProvider>);
    const x = view.getByRole("spinbutton", { name: "组件 X 坐标" });
    const y = view.getByRole("spinbutton", { name: "组件 Y 坐标" });

    fireEvent.change(x, { target: { value: "9999" } });
    fireEvent.blur(x);
    fireEvent.change(y, { target: { value: "9999" } });
    fireEvent.blur(y);
    expect(store.getSnapshot().nodes.get("container-1")?.layout).toMatchObject({ x: 720, y: 540 });
    expect(store.exportPage().components[0]?.children).toEqual(childrenBefore);
  });

  it("坐标上限使用实际定位父元素和未缩放组件尺寸，并向下取整可用空间", (): void => {
    const store = createEditorStore(createNestedPage(), materialMetaRegistry);
    const wrapper = document.createElement("div");
    const positionParent = document.createElement("div");
    const button = document.createElement("div");
    Object.defineProperties(wrapper, {
      clientWidth: { value: 480 },
      clientHeight: { value: 360 },
    });
    Object.defineProperties(positionParent, {
      clientWidth: { value: 478.5 },
      clientHeight: { value: 358.5 },
    });
    Object.defineProperties(button, {
      offsetParent: { value: positionParent },
      offsetWidth: { value: 120 },
      offsetHeight: { value: 40 },
    });
    store.registerDom("container-1", wrapper);
    store.registerDom("button-1", button);
    store.selectNode("button-1");
    const view = render(<EditorProvider store={store}><SettingPanel /></EditorProvider>);
    const x = view.getByRole("spinbutton", { name: "组件 X 坐标" });
    const y = view.getByRole("spinbutton", { name: "组件 Y 坐标" });

    fireEvent.change(x, { target: { value: "9999" } });
    fireEvent.blur(x);
    fireEvent.change(y, { target: { value: "9999" } });
    fireEvent.blur(y);
    expect(store.getSnapshot().nodes.get("button-1")?.layout).toMatchObject({ x: 358, y: 318 });
  });

  it("DOM 比父布局大时仍服从文档边界，清空和非有限输入不破坏合法坐标", (): void => {
    const store = createEditorStore(createNestedPage(), materialMetaRegistry);
    const parent = document.createElement("div");
    Object.defineProperties(parent, {
      clientWidth: { value: 1200 },
      clientHeight: { value: 900 },
    });
    store.registerDom("container-1", parent);
    store.selectNode("button-1");
    const view = render(<EditorProvider store={store}><SettingPanel /></EditorProvider>);
    const x = view.getByRole("spinbutton", { name: "组件 X 坐标" });

    for (const value of ["", "NaN", "Infinity", "-Infinity"]) {
      fireEvent.change(x, { target: { value } });
      fireEvent.blur(x);
      expect(store.getSnapshot().nodes.get("button-1")?.layout?.x).toBe(20);
    }
    expect(store.getSnapshot().canUndo).toBe(false);
    fireEvent.change(x, { target: { value: "9999" } });
    fireEvent.blur(x);
    expect(store.getSnapshot().nodes.get("button-1")?.layout?.x).toBe(360);
  });

  it("同一坐标连续输入合并撤销，切换坐标轴或节点形成独立记录", (): void => {
    vi.spyOn(Date, "now").mockReturnValue(1000);
    const store = createEditorStore(createNestedPage(), materialMetaRegistry);
    store.selectNode("button-1");
    const view = render(<EditorProvider store={store}><SettingPanel /></EditorProvider>);
    const x = view.getByRole("spinbutton", { name: "组件 X 坐标" });
    const y = view.getByRole("spinbutton", { name: "组件 Y 坐标" });

    fireEvent.change(x, { target: { value: "30" } });
    fireEvent.change(x, { target: { value: "40" } });
    fireEvent.change(x, { target: { value: "50" } });
    fireEvent.change(y, { target: { value: "120" } });
    act((): void => store.undo());
    expect(store.getSnapshot().nodes.get("button-1")?.layout).toMatchObject({ x: 50, y: 100 });
    act((): void => store.undo());
    expect(store.getSnapshot().nodes.get("button-1")?.layout).toMatchObject({ x: 20, y: 100 });
    expect(store.getSnapshot().canUndo).toBe(false);
    act((): void => store.redo());
    expect(x).toHaveProperty("value", "50");
    act((): void => store.selectNode("text-1"));
    fireEvent.change(view.getByRole("spinbutton", { name: "组件 X 坐标" }), { target: { value: "60" } });
    act((): void => store.undo());
    expect(store.getSnapshot().nodes.get("text-1")?.layout?.x).toBe(20);
    expect(store.getSnapshot().nodes.get("button-1")?.layout?.x).toBe(50);
  });

  it("根画布和不允许移动的物料不显示坐标输入", (): void => {
    const store = createEditorStore(createNestedPage(), materialMetaRegistry);
    store.selectNode(EDITOR_ROOT_NODE_ID);
    const view = render(<EditorProvider store={store}><SettingPanel /></EditorProvider>);
    expect(view.queryByRole("spinbutton", { name: "组件 X 坐标" })).toBeNull();
    const getMaterialMeta = materials.getMaterialMeta;
    vi.spyOn(materials, "getMaterialMeta").mockImplementation((componentName: string) => {
      const meta = getMaterialMeta(componentName);
      return meta === undefined ? undefined : { ...meta, capabilities: { ...meta.capabilities, movable: false } };
    });
    act((): void => store.selectNode("button-1"));
    expect(view.queryByRole("spinbutton", { name: "组件 X 坐标" })).toBeNull();
    expect(view.queryByRole("spinbutton", { name: "组件 Y 坐标" })).toBeNull();
    expect(view.getByRole("spinbutton", { name: "组件宽度" })).toBeDefined();
  });
});
