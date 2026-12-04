import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { ComponentSchema, EventBinding } from "@low-code/core";

import { createEditorStore, EDITOR_ROOT_NODE_ID } from "../index";
import { buttonMaterial, createButton, createPage, registry } from "./fixtures";

afterEach((): void => { vi.useRealTimers(); });

describe("编辑器文档操作", (): void => {
  it("以 PageSchema 建立节点索引，并保持选择、DOM 与导出文档独立", (): void => {
    const input = createPage();
    const store = createEditorStore(input, registry);
    const original = store.getSnapshot();
    const node = original.nodes.get("button-a");
    expect(original.nodes.get(EDITOR_ROOT_NODE_ID)?.childIds).toEqual(["button-a", "button-b"]);
    expect(node?.parentId).toBe(EDITOR_ROOT_NODE_ID);
    store.selectNode("button-a");
    const element = document.createElement("button");
    store.registerDom("button-a", element);
    expect(store.getSnapshot().page).toBe(original.page);
    expect(store.getSnapshot().nodes.get("button-a")).toBe(node);
    expect(node?.dom).toBe(element);
    expect(store.getSnapshot().canUndo).toBe(false);
    expect(store.exportPage()).toEqual(input);
    const exported = store.exportPage();
    Reflect.set(exported.components[0]?.props ?? {}, "text", "导出副本");
    expect(node?.props.text).toBe("button-a");
    store.registerDom("button-a", null);
    expect(node?.dom).toBeNull();
    expect(Object.isFrozen(input.components[0]?.props)).toBe(false);
  });

  it("增加节点应用默认属性并遵循嵌套约束，失败不改变文档和历史", (): void => {
    const store = createEditorStore(createPage(), registry);
    const id = store.addNode({ componentName: "Button", parentId: EDITOR_ROOT_NODE_ID, props: { text: "新按钮" } });
    expect(store.getSnapshot().nodes.get(id)?.props.text).toBe("新按钮");
    expect(store.getSnapshot().selectedNodeId).toBe(id);
    const before = store.getSnapshot();
    expect((): void => { store.addNode({ componentName: "Button", parentId: id }); }).toThrow();
    expect(store.getSnapshot()).toBe(before);
    store.undo();
    expect(store.getSnapshot().nodes.has(id)).toBe(false);
    expect(store.getSnapshot().selectedNodeId).toBeNull();
  });

  it("拒绝非法属性、布局、事件引用与保留 ID", (): void => {
    const store = createEditorStore(createPage(), registry);
    const before = store.getSnapshot();
    expect((): void => { store.setProps("button-a", (draft: Record<string, unknown>): void => { draft.text = 12; }); }).toThrow();
    expect((): void => { store.setProps("button-a", (draft: Record<string, unknown>): void => { draft.text = (): void => {}; }); }).toThrow();
    expect((): void => { store.setLayout("button-a", { mode: "absolute", x: 1000, y: 0, width: 120, height: 40 }); }).toThrow();
    expect((): void => { store.setEvents("button-a", { click: { kind: "action", action: "setComponentProps", args: { targetId: "missing", props: { text: "bad" } } } }); }).toThrow();
    expect(store.getSnapshot()).toBe(before);
    expect(() => createEditorStore(createPage([createButton(EDITOR_ROOT_NODE_ID)]), registry)).toThrow("保留值");
  });

  it("容器删除同时删除后代并清除事件目标，撤销一次完整恢复", (): void => {
    const target = createButton("child");
    const container: ComponentSchema = { ...createButton("container"), componentName: "Container", layout: { mode: "absolute", x: 24, y: 24, width: 400, height: 300 }, children: [target] };
    const events: Record<string, EventBinding> = {
      click: { kind: "sequence", actions: [
        { kind: "action", action: "setComponentProps", args: { targetId: "child", props: { text: "新值" } } },
        { kind: "action", action: "alert", args: { message: "保留动作" } },
      ] },
    };
    const store = createEditorStore(createPage([container, { ...createButton("trigger"), events }]), registry);
    const before = store.exportPage();
    store.selectNode("child");
    store.deleteNode("container");
    expect(store.getSnapshot().nodes.has("child")).toBe(false);
    expect(store.getSnapshot().selectedNodeId).toBeNull();
    expect(store.getSnapshot().nodes.get("trigger")?.events.click).toEqual({ kind: "sequence", actions: [{ kind: "action", action: "alert", args: { message: "保留动作" } }] });
    store.undo();
    expect(store.exportPage()).toEqual(before);
    expect(store.getSnapshot().canUndo).toBe(false);
    store.redo();
    expect(store.getSnapshot().nodes.has("container")).toBe(false);
  });

  it("删除受到物料行为约束，根节点不能删除", (): void => {
    const store = createEditorStore(createPage(), { ...registry, Button: { ...buttonMaterial, editorBehaviors: { ...buttonMaterial.editorBehaviors, deletable: false } } });
    expect((): void => { store.deleteNode("button-a"); }).toThrow("不允许删除");
    expect((): void => { store.deleteNode(EDITOR_ROOT_NODE_ID); }).toThrow();
    expect(store.getSnapshot().canUndo).toBe(false);
  });

  it("只更新改动节点的引用，空操作不通知、不写入历史", (): void => {
    const store = createEditorStore(createPage(), registry);
    const before = store.getSnapshot();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.setProps("button-a", (draft: Record<string, unknown>): void => { draft.text = "button-a"; });
    expect(store.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
    store.setProps("button-a", (draft: Record<string, unknown>): void => { draft.text = "已更新"; });
    expect(store.getSnapshot().nodes.get("button-a")).not.toBe(before.nodes.get("button-a"));
    expect(store.getSnapshot().nodes.get("button-b")).toBe(before.nodes.get("button-b"));
    expect(store.getSnapshot().nodes.get(EDITOR_ROOT_NODE_ID)).toBe(before.nodes.get(EDITOR_ROOT_NODE_ID));
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    store.undo();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("通知期间重新订阅不会重复消费同一次提交，新增订阅从下一次提交生效", (): void => {
    const store = createEditorStore(createPage(), registry);
    const addedListener = vi.fn();
    let unsubscribe = (): void => undefined;
    const listener = vi.fn((): void => {
      unsubscribe();
      // 限制旧实现的重复次数，避免测试因 Set 的动态遍历陷入无限循环。
      if (listener.mock.calls.length === 1) {
        unsubscribe = store.subscribe(listener);
        store.subscribe(addedListener);
      }
    });
    unsubscribe = store.subscribe(listener);

    store.selectNode("button-a");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(addedListener).not.toHaveBeenCalled();
    store.selectNode("button-b");
    expect(listener).toHaveBeenCalledTimes(2);
    expect(addedListener).toHaveBeenCalledTimes(1);
    store.selectNode();
    expect(listener).toHaveBeenCalledTimes(2);
    expect(addedListener).toHaveBeenCalledTimes(2);
  });

  it("深层属性和事件快照只读，输入对象与历史快照互不污染", (): void => {
    const originalOptions = [{ label: "原始选项" }];
    const source = createPage([{
      ...createButton("button-a"),
      props: { text: "初始值", options: originalOptions },
    }]);
    const store = createEditorStore(source, {
      ...registry,
      Button: {
        ...buttonMaterial,
        propsSchema: z.strictObject({
          text: z.string(),
          options: z.array(z.strictObject({ label: z.string() })),
        }),
      },
    });
    const initial = store.getSnapshot();
    const initialOptions = initial.nodes.get("button-a")?.props.options;
    expect(Array.isArray(initialOptions)).toBe(true);
    expect(Object.isFrozen(initialOptions)).toBe(true);
    if (!Array.isArray(initialOptions)) {
      throw new Error("测试节点的 options 应为数组");
    }
    expect(Object.isFrozen(initialOptions[0])).toBe(true);
    expect(Reflect.set(initialOptions, "0", { label: "不能改写" })).toBe(false);
    expect(Object.isFrozen(initial.page.components)).toBe(true);
    originalOptions.push({ label: "外部追加" });
    expect(initialOptions).toHaveLength(1);

    const updatedOptions = [{ label: "新选项" }];
    store.setProps("button-a", (draft: Record<string, unknown>): void => {
      draft.options = updatedOptions;
    });
    updatedOptions.push({ label: "外部追加" });
    expect(store.getSnapshot().nodes.get("button-a")?.props.options).toEqual([
      { label: "新选项" },
    ]);
    const events = {
      click: {
        kind: "action",
        action: "alert",
        args: { message: "原事件" },
      },
    } satisfies Record<string, EventBinding>;
    store.setEvents("button-a", events);
    events.click.args.message = "外部更改";
    const binding = store.getSnapshot().nodes.get("button-a")?.events.click;
    expect(binding).toEqual({
      kind: "action",
      action: "alert",
      args: { message: "原事件" },
    });
    expect(Object.isFrozen(binding)).toBe(true);
    if (binding?.kind === "action") {
      expect(Object.isFrozen(binding.args)).toBe(true);
    }
    store.undo();
    store.undo();
    expect(store.getSnapshot().nodes.get("button-a")?.props.options).toEqual([
      { label: "原始选项" },
    ]);
  });
});

describe("编辑器事务与历史", (): void => {
  it("事务允许临时越界状态，最终只通知一次并生成一条历史", (): void => {
    const child = createButton("child");
    const container: ComponentSchema = { ...createButton("container"), componentName: "Container", layout: { mode: "absolute", x: 0, y: 0, width: 400, height: 300 }, children: [child] };
    const store = createEditorStore(createPage([container]), registry);
    const initial = store.exportPage();
    const listener = vi.fn();
    store.subscribe(listener);
    store.transaction((): void => {
      store.setLayout("container", { mode: "absolute", x: 0, y: 0, width: 100, height: 100 });
      store.setLayout("child", { mode: "absolute", x: 0, y: 0, width: 80, height: 40 });
      store.setProps("child", (draft: Record<string, unknown>): void => { draft.text = "事务结果"; });
    });
    expect(listener).toHaveBeenCalledTimes(1);
    store.undo();
    expect(store.exportPage()).toEqual(initial);
    expect(store.getSnapshot().canUndo).toBe(false);
  });

  it("校验失败、回调抛错及嵌套事务失败均回滚，保留重做分支", (): void => {
    const store = createEditorStore(createPage(), registry);
    store.setProps("button-a", (draft: Record<string, unknown>): void => { draft.text = "future"; });
    store.undo();
    const before = store.getSnapshot();
    expect((): void => {
      store.transaction((): void => {
        store.setPageTitle("不应生效");
        store.selectNode("button-b");
        store.setProps("button-a", (draft: Record<string, unknown>): void => { draft.text = 100; });
      });
    }).toThrow();
    expect(store.getSnapshot()).toBe(before);
    expect((): void => { store.transaction((): void => { store.deleteNode("button-a"); throw new Error("中断"); }); }).toThrow("中断");
    expect(store.getSnapshot()).toBe(before);
    store.transaction((): void => {
      try { store.transaction((): void => { store.deleteNode("button-a"); throw new Error("内部中断"); }); } catch { /* 外层继续其他合法操作。 */ }
      store.setPageTitle("外层结果");
    });
    expect(store.getSnapshot().nodes.has("button-a")).toBe(true);
    expect(store.getSnapshot().page.title).toBe("外层结果");
    store.redo();
    expect(store.getSnapshot().nodes.get("button-a")?.props.text).toBe("future");
  });

  it("按节点和属性键合并连续输入，时间超限、选择切换和撤销后的新编辑切断合并", (): void => {
    vi.useFakeTimers();
    const store = createEditorStore(createPage(), registry);
    const edit = (text: string, historyKey = "text"): void => { store.setProps("button-a", (draft: Record<string, unknown>): void => { draft.text = text; }, { throttleMs: 500, historyKey }); };
    edit("a");
    vi.advanceTimersByTime(200);
    edit("ab");
    store.undo();
    expect(store.getSnapshot().nodes.get("button-a")?.props.text).toBe("button-a");
    store.redo();
    expect(store.getSnapshot().nodes.get("button-a")?.props.text).toBe("ab");
    edit("abc");
    vi.advanceTimersByTime(501);
    edit("abcd");
    store.undo();
    expect(store.getSnapshot().nodes.get("button-a")?.props.text).toBe("abc");
    edit("分支");
    expect(store.getSnapshot().canRedo).toBe(false);
    store.selectNode("button-b");
    edit("新选择");
    store.undo();
    expect(store.getSnapshot().nodes.get("button-a")?.props.text).toBe("分支");
    edit("另一个键", "other");
    store.undo();
    expect(store.getSnapshot().nodes.get("button-a")?.props.text).toBe("分支");
  });

  it("页面标题与画布尺寸不进入组件历史，历史最多保存 100 次", (): void => {
    const store = createEditorStore(createPage(), registry);
    store.setPageTitle("新标题");
    store.setCanvasSize({ width: 1200, height: 900 });
    expect(store.getSnapshot().canUndo).toBe(false);
    for (let index = 0; index < 105; index += 1) store.setProps("button-a", (draft: Record<string, unknown>): void => { draft.text = `值${index}`; });
    for (let index = 0; index < 100; index += 1) store.undo();
    expect(store.getSnapshot().canUndo).toBe(false);
    expect(store.getSnapshot().nodes.get("button-a")?.props.text).toBe("值4");
    expect(store.getSnapshot().page.title).toBe("新标题");
    expect(store.getSnapshot().page.canvas).toEqual({ width: 1200, height: 900 });
  });

  it("缩小画布后撤销仍校验边界，失败保留当前文档和历史", (): void => {
    const store = createEditorStore(createPage([{ ...createButton("button-a"), layout: { mode: "absolute", x: 800, y: 0, width: 120, height: 40 } }]), registry);
    store.setLayout("button-a", { mode: "absolute", x: 0, y: 0, width: 120, height: 40 });
    store.setCanvasSize({ width: 640, height: 480 });
    const before = store.getSnapshot();
    expect((): void => { store.undo(); }).toThrow();
    expect(store.getSnapshot()).toBe(before);
    store.setCanvasSize({ width: 1024, height: 768 });
    store.undo();
    expect(store.getSnapshot().nodes.get("button-a")?.layout?.x).toBe(800);
  });
});
