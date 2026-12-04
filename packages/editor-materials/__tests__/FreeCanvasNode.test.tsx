import type { PageSchema } from "@low-code/core";
import {
  createEditorStore,
  EditorNodeProvider,
  EditorProvider,
} from "@low-code/editor-engine";
import { buttonDefaultProps, containerDefaultProps, materialMetaRegistry } from "@low-code/materials";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FreeCanvasNode } from "../canvas/FreeCanvasNode";
import { FreeCanvasControllerProvider } from "../canvas/FreeCanvasControllerProvider";

const initialPage: PageSchema = {
  schemaVersion: 1,
  id: "gesture-page",
  title: "手势测试",
  canvas: { width: 800, height: 600 },
  components: [{
    id: "button-1",
    componentName: "Button",
    props: buttonDefaultProps,
    layout: { mode: "absolute", x: 20, y: 30, width: 120, height: 40, zIndex: 0 },
    children: [],
  }],
};

function setupGesture(page: PageSchema = initialPage, rejectCommit = false, container?: HTMLElement): {
  readonly store: ReturnType<typeof createEditorStore>;
  readonly element: HTMLElement;
  readonly errors: readonly string[];
  readonly unmount: () => void;
} {
  const baseStore = createEditorStore(page, materialMetaRegistry);
  const store = rejectCommit ? {
    ...baseStore,
    setLayout: (): void => { throw new Error("测试拒绝布局"); },
  } : baseStore;
  const errors: string[] = [];
  const view = render(
    <EditorProvider store={store}>
      <FreeCanvasControllerProvider value={{
        dropMaterial: (): void => undefined,
        reportError: (message: string): void => { errors.push(message); },
      }}>
        <EditorNodeProvider id="button-1">
          <FreeCanvasNode><button type="button">测试按钮</button></FreeCanvasNode>
        </EditorNodeProvider>
      </FreeCanvasControllerProvider>
    </EditorProvider>,
    container === undefined ? undefined : { container },
  );
  const element = view.container.querySelector<HTMLElement>(".free-canvas-node");
  if (element === null) throw new Error("未渲染画布节点");
  Object.defineProperties(view.container, {
    clientWidth: { value: page.canvas.width, configurable: true },
    clientHeight: { value: page.canvas.height, configurable: true },
  });
  Object.defineProperties(element, {
    offsetWidth: { value: Math.round(store.getSnapshot().nodes.get("button-1")?.layout?.width ?? 120) },
    offsetHeight: { value: Math.round(store.getSnapshot().nodes.get("button-1")?.layout?.height ?? 40) },
  });
  return { store, element, errors, unmount: view.unmount };
}

function dispatchPointer(target: EventTarget, type: string, x: number, y: number): void {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
  Object.defineProperties(event, {
    pointerId: { value: 1 },
    pointerType: { value: "mouse" },
  });
  act(() => { target.dispatchEvent(event); });
}

afterEach((): void => {
  cleanup();
  vi.restoreAllMocks();
});

describe("自研画布手势", () => {
  it("松手坐标晚于最后一次 move 时，提交实际松手位置", (): void => {
    const { store, element } = setupGesture();
    dispatchPointer(element, "pointerdown", 20, 30);
    dispatchPointer(document, "pointermove", 80, 60);
    dispatchPointer(document, "pointerup", 140, 100);
    expect(store.getSnapshot().nodes.get("button-1")?.layout).toMatchObject({ x: 140, y: 100 });
    act((): void => store.undo());
    expect(store.getSnapshot().canUndo).toBe(false);
  });

  it("布局刚被外部命令更新时，拖动以当前文档坐标开始而不使用旧缓存", (): void => {
    const { store, element } = setupGesture();
    act((): void => {
      store.setLayout("button-1", { mode: "absolute", x: 100, y: 30, width: 120, height: 40 });
      dispatchPointer(element, "pointerdown", 100, 30);
      dispatchPointer(document, "pointerup", 140, 70);
    });
    expect(store.getSnapshot().nodes.get("button-1")?.layout).toMatchObject({ x: 140, y: 70 });
  });

  it("焦点进入 iframe 产生的父窗口 blur 不取消节点拖动", (): void => {
    const frame = document.createElement("iframe");
    document.body.append(frame);
    const frameDocument = frame.contentDocument;
    if (frameDocument === null) throw new Error("iframe 文档未建立");
    const container = frameDocument.createElement("div");
    frameDocument.body.append(container);
    const { store, element, unmount } = setupGesture(initialPage, false, container);
    dispatchPointer(element, "pointerdown", 20, 30);
    // Chromium/WebKit 在 pointerdown 后转移焦点并触发父窗口 blur，顶层文档仍有焦点。
    frame.focus();
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    act((): void => { window.dispatchEvent(new Event("blur")); });
    expect(document.querySelector("[data-free-canvas-drag-surface]")).not.toBeNull();
    dispatchPointer(frameDocument, "pointermove", 100, 80);
    dispatchPointer(frameDocument, "pointerup", 140, 100);
    expect(store.getSnapshot().nodes.get("button-1")?.layout).toMatchObject({ x: 140, y: 100 });
    expect(document.querySelector("[data-free-canvas-drag-surface]")).toBeNull();
    act((): void => store.undo());
    expect(store.getSnapshot().canUndo).toBe(false);
    unmount();
    frame.remove();
  });

  it("父文档真正失焦或按 Escape 取消 iframe 内拖动，释放遮罩且不提交历史", (): void => {
    const frame = document.createElement("iframe");
    document.body.append(frame);
    const frameDocument = frame.contentDocument;
    if (frameDocument === null) throw new Error("iframe 文档未建立");
    const container = frameDocument.createElement("div");
    frameDocument.body.append(container);
    const { store, element, unmount } = setupGesture(initialPage, false, container);
    vi.spyOn(document, "hasFocus").mockReturnValue(false);
    dispatchPointer(element, "pointerdown", 20, 30);
    dispatchPointer(frameDocument, "pointermove", 100, 80);
    expect(document.querySelector("[data-free-canvas-drag-surface]")).not.toBeNull();
    act((): void => { window.dispatchEvent(new Event("blur")); });
    expect(document.querySelector("[data-free-canvas-drag-surface]")).toBeNull();
    expect(element.style.left).toBe("20px");
    dispatchPointer(element, "pointerdown", 20, 30);
    dispatchPointer(frameDocument, "pointermove", 140, 100);
    act((): void => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(document.querySelector("[data-free-canvas-drag-surface]")).toBeNull();
    expect(store.getSnapshot().canUndo).toBe(false);
    unmount();
    frame.remove();
  });

  it("跨 iframe 松手使用当前缩放反算逻辑坐标，只提交一次历史", (): void => {
    const frame = document.createElement("iframe");
    document.body.append(frame);
    Object.defineProperties(frame, {
      clientWidth: { value: 800 }, clientHeight: { value: 600 },
      getBoundingClientRect: { value: (): DOMRect => new DOMRect(100, 80, 400, 300) },
    });
    const frameDocument = frame.contentDocument;
    if (frameDocument === null) throw new Error("iframe 文档未建立");
    const container = frameDocument.createElement("div");
    frameDocument.body.append(container);
    const { store, element, unmount } = setupGesture(initialPage, false, container);
    dispatchPointer(element, "pointerdown", 20, 30);
    dispatchPointer(document, "pointerup", 170, 130);
    expect(store.getSnapshot().nodes.get("button-1")?.layout).toMatchObject({ x: 140, y: 100 });
    expect(document.querySelector("[data-free-canvas-drag-surface]")).toBeNull();
    act((): void => store.undo());
    expect(store.getSnapshot().canUndo).toBe(false);
    unmount();
    frame.remove();
  });

  it("容器实际高度被 minHeight 撑大时仍按 DSL 父边界限制子节点", () => {
    const page: PageSchema = {
      ...initialPage,
      components: [{
        id: "container-1",
        componentName: "Container",
        props: { ...containerDefaultProps, minHeight: 300 },
        layout: { mode: "absolute", x: 0, y: 0, width: 400, height: 200 },
        children: initialPage.components,
      }],
    };
    const { store, element, errors } = setupGesture(page);
    const parent = element.parentElement;
    if (parent === null) throw new Error("没有父元素");
    Object.defineProperty(parent, "clientHeight", { value: 300 });
    dispatchPointer(element, "pointerdown", 20, 30);
    dispatchPointer(document, "pointermove", 20, 280);
    dispatchPointer(document, "pointerup", 20, 280);
    expect(store.getSnapshot().nodes.get("button-1")?.layout).toMatchObject({ y: 160, height: 40 });
    expect(element.style.top).toBe("160px");
    expect(errors).toEqual([]);
  });

  it("小数布局尺寸不会因 offsetWidth 取整而拖出画布", () => {
    const page: PageSchema = {
      ...initialPage,
      components: initialPage.components.map((node) => ({
        ...node,
        layout: { ...node.layout, mode: "absolute", x: 20, y: 30, width: 200.4 },
      })),
    };
    const { store, element, errors } = setupGesture(page);
    dispatchPointer(element, "pointerdown", 20, 30);
    dispatchPointer(document, "pointermove", 1000, 30);
    dispatchPointer(document, "pointerup", 1000, 30);
    expect(store.getSnapshot().nodes.get("button-1")?.layout).toMatchObject({ x: 599, width: 200.4 });
    expect(element.style.left).toBe("599px");
    expect(errors).toEqual([]);
  });

  it("小数坐标和父尺寸下缩放取整后仍保持在 DSL 边界内", () => {
    const page: PageSchema = {
      ...initialPage,
      components: [{
        id: "container-1",
        componentName: "Container",
        props: containerDefaultProps,
        layout: { mode: "absolute", x: 0, y: 0, width: 300.8, height: 200.8 },
        children: initialPage.components.map((node) => ({
          ...node,
          layout: { mode: "absolute", x: 20.8, y: 30.8, width: 120.4, height: 40.4 },
        })),
      }],
    };
    const { store, element, errors } = setupGesture(page);
    act(() => store.selectNode("button-1"));
    const handle = element.querySelector('[data-free-canvas-resize-handle="south-east"]');
    if (handle === null) throw new Error("没有缩放控制点");
    dispatchPointer(handle, "pointerdown", 141.2, 71.2);
    dispatchPointer(document, "pointermove", 1000, 1000);
    dispatchPointer(document, "pointerup", 1000, 1000);
    expect(store.getSnapshot().nodes.get("button-1")?.layout).toMatchObject({
      x: 20.8, y: 30.8, width: 280, height: 170,
    });
    expect(errors).toEqual([]);
  });

  it("缩放提交被拒绝时恢复 DOM 位置尺寸和文档，并报告错误", async () => {
    const { store, element, errors } = setupGesture(initialPage, true);
    act(() => store.selectNode("button-1"));
    const handle = element.querySelector('[data-free-canvas-resize-handle="south-east"]');
    if (handle === null) throw new Error("没有缩放控制点");
    dispatchPointer(handle, "pointerdown", 140, 70);
    dispatchPointer(document, "pointermove", 200, 130);
    await act(() => new Promise<void>((resolve) => {
      window.requestAnimationFrame(() => resolve());
    }));
    expect(element.style.width).toBe("180px");
    expect(element.style.height).toBe("100px");
    dispatchPointer(document, "pointerup", 200, 130);
    expect(element.style.left).toBe("20px");
    expect(element.style.top).toBe("30px");
    expect(element.style.width).toBe("120px");
    expect(element.style.height).toBe("40px");
    expect(store.getSnapshot().nodes.get("button-1")?.layout).toEqual(initialPage.components[0]?.layout);
    expect(store.getSnapshot().canUndo).toBe(false);
    expect(errors).toEqual(["布局修改失败：测试拒绝布局"]);
    dispatchPointer(document, "pointermove", 300, 200);
    expect(element.style.width).toBe("120px");
  });

  it("仅派发 click 仍可选择最内层节点，冒泡不选中父容器也不写入历史", () => {
    const page: PageSchema = {
      ...initialPage,
      components: [{
        id: "container-1",
        componentName: "Container",
        props: containerDefaultProps,
        layout: { mode: "absolute", x: 0, y: 0, width: 400, height: 300 },
        children: initialPage.components,
      }],
    };
    const store = createEditorStore(page, materialMetaRegistry);
    const view = render(
      <EditorProvider store={store}>
        <EditorNodeProvider id="container-1">
          <FreeCanvasNode>
            <EditorNodeProvider id="button-1">
              <FreeCanvasNode><button type="button">子按钮</button></FreeCanvasNode>
            </EditorNodeProvider>
          </FreeCanvasNode>
        </EditorNodeProvider>
      </EditorProvider>,
    );
    act(() => { view.getByRole("button").click(); });
    expect(store.getSnapshot().selectedNodeId).toBe("button-1");
    const parent = view.container.querySelector<HTMLElement>('[data-free-canvas-node-id="container-1"]');
    if (parent === null) throw new Error("未渲染父容器");
    act(() => { parent.click(); });
    expect(store.getSnapshot().selectedNodeId).toBe("container-1");
    expect(store.getSnapshot().canUndo).toBe(false);
    expect(view.container.querySelector("[data-free-canvas-drag-surface]")).toBeNull();
  });

  it("选择重渲染后仍可继续移动，松手一次提交并可整步撤销", () => {
    const { store, element } = setupGesture();
    dispatchPointer(element, "pointerdown", 20, 30);
    expect(store.getSnapshot().selectedNodeId).toBe("button-1");
    dispatchPointer(document, "pointermove", 100, 80);
    dispatchPointer(document, "pointermove", 140, 100);
    expect(store.getSnapshot().canUndo).toBe(false);
    dispatchPointer(document, "pointerup", 140, 100);
    expect(store.getSnapshot().nodes.get("button-1")?.layout).toMatchObject({ x: 140, y: 100 });
    act(() => store.undo());
    expect(store.getSnapshot().nodes.get("button-1")?.layout).toEqual(initialPage.components[0]?.layout);
    expect(store.getSnapshot().canUndo).toBe(false);
  });

  it("取消指针操作时回滚临时位置且不产生历史记录", async () => {
    const { store, element } = setupGesture();
    dispatchPointer(element, "pointerdown", 20, 30);
    dispatchPointer(document, "pointermove", 140, 100);
    await act(() => new Promise<void>((resolve) => {
      window.requestAnimationFrame(() => resolve());
    }));
    expect(element.style.left).toBe("140px");
    expect(element.style.top).toBe("100px");
    dispatchPointer(document, "pointercancel", 140, 100);
    expect(store.getSnapshot().nodes.get("button-1")?.layout).toEqual(initialPage.components[0]?.layout);
    expect(element.style.left).toBe("20px");
    expect(element.style.top).toBe("30px");
    expect(store.getSnapshot().canUndo).toBe(false);
  });
});
