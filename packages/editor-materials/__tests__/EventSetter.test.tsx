import "@testing-library/jest-dom/vitest";
import { eventBindingSchema, type EventBinding, type MaterialMethodConfig, type PageSchema } from "@low-code/core";
import { createEditorStore, EditorNodeProvider, EditorProvider, useEditorNode, useEditorStoreApi, type EditorStore } from "@low-code/editor-engine";
import * as materials from "@low-code/materials";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EventSetter } from "../setters/EventSetter";

const testMethod: MaterialMethodConfig = {
  name: "setValue",
  label: "设置值",
  description: "测试物料的字符串参数方法",
  parameters: [{ name: "value", label: "值", type: "string", required: true }],
  returns: "void",
};

beforeEach((): void => {
  vi.stubGlobal("matchMedia", (query: string): MediaQueryList => ({
    matches: false, media: query, onchange: null,
    addListener: (): void => undefined, removeListener: (): void => undefined,
    addEventListener: (): void => undefined, removeEventListener: (): void => undefined,
    dispatchEvent: (): boolean => false,
  }));
});

afterEach((): void => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function BoundEventSetter({ disabled = false }: { readonly disabled?: boolean }): React.JSX.Element {
  const node = useEditorNode();
  const store = useEditorStoreApi();
  return <EventSetter
    config={{ eventName: "click", label: "点击", setter: "EventSetter", propName: "onClick" }}
    value={node.events.click}
    disabled={disabled}
    onChange={(value): void => {
      store.setEvents(node.id, value === undefined ? {} : { click: eventBindingSchema.parse(value) });
    }}
  />;
}

function createEventStore(binding: EventBinding, targetName: "Input" | "Table" | "Select" = "Table"): EditorStore {
  const meta = materials.materialMetaRegistry[targetName];
  const page: PageSchema = {
    schemaVersion: 1, id: "events", title: "事件测试", canvas: { width: 800, height: 600 },
    components: [
      { id: "button", componentName: "Button", props: materials.buttonDefaultProps, events: { click: binding }, children: [] },
      { id: "target", componentName: targetName, props: meta.defaultProps, children: [] },
    ],
  };
  return createEditorStore(page, {
    ...materials.materialMetaRegistry,
    Input: { ...materials.materialMetaRegistry.Input, methods: [testMethod] },
  });
}

describe("事件设置器的协议与草稿同步", (): void => {
  it.each([
    ["Table", "title", ["列配置", "表格数据"]],
    ["Select", "label", ["选项"]],
  ] as const)("%s 的切换动作不提供数组属性，设置动作仍可编辑数组", (targetName, property, excluded): void => {
    const store = createEventStore({
      kind: "action", action: "toggleComponentState",
      args: { targetId: "target", source: "props", property, value: "新标题" },
    }, targetName);
    render(<EditorProvider store={store}><EditorNodeProvider id="button"><BoundEventSetter /></EditorNodeProvider></EditorProvider>);
    const field = screen.getByRole("combobox", { name: "联动目标属性" });
    fireEvent.mouseDown(field);
    for (const label of excluded) expect(screen.queryByText(label)).toBeNull();
    expect(screen.getByText("布局 · 图层层级")).toBeInTheDocument();

    act((): void => store.setEvents("button", {
      click: { kind: "action", action: "setComponentProps", args: { targetId: "target", props: { [property]: "新标题" } } },
    }));
    for (const label of excluded) expect(screen.getByText(label)).toBeInTheDocument();
  });

  it("方法参数在撤销/重做后同步，清除旧错误并保留焦点", (): void => {
    const readMeta = materials.getMaterialMeta;
    vi.spyOn(materials, "getMaterialMeta").mockImplementation((name): ReturnType<typeof readMeta> => {
      const meta = readMeta(name);
      return name === "Input" && meta !== undefined ? { ...meta, methods: [testMethod] } : meta;
    });
    const store = createEventStore({
      kind: "action", action: "invokeComponentMethod", args: { targetId: "target", method: "setValue", arguments: ["初始值"] },
    }, "Input");
    render(<EditorProvider store={store}><EditorNodeProvider id="button"><BoundEventSetter /></EditorNodeProvider></EditorProvider>);
    const field = screen.getByRole("textbox", { name: "组件方法参数" });
    act((): void => field.focus());
    fireEvent.change(field, { target: { value: '["新值"]' } });
    expect(store.getSnapshot().canUndo).toBe(true);
    fireEvent.change(field, { target: { value: "[" } });
    expect(screen.getByText("参数不是合法 JSON")).toBeInTheDocument();

    act((): void => store.undo());
    expect(field).toHaveValue('[\n  "初始值"\n]');
    expect(screen.queryByText("参数不是合法 JSON")).toBeNull();
    expect(field).toHaveFocus();
    act((): void => store.redo());
    expect(field).toHaveValue('[\n  "新值"\n]');
    expect(screen.getByRole("textbox", { name: "组件方法参数" })).toBe(field);
  });

  it("禁用事件设置器时，方法参数与序列编辑操作均不可用", (): void => {
    const readMeta = materials.getMaterialMeta;
    vi.spyOn(materials, "getMaterialMeta").mockImplementation((name): ReturnType<typeof readMeta> => {
      const meta = readMeta(name);
      return name === "Input" && meta !== undefined ? { ...meta, methods: [testMethod] } : meta;
    });
    const store = createEventStore({
      kind: "action", action: "invokeComponentMethod", args: { targetId: "target", method: "setValue", arguments: ["初始值"] },
    }, "Input");
    render(<EditorProvider store={store}><EditorNodeProvider id="button"><BoundEventSetter disabled /></EditorNodeProvider></EditorProvider>);
    expect(screen.getByRole("textbox", { name: "组件方法参数" })).toBeDisabled();
    act((): void => store.setEvents("button", { click: {
      kind: "sequence", actions: [
        { kind: "action", action: "alert", args: { message: "一" } },
        { kind: "action", action: "alert", args: { message: "二" } },
      ],
    } }));
    expect(screen.getByRole("button", { name: /增加动作/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "动作 1 下移" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "动作 2 上移" })).toBeDisabled();
  });
});
