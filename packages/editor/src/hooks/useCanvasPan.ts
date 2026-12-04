/**
 * 管理空格拖动画布的临时视口偏移。
 * 视口位移属于屏幕像素，不写入节点 DSL；手势同时覆盖父文档和 iframe 文档，结束时统一清理遮罩及监听。
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

import { isCanvasKeyboardControl, isCanvasTextInput, type CanvasPoint } from "../utils/canvasViewport";

export interface CanvasPanOptions {
  readonly stageRef: RefObject<HTMLDivElement | null>;
  readonly frameDocument: Document | null;
  readonly iframeRef: RefObject<HTMLIFrameElement | null>;
}

export interface CanvasPanState {
  readonly offset: CanvasPoint;
  readonly reset: () => void;
}

/** 在两个文档中监听空格与指针，返回纯视图偏移；reset 同时终止正在进行的手势。 */
export function useCanvasPan({ stageRef, iframeRef, frameDocument }: CanvasPanOptions): CanvasPanState {
  const [offset, setOffset] = useState<CanvasPoint>({ x: 0, y: 0 });
  const offsetRef = useRef(offset);
  const cancelRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    const stage = stageRef.current;
    if (stage === null) return;
    const ownerDocument = stage.ownerDocument;
    const ownerWindow = ownerDocument.defaultView;
    if (ownerWindow === null) return;
    let spacePressed = false;
    let finishPan = (): void => undefined;

    const clear = (): void => {
      finishPan();
      spacePressed = false;
      delete stage.dataset.panReady;
    };
    cancelRef.current = clear;

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        clear();
        return;
      }
      if (event.code !== "Space" || event.ctrlKey || event.metaKey || event.altKey || isCanvasTextInput(event.target)) return;
      // 保留编辑器按钮、链接等控件原生的空格激活行为。
      if (event.currentTarget === ownerDocument && isCanvasKeyboardControl(event.target)) return;
      event.preventDefault();
      spacePressed = true;
      stage.dataset.panReady = "true";
    };
    const onKeyUp = (event: KeyboardEvent): void => {
      if (event.code === "Space") clear();
    };
    const onPointerDown = (event: PointerEvent): void => {
      const fromFrame = event.currentTarget === frameDocument;
      if (!spacePressed || event.button !== 0 || (!fromFrame && !event.composedPath().includes(stage))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      finishPan();

      const screenPoint = (input: PointerEvent): CanvasPoint => {
        const frame = iframeRef.current;
        if (input.currentTarget !== frameDocument || frame === null) return { x: input.clientX, y: input.clientY };
        // iframe 事件的 clientX/Y 属于其内部逻辑视口；父文档事件本身已经是屏幕坐标。
        const rect = frame.getBoundingClientRect();
        return {
          x: rect.left + input.clientX * rect.width / Math.max(1, frame.clientWidth),
          y: rect.top + input.clientY * rect.height / Math.max(1, frame.clientHeight),
        };
      };
      const start = screenPoint(event);
      const initial = offsetRef.current;
      const surface = ownerDocument.createElement("div");
      surface.dataset.canvasPanSurface = "";
      Object.assign(surface.style, { position: "fixed", inset: "0", zIndex: "2147483647", cursor: "grabbing", touchAction: "none" });
      ownerDocument.body.append(surface);

      const onMove = (input: PointerEvent): void => {
        if (input.pointerId !== event.pointerId) return;
        input.preventDefault();
        const point = screenPoint(input);
        const next = { x: Math.round(initial.x + point.x - start.x), y: Math.round(initial.y + point.y - start.y) };
        offsetRef.current = next;
        setOffset(next);
      };
      const onFinish = (input: PointerEvent): void => {
        if (input.pointerId !== event.pointerId) return;
        // 浏览器可能省略最后一帧 move，最终位置以 pointerup 为准；取消不追加位移。
        if (input.type === "pointerup") onMove(input);
        finishPan();
      };
      finishPan = (): void => {
        for (const doc of [ownerDocument, frameDocument]) {
          doc?.removeEventListener("pointermove", onMove);
          doc?.removeEventListener("pointerup", onFinish);
          doc?.removeEventListener("pointercancel", onFinish);
        }
        surface.remove();
        finishPan = (): void => undefined;
      };
      for (const doc of [ownerDocument, frameDocument]) {
        doc?.addEventListener("pointermove", onMove, { passive: false });
        doc?.addEventListener("pointerup", onFinish);
        doc?.addEventListener("pointercancel", onFinish);
      }
    };

    for (const doc of [ownerDocument, frameDocument]) {
      doc?.addEventListener("keydown", onKeyDown, true);
      doc?.addEventListener("keyup", onKeyUp, true);
      doc?.addEventListener("pointerdown", onPointerDown, true);
    }
    ownerWindow.addEventListener("blur", clear);
    frameDocument?.defaultView?.addEventListener("blur", clear);
    return () => {
      clear();
      for (const doc of [ownerDocument, frameDocument]) {
        doc?.removeEventListener("keydown", onKeyDown, true);
        doc?.removeEventListener("keyup", onKeyUp, true);
        doc?.removeEventListener("pointerdown", onPointerDown, true);
      }
      ownerWindow.removeEventListener("blur", clear);
      frameDocument?.defaultView?.removeEventListener("blur", clear);
      cancelRef.current = (): void => undefined;
    };
  }, [stageRef, iframeRef, frameDocument]);

  const reset = useCallback((): void => {
    cancelRef.current();
    offsetRef.current = { x: 0, y: 0 };
    setOffset(offsetRef.current);
  }, []);

  return { offset, reset };
}
