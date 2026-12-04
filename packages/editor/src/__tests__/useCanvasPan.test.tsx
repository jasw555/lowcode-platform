import { act, cleanup, fireEvent, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useCanvasPan } from "../hooks/useCanvasPan";

function pointer(target: EventTarget, type: string, x: number, y: number): void {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
  Object.defineProperty(event, "pointerId", { value: 1 });
  act((): void => { target.dispatchEvent(event); });
}

function setupPan(): {
  readonly frameDocument: Document;
  readonly stage: HTMLDivElement;
  readonly hook: ReturnType<typeof renderHook<ReturnType<typeof useCanvasPan>, unknown>>;
} {
  const stage = document.createElement("div");
  stage.dataset.panTest = "";
  const frame = document.createElement("iframe");
  stage.append(frame);
  document.body.append(stage);
  const frameDocument = frame.contentDocument;
  if (frameDocument === null) throw new Error("iframe 文档未建立");
  Object.defineProperties(frame, {
    clientWidth: { value: 800 }, clientHeight: { value: 600 },
    getBoundingClientRect: { value: (): DOMRect => new DOMRect(100, 80, 400, 300) },
  });
  const stageRef = { current: stage };
  const iframeRef = { current: frame };
  const hook = renderHook(() => useCanvasPan({ stageRef, iframeRef, frameDocument }));
  return { frameDocument, stage, hook };
}

afterEach((): void => {
  cleanup();
  document.querySelectorAll("[data-pan-test]").forEach((element: Element): void => element.remove());
});

describe("画布跨 iframe 平移", (): void => {
  it("将 iframe 逻辑坐标换算成外层屏幕位移，并采用最终松手坐标", (): void => {
    const { frameDocument, hook } = setupPan();
    fireEvent.keyDown(frameDocument, { code: "Space", key: " " });
    pointer(frameDocument.body, "pointerdown", 40, 60);
    pointer(document, "pointermove", 140, 140);
    expect(hook.result.current.offset).toEqual({ x: 20, y: 30 });
    pointer(document, "pointerup", 180, 170);
    expect(hook.result.current.offset).toEqual({ x: 60, y: 60 });
    expect(document.querySelector("[data-canvas-pan-surface]")).toBeNull();
    act((): void => hook.result.current.reset());
    expect(hook.result.current.offset).toEqual({ x: 0, y: 0 });
  });

  it("窗口失焦释放遮罩和空格状态，卸载后不再响应旧文档事件", (): void => {
    const { frameDocument, stage, hook } = setupPan();
    fireEvent.keyDown(frameDocument, { code: "Space", key: " " });
    pointer(frameDocument.body, "pointerdown", 40, 60);
    expect(document.querySelector("[data-canvas-pan-surface]")).not.toBeNull();
    fireEvent(window, new Event("blur"));
    expect(document.querySelector("[data-canvas-pan-surface]")).toBeNull();
    expect(stage.dataset.panReady).toBeUndefined();
    pointer(frameDocument.body, "pointerdown", 40, 60);
    expect(document.querySelector("[data-canvas-pan-surface]")).toBeNull();
    hook.unmount();
    fireEvent.keyDown(frameDocument, { code: "Space", key: " " });
    pointer(frameDocument.body, "pointerdown", 40, 60);
    expect(document.querySelector("[data-canvas-pan-surface]")).toBeNull();
  });
});
